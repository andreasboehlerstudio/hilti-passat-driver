// Test-only score fixtures. Vite serves the real HUD, fonts, renderer and controls.
// The extra handler exists only in this browser context; no score is submitted.
import {chromium,webkit} from 'playwright'
import {createServer} from 'vite'
import {ranks} from '../src/ranks.js'
import assert from 'node:assert/strict'
const apple=process.argv.includes('webkit')
const engine=apple?'webkit':'chromium'
const browser=await (apple?webkit:chromium).launch({
  executablePath:(apple?process.env.WEBKIT_PATH:process.env.CHROMIUM_PATH)||undefined,
  args:apple?[]:['--enable-unsafe-swiftshader']
})
const dev=await createServer({server:{host:'127.0.0.1',port:5196,hmr:false},logLevel:'error'})
const issues=[]
try{
  await dev.listen()
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
  page.on('pageerror',err=>issues.push(err.message))
  await page.route('**/src/main.js*',async route=>{
    const response=await route.fetch()
    const body=await response.text()+`
      window.rankSample=async(seconds,pts)=>{
        await prepare()
        cancelAnimationFrame(pendingFrame)
        seed=124
        inputs=[]
        sound=false
        audio.enable(false)
        run=createRun(seed)
        Object.assign(run,{tick:seconds*HZ,score:BigInt(pts),crashed:true,distance:seconds*89,bestSpeed:451,overtakeCount:Math.floor(seconds*1.7)})
        voice.start(run)
        voice.peak=3
        finish()
      }
    `
    await route.fulfill({response,body,headers:{'content-type':'application/javascript'}})
  })
  await page.goto(dev.resolvedUrls.local[0])
  await page.locator('#menu').waitFor()
  await page.locator('#rules').tap()
  await page.locator('#rankGuide summary').tap()
  assert.equal(await page.locator('#rankList li').count(),7)
  const shot=async label=>page.screenshot({path:'qa/rank-'+engine+'-'+label+'.png',animations:'disabled'})
  for(const [index,rank] of ranks.entries()){
    await page.evaluate(([seconds,pts])=>window.rankSample(seconds,pts),[rank.seconds+4,Math.max(1,rank.seconds)*15781])
    await page.locator('#stats').waitFor()
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await page.locator('#rankName').textContent(),rank.title)
    const remark=await page.locator('#driverRemark').textContent()
    assert.ok(remark.length>12)
    // Reserve room for the audio button even when fixtures are silent.
    await page.locator('#hearAgain').evaluate(button=>{button.hidden=false})
    for(const [width,height] of [[320,568],[568,320],[375,667],[667,375],[390,844],[1280,720]]){
      await page.setViewportSize({width,height})
      const bad=await page.evaluate(()=>{
        const panel=document.querySelector('.panel')
        const area=panel.getBoundingClientRect()
        const bad=[]
        for(const id of ['rankName','rankNext','result','driveDuration','driverRemark','confirm','home','entry','numbers']){
          const item=document.getElementById(id)
          const b=item.getBoundingClientRect()
          if(!b.height||!b.width||b.left<area.left-1||b.right>area.right+1||b.top<area.top-1||b.bottom>area.bottom+1||item.scrollWidth>item.clientWidth+2&&item.clientWidth>0)bad.push(id)
        }
        if(bad.length)return [bad,panel.scrollHeight-panel.clientHeight]
      })
      if(bad)issues.push([index,width,...bad])
      if((index===6&&(width===568||width===320))||(width===390&&[3,7].includes(index))||(index===5&&width===1280)){
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
        await shot(index+'-'+width)
      }
    }
  }
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const retry=await page.evaluate(()=>performance.now())
  await page.locator('#confirm').tap()
  await page.locator('#hud').waitFor()
  assert.equal(await page.locator('#personalBest').textContent(),(300*15781).toLocaleString('de-DE'))
  console.log('Retry in',Math.round(await page.evaluate(()=>performance.now())-retry),'ms')
  await shot('hud')
  console.log(engine,'checked 8 outcomes across 6 sizes, issues',JSON.stringify(issues))
  if(issues.length)process.exitCode=1
}finally{
  await browser.close()
  await dev.close()
}
