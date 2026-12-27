import { chromium } from 'playwright'
import {catalog} from '../src/vehicle-catalog.js'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader']})
try{
  const base=process.argv[2]||'http://127.0.0.1:5187/'
  const errors=[]
  for(const [name,width,height] of [['desktop',1366,800],['handy',390,844],['quer',740,360]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:name!=='desktop'})
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto(base+'modell.html')
    await page.waitForSelector('p[hidden]',{state:'attached',timeout:17000})
    const snap=()=>page.screenshot({path:'qa/studio-'+name+'.png'})
    await snap()
    for(const angle of ['front','side','rear','floor','hero']){
      const button=page.locator('[data-view="'+angle+'"]')
      const box=await button.boundingBox()
      assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1)
      if(name==='desktop')await button.click()
      else await button.tap()
      await page.waitForTimeout(620)
      assert.equal(await button.getAttribute("aria-pressed"),'true')
      if(name==='desktop'&&angle==='floor')await page.screenshot({path:'qa/studio-bottom.png'})
    }
    await page.mouse.move(width/2,height/2)
    await page.mouse.down()
    await page.mouse.move(width*.65,height*.43,{steps:4})
    await page.mouse.up()
    await page.mouse.wheel(0,-100)
    assert.equal(await page.locator('[aria-pressed=true]').count(),0)
    const picker=page.getByRole('combobox')
    const rect=await picker.boundingBox()
    assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height)
    assert.equal(await picker.locator('option').count(),Object.keys(catalog).length+1)
    for(const vehicle of Object.keys(catalog)){

      await picker.selectOption(vehicle)
      assert.equal(new URL(page.url()).searchParams.get('fahrzeug'),vehicle)
      assert.equal(await picker.inputValue(),vehicle)
    }
    await picker.selectOption('truck')
    await page.screenshot({path:'qa/studio-truck-'+name+'.png'})
    await page.reload()
    await page.waitForSelector('p[hidden]',{state:'attached',timeout:17000})
    assert.equal(await picker.inputValue(),'truck')
    await page.locator('[data-view="rear"]').click()
    await page.waitForTimeout(620)
    await page.screenshot({path:'qa/studio-truck-back-'+name+'.png'})
    await page.close()
    console.log(name,'OK')
  }
  assert.deepEqual(errors,[])
} finally{await browser.close()}
