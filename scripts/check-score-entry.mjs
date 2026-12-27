// Run from the project root. Drive the real simulation in a local browser
// and validate the run with the actual Worker and an in-memory database.
import {chromium,webkit} from 'playwright'
import {createServer} from 'vite'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import worker from '../worker/index.js'

function isolatedBoard(){
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync('worker/schema.sql','utf8'))
  const DB={
    prepare(sql){
      const stmt=db.prepare(sql)
      let args=[]
      return {
        bind(...values){args=values;return this},
        first:()=>stmt.get(...args),
        all:()=>({results:stmt.all(...args)}),
        run:()=>({meta:stmt.run(...args)}),
        execute(){return /^\s*SELECT/i.test(sql)?this.all():this.run()},
      }
    },
    batch:items=>items.map(item=>item.execute()),
  }
  return {db,DB}
}
const drive=`
  window.finishTestRun=async()=>{
    await prepare()
    cancelAnimationFrame(pendingFrame)
    sound=false
    seed=123
    inputs=[]
    run=createRun(seed)
    voice.start(run)
    while(!run.crashed)step(run,0)
    finish()
  }
`
const dev=await createServer({server:{host:'127.0.0.1',port:5187,strictPort:true,hmr:false,watch:null},logLevel:'error'})
try{
  await dev.listen()
  const origin=new URL(dev.resolvedUrls.local[0]).origin
  for(const engine of [chromium,webkit]){
    const browser=await engine.launch({executablePath:engine===chromium?process.env.CHROMIUM_PATH:process.env.WEBKIT_PATH,
      args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
    const {db,DB}=isolatedBoard()
    try{
      const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
      const errors=[]
      let sends=0
      page.setDefaultTimeout(14000)
      page.on('pageerror',err=>errors.push(err.message))
      await page.route('**/*',async route=>{
        const req=route.request()
        const url=new URL(req.url())
        if(url.href==='http://127.0.0.1:8787/scores'){
          if(req.method()==='POST')sends++
          const response=await worker.fetch(new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()}),{DB})
          return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()})
        }
        if(url.origin!==origin||req.method()!=='GET')return route.abort()
        if(!url.pathname.endsWith('/src/main.js'))return route.continue()
        const res=await route.fetch()
        return route.fulfill({response:res,body:await res.text()+drive,contentType:'application/javascript'})
      })
      const el=id=>page.locator('#'+id)
      const snap=label=>page.screenshot({path:'qa/name-'+engine.name()+'-'+label+'.png',animations:'disabled'})
      const tap=id=>el(id).tap()
      const name='Mia aus Köln'
      const finish=async()=>{
        await page.evaluate(()=>window.finishTestRun())
        await el('stats').waitFor()
        assert.equal(await el('result').innerText(),'3.962')
        assert.ok(await el('radarSlip').isHidden())
        assert.ok(await el('email').isVisible())
      }
      await page.goto(origin)
      await tap('ranking')
      await el('emptyBoard').waitFor()
      await snap('empty')
      await el('nickname').fill('x@bad')
      await tap('send')
      assert.equal(await el('nickname').getAttribute('aria-invalid'),'true')
      await el('nickname').fill(name)
      await tap('send')
      await el('maps').waitFor()
      assert.equal(sends,0)
      await finish()
      assert.equal(await el('nickname').inputValue(),name)
      await snap('result')
      await tap('home')
      await tap('ranking')
      assert.equal(await el('nickname').inputValue(),name)
      assert.match(await el('entryScore').innerText(),/3.962/)
      await page.reload()
      await tap('ranking')
      await el('emptyBoard').waitFor()
      assert.match(await el('entryScore').innerText(),/3.962/)
      assert.equal(await el('nickname').inputValue(),name)
      await snap('pending')
      assert.equal(sends,0)
      await el('nickname').press('Enter')
      await page.locator('.own-score').waitFor()
      assert.equal(sends,1)
      assert.equal(await page.locator('.own-score .driver').innerText(),name)
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('hpd.pendingRun')),null)
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('hpd.pendingName')),null)
      await snap('submitted')
      await tap('dismiss')
      await finish()
      await tap('send')
      await page.waitForFunction(()=>document.querySelector('#sendHint').textContent.includes('gleich gute'))
      assert.ok(await el('nickname').isEnabled())
      await el('nickname').fill('Timo 77')
      await tap('send')
      await el('openBoard').waitFor()
      await snap('saved')
      await tap('openBoard')
      await page.locator('.own-score .driver',{hasText:'Timo 77'}).waitFor()
      assert.equal(sends,3)
      assert.equal(db.prepare('SELECT count(*) AS n FROM scores').get().n,2)
      await tap('dismiss')
      await finish()
      await el('nickname').fill('')
      assert.equal(await page.locator('#send span').innerText(),'Als Gast')
      assert.equal(await el('email').inputValue(),'')
      await tap('send')
      await el('openBoard').waitFor()
      const guest=await page.evaluate(()=>localStorage.getItem('hpd.guest'))
      assert.match(guest,/^Gast-[0-9A-F]{8}$/)
      assert.equal(db.prepare('SELECT score FROM scores WHERE name=?').get(guest).score,'3962')
      assert.equal(sends,4)
      assert.deepEqual(errors,[])
      console.log(engine.name(),'Delayed camera, named runs, reload, duplicate and guest entry OK')
    }finally{db.close();await browser.close()}
  }
}finally{await dev.close()}
