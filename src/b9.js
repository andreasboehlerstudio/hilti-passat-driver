import * as T from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Offline export of the Merc_TV B9, see scripts/build-b9.mjs. Only one
// compressed geometry file is requested for the active graphics profile.
const files={
  eco:new URL('./models/b9-eco.bin',import.meta.url),
  auto:new URL('./models/b9-auto.bin',import.meta.url),
  ultra:new URL('./models/b9-ultra.bin',import.meta.url),
}
export function b9Tier(profile){
  return profile.compact?'eco':profile.handheld?'auto':'ultra'
}

export async function decodeB9(bytes){
  await MeshoptDecoder.ready
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(view.getUint32(0)!==0x48504431)throw Error('Unknown vehicle data')
  let start=8+view.getUint32(4,true)
  const header=JSON.parse(new TextDecoder().decode(bytes.subarray(8,start)))
  const panels=new Map()
  for(const [key,n,count,vb,ib] of header){
    if(n>65535||count>400000||start+vb+ib>bytes.length)throw Error('Invalid B9 panel')
    const vertices=new Int16Array(n*6)
    const indices=new Uint16Array(count)
    MeshoptDecoder.decodeGltfBuffer(new Uint8Array(vertices.buffer),n,12,bytes.subarray(start,start+vb),'ATTRIBUTES')
    start+=vb
    MeshoptDecoder.decodeGltfBuffer(new Uint8Array(indices.buffer),count,2,bytes.subarray(start,start+ib),'TRIANGLES')
    start+=ib
    const points=new Float32Array(n*3),normals=new Float32Array(n*3),uv=new Float32Array(n*2)
    for(let i=0;i<n;i++){
      const x=vertices[i*6]/10000,y=vertices[i*6+1]/10000,z=vertices[i*6+2]/10000
      points[i*3]=x
      points[i*3+1]=y
      points[i*3+2]=z
      for(let j=0;j<3;j++)normals[i*3+j]=vertices[i*6+3+j]/32752
      if(key==='doorGlass'){
        uv[2*i]=(z+.95)/2.75
        uv[2*i+1]=(y-1)/.42
      }else if(key==='windshield'||key==='backlight'){
        const rear=key==='backlight'
        uv[2*i]=.5+x*(rear?.76:-.66)
        uv[2*i+1]=(y-(rear?1.03:.99))/(rear?.40:.425)
      }
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(points,3))
    geometry.setAttribute('normal',new T.BufferAttribute(normals,3))
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
    geometry.setIndex(new T.BufferAttribute(indices,1))
    panels.set(key,geometry)
  }
  if(!panels.has('paint')||!panels.has('doorGlass')||start!==bytes.length)throw Error('Incomplete B9 data')
  return panels
}

export async function loadB9(tier){
  try{
    const response=await fetch(files[tier],{signal:globalThis.AbortSignal?.timeout?.(8500)})
    if(!response.ok)throw Error('HTTP '+response.status)
    return await decodeB9(new Uint8Array(await response.arrayBuffer()))
  }catch(error){
    // Retain a completely local car when a mobile connection drops.
    console.warn('Using built-in Passat',error)
    return null
  }
}
