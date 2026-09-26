import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
const page=await context.newPage();await page.goto('http://127.0.0.1:3100/',{waitUntil:'networkidle'});
const model=page.locator('#produk-tren [tabindex]');await model.scrollIntoViewIfNeeded();await page.waitForFunction(()=>document.querySelector('#produk-tren [tabindex]').dataset.ready==='true');
const cdp=await context.newCDPSession(page);
async function swipe(dx,dy){const b=await model.boundingBox(),x=b.x+b.width/2,y=Math.min(b.y+b.height/2,600);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/8,y:y+dy*i/8}]});await page.waitForTimeout(35);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(400);}
const before=await model.getAttribute('data-rotation');await swipe(100,0);assert.notEqual(await model.getAttribute('data-rotation'),before);
const y=await page.evaluate(()=>scrollY);await swipe(0,-140);assert.ok(await page.evaluate(()=>scrollY)>y+30);
await page.getByRole('button',{name:'TREN HOME',exact:true}).click();await model.scrollIntoViewIfNeeded();await page.waitForTimeout(400);await page.screenshot({path:'output/tren-home-final-mobile.png'});
await browser.close();console.log('PASS: mobile horizontal drag rotates; vertical touch scroll remains available.');
