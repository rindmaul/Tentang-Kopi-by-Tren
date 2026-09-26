import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:3100',{waitUntil:'networkidle'});
await page.evaluate(()=>document.fonts.ready);
const report={errors,views:[],overflow:[],violations:[]};
for(const width of [1440,390]){
  await page.setViewportSize({width,height:width===1440?1000:844});
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await page.waitForTimeout(300);
  await page.locator('main img').first().evaluate(i=>i.decode());
  await page.screenshot({path:`output/palette-hero-${width}.png`});
  report.views.push({name:`hero-${width}`,title:await page.locator('#hero-title').boundingBox(),font:await page.locator('#hero-title').evaluate(e=>getComputedStyle(e).fontFamily)});
  for(const [name,p] of [['garden',.22],['cup',1]]){
    await page.locator('#kopi').evaluate((e,p)=>scrollTo({top:e.offsetTop+(e.offsetHeight-innerHeight)*p,behavior:'instant'}),p);
    await page.waitForTimeout(1000);
    await page.locator('#kopi img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
    await page.screenshot({path:`output/palette-${name}-${width}.png`});
    const ink=await page.locator('.site-header').getAttribute('data-ink');
    if(name==='cup')assert.equal(ink,'dark');
    report.views.push({name:`${name}-${width}`,ink});
  }
  for(const id of ['rasa','proses','menu','space','lokasi']){
    await page.locator('#'+id).evaluate(e=>scrollTo({top:e.getBoundingClientRect().top+scrollY,behavior:'instant'}));
    await page.waitForTimeout(200);
    await page.locator('#'+id+' img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
    await page.screenshot({path:`output/palette-${id}-${width}.png`});
    const ink=await page.locator('.site-header').getAttribute('data-ink');
    assert.equal(ink,['rasa','proses'].includes(id)?'dark':'light');
    report.views.push({name:`${id}-${width}`,ink,bg:await page.locator('#'+id).evaluate(e=>getComputedStyle(e).backgroundColor)});
    if(width===1440){const a=await new AxeBuilder({page}).include('#'+id).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();report.violations.push(...a.violations.map(v=>({section:id,id:v.id,nodes:v.nodes.map(n=>n.target)})));}
  }
}
for(const width of[320,390,768,1024,1440,1920]){
 await page.setViewportSize({width,height:900});
 const excess=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 if(excess>1)report.overflow.push({width,excess});
}
await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(300);
await page.screenshot({path:'output/palette-hero-1920.png'});
await writeFile('output/palette-report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report));await browser.close();
assert.deepEqual(report.errors,[]);assert.deepEqual(report.overflow,[]);assert.deepEqual(report.violations,[]);
