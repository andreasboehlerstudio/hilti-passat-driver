import * as THREE from 'three'
import {freightStyles} from './vehicle-catalog.js'

// Longitudinal distance between vehicle centres, in metres.
// Keep both representations only in the two narrow transition zones.
// Lorries need earlier changes because the rear doors are ~8 m nearer.
const ranges={
  small:[14,30,62,88], large:[28,50,82,117],
  full:[29,50,97,135], fullLarge:[44,71,128,175],
  opposite:[8,21,50,73], oppositeLarge:[17,33,66,95],
}
export function trafficBands(compact,truck,oncoming=false){
  // Opposite lanes run well off the optical axis. Keep the light mesh
  // longer on phones, where most of these pass outside the portrait frame.
  if(compact&&oncoming)return truck?ranges.oppositeLarge:ranges.opposite
  return compact?(truck?ranges.large:ranges.small):(truck?ranges.fullLarge:ranges.full)
}

// Interleaved gradient noise is fixed in screen pixels. Both silhouettes
// make opposite decisions for the same pixel, independent of render order.
// Ordinary depth testing is retained, including glass, wheels and trailers.
const coverageGLSL=`
  float trafficNoise(){
    vec2 p=floor(gl_FragCoord.xy);
    return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));
  }
`
function transitionMaterial(source){
  const material=source.clone()
  const cut={value:0}
  const cacheKey=source.customProgramCacheKey()+'-traffic-fade'
  material.customProgramCacheKey=()=>cacheKey
  material.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer)
    shader.uniforms.trafficCut=cut
    shader.fragmentShader=coverageGLSL+'uniform float trafficCut;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        float grain=trafficNoise();
        if(trafficCut>0. ? grain<trafficCut : grain>=-trafficCut)discard;
      `)
  }
  return {material,cut,source,mesh:null}
}

// A paint can be shared by two cars at different distances. Borrow one
// independent uniform per overlapping draw, then restore the pooled finishes
// before vehicles are recycled or repainted on the next tick.
function transitionPool(){
  const free=new Map(),active=[]
  function cover(mesh,amount){
    const source=mesh.material
    if(!free.has(source))free.set(source,[])
    const entry=free.get(source).pop()??transitionMaterial(source)
    entry.cut.value=amount
    entry.mesh=mesh
    mesh.material=entry.material
    active.push(entry)
  }
  function reset(){
    for(const entry of active){
      entry.mesh.material=entry.source
      entry.mesh=null
      free.get(entry.source).push(entry)
    }
    active.length=0
  }
  return {cover,reset}
}

// At highway distances each silhouette is only a few pixels wide. Put all
// body styles in one indexed draw. Each slot stores the pose, colour,
// pitch and screen coverage. Geometry is uploaded only when the lineup changes.
const slots=48, vertices=slots*384, indices=slots*960

export function createHorizonBatch(scene,makeProxy){
  const poses=new Float32Array(slots*4),colours=new Float32Array(slots*4)
  const slopes=new Float32Array(slots*2)
  const blend=transitionPool()
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.fleetSlopes={value:slopes}
    shader.uniforms.fleetPoses={value:poses}
    shader.uniforms.fleetColours={value:colours}
    shader.vertexShader=`
      attribute float treatment, vehicleSlot;
      uniform vec4 fleetPoses[${slots}], fleetColours[${slots}];
      uniform vec2 fleetSlopes[${slots}];
      varying float lit,coverage;
    `+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vec4 pose=fleetPoses[int(vehicleSlot)];
      vec4 tint=fleetColours[int(vehicleSlot)];
      mat2 yaw=mat2(pose.w,-tint.w,tint.w,pose.w);
      vec2 slope=fleetSlopes[int(vehicleSlot)];
      float c=sqrt(max(0.,1.-slope.x*slope.x));
      mat2 grade=mat2(c,slope.x,-slope.x,c);
      coverage=slope.y;
      if(treatment==1.)vColor.rgb=tint.rgb*color.r;
      lit=step(1.5,treatment);
    `).replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      objectNormal.xz=yaw*objectNormal.xz;
      objectNormal.yz=grade*objectNormal.yz;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.xz=yaw*transformed.xz;
      transformed.yz=grade*transformed.yz;
      transformed+=pose.xyz;
    `)
    shader.fragmentShader=coverageGLSL+'varying float lit,coverage;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        if(coverage<1. && trafficNoise()>=coverage)discard;
      `).replace(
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
    blend.reset()
    count=firstVertex=firstIndex=0
    dirtyVertex=vertices
    dirtyIndex=indices
  }
  function place(group,z,compact,oncoming=false){
    const horizon=oncoming?330:412
    const {detail,lights,tint,cab}=group.userData
    const [near,mid,far,end]=trafficBands(compact,freightStyles.includes(group.name),oncoming)
    // Use the same road-relative distance for both stages. Camera sway,
    // a lane change or overtaking on the opposite side cannot switch LODs.
    group.userData.horizonWeight=1
    detail.autoUpdate=false
    const close=detail.levels[0].object,medium=detail.levels[1].object
    close.visible=z<mid
    medium.visible=z>near
    detail.visible=lights.visible=true
    if(close.visible&&medium.visible){
      const t=THREE.MathUtils.smoothstep(z,near,mid)
      for(const mesh of close.children)blend.cover(mesh,t)
      blend.cover(medium,-t)
    }
    if(z<=far||count===slots)return
    const key=cab?group.name+':'+cab:group.name
    if(!proxies.has(key))proxies.set(key,makeProxy(group.name,cab))
    const part=proxies.get(key)
    const n=part.attributes.position.count, k=part.index.count
    // Overflow falls back to the normal LOD instead of dropping a vehicle.
    if(firstVertex+n>vertices||firstIndex+k>indices)return
    const t=THREE.MathUtils.smoothstep(z,far,end)
    detail.visible=lights.visible=z<end
    if(detail.visible){
      blend.cover(medium,t)
      blend.cover(lights,t)
    }
    slopes[count*2]=Math.sin(group.rotation.x)
    const weight=1-THREE.MathUtils.smoothstep(z,horizon-42,horizon)
    group.userData.horizonWeight=weight
    slopes[count*2+1]=t*weight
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
