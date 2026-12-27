import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const sweep=process.argv.includes('--fleet')
const prior=process.argv.includes('--before')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/@vite/client*',r=>r.fulfill({contentType:'text/javascript',body:''}))
  // Compare identical routes under Vite with the previous release checked
  // out only in memory. All unrelated code stays on the current revision.
  const baseline=name=>execFileSync('git',['show','b21b8c4:src/'+name+'.js'],{encoding:'utf8'})
  const drive=await (await page.request.get('http://127.0.0.1:5187/src/drive.js')).text()
  const three=drive.match(/import \* as T from ['"]([^'"]+)['"]/)[1]
  const before=name=>baseline(name).replace("from 'three'", "from '"+three+"'")
  if(prior)for(const name of ['traffic','traffic-truck','traffic-trailers','traffic-batch','vehicle-catalog','fleet-sequence']){
    await page.route('**/src/'+name+'.js*',r=>r.fulfill({contentType:'text/javascript',body:before(name)}))
  }
  // Instrument only the local test runner. Render a real game frame, then
  // repeat the traffic pass alone with the exact same camera and geometry.
  await page.route(/\/drive\.js(\?.*)?$/,async r=>{
    const response=await r.fetch()
    const source=(prior?before("drive"):await response.text()).replace('const cars=vehicles(scene,addShadow','const start=scene.children.length;const cars=vehicles(scene,addShadow')
      .replace('let stageStart=0','draw.audit=()=>{const keep=scene.children;const traffic=keep.slice(start).filter(o=>o.userData.key||o.name.startsWith("fleet:")||o.getObjectByProperty("isLOD",true));scene.children=traffic.concat([sun,hemi,bounce]);renderer.render(scene,camera);scene.children=keep;return {...renderer.info.render}};let stageStart=0')
    await r.fulfill({contentType:'text/javascript',body:source})
  })
  await page.route('**/src/main.js*',r=>r.fulfill({contentType:'text/javascript',body:`
    import {createDrive} from '/src/drive.js'
    import {createRun} from '/src/sim.js'
    const canvas=document.querySelector('#world')
    const draw=await createDrive(canvas,'eco')
    let run
    draw.setWeather('clear')
    window.measure=({i,profile,seed})=>{
      draw.setQuality(profile)
      if(i===0)run=createRun(seed)
      run.speed=248
      run.tick=800+i*21
      run.distance=459+i*21
      run.cars=[]
      // A dense mix of through traffic, with 1-3 vehicles passing nearby.
      for(let j=0;j<20;j++){
        const id=j+4, lane=[1,2,0,2,1,0,1][j%7]
        const kind=(j===1||j===7||j===15)?'truck':j===4?'sport':j===10?'formula':'car'
        const truck=kind==='truck'
        const z=(432+j*21.6+[4,-6,9,0,2][j%5]-i*8)%432
        run.cars.push({id,lane,kind,width:truck?2.55:1.86,length:truck?16.4:4.6,z,x:lane*3.75,blink:j===3,merge:4,direction:1,speed:122})
      }
      draw(run,false,1/60)
      const image=i===0||i===7?canvas.toDataURL():null
      const {triangles,calls}=draw.audit()
      return {image,triangles,calls}
    }
  `}))
  await page.goto('http://127.0.0.1:5187/')
  await page.waitForFunction(()=>window.measure!==undefined,null,{timeout:20000}).catch(err=>{throw Error(errors.join('\n')||err.message)})
  for(const profile of sweep?['auto']:['eco','auto','ultra','eco']){
    const frames=[]
    const seeds=sweep?[17,74,128,265,684,887,1025,2003]:[17]
    for(const seed of seeds)for(let i=0;i<12;i++){
      const {image,...stats}=await page.evaluate(d=>window.measure(d),{i,profile,seed})
      if(errors.length)throw Error(errors.join('\n').slice(-1550))
      if(image)await writeFile('qa/'+(prior?'oldcab-':'newcab-')+profile+'-cars-'+i+(sweep?'-'+seed:'')+'.png',Buffer.from(image.split(',')[1],'base64'))
      frames.push(stats)
    }
    const average=k=>Math.round(frames.reduce((s,f)=>s+f[k],0)/frames.length)
    console.log(prior?'old':'new',profile,frames.length,'frames, mean triangles',average('triangles'),'peak',Math.max(...frames.map(f=>f.triangles)),'mean calls',average('calls'))
    assert.ok(average('triangles')>1000&&average('calls')>0)
  }
}finally{await browser.close()}