import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch({headless:true});
const context = await browser.newContext({viewport:{width:1440,height:1000}});
const page = await context.newPage();
const errors=[];
page.on('pageerror', e=>errors.push(e.message));
await page.goto('http://127.0.0.1:3100', {waitUntil:'networkidle'});
await page.locator('#rasa').scrollIntoViewIfNeeded();
await page.locator('#rasa img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
await page.locator('#rasa').screenshot({path:'output/flavors-desktop.png'});
assert.equal(await page.locator('#rasa li').count(),3);
assert.equal(await page.getByText('Temukan kopi').count(),0);
const report={errors,colors:await page.evaluate(()=>['menu','space','lokasi'].map(id=>({id,background:getComputedStyle(document.getElementById(id)).backgroundColor}))),widths:[],links:[]};
assert.equal(new Set(report.colors.map(c=>c.background)).size,1);
for(const id of ['menu','space','lokasi']) {
  await page.locator('#'+id).evaluate(e=>scrollTo({top:e.getBoundingClientRect().top+scrollY-85,behavior:'instant'}));
  await page.waitForTimeout(150);
  await page.screenshot({path:`output/cream-${id}.png`});
}
const links=await page.locator('#rasa a').evaluateAll(a=>a.map(a=>a.getAttribute('href')));
for(const href of links){
  await page.goto('http://127.0.0.1:3100'+href,{waitUntil:'networkidle'});
  assert.equal(await page.locator(':target').count(),1);
  report.links.push({href,target:await page.locator(':target').innerText()});
}
await page.goto('http://127.0.0.1:3100',{waitUntil:'networkidle'});
for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:844});
  await page.locator('#rasa').evaluate(e=>scrollTo({top:e.getBoundingClientRect().top+scrollY-90,behavior:'instant'}));
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert.ok(overflow<=1);
  report.widths.push({width,overflow});
  if(width===390){
    await page.screenshot({path:'output/flavors-mobile.png'});
    await page.locator('#rasa a').last().focus();
    const rect=await page.locator('#rasa a').last().boundingBox();
    assert.ok(rect.x>=0 && rect.x+rect.width<=390);
    await page.locator('#space').evaluate(e=>scrollTo({top:e.getBoundingClientRect().top+scrollY-85,behavior:'instant'}));
    await page.screenshot({path:'output/cream-mobile.png'});
  }
}
report.accessibility=(await new AxeBuilder({page}).include('#rasa').include('#proses').include('#menu').include('#space').include('#lokasi').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations;
assert.deepEqual(report.accessibility,[]);
assert.deepEqual(errors,[]);
await writeFile('output/flavors-report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
await browser.close();
