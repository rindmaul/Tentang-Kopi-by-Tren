import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:3100',{waitUntil:'networkidle'});
await page.locator('#produk-tren').scrollIntoViewIfNeeded();await page.waitForTimeout(1800);assert.equal(await page.locator('#produk-tren canvas').count(),1);await page.screenshot({path:'output/revision-tren.png'});
await page.locator('#landscape-title').scrollIntoViewIfNeeded();await page.screenshot({path:'output/revision-landscape.png'});
await page.locator('#kopi').evaluate(e=>scrollTo(0,e.offsetTop+e.offsetHeight-innerHeight-5));await page.waitForTimeout(1200);await page.locator('#kopi img').evaluate(i=>i.decode());await page.screenshot({path:'output/revision-coffee.png'});
const violations=(await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}));
const overflow=[];for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});await page.waitForTimeout(150);const extra=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(extra>0)overflow.push({width,extra});}
await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:390,height:844});await page.reload({waitUntil:'networkidle'});await page.locator('#kopi').scrollIntoViewIfNeeded();await page.screenshot({path:'output/revision-mobile.png'});const reducedHeight=await page.locator('#kopi').evaluate(e=>e.getBoundingClientRect().height);assert.ok(reducedHeight<1000);console.log(JSON.stringify({errors,overflow,violations,reducedHeight}));await browser.close();assert.deepEqual(errors,[]);assert.deepEqual(overflow,[]);assert.deepEqual(violations,[]);
