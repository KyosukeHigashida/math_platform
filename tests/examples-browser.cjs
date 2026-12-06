const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=(process.env.TEST_URL||'http://127.0.0.1:3000/').replace(/\/?$/,'/');
const ids=['school','slide-puzzle','robot-space'];
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(base+'sets.html');await page.waitForFunction(ids=>ids.every(id=>document.querySelector(`[data-example="${id}"]`)?.dataset.ready==='true'),ids);
 const school=page.locator('[data-example="school"]'),puzzle=page.locator('[data-example="slide-puzzle"]'),robot=page.locator('[data-example="robot-space"]');
 for(const [category,count] of [['teachers',3],['subjects',4],['rooms',5],['students',6]]){await school.locator(`[data-category="${category}"]`).click();await page.waitForFunction(c=>document.querySelector('[data-example="school"]').dataset.selection===c,category);assert.equal(await school.locator('.selected [data-entity]').count(),count);}
 assert.equal(await puzzle.locator('.puzzle-mini').count(),24);assert.equal(await puzzle.locator('.unreachable').count(),12);assert.equal(await puzzle.getAttribute('data-state'),'1203');
 await puzzle.getByRole('button',{name:'ピース 3',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-example="slide-puzzle"]').dataset.state==='1230');
 assert.equal(await puzzle.locator('.current').getAttribute('data-state'),'1230');await puzzle.locator('[data-reset]').click();await page.waitForFunction(()=>document.querySelector('[data-example="slide-puzzle"]').dataset.state==='1203');
 await robot.locator('[data-coordinate="r"]').fill('0.8');await robot.locator('[data-coordinate="r"]').dispatchEvent('input');await page.waitForFunction(()=>document.querySelector('[data-example="robot-space"]').dataset.radius==='0.8');assert.equal(await robot.getAttribute('data-allowed'),'false');
 assert.equal(await robot.locator('[data-forbidden] rect').first().getAttribute('rx'),'0.8');
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width}`);}
 assert.deepEqual(await page.evaluate(()=>SiteMath.errors),[]);
 for(const id of ids){
  // Standalone page has no other example, proving no cross-example import is required.
  await page.goto(base+`assets/examples/${id}/index.html`);await page.waitForFunction(()=>document.querySelector('[data-example]').dataset.ready==='true');
  // Mount two more instances; dispose one while the other remains interactive.
  await page.evaluate(async id=>{const{mount}=await import(`./view.js`);const a=document.createElement('div'),b=document.createElement('div');a.dataset.test='a';b.dataset.test='b';document.body.append(a,b);const first=await mount(a);await mount(b);first.destroy();a.remove();},id);
  assert.equal(await page.locator('[data-test="a"]').count(),0);
  assert.equal(await page.locator('[data-test="b"]').getAttribute('data-ready'),'true');
  assert.equal(await page.locator('[id]').evaluateAll(nodes=>new Set(nodes.map(n=>n.id)).size===nodes.length),true);
  await page.locator('[data-example]').screenshot({path:`/tmp/example-${id}.png`});
 }
 assert.deepEqual(errors,[]);console.log('PASS example interactions, independent instances, removal, standalone routes, responsive layout, math.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
