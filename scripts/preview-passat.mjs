// Usage: node scripts/preview-passat.mjs after [--compact] [hero side front rear floor]
// Reuse local Vite if available. --snapshot compares the earlier model if saved
// as qa/tmp-before-passat.js before the geometry edit. No gameplay changes.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdir, writeFile} from 'node:fs/promises'
const [prefix='after', ...opts]=process.argv.slice(2)
if(!/^[a-z0-9-]+$/i.test(prefix))throw Error('Use an alphanumeric file prefix')
const model=opts.includes('--snapshot')?'/qa/tmp-before-passat.js':'/src/passat.js'
let server
const base='http://127.0.0.1:5187'
if(!await fetch(base).then(r=>r.ok).catch(()=>false)){
  server=await createServer({server:{host:'127.0.0.1',port:5187,strictPort:true}})
  await server.listen()
}
let browser
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  const drive=await (await page.request.get(base+'/src/drive.js')).text()
  const three=drive.match(/import \* as T from ['"]([^'"]+)['"]/)[1]
  await page.route('**/@vite/client*',r=>r.fulfill({contentType:'text/javascript',body:''}))
  await page.route('**/src/main.js*',r=>r.fulfill({contentType:'text/javascript',body:`
    import * as T from '${three}'
    import {createPassat} from '${model}'
    import {loadB9} from '/src/b9.js'
    import {studioLight} from '/src/studio-light.js'
    import {loadImages} from '/src/drive.js'
    const {logo}=await loadImages()
    const canvas=document.createElement('canvas')
    const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(1600,900)
    const scene=new T.Scene()
    const panels=${opts.includes('--snapshot')}?null:await loadB9('${opts.includes('--compact')?'eco':opts.includes('--auto')?'auto':'ultra'}')
    if(!panels&&!${opts.includes('--snapshot')})throw Error('B9 failed to load')
    const car=createPassat(logo,null,null,${opts.includes('--compact')||opts.includes('--auto')},panels)
    scene.add(car)
    const {shadows,sky}=studioLight(renderer,scene,car)
    for(const mesh of car.children){
      const shape=mesh.geometry
      if(!shape)continue
      for(const attr of Object.values(shape.attributes)){
        if(!attr.array.every(Number.isFinite))throw Error('Invalid mesh '+mesh.name)
      }
    }
    const [front,rear]=car.userData.passat.hubs
    if(!${opts.includes('--snapshot')} && Math.abs(rear.position.z-front.position.z-2.841)>.0001)
      throw Error('Wheelbase mismatch')
    const camera=new T.PerspectiveCamera(20,16/9,.02,180)
    // Measure the car only; skip the cyclorama and the contact shadows.
    camera.position.set(6,1.8,-6.6)
    camera.lookAt(0,.68,0)
    shadows.visible=false
    scene.background=null
    renderer.render(scene,camera)
    const {triangles,calls}=renderer.info.render
    window.carStats={triangles,calls}
    scene.background=sky
    window.preview=([x,y,z,fov,dx=0])=>{
      shadows.visible=y>0
      camera.fov=fov
      camera.position.set(x,y,z)
      camera.lookAt(0,.68,0)
      camera.setViewOffset(1600,900,dx,0,1600,900)
      camera.updateProjectionMatrix()
      renderer.render(scene,camera)
      return canvas.toDataURL()
    }
  `}))
  await page.goto(base)
  await page.waitForFunction(()=>window.preview!==undefined,null,{timeout:15000}).catch(err=>{throw Error(errors.join('\n')||err.message)})
  console.log(opts.includes('--compact')?'Compact':opts.includes('--auto')?'Mobile':'Desktop',await page.evaluate(()=>window.carStats))
  await mkdir('qa',{recursive:true})
  const angles={hero:[6,1.78,-6.6,19.1,84],side:[10,1.11,0,19.4],front:[0,1.22,-7.3,19.6],rear:[6.3,1.91,6.6,19.2,-79],floor:[6.4,-3.6,-5,26]}
  for(const [name,view] of Object.entries(angles)){
    if(opts.some(n=>n in angles)&&!opts.includes(name))continue
    const result=await page.evaluate(v=>window.preview(v),view)
    if(errors.length)throw Error(errors.join('\n'))
    const out='qa/'+prefix+'-'+name+'.png'
    await writeFile(out,Buffer.from(result.split(',')[1],'base64'))
    console.log(out)
  }
}finally{
  await browser?.close()
  await server?.close()
}
