import {chromium,webkit} from "playwright"
const mobile=process.argv.includes('mobile')
const useWebkit=process.argv.includes('webkit')
const browser=await (useWebkit?webkit:chromium).launch({
  executablePath:(useWebkit?process.env.WEBKIT_PATH:process.env.CHROMIUM_PATH)||undefined,
  args:useWebkit?[]:['--enable-unsafe-swiftshader']
})
try{
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},hasTouch:mobile,deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log(String(e))})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(-1100))}})
  const shot=name=>page.screenshot({animations:'disabled',path:'qa/map-'+(mobile?'mobile-':'')+name+'.png'})
  page.setDefaultTimeout(16000)
  await page.goto('http://127.0.0.1:5187/')
  await page.locator('#menu').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await shot('menu')
  for(const size of (mobile?[[390,844],[320,568],[667,375]]:[[1280,720],[1366,600]])){
    await page.setViewportSize({width:size[0],height:size[1]})
    await page.locator('#chooseMap').click()
    if(await page.locator('.stage').count()!==44)throw Error('Missing stages')
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('.stageShot img')).filter(el=>{
      const r=el.getBoundingClientRect(),box=document.getElementById('stageList').getBoundingClientRect()
      return r.bottom>box.top&&r.top<box.bottom
    }).every(el=>el.complete&&el.naturalWidth===320))
    const broken=await page.locator('.stage').evaluateAll(cards=>cards.filter(card=>{
      const shot=card.querySelector('.stageShot').getBoundingClientRect()
      const box=card.getBoundingClientRect()
      const copy=card.querySelector('.stageCopy').getBoundingClientRect()
      return shot.height<65||Math.abs(shot.width/shot.height-16/9)>.03||
        box.height<shot.height+40||copy.bottom>box.bottom+2||copy.top<shot.bottom-2
    }).map(card=>card.querySelector('strong').textContent))
    if(broken.length)throw Error('Clipped preview at '+size+': '+broken.join(', '))
    await shot('overlay'+size[0])
    if(await page.locator('#stageList').evaluate(e=>e.scrollWidth>e.clientWidth+1))throw Error('Horizontal overflow')
    if(await page.locator('.stageShot img').count()!==44)throw Error('Missing previews')
    const choose=selector=>mobile?page.locator(selector).tap():page.locator(selector).click()
    if(size[0]===390||size[0]===1280){
      const seen=new Set()
      for(const name of ['Berge','Wasser','Stadt','Land']){
        const actual=page.locator('#mapFilters button').filter({hasText:name})
        if(mobile)await actual.tap()
        else await actual.click()
        const entries=await page.locator('.stage:visible strong').allTextContents()
        if(!entries.length)throw Error('Empty filter')
        for(const v of entries)seen.add(v)
        if(name==='Wasser'){
          await page.locator('.stage:visible img').first().evaluate(img=>img.decode())
          await shot('water'+size[0])
        }
      }
      if(seen.size!==44)throw Error('Missing destinations '+seen.size)
      await page.locator('#findCity').fill('xyzzy')
      await choose('#resetMaps')
      if(await page.locator('.stage:visible').count()!==44)throw Error('Reset')
    }
    await page.locator('#findCity').fill('Berlin')
    await page.locator('.stage:visible img').evaluate(img=>img.decode())
    await choose('.stage:visible')
    if(await page.locator('#menuDestination').textContent()!=='Berlin')throw Error('Destination')
    await shot('selected'+size[0])
  }
  await page.reload()
  await page.locator('#menu').waitFor()
  if(await page.locator('#menuDestination').textContent()!=='Berlin')throw Error('Storage')
  if(!mobile){
    await page.waitForFunction(()=>document.body.classList.contains('cinema'),null,{timeout:16000})
    await shot('cinema')
  }
  await page.locator('#start').click()
  await page.locator('#hud').waitFor()
  console.log(await page.locator('#navigation').textContent())
  if(await page.locator('#destination').textContent()!=='Berlin')throw Error('Missing from game')
  await page.keyboard.press('ArrowRight')
  await shot('start')
  await page.keyboard.press('ArrowLeft')
  if(mobile){
    await page.setViewportSize({width:390,height:844})
    await page.waitForFunction(()=>document.querySelector('#world').height>document.querySelector('#world').width)
    await shot('portrait')
  }
  if(errors.length)process.exitCode=1
}finally{await browser.close()}
