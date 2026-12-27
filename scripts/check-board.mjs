// The menu is served by an isolated Vite instance. All scores are invented.
// No request may leave the test origin and no game data is submitted.
import {chromium,webkit} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {ranks} from '../src/ranks.js'

const apple=process.argv.includes('webkit')
const engine=apple?'webkit':'chromium'
const hz=60
const grades=ranks.slice(1)
assert.equal(grades.length,7)
const scores=[
  ['Karo Kurve',8173406,387,42618,465],
  ['Bauleiter Ben',4692518,238,25172,459],
  ['Mia aus Köln',2937061,164,16985,465],
  ['Schrauber Sepp',1824789,114,12213,451],
  ['Leni Lichthupe',1086954,82,8722,462],
  ['Tobi TDI',608713,53,4995,428],
  ['Eiliger Emil',164380,27,2170,384],
].map(([name,score,seconds,distance,speed])=>({name,score:String(score),distance,speed,ticks:seconds*hz+17}))
for(const [i,name] of [
  'Paula Pendel','Berta B9','Jo aus Ulm','Max Musterdübel','Rike Rasant','Uwe Überholer',
  'Jule Justiert','Mats Motor','Tim Turbo','Werner Werkzeug','Marla Meter','Egon Eilig',
  'Theo Termin','Sven Schnell','Franzi Fahrt','Willi Welle','Der Bohrer','Uli Uhr',
  'Hannes Hektik','Mira Mitte','Basti Bus','Caro City','Olli Oldtimer',
].entries()){
  const seconds=27-i
  scores.push({name,score:String(158496-i*7031),distance:seconds*71,speed:204+6*seconds,
    ticks:i===22?null:seconds*hz+i})
}
assert.equal(scores.length,30)

// Verify both sides of each 60 Hz boundary independently of rankAt().
// 20 significant digits catch rounding through Number, 18 wide glyphs
// cover the nickname limit. Old records must never infer a grade.
const cases=[24*3600*hz,3600*hz,3600*hz-1,
  ...[...grades].reverse().flatMap(({seconds})=>[1,0,-1].map(delta=>seconds*hz+delta)),
  1,0,-1,1.5,undefined,null]
const limits=cases.map((ticks,i)=>({
  ...scores[i],name:i===0?'W'.repeat(18):i===4?'<b>Test</b>':scores[i].name,
  score:i===0?'90071992547409931234':scores[i].score,ticks,
}))
assert.equal(limits.length,30)
function time(seconds){
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}
function expected({name,score,ticks},index){
  const valid=Number.isSafeInteger(ticks)&&ticks>0
  const seconds=valid?Math.floor(ticks/hz):null
  const level=valid?grades.filter(g=>seconds>=g.seconds).length:null
  return {
    place:String(index+1).padStart(2,'0'),driver:name,
    grade:valid?ranks[level].title:'Frühere Fahrt',
    level:valid?String(level):'unknown',
    time:valid?time(seconds):'–',points:BigInt(score).toLocaleString('de-DE')
  }
}
async function checkRows(rows,data){
  const entries=rows.locator('.entry')
  await entries.last().waitFor({state:'attached'})
  const values=await entries.evaluateAll(nodes=>nodes.map(node=>{
    const text=cls=>node.querySelector('.'+cls)?.textContent
    return {place:text('place'),driver:text('driver'),grade:text('grade'),
      level:node.querySelector('.badge')?.dataset.level,time:text('driving-time'),points:text('points')}
  }))
  assert.deepEqual(values,data.map(expected))
  assert.equal(await entries.locator('.driver > *').count(),0)
}

async function layout(page,width,height,phase){
  const bad=await page.evaluate(()=>{
    const get=selector=>document.querySelector(selector)
    const panel=get('#overlay .panel'),rows=get('#rows')
    const issues=[]
    const inside=(inner,outer)=>inner.width>0&&inner.height>0&&inner.left>=outer.left-1&&
      inner.right<=outer.right+1&&inner.top>=outer.top-1&&inner.bottom<=outer.bottom+1
    const view={left:0,top:0,right:innerWidth,bottom:innerHeight}
    for(const id of ['#reload','#dismiss','#confirm','#rows','#boardNote','#heading']){
      const el=get(id)
      if(!el.getClientRects().length&&['#confirm','#boardNote'].includes(id))continue
      if(!inside(el.getBoundingClientRect(),view))issues.push(id)
    }
    for(const el of [panel,rows]){
      if(el.scrollWidth>el.clientWidth+1)issues.push((el.id||'.panel')+' horizontal overflow')
    }
    if(panel.scrollHeight>panel.clientHeight+1)issues.push('panel scrolls instead of rows')
    const items=rows.querySelectorAll('.entry, .grade-guide li')
    for(const [i,row] of items.entries()){
      const box=row.getBoundingClientRect()
      const fields=[]
      for(const field of row.children){
        const rect=field.getBoundingClientRect()
        if(!inside(rect,box))issues.push([i,field.tagName,'outside row'])
        if(fields.some(r=>r.right>rect.left+1&&r.left<rect.right-1&&r.bottom>rect.top+1&&r.top<rect.bottom-1))
          issues.push([i,field.tagName,'overlap'])
        fields.push(rect)
      }
    }
    const last=items[items.length-1]
    if(last){
      if(items.length===30&&rows.scrollHeight<=rows.clientHeight)issues.push('list does not scroll')
      rows.scrollTop=rows.scrollHeight
      if(!inside(last.getBoundingClientRect(),rows.getBoundingClientRect()))issues.push('last item unreachable')
      rows.scrollTop=0
    }
    return issues.slice(0,8)
  })
  assert.deepEqual(bad,[],engine+' '+width+'×'+height+' '+phase+': '+JSON.stringify(bad))
}

const dev=await createServer({server:{host:'127.0.0.1',port:5198,hmr:false,watch:null},logLevel:'error'})
const issues=[]
let browser
try{
  await mkdir('qa',{recursive:true})
  await dev.listen()
  const origin=new URL(dev.resolvedUrls.local[0]).origin
  browser=await (apple?webkit:chromium).launch({
    executablePath:(apple?process.env.WEBKIT_PATH:process.env.CHROMIUM_PATH)||undefined,
    args:apple?[]:['--enable-unsafe-swiftshader']
  })
  for(const mobile of [true,false]){
    const sizes=mobile?[[390,844],[320,568],[568,320],[844,390]]:[[1366,800],[1280,720]]
    const page=await browser.newPage({viewport:{width:sizes[0][0],height:sizes[0][1]},
      hasTouch:mobile,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'})
    page.setDefaultTimeout(18000)
    page.on('pageerror',error=>issues.push(error.message))
    const press=selector=>mobile?page.locator(selector).tap():page.locator(selector).click()
    const rows=page.locator('#rows')
    const reload=page.locator('#reload')
    const note=page.locator('#boardNote')

    let answer=scores,requests=0,release
    const pending=new Promise(resolve=>{release=resolve})
    await page.route('**/*',route=>{
      const req=route.request()
      if(req.method()==='GET'&&new URL(req.url()).origin===origin)return route.continue()
      issues.push('Blocked '+req.method()+' '+req.url())
      return route.abort()
    })
    await page.route('**/scores',async route=>{
      if(route.request().method()!=='GET'){
        issues.push('Unexpected leaderboard write')
        return route.abort()
      }
      if(++requests===1)await pending
      await route.fulfill({status:answer?200:503,
        headers:{'access-control-allow-origin':'*','cache-control':'no-store'},
        json:answer??{error:'Test offline'}})
    })
    async function refresh(data){
      answer=data
      const previous=requests
      await Promise.all([page.waitForResponse(r=>r.url().endsWith('/scores')),press('#reload')])
      await page.locator('#reload:enabled').waitFor()
      assert.equal(requests,previous+1)
      assert.equal(await rows.getAttribute('aria-busy'),null)
    }
    await page.goto(origin)
    await page.locator('#menu').waitFor()
    await press('#ranking')
    await page.locator('#reload:disabled').waitFor()
    assert.equal(await rows.getAttribute('aria-busy'),'true')
    assert.match(await note.textContent(),/Lade Rangliste/)
    release()
    await page.locator('#reload:enabled').waitFor()
    assert.equal(requests,1)
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      await checkRows(rows,scores)
      await page.evaluate(()=>document.fonts.ready)
      assert.equal(await page.locator('#board').getAttribute('hidden'),null)
      const filename='qa/board-test-'+(apple?'webkit-':'')+width+'.png'
      await page.screenshot({path:filename,animations:'disabled'})
      await layout(page,width,height,'top 30')
      await refresh(limits)
      await checkRows(rows,limits)
      await layout(page,width,height,'boundaries')

      await refresh(scores.slice(0,1))
      await checkRows(rows,scores.slice(0,1))
      await layout(page,width,height,'first entry')
      await refresh(null)
      assert.match(await note.textContent(),/nicht erreichbar/i)
      assert.equal(await rows.locator('.entry,#emptyBoard').count(),0)
      assert.ok(await note.isVisible())
      assert.ok(await reload.isEnabled())
      await refresh([])
      const empty=page.locator('#emptyBoard')
      await empty.waitFor()
      assert.equal(await rows.locator('.entry').count(),0)
      assert.deepEqual(await empty.locator('.badge').evaluateAll(nodes=>nodes.map(b=>b.dataset.level)),
        grades.map(g=>String(g.level)))
      for(const grade of grades){
        const li=empty.locator('li').nth(grade.level-1)
        assert.ok((await li.textContent()).includes(grade.title))
        assert.equal(await li.locator('strong').textContent(),time(grade.seconds))
      }
      await layout(page,width,height,'empty')
      await refresh(scores)
      await checkRows(rows,scores)
      assert.equal(await empty.count(),0)
      await press(await page.locator('#confirm').isVisible()?'#confirm':'#dismiss')
      await page.locator('#menu').waitFor()
      await press('#ranking')
      await checkRows(rows,scores)
      console.log(engine,width+'×'+height,'OK',filename)
    }
    await press('#dismiss')
    await page.locator('#menu').waitFor()
    await page.close()
  }
  assert.deepEqual(issues,[])
}finally{
  await browser?.close()
  await dev.close()
}
