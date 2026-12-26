// Start the Vite dev server first. Optional arguments are one-based stage numbers.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {stagesForMenu} from '../src/route.js'
const ids=process.argv.slice(2).map(Number)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
  args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1152,height:648}})
  const errors=[]
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  page.on('console',msg=>{if(msg.type()==='error'){errors.push(msg.text());console.error(msg.text().slice(-1100))}})
  await page.route('**/@vite/client*',r=>r.fulfill({contentType:'text/javascript',body:''}))
  await page.route('**/src/main.js*',r=>r.fulfill({contentType:'text/javascript',body:`
    import {makeStudio} from '/scripts/city-art.js'
    window.renderCity=await makeStudio()
  `}))
  await page.goto('http://127.0.0.1:5187/')
  await page.waitForFunction(()=>window.renderCity!==undefined,null,{timeout:12000})
  await mkdir('public/cities',{recursive:true})
  const frames=[]
  for(const leg of stagesForMenu){
    const id=leg.index+1,number=String(id).padStart(2,'0')
    if(ids.length&&!ids.includes(id))continue
    const result=await page.evaluate(i=>window.renderCity(i),id)
    const bytes=Buffer.from(result.split(',')[1],'base64')
    if(errors.length||bytes.length<3500)throw Error(leg.city+' invalid capture '+errors.join('\n'))
    await writeFile('public/cities/'+number+'.webp',bytes)
    frames.push({number,city:leg.city,result})
    console.log(number,leg.city,bytes.length)
  }
  if(frames.length){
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
    await writeFile('qa/rendered-cities.png',Buffer.from(grid.split(',')[1],'base64'))
  }
}finally{await browser.close()}
