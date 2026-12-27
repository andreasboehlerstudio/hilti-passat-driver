import { chromium } from 'playwright'
import {catalog,cabNames,freightStyles,tractorFor} from '../src/vehicle-catalog.js'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader']})
try{
  const base=process.argv[2]||'http://127.0.0.1:5187/'
  const errors=[]
  for(const [name,width,height] of [['desktop',1366,800],['handy',390,844],['quer',740,360]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:name!=='desktop'})
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',m=>{if(m.type()==='error'||m.text().includes('Using built-in Passat'))errors.push(m.text())})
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
    const picker=page.getByRole('combobox',{name:'Fahrzeug auswählen'})
    const tractor=page.locator('#zugmaschine')
    const params=()=>new URL(page.url()).searchParams
    assert.equal(await page.locator('select').first().getAttribute('id'),'fahrzeug')
    assert.equal(await tractor.isVisible(),false)
    assert.deepEqual(await tractor.locator('option').allTextContents(),Object.values(cabNames))
    async function checkLayout(){
      const rects=[]
      const credit=page.locator('header .model-credit')
      const passat=await picker.inputValue()==='passat'
      assert.equal(await credit.isVisible(),passat)
      const fields=[picker,page.locator('h1'),page.locator('header a[href="./"]'),page.locator('nav')]
      if(passat)fields.push(credit)
      if(await tractor.isVisible())fields.push(tractor)
      for(const field of fields){
        const box=await field.boundingBox()
        assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,
          name+' outside viewport '+field)
        for(const other of rects)assert.ok(box.x>=other.x+other.width-1||box.x+box.width<=other.x+1||
          box.y>=other.y+other.height-1||box.y+box.height<=other.y+1,name+' overlapping controls '+field)
        rects.push(box)
      }
    }
    await checkLayout()
    const rect=await picker.boundingBox()
    assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height)
    assert.equal(await picker.locator('option').count(),Object.keys(catalog).length+1)
    for(const vehicle of Object.keys(catalog)){
      await picker.selectOption(vehicle)
      assert.equal(params().get('fahrzeug'),vehicle)
      assert.equal(await picker.inputValue(),vehicle)
      assert.equal(await tractor.isVisible(),freightStyles.includes(vehicle))
      assert.equal(params().get('zugmaschine'),tractorFor(vehicle))
    }
    await checkLayout()
    // On desktop, check every cab and trailer pairing. On a phone, check
    // each cab and carry its selection across a change of trailer.
    for(const vehicle of name==='desktop'?freightStyles:['truck','tanker']){
      await picker.selectOption(vehicle)
      if(vehicle==='tanker')assert.equal(await tractor.inputValue(),'man')
      for(const [key,label] of Object.entries(cabNames)){
        await tractor.selectOption(key)
        assert.equal(await tractor.inputValue(),key)
        assert.equal(params().get('fahrzeug'),vehicle)
        assert.equal(params().get('zugmaschine'),key)
        assert.ok((await page.title()).includes(label))
        assert.ok((await page.locator('canvas').getAttribute('aria-label')).includes(label))
      }
    }
    await picker.selectOption('truck')
    await tractor.selectOption('mercedes')
    await checkLayout()
    await page.screenshot({path:'qa/studio-truck-'+name+'.png'})
    await tractor.selectOption('scania')
    await page.reload()
    await page.waitForSelector('p[hidden]',{state:'attached',timeout:17000})
    assert.equal(await picker.inputValue(),'truck')
    assert.equal(await tractor.inputValue(),'scania')
    await page.locator('[data-view="rear"]').click()
    await page.waitForTimeout(620)
    await tractor.selectOption('man')
    assert.equal(await page.locator('[data-view="rear"]').getAttribute('aria-pressed'),'true')
    await page.screenshot({path:'qa/studio-truck-back-'+name+'.png'})
    await picker.selectOption('passat')
    assert.equal(await tractor.isVisible(),false)
    assert.equal(params().has('zugmaschine'),false)
    await page.goto(base+'modell.html?fahrzeug=container&zugmaschine=falsch')
    await page.waitForSelector('p[hidden]',{state:'attached',timeout:17000})
    assert.equal(await tractor.inputValue(),tractorFor('container'))
    assert.equal(params().get('zugmaschine'),tractorFor('container'))
    await page.close()
    console.log(name,'OK')
  }
  assert.deepEqual(errors,[])
} finally{await browser.close()}
