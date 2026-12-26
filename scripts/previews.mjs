// Run while the project dev server is listening on 127.0.0.1:5187.
// Captures the same WebGL chase view as a normal run, without the DOM HUD.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {stagesForMenu} from '../src/route.js'
// Distances in metres to each destination. Select the most recognizable
// section of the leg, from early lakeside runs to the last city approach.
const samples={
  0:405,1:2115,2:2680,3:3350,4:2780,5:4090,6:850,7:410,
  8:4040,9:3130,10:4090,11:3350,12:3900,13:4080,14:1630,
  15:4020,16:3980,17:4120,18:460,19:4030,21:2700,22:890,24:4040,25:4130,
  28:456,29:410,30:2050,32:365,33:2015,34:3580,35:4275,36:2025,
  37:330,38:3970,39:3780,40:478,41:1950,42:1525,43:1675,
}
const options=process.argv.slice(2)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const sheet=options.includes('--sheet')
  const detail=options.includes('--detail')
  const filter=options.filter(k=>!k.startsWith('--'))
  const targets=stagesForMenu.filter(s=>filter.length===0||filter.includes(s.city))
  if(!targets.length)throw Error('Keine Etappe gefunden')
  const page=await browser.newPage({viewport:detail?{width:1280,height:720}:{width:640,height:360}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.route('**/@vite/client*',r=>r.fulfill({contentType:'text/javascript',body:''}))
  await page.route('**/src/main.js*',r=>r.fulfill({contentType:'text/javascript',body:`
    import {createDrive} from '/src/drive.js'
    import {createRun,step,FLASH} from '/src/sim.js'
    const canvas=document.getElementById('world')
    const draw=await createDrive(canvas,'ultra')
    const thumb=document.createElement('canvas')
    thumb.width=320;thumb.height=180
    const ctx=thumb.getContext('2d',{alpha:false})
    ctx.imageSmoothingQuality='high'
    window.renderDrive=({leg,m,detail})=>{
      const run=createRun(17)
      // Let the traffic spread out to avoid an identical truck in every shot.
      for(let i=0;i<45+(leg.index*83)%215;i++)step(run,i===76?FLASH:0)
      run.distance=m
      run.speed=232
      run.tick=Math.round(m*60/64)+leg.index*83
      draw.setStage(leg.start)
      draw.setWeather('auto')
      draw(run,false,1/60)
      if(detail)return canvas.toDataURL('image/png')
      ctx.drawImage(canvas,0,0,320,180)
      return thumb.toDataURL('image/webp',.88)
    }
  `}))
  await page.goto('http://127.0.0.1:5187/')
  await page.waitForFunction(()=>window.renderDrive!==undefined,null,{timeout:16000}).catch(err=>{throw Error(errors.join('\n')||err.message)})
  await mkdir('public/previews',{recursive:true})
  const frames=[]
  for(const leg of targets){
    const number=String(leg.index+1).padStart(2,'0')
    const pick=options.find(w=>w.startsWith('--at='))
    const m=pick?Number(pick.slice(5)):leg.length-(Number(options.find(s=>s.startsWith('--before='))?.slice(9))||samples[leg.index]||396)
    const result=await page.evaluate(data=>window.renderDrive(data),{leg,m,detail})
    if(errors.length)throw Error(errors.join('\n').slice(-2600))
    const bytes=Buffer.from(result.split(',')[1],'base64')
    if(bytes.length<2200)throw Error(leg.city+' invalid capture')
    if(detail)await writeFile('qa/after-'+number+'-'+m+'.png',bytes)
    else if(!options.includes('--draft'))await writeFile('public/previews/'+number+'.webp',bytes)
    if(sheet)frames.push({number,city:leg.city,result})
    console.log(number,leg.city,m,bytes.length)
  }
  if(sheet){
    const grid=await page.evaluate(async frames=>{
      const out=document.createElement('canvas')
      out.width=1000;out.height=162*Math.ceil(frames.length/4)
      const g=out.getContext('2d')
      g.fillStyle='#11151b';g.fillRect(0,0,out.width,out.height)
      g.fillStyle='#fff';g.font='bold 14px Arial'
      for(const [i,frame] of frames.entries()){
        const img=new Image()
        img.src=frame.result
        await img.decode()
        const x=i%4*250,y=Math.floor(i/4)*162
        g.drawImage(img,x,y,249,140)
        g.fillText(frame.number+' '+frame.city,x+4,y+155)
      }
      return out.toDataURL()
    },frames)
    await writeFile('qa/regional-tour.png',Buffer.from(grid.split(',')[1],'base64'))
  }
}finally{await browser.close()}
