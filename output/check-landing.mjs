import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:3100',{waitUntil:'networkidle'});await page.locator('img').first().evaluate(i=>i.decode());await page.screenshot({path:'output/landing-desktop.png'});
const results=[];for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});await page.goto('http://127.0.0.1:3100',{waitUntil:'networkidle'});results.push({width,overflow:await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)});}
await page.locator('#kopi').evaluate(e=>scrollTo(0,e.offsetTop+e.offsetHeight-innerHeight-10));await page.waitForTimeout(1200);await page.screenshot({path:'output/landing-coffee.png'});
await page.emulateMedia({reducedMotion:'reduce'});await page.reload({waitUntil:'networkidle'});await page.locator('#kopi').scrollIntoViewIfNeeded();await page.screenshot({path:'output/landing-static.png'});
const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze();console.log(JSON.stringify({errors,results,violations:axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))}));
await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:3100',{waitUntil:'networkidle'});await page.screenshot({path:'output/landing-mobile.png'});await browser.close();

