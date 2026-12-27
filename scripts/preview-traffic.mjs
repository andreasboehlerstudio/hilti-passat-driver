// Usage with Vite running: node scripts/preview-traffic.mjs fleet [truck car ...] [--eco] [--mid] [--overview]
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
const [name='fleet',...args]=process.argv.slice(2)
if(!/^[a-zA-Z0-9-]+$/.test(name))throw Error('Invalid capture name')
import {catalog} from '../src/vehicle-catalog.js'
const types=Object.keys(catalog)
const cab=args.find(a=>['mercedes','scania','man'].includes(a))
const focus=!!cab
const match=args.filter(s=>types.includes(s))
const list=match.length?match:types
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const drive=await (await page.request.get('http://127.0.0.1:5187/src/drive.js')).text()
  const three=drive.match(/import \* as T from ['"]([^'"]+)['"]/)[1]
  await page.route('**/@vite/client*',r=>r.fulfill({contentType:'text/javascript',body:''}))
  await page.route('**/src/main.js*',r=>r.fulfill({contentType:'text/javascript',body:`
    import * as T from '${three}'
    import {createTrafficVehicle} from '/src/traffic.js'
    import {catalog,freightStyles} from '/src/vehicle-catalog.js'
    import {studioLight} from '/src/studio-light.js'
    const scene=new T.Scene()
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(1280,720)
    const {shadows}=studioLight(renderer,scene)
    let car
    const camera=new T.PerspectiveCamera(20,16/9,.05,110)
    window.inspectVehicle=({style,view,eco,mid,cab})=>{
      const truck=freightStyles.includes(style)
      const [color,h]=catalog[style]
      if(car)scene.remove(car)
      car=createTrafficVehicle(style,color,0,eco,cab)
      scene.add(car)
      const sign=view==='front'?-1:1
      const d=truck?3.14:style==='formula'?1.09:1
      const flank=view==='side'
      camera.position.set((flank?9.5:truck?5.15:6.25)*d,h+(flank?.42:truck?1.27:1.26)*d,flank?0:sign*(truck?7.46:6.85)*d)
      camera.lookAt(0,h,sign*(truck?.51:.225))
      if(cab){
        const straight=view==='nose'
        camera.position.set(straight?0:flank?14.4:7.82,straight?2.16:flank?2.51:3.26,straight?-20.93:flank?-6.65:-18.42)
        camera.lookAt(0,1.996,straight?-7.73:-6.646)
      }
      camera.updateMatrixWorld()
      const lod=car.getObjectByProperty('isLOD',true)
      lod.autoUpdate=false
      for(let i=0;i<lod.levels.length;i++)lod.levels[i].object.visible=i===(mid?1:0)
      shadows.scale.set(truck?1.32:1,1,truck?3.36:1)
      renderer.render(scene,camera)
      return [renderer.domElement.toDataURL(),renderer.info.render.triangles-2*shadows.children.length,renderer.info.render.calls-shadows.children.length]
    }
  `}))
  await page.goto('http://127.0.0.1:5187/')
  await page.waitForFunction(()=>window.inspectVehicle!==undefined,null,{timeout:12000}).catch(err=>{throw Error(errors.join('\n')||err.message)})
  await mkdir('qa',{recursive:true})
  const frames=[]
  for(const style of list)for(const view of (focus?['nose','front','side']:['front','rear','side'])){
    const [image,tri,calls]=await page.evaluate(opts=>window.inspectVehicle(opts),{style,view,cab,eco:args.includes('--eco'),mid:args.includes('--mid')})
    if(errors.length)throw Error(errors.join('\n').slice(-1550))
    if(view==='front')console.log(style,tri,calls)
    await writeFile('qa/'+name+'-'+style+'-'+view+'.png',Buffer.from(image.split(',')[1],'base64'))
    frames.push(image)
  }
  const sheet=await page.evaluate(async ({images,overview})=>{
    const canvas=document.createElement('canvas')
    const shots=overview?images.filter((image,i)=>i%3===(Math.floor(i/3)%2)):images
    const columns=overview?(shots.length===8?4:3):3
    const width=overview?560:480,height=width*9/16
    canvas.width=columns*width;canvas.height=height*Math.ceil(shots.length/columns)
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingQuality='high'
    for(const [i,url] of shots.entries()){
      const img=new Image()
      img.src=url
      await img.decode()
      ctx.drawImage(img,width*(i%columns),height*Math.floor(i/columns),width,height)
    }
    return canvas.toDataURL()
  },{images:frames,overview:args.includes('--overview')})
  await writeFile('qa/'+name+'-sheet.png',Buffer.from(sheet.split(',')[1],'base64'))
}finally{await browser.close()}
