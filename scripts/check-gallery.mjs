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
  // Native players can bypass Playwright's HTTP interception. Observe actual
  // playback, including the fallback used on Windows WebKit without Web Audio.
  await page.addInitScript(()=>{
    window.heardVoice=''
    if(window.AudioContext||window.webkitAudioContext){
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        start.apply(this,args)
        if(this.buffer?.numberOfChannels===1&&this.buffer.duration>2&&this.buffer.duration<4)
          window.heardVoice='Web Audio '+this.buffer.duration
      }
    }else{
      const play=HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play=function(...args){
        this.addEventListener('playing',()=>{
          if(this.src.includes('/voice/'))window.heardVoice=this.src
        },{once:true})
        return play.apply(this,args)
      }
    }
  })
  page.on('pageerror',e=>{errors.push(e.message);console.log(String(e))})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(-1100))}})
  const shot=name=>page.screenshot({animations:'disabled',path:'qa/map-'+(mobile?'mobile-':'')+name+'.png'})
  page.setDefaultTimeout(16000)
  await page.route('**/@vite/client*',r=>r.fulfill({contentType:'text/javascript',body:''}))
  await page.goto('http://127.0.0.1:5187/')
  await page.locator('#menu').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await shot('menu')
  const voice=page.locator('#voice')
  const toggleVoice=()=>mobile?voice.tap():voice.click()
  await toggleVoice()
  if(await voice.getAttribute('aria-pressed')!=='false'||await page.locator('#sound').getAttribute('aria-label')!=='Ton ausschalten')throw Error('Voice mute')
  await shot('muted')
  for(const size of (mobile?[[390,844],[320,568],[667,375]]:[[1280,720],[1366,600]])){
    await page.setViewportSize({width:size[0],height:size[1]})
    await page.locator('#chooseMap').click()
    if(await page.locator('.stage').count()!==44)throw Error('Missing stages')
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('.stageShot img')).filter(el=>{
      const r=el.getBoundingClientRect(),box=document.getElementById('stageList').getBoundingClientRect()
      return r.bottom>box.top&&r.top<box.bottom
    }).every(el=>el.complete&&el.naturalWidth===576&&el.naturalHeight===324&&el.src.includes("/cities/")&&el.src.endsWith(".webp")))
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
      await choose('#mapView [data-view="road"]')
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('.stageShot img')).every(el=>el.src.includes('/previews/')))
      await page.locator('.stage:visible img').first().evaluate(img=>img.decode())
      await shot('road'+size[0])
      await choose('#mapView [data-view="city"]')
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
  await page.locator('#chooseMap').click()
  await page.locator('#mapView [data-view="road"]').click()
  await page.reload()
  await page.locator('#menu').waitFor()
  if(await page.locator('#menuDestination').textContent()!=='Berlin')throw Error('Storage')
  if(await voice.getAttribute('aria-pressed')!=='false')throw Error('Voice persistence')
  await toggleVoice()
  if(await voice.getAttribute('aria-pressed')!=='true')throw Error('Voice enable')
  if(!mobile){
    await page.waitForFunction(()=>document.body.classList.contains('cinema'),null,{timeout:16000})
    await shot('cinema')
  }
  const tap=selector=>mobile?page.locator(selector).tap():page.locator(selector).click()
  await tap('#start')
  await page.locator('#stageList').waitFor()
  if(await page.locator('#hud').isVisible())throw Error('Started before selection')
  if(await page.locator('#mapView [data-view="road"]').getAttribute('aria-pressed')!=='true')throw Error('View persistence')
  await tap('#mapView [data-view="city"]')
  await page.locator('.stage[aria-pressed="true"] img').evaluate(img=>img.decode())
  await shot('start-gallery')
  await tap('.stage[aria-pressed="true"]')
  await page.locator('#hud').waitFor()
  console.log(await page.locator('#navigation').textContent())
  if(await page.locator('#destination').textContent()!=='Berlin')throw Error('Missing from game')
  // Resolve the touch layout once, so waiting for screenshots and locator
  // stability doesn't steer into the very car that just yielded to us.
  const touch=await page.locator('#touch [data-key]').evaluateAll(keys=>Object.fromEntries(keys.map(button=>{
    const rect=button.getBoundingClientRect()
    return [button.dataset.key,[rect.left+rect.width/2,rect.top+rect.height/2]]
  })))
  if(mobile)await page.touchscreen.tap(...touch[32])
  else await page.keyboard.press('q')
  await page.waitForFunction(()=>document.querySelector('#indicatorInfo').classList.contains('active'))
  // The headlight pulse can last a single rendered frame in software WebGL.
  // Subscribe before dispatch so the assertion also sees very short pulses.
  await page.evaluate(()=>{
    const lamp=document.getElementById('flashInfo')
    const watch=new MutationObserver(()=>{
      if(lamp.classList.contains('on')){
        document.body.dataset.testFlash='on'
        watch.disconnect()
      }
    })
    watch.observe(lamp,{attributes:true,attributeFilter:['class']})
  })
  if(mobile)await page.touchscreen.tap(...touch[16])
  else await page.keyboard.press('Space')
  await page.waitForFunction(()=>document.body.dataset.testFlash==='on')
  if(mobile)await page.touchscreen.tap(...touch[2])
  else await page.keyboard.press('ArrowRight')
  await page.waitForFunction(()=>!document.querySelector('#indicatorInfo').classList.contains('active'))
  if(mobile)await page.touchscreen.tap(...touch[1])
  else await page.keyboard.press('ArrowLeft')
  await shot('start')
  if(mobile){
    await page.setViewportSize({width:390,height:844})
    await page.waitForFunction(()=>document.querySelector('#world').height>document.querySelector('#world').width)
    await shot('portrait')
  }
  await page.waitForFunction(()=>window.heardVoice!=='',null,{timeout:5000})
  console.log('Voice playback:',await page.evaluate(()=>window.heardVoice))
  if(errors.length)process.exitCode=1
}finally{await browser.close()}
