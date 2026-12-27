import {chromium,webkit} from "playwright"
const mobile=process.argv.includes('mobile')
const useWebkit=process.argv.includes('webkit')
const browser=await (useWebkit?webkit:chromium).launch({
  executablePath:(useWebkit?process.env.WEBKIT_PATH:process.env.CHROMIUM_PATH)||undefined,
  args:useWebkit?[]:['--enable-unsafe-swiftshader']
})
let dev
try{
  let origin='http://127.0.0.1:5187/'
  if(process.argv.includes('--serve')){
    const {createServer}=await import('vite')
    dev=await createServer({server:{host:'127.0.0.1',port:5195,hmr:false},logLevel:'error'})
    await dev.listen()
    origin=dev.resolvedUrls.local[0]
  }
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},hasTouch:mobile,deviceScaleFactor:1})
  const errors=[]
  // Native players can bypass Playwright's HTTP interception. Observe actual
  // playback, including the fallback used on Windows WebKit without Web Audio.
  await page.addInitScript(()=>{
    window.heardVoice=''
    window.voiceEvents=[]
    const heard=value=>{
      window.heardVoice=value
      window.voiceEvents.push({screen:document.body.dataset.screen,value})
    }
    if(window.AudioContext||window.webkitAudioContext){
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        start.apply(this,args)
        if(this.buffer?.numberOfChannels===1&&this.buffer.duration>.8&&this.buffer.duration<6)
          heard('Web Audio '+this.buffer.duration)
      }
    }else{
      const play=HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play=function(...args){
        this.addEventListener('playing',()=>{
          if(this.src.includes('/voice/'))heard(this.src)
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
  await page.goto(origin)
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
  if(await page.evaluate(()=>window.heardVoice))throw Error('Driver spoke while driving')
  await page.locator('#result').waitFor({timeout:75000})
  const line=await page.locator('#driverRemark').textContent()
  if(!line||line.length<10)throw Error('Missing result caption')
  await page.waitForFunction(()=>window.heardVoice!=='',null,{timeout:10000})
  await shot('result')
  const replay=page.locator('#hearAgain')
  await page.evaluate(()=>{window.heardVoice=''})
  if(mobile)await replay.tap()
  else await replay.click()
  await page.waitForFunction(()=>window.heardVoice!=='',null,{timeout:8000})
  if(await page.locator('#driverRemark').textContent()!==line)throw Error('Replay changed caption')
  if(mobile){
    for(const [width,height,name] of [[320,568,'result-small'],[568,320,'result-narrow'],[667,375,'result-wide']]){
      await page.setViewportSize({width,height})
      await shot(name)
      const clipping=await page.locator('#overlay .panel').evaluate(panel=>{
        const area=panel.getBoundingClientRect()
        return ['driverRemark','hearAgain','confirm','home','numbers','scoreForm'].filter(id=>{
          const rect=document.getElementById(id).getBoundingClientRect()
          return !rect.height||rect.top<area.top-1||rect.bottom>area.bottom+1||
            rect.left<area.left-1||rect.right>area.right+1
        })
      })
      if(clipping.length)throw Error('Result clipped at '+width+'×'+height+': '+clipping.join(', '))
    }
  }
  const voices=await page.evaluate(()=>window.voiceEvents)
  console.log('Voice playback:',voices)
  if(voices.length!==2||voices.some(v=>v.screen!=='end'||v.value!==voices[0].value))throw Error('Expected exactly one score line and one matching replay')

  // Test a real restart without refreshing or reopening the map. Count from
  // the user input, independently of browser automation and locator latency.
  const finalScore=await page.locator('#result').textContent()
  await page.evaluate(()=>{
    document.querySelector('#confirm').addEventListener('click',()=>{
      const start=performance.now()
      requestAnimationFrame(()=>{window.retryTime=performance.now()-start})
    },{capture:true,once:true})
  })
  await tap('#confirm')
  await page.locator('#hud').waitFor()
  await page.waitForFunction(()=>window.retryTime!==undefined)
  console.log('Retry until next frame (ms)',Math.round(await page.evaluate(()=>window.retryTime)))
  if(await page.locator('#personalBest').textContent()!==finalScore)throw Error('Missing personal best')
  if(await page.locator('#driveTime').textContent()!=='0:00')throw Error('Clock not reset')
  if(errors.length)process.exitCode=1
}finally{await browser.close();await dev?.close()}
