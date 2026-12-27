import * as THREE from 'three'
import {freightStyles} from './vehicle-catalog.js'

// At highway distances each silhouette is only a few pixels wide. Put all
// body styles in one indexed draw. Each slot uses two small uniforms for
// position, yaw and paint. Geometry is uploaded only when the lineup changes.
const slots=48, vertices=slots*384, indices=slots*960

export function createHorizonBatch(scene,makeProxy){
  const poses=new Float32Array(slots*4),colours=new Float32Array(slots*4)
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.fleetPoses={value:poses}
    shader.uniforms.fleetColours={value:colours}
    shader.vertexShader=`
      attribute float treatment, vehicleSlot;
      uniform vec4 fleetPoses[${slots}], fleetColours[${slots}];
      varying float lit;
    `+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vec4 pose=fleetPoses[int(vehicleSlot)];
      vec4 tint=fleetColours[int(vehicleSlot)];
      mat2 yaw=mat2(pose.w,-tint.w,tint.w,pose.w);
      if(treatment==1.)vColor.rgb=tint.rgb*color.r;
      lit=step(1.5,treatment);
    `).replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      objectNormal.xz=yaw*objectNormal.xz;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.xz=yaw*transformed.xz;
      transformed+=pose.xyz;
    `)
    shader.fragmentShader='varying float lit;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
        #include <color_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*lit;
      `)
  }
  const geo=new THREE.BufferGeometry()
  const fields=['position','normal','color','treatment']
  for(const name of [...fields,'vehicleSlot']){
    const n=name==='treatment'||name==='vehicleSlot'?1:3
    const a=new THREE.BufferAttribute(new Float32Array(vertices*n),n)
    geo.setAttribute(name,a.setUsage(THREE.DynamicDrawUsage))
  }
  const index=new THREE.BufferAttribute(new Uint16Array(indices),1)
  geo.setIndex(index.setUsage(THREE.DynamicDrawUsage))
  const mesh=new THREE.Mesh(geo,material)
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.name='fleet:horizon'
  scene.add(mesh)

  const proxies=new Map(),lineup=[]
  let count,firstVertex,firstIndex,dirtyVertex,dirtyIndex
  function reset(){
    count=firstVertex=firstIndex=0
    dirtyVertex=vertices
    dirtyIndex=indices
  }
  function place(group,z,compact){
    const {detail,lights,tint}=group.userData
    const limit=(compact?69:108)*(freightStyles.includes(group.name)?1.32:1)
    detail.visible=lights.visible=true
    if(z<=limit||count===slots)return
    const {cab}=group.userData
    const key=cab?group.name+':'+cab:group.name
    if(!proxies.has(key))proxies.set(key,makeProxy(group.name,cab))
    const part=proxies.get(key)
    const n=part.attributes.position.count, k=part.index.count
    // Overflow falls back to the normal LOD instead of dropping a vehicle.
    if(firstVertex+n>vertices||firstIndex+k>indices)return
    detail.visible=lights.visible=false
    const start=count*4
    group.position.toArray(poses,start)
    poses[start+3]=Math.cos(group.rotation.y)
    tint.toArray(colours,start)
    colours[start+3]=Math.sin(group.rotation.y)
    if(lineup[count]!==part||dirtyVertex<vertices){
      dirtyVertex=Math.min(dirtyVertex,firstVertex)
      dirtyIndex=Math.min(dirtyIndex,firstIndex)
      lineup[count]=part
      geo.attributes.vehicleSlot.array.fill(count,firstVertex,firstVertex+n)
      for(const field of fields){
        const attr=geo.attributes[field]
        attr.array.set(part.attributes[field].array,firstVertex*attr.itemSize)
      }
      for(let i=0;i<k;i++)index.array[firstIndex+i]=firstVertex+part.index.array[i]
    }
    firstVertex+=n
    firstIndex+=k
    count++
  }
  function update(attr,first,end){
    attr.clearUpdateRanges()
    attr.addUpdateRange(first*attr.itemSize,(end-first)*attr.itemSize)
    attr.needsUpdate=true
  }
  function flush(){
    mesh.visible=count>0
    lineup.length=count
    geo.setDrawRange(0,firstIndex)
    if(dirtyVertex===vertices)return
    for(const attr of Object.values(geo.attributes))update(attr,dirtyVertex,firstVertex)
    update(index,dirtyIndex,firstIndex)
  }
  reset()
  return {reset,place,flush}
}
