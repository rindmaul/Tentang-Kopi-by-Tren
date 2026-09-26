import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:3100',{waitUntil:'networkidle'});
const hero=page.locator('section').first();
assert.equal((await hero.innerText()).replace(/\s/g,''),'TentangKopibyTREN');
await hero.locator('img').evaluate(i=>i.decode());
await page.screenshot({path:'output/clean-hero-desktop.png'});
const stream=()=>page.locator('[data-stream]').evaluate(e=>({opacity:+getComputedStyle(e).opacity,visibility:getComputedStyle(e).visibility}));
const results=[];
for(const width of [390,1440]){
  await page.setViewportSize({width,height:width===390?844:1000});
  await page.waitForTimeout(200);
  await page.locator('#kopi').evaluate(e=>scrollTo({top:e.offsetTop-220,behavior:'instant'}));
  await page.waitForTimeout(800);
  const entering=await stream();assert.equal(entering.visibility,'hidden');
  await page.screenshot({path:`output/pour-entry-${width}.png`});
  await page.locator('#kopi').evaluate(e=>scrollTo({top:e.offsetTop+(e.offsetHeight-innerHeight)*.25,behavior:'instant'}));
  await page.waitForTimeout(900);
  const flowing=await stream();assert.equal(flowing.visibility,'visible');assert.ok(flowing.opacity>.5);
  await page.screenshot({path:`output/pour-active-${width}.png`});
  await page.locator('#kopi').evaluate(e=>scrollTo({top:e.offsetTop-180,behavior:'instant'}));
  await page.waitForTimeout(60);
  const reversing=await stream();assert.equal(reversing.visibility,'hidden');
  results.push({width,entering,flowing,reversing});
  await page.locator('#space').evaluate(e=>scrollTo({top:e.offsetTop-90,behavior:'instant'}));
  await page.locator('#space img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
  await page.waitForTimeout(250);
  await page.screenshot({path:`output/community-${width}.png`});
  if(width===390){
    await page.locator('#space').screenshot({path:'output/community-mobile-full.png'});
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(150);
    await page.screenshot({path:'output/clean-hero-mobile.png'});
  }
}
const overflow=[];
for(const width of [320,390,768,1024,1440]){
  await page.setViewportSize({width,height:844});
  const excess=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  if(excess>1)overflow.push({width,excess});
}
await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
await page.waitForTimeout(350);
const accessibility=(await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}));
await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(200);
assert.equal(await page.locator('#kopi').getAttribute('data-motion'),null);
assert.equal((await stream()).visibility,'hidden');
assert.equal(await page.locator('[data-copy]').evaluate(e=>getComputedStyle(e).visibility),'visible');
const report={results,overflow,accessibility,errors};
await writeFile('output/hero-pour-space-report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
await browser.close();
assert.deepEqual(overflow,[]);assert.deepEqual(accessibility,[]);assert.deepEqual(errors,[]);
