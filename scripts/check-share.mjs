// Run from the game directory with node scripts/check-share.mjs [webkit].
// The score fixture and native share mock run only in this isolated browser.
import {chromium,webkit} from 'playwright'
import {createServer} from 'vite'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {ranks} from '../src/ranks.js'

const apple=process.argv.includes('webkit')
const engine=apple?'webkit':'chromium'
const issues=[]
const player='Mia aus Köln'
const longName='Wolfgang W. Wagner'
const challenge=(score,name='')=>'https://andreasboehlerstudio.github.io/hilti-passat-driver/#ziel='+score+
  (name?'&name='+encodeURIComponent(name):'')
const dev=await createServer({server:{host:'127.0.0.1',port:5186,hmr:false,watch:null},logLevel:'error'})
const sample=`
  window.sample=async(seconds,pts)=>{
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
function mockShare(support){
  // Capture the real score drawing calls to check disclosure in the raster,
  // independently of the link, alt text and caption. Keep no canvas alive.
  const fill=CanvasRenderingContext2D.prototype.fillText
  const seen=new WeakSet()
  window.cardLines=[]
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){
    const c=this.canvas
    if(c.width===1080&&[1920,1350].includes(c.height)&&document.getElementById('shareDialog')?.open){
      if(!seen.has(c))window.cardLines=[]
      seen.add(c)
      window.cardLines.push(String(text))
    }
    return fill.call(this,text,...args)
  }
  window.shares=[]
  window.copied=[]
  window.cancelShare=false
  const canShare=({files,text,url,title})=>{
    if(!files)return !!(text||url)
    if(support==='text'||(support==='image'&&(text||url||title)))return false
    return files.length===1&&files[0] instanceof File&&files[0].type==='image/png'
  }
  const share=async payload=>{
    window.shares.push(payload)
    if(!canShare(payload))throw new TypeError('Unsupported share payload')
    if(window.cancelShare)throw new DOMException('Abgebrochen','AbortError')
  }
  Object.defineProperties(navigator,{
    clipboard:{value:{writeText:async text=>{window.copied.push(text)}}},
    canShare:{value:support==='none'?undefined:canShare},
    share:{value:support==='none'?undefined:share},
  })
}
async function ready(page,height){
  await page.waitForFunction(h=>{
    const image=document.getElementById('shareImage')
    const save=document.getElementById('saveFile')
    return document.getElementById('shareDialog').open&&image.complete&&
      image.naturalWidth===1080&&image.naturalHeight===h&&save.getAttribute('href')
  },height)
  await page.locator('#shareImage').waitFor()
}
async function layout(page,selectors){
  const bad=await page.evaluate(selectors=>{
    const problems=[]
    const boxes=[]
    for(const id of selectors){
      const el=document.getElementById(id)
      const box=el.getBoundingClientRect()
      if(!box.width||!box.height||box.left< -1||box.right>innerWidth+1||
          box.top< -1||box.bottom>innerHeight+1)problems.push([id,'clipped',box.toJSON()])
      if(el.scrollWidth>el.clientWidth+1)problems.push([id,'overflow'])
      for(const [name,r] of boxes){
        if(box.left<r.right-1&&box.right>r.left+1&&box.top<r.bottom-1&&box.bottom>r.top+1)
          problems.push([id,name,'overlap'])
      }
      boxes.push([id,box])
    }
    return problems
  },selectors)
  if(bad.length)issues.push([page.viewportSize(),bad])
}
async function checkName(page,name){
  const alt=await page.locator('#shareImage').getAttribute('alt')
  const drawing=await page.evaluate(()=>window.cardLines.join(' ').toUpperCase())
  assert.ok(drawing.length>0)
  const expected=name||player
  assert.equal(alt.includes(expected),!!name,'Name in accessible preview')
  assert.equal(drawing.includes(expected.toUpperCase()),!!name,'Name painted on share image')
  if(name)assert.ok(await page.locator('#includeName').isChecked())
}
async function copyChallenge(page,score,name=''){
  const count=await page.evaluate(()=>window.copied.length)
  await page.locator('#copyChallenge').tap()
  await page.waitForFunction(n=>window.copied.length>n,count)
  assert.deepEqual(await page.evaluate(n=>window.copied.slice(n),count),[challenge(score,name)])
}
// Decode the rendered PNG with an independent reader. Re-encode the
// smaller exports as JPEG to exercise typical messaging compression.
async function checkQR(page,expected){
  if(!await page.evaluate(()=>typeof window.jsQR==='function'))
    await page.addScriptTag({path:'node_modules/jsqr/dist/jsQR.js'})
  const values=await page.locator('#shareImage').evaluate(async image=>{
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const links=[]
    for(const width of [1080,720,540]){
      const height=Math.round(width*image.naturalHeight/image.naturalWidth)
      canvas.width=width
      canvas.height=height
      ctx.drawImage(image,0,0,width,height)
      if(width!==1080){
        const compressed=new Image()
        compressed.src=canvas.toDataURL('image/jpeg',.72)
        await compressed.decode()
        ctx.drawImage(compressed,0,0)
      }
      const pixels=ctx.getImageData(0,0,width,height)
      links.push(window.jsQR(pixels.data,width,height,{inversionAttempts:'dontInvert'})?.data)
    }
    return links
  })
  assert.deepEqual(values,[expected,expected,expected])
}

async function compareDownload(page,label,height,nickname){
  const count=await page.evaluate(()=>window.shares.length)
  await page.locator('#shareFile').tap()
  await page.waitForFunction(n=>window.shares.length===n+1,count)
  const payload=await page.evaluate(()=>{
    const {text,url,files}=window.shares.at(-1)
    return {text,url,count:files.length}
  })
  assert.equal(payload.count,1)
  assert.equal(payload.url,challenge(8173406,nickname))
  assert.match(payload.text,/\b8\.173\.406\b/)
  assert.equal(payload.text.includes(player),!!nickname,'Name in the invitation')
  const {name,type,url}=await page.evaluate(async()=>{
    const file=window.shares.at(-1).files[0]
    if(!(file instanceof File))throw Error('Missing shared File')
    const url=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(reader.error)
      reader.readAsDataURL(file)
    })
    return {name:file.name,type:file.type,url}
  })
  assert.equal(type,'image/png')
  assert.match(name,/\.png$/i)
  const png=Buffer.from(url.split(',')[1],'base64')
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16),1080)
  assert.equal(png.readUInt32BE(20),height)
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#saveFile').tap()])
  assert.match(download.suggestedFilename(),/\.png$/i)
  const parts=[]
  for await(const part of await download.createReadStream())parts.push(part)
  assert.ok(png.equals(Buffer.concat(parts)),'The downloaded PNG must match the shared file')
  await checkQR(page,payload.url)
  await download.saveAs('qa/card-'+engine+'-'+label+'.png')
  console.log(engine,label,'1080×'+height,png.length,'bytes')
}

let browser
try{
  await mkdir('qa',{recursive:true})
  await dev.listen()
  const origin=new URL(dev.resolvedUrls.local[0]).origin
  browser=await (apple?webkit:chromium).launch({
    executablePath:(apple?process.env.WEBKIT_PATH:process.env.CHROMIUM_PATH)||undefined,
    args:apple?[]:['--enable-unsafe-swiftshader']
  })
  for(const support of ['files','image','text','none']){
    const native=support==='files'
    const canSend=native||support==='image'
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,
      reducedMotion:'reduce',acceptDownloads:true,serviceWorkers:'block'})
    page.setDefaultTimeout(18000)
    page.on('pageerror',err=>issues.push(err.message))
    await page.addInitScript(mockShare,support)
    await page.route('**/*',async route=>{
      const req=route.request()
      const url=new URL(req.url())
      if(url.origin!==origin||req.method()!=='GET'||url.pathname.endsWith('/scores')){
        issues.push('Blocked '+req.method()+' '+url.href)
        return route.abort()
      }
      if(!url.pathname.endsWith('/src/main.js'))return route.continue()
      const response=await route.fetch()
      await route.fulfill({response,body:await response.text()+sample,contentType:'application/javascript'})
    })
    const tap=id=>page.locator('#'+id).tap()
    const nickname=native?player:support==='image'?longName:support==='text'?'Leni Lichthupe':''
    // Open the sender's named link in a fresh recipient context without
    // contacting GitHub or importing the challenger as the local driver.
    const incoming=support==='none'
    await page.goto(incoming?origin+'/'+new URL(challenge(8173406,player)).hash:origin)
    await page.locator('#menu').waitFor()
    if(incoming){
      const prompt=page.locator('#challengePrompt')
      await prompt.waitFor()
      assert.ok((await prompt.textContent()).includes(player))
      assert.match(await prompt.textContent(),/8\.173\.406/)
      assert.equal(await page.locator('#nickname').inputValue(),'')
      await page.screenshot({path:'qa/share-'+engine+'-incoming.png',animations:'disabled'})
      await tap('start')
      await page.locator('#findCity').fill('Hamburg')
      await page.locator('.stage:visible').tap()
      await page.locator('#hud').waitFor()
      assert.equal(await page.locator('#personalBest').textContent(),'Ziel 8.173.406')
    }
    const [seconds,score,level]=native?[387,8173406,7]:support==='text'?[238,4692518,6]:[14,20703,1]
    await page.evaluate(([time,points])=>window.sample(time,points),[seconds,score])
    await page.locator('#stats').waitFor()
    if(nickname)await page.locator('#nickname').fill(nickname)
    else assert.equal(await page.locator('#nickname').inputValue(),'')
    await page.evaluate(()=>document.fonts.ready)
    const verifyResult=async()=>{
      await page.locator('#shareDialog').waitFor({state:'hidden'})
      await page.locator('#stats').waitFor()
      assert.equal(await page.locator('#nickname').inputValue(),nickname)
      assert.equal(await page.locator('#rankName').textContent(),ranks[level].title)
      assert.equal(await page.locator('#result').textContent(),score.toLocaleString('de-DE'))
      assert.equal(await page.locator('#driveDuration').textContent(),Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'))
    }
    await verifyResult()
    const sizes=native?[[390,844],[320,568],[568,320],[844,390],[1366,800]]:
      nickname===longName?[[390,844],[320,568],[568,320]]:[[390,844]]
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      await layout(page,['shareRun','result','driveDuration','rankName','confirm','home'])
    }
    await page.setViewportSize({width:390,height:844})
    await tap('shareRun')
    await ready(page,1920)
    assert.equal(await page.locator('#shareFile').isVisible(),canSend)
    const buttons=['closeShare','formatStory','formatPost','saveFile','shareImage','copyChallenge']
    if(canSend)buttons.push('shareFile')
    buttons.push('includeName','shareName')
    await checkName(page,nickname)
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      await page.screenshot({path:'qa/share-'+engine+'-'+(native?'':support+'-')+width+'.png',animations:'disabled'})
      await layout(page,buttons)
      await tap('formatPost')
      await ready(page,1350)
      await checkName(page,nickname)
      await layout(page,buttons)
      await tap('formatStory')
      await ready(page,1920)
    }
    await page.setViewportSize({width:390,height:844})
    await copyChallenge(page,score,nickname)
    assert.equal(await page.evaluate(()=>window.shares.length),0)
    if(native){
      await page.evaluate(()=>{window.cancelShare=true})
      await tap('shareFile')
      await page.waitForFunction(()=>window.shares.length>0&&!document.getElementById('shareFile').disabled)
      await ready(page,1920)
      // A cancellation must never trigger a second, file-only share sheet.
      assert.equal(await page.evaluate(()=>window.shares.length),1)
      await page.evaluate(()=>{window.cancelShare=false})
      await compareDownload(page,'story',1920,nickname)
      await tap('formatPost')
      await ready(page,1350)
      await compareDownload(page,'post',1350,nickname)
      assert.equal(await page.evaluate(()=>window.shares.length),3)

      // Opt out on the same drive, including the QR pixels on the exported PNG.
      await tap('includeName')
      await ready(page,1350)
      assert.equal(await page.locator('#includeName').isChecked(),false)
      await checkName(page,'')
      await copyChallenge(page,8173406)
      await compareDownload(page,'anonymous',1350,'')
      await tap('includeName')
      await ready(page,1350)
      await checkName(page,nickname)
    }else if(support==='image'){
      await checkQR(page,challenge(score,nickname))
      await tap('shareFile')
      await page.waitForFunction(()=>window.shares.length>0)
      assert.ok(await page.evaluate(()=>{
        const [payload]=window.shares
        return window.shares.length===1&&!payload.text&&!payload.url&&!payload.title&&
          payload.files?.length===1&&payload.files[0] instanceof File&&payload.files[0].type==='image/png'
      }),'A file-only target must receive just one PNG')
    }else{
      if(incoming){
        await checkQR(page,challenge(score))
        // The recipient may add a display name just for this reply.
        const edit=page.locator('#shareName')
        await edit.fill('Böhler')
        await edit.fill('Böhler 42')
        await ready(page,1920)
        await checkName(page,'Böhler 42')
        await copyChallenge(page,score,'Böhler 42')
        await checkQR(page,challenge(score,'Böhler 42'))
        await edit.fill('private@email.test')
        await ready(page,1920)
        await copyChallenge(page,score)
        await checkQR(page,challenge(score))
      }
      const [download]=await Promise.all([page.waitForEvent('download'),tap('saveFile')])
      assert.match(download.suggestedFilename(),/\.png$/i)
      assert.equal(await download.failure(),null)
      assert.equal(await page.evaluate(()=>window.shares.length),0)
    }
    await tap('closeShare')
    await verifyResult()
    if(native){
      await tap('shareRun')
      await page.locator('#shareDialog').waitFor()
      await page.keyboard.press('Escape')
      await verifyResult()

      // The next drive must share its own values without replacing a better record.
      await page.evaluate(()=>window.sample(14,20703))
      await page.locator('#stats').waitFor()
      assert.equal(await page.locator('#nickname').inputValue(),nickname)
      await tap('shareRun')
      await ready(page,1920)
      await checkName(page,nickname)
      await copyChallenge(page,20703,nickname)
      const alt=()=>page.locator('#shareImage').getAttribute('alt')
      assert.match(await alt(),/20\.703 Punkte · Praktikant · Fahrzeit 0:14/)
      await tap('closeShare')
      await page.reload()
      await page.locator('#menu').waitFor()
      await tap('record')
      await ready(page,1920)
      await checkName(page,nickname)
      await copyChallenge(page,8173406,nickname)
      assert.match(await alt(),/8\.173\.406 Punkte · HILTI-Legende · Fahrzeit 6:27/)
      await tap('closeShare')
      await page.locator('#menu').waitFor()

      // A shared target is a challenge, not the recipient's personal best.
      await page.goto(origin+'/#ziel=20703')
      await page.locator('#challengePrompt').waitFor()
      assert.equal(await page.locator('#challengePrompt').textContent(),'Knacke 20.703 Punkte')
      await tap('start')
      await page.locator('#findCity').fill('Hamburg')
      await page.locator('.stage:visible').tap()
      await page.locator('#hud').waitFor()
      assert.equal(await page.locator('#personalBest').textContent(),'Ziel 20.703')
      await page.evaluate(()=>window.sample(14,20703))
      await page.locator('#stats').waitFor()
      assert.equal(await page.locator('#heading').textContent(),'Nicht ganz!')
      await tap('confirm')
      await page.locator('#hud').waitFor()
      await page.evaluate(()=>window.sample(14,20704))
      await page.locator('#stats').waitFor()
      assert.equal(await page.locator('#heading').textContent(),'Geknackt!')
      await tap('home')
      await page.locator('#menu').waitFor()
      assert.equal(new URL(page.url()).hash,'')
      assert.equal(await page.evaluate(()=>localStorage.getItem('hpd.best')),'8173406')
    }
    await page.close()
    console.log(engine,support,sizes.length,'viewports OK')
  }
  assert.deepEqual(issues,[])
} finally {
  await browser?.close()
  await dev.close()
}
