// Browser checks with only local assets and an isolated, fake subscriber.
import {chromium,webkit} from 'playwright'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {confirmation} from '../worker/mail.js'
import worker from '../worker/newsletter.js'

const base='https://hpd-newsletter.wardrobedraft-service.workers.dev'
const game='https://andreasboehlerstudio.github.io/hilti-passat-driver/'
const token='12345678-4321-4321-9191-000000000001'
const mail=confirmation(base+'/confirm#'+token)
const landing=await worker.fetch(new Request(base+'/confirm'),{})
const html=await landing.text()
const headers=Object.fromEntries(landing.headers)
for(const engine of [chromium,webkit]){
  const browser=await engine.launch({executablePath:engine===chromium?process.env.CHROMIUM_PATH:process.env.WEBKIT_PATH})
  try{
    for(const width of [320,390,860]){
      const name=engine.name()+'-'+width
      const page=await browser.newPage({viewport:{width,height:width===320?568:844},hasTouch:true})
      page.setDefaultTimeout(5000)
      let images=true
      let posted=0
      const errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      await page.route('**/*',async route=>{
        const req=route.request()
        const url=req.url()
        if(url.startsWith(game)&&images){
          const file=url.slice(game.length)
          if(['newsletter-passat.jpg','studio-mail.png','previews/04.webp','cities/15.webp'].includes(file))
            return route.fulfill({body:await readFile('public/'+file),contentType:'image/'+file.split('.').pop().replace('jpg','jpeg')})
        }
        if(url===base+'/confirm'&&req.method()==='GET')return route.fulfill({body:html,headers})
        if(url===base+'/confirm'&&req.method()==='POST'){
          assert.equal(req.postData(),'token='+token)
          posted++
          return route.fulfill({body:'OK',contentType:'text/plain'})
        }
        return route.abort()
      })
      const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Überbreite '+name)
      const checkEmail=async()=>{
        await page.setContent(mail.htmlContent)
        await fits()
        const button=page.getByRole('link',{name:/Zur Bestätigung/})
        assert.equal(await button.getAttribute('href'),base+'/confirm#'+token)
        const box=await button.boundingBox()
        assert.ok(box.height>=44&&box.y+box.height<=page.viewportSize().height,JSON.stringify(box))
        if(images)assert.ok(await page.evaluate(()=>Array.from(document.images).every(i=>i.naturalWidth>0)))
        return button
      }
      const button=await checkEmail()
      await page.screenshot({path:'qa/mail-'+name+'.png',fullPage:true})
      await button.tap()
      await page.locator('form button').waitFor()
      await fits()
      assert.equal(page.url(),base+'/confirm')
      assert.equal(posted,0)
      await page.screenshot({path:'qa/confirm-'+name+'.png',fullPage:true})
      await page.locator('form button').tap()
      await page.getByText('OK',{exact:true}).waitFor()
      assert.equal(posted,1)
      await page.goto(base+'/confirm')
      assert.ok(await page.locator('#missing').isVisible())
      assert.ok(!await page.locator('form').isVisible())
      await fits()
      images=false
      await page.goto('about:blank')
      await checkEmail()
      if(width===320)await page.screenshot({path:'qa/mail-no-images-'+name+'.png',fullPage:true})
      assert.deepEqual(errors,[])
      await page.close()
      console.log(name,'OK')
    }
  }finally{await browser.close()}
}