import * as T from 'three'
import { landmarkGeometry } from './landmark-geometry.js'
import { LANDMARK_LEAD, stagesForMenu } from './route.js'
import { alignment } from './road.js'
import { isWaterSide, region } from './regions.js'
import { roadView, stationPose } from './route-props.js'

// Heights in game metres. The compressed route needs smaller towers but a
// wide enough silhouette to read an arcade or the towers in a phone viewport.
const heights=[
  54,46,57,61,64,43,53,60,67,48,59,46,53,57,
  69,56,52,43,86,42,45,58,43,69,39,56,43,72,78,
  40,57,58,54,46,43,47,55,72,46,58,72,49,45,63
]

// Select a bank from the fixed road geometry on this approach, not the
// moving camera. Prefer a clear silhouette at the outside of a bend.
function placement(index,station,bounds){
  const size=bounds.getSize(new T.Vector3())
  const scale=Math.min(heights[index]/bounds.max.y,111/size.x,60/size.z)
  const width=size.x*scale+6, depth=size.z*scale+5
  const angle=.49
  const extent=(width*Math.cos(angle)+depth*Math.sin(angle))*.5
  const lateral=Math.max(59,extent+28)
  const area=region(stagesForMenu[index].city)
  const sightlines=[220,310,410,580].map(z=>{
    const f=alignment(station-z)
    return {z,x:f.x(z),a:Math.atan(f.yaw(z)+f.heading),slope:f.heading}
  })
  function penalty(side){
    const lateralX=side*lateral
    let loss=0
    for(const {z,x,a,slope} of sightlines){
      const offset=Math.abs((x+lateralX*(Math.cos(a)+slope*Math.sin(a)))/(z-lateralX*Math.sin(a)))
      loss+=Math.max(0,offset-.21)*3+Math.max(0,.068-offset)
    }
    return loss+(side===1?.01:0)+(isWaterSide(area,side)?0:.035)
  }
  const side=penalty(1)<penalty(-1)?1:-1
  const water=isWaterSide(area,side)
  return {x:lateral*side, elevation:water?.72:3.85, rotation:-side*angle,
    width,depth,scale,water}
}

function architecture(){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  // Give distant stonework more contrast than the residential skyline.
  // Fade by actual depth, never by growing or turning the mesh.
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        if (diffuseColor.r>0.97 && diffuseColor.g>.56 && diffuseColor.b<.77)
          totalEmissiveRadiance+=diffuseColor.rgb*.24;
      `)
      .replace('#include <fog_fragment>',`
        #ifdef USE_FOG
          float distanceFog = vFogDepth * fogDensity * .54;
          float haze = 1.-exp(-distanceFog*distanceFog);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,haze);
          float dissolve = smoothstep(669.,852.,vFogDepth);
          if(dissolve>0. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<dissolve)discard;
        #endif
      `)
  }
  return mat
}

export function approachModel(scene,profile){
  const root=new T.Group()
  root.name='City landmark'
  root.matrixAutoUpdate=false
  root.visible=false
  const site=new T.Group()
  const plinth=new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial({color:0x73685e}))
  const rim=new T.Mesh(plinth.geometry,new T.MeshLambertMaterial({color:0xcbc1aa}))
  const building=new T.Mesh(new T.BufferGeometry(),architecture())
  site.add(plinth,rim,building)
  root.add(site)
  scene.add(root)
  const pose=new T.Matrix4()
  let previous=-1,previousStation=-1,small,pending
  // Build just the active destination when the browser has a few spare
  // milliseconds. A map switch or immediate restart supersedes that job.
  function install(index,compact){
    const geometry=landmarkGeometry(index,compact)
    building.geometry.dispose()
    building.geometry=geometry
    building.name=stagesForMenu[index].city
    previous=index
    small=compact
    previousStation=-1
  }
  return (frame,leg,trail)=>{
    const z=leg.remaining-trail-LANDMARK_LEAD
    root.visible=z<941&&z> -125
    const {index}=leg
    const compact=!!profile.compact
    if(pending&&(pending.index!==index||pending.compact!==compact||z<=950)){
      cancelIdleCallback(pending.handle)
      pending=null
    }
    if(z<=-125)return
    if(previous!==index||small!==compact){
      if(z<=950)install(index,compact)
      else if(!pending&&typeof requestIdleCallback==='function'){
        const handle=requestIdleCallback(()=>{
          pending=null
          install(index,compact)
        },{timeout:1800})
        pending={index,compact,handle}
      }
    }
    if(z>950)return
    const station=Math.round(frame.distance+z)
    if(station!==previousStation){
      const p=placement(leg.index,station,building.geometry.boundingBox)
      site.position.set(p.x,p.elevation,0)
      site.rotation.y=p.rotation
      building.scale.setScalar(p.scale)
      plinth.scale.set(p.width,10,p.depth)
      plinth.position.y=-5.18
      rim.scale.set(p.width+.24,.32,p.depth+.24)
      rim.position.y=-.16
      rim.material.color.setHex(p.water?0xbdad94:0x9c9884)
      previousStation=station
    }
    roadView(root.matrix,frame).multiply(stationPose(pose,frame,z))
    root.matrixWorldNeedsUpdate=true
  }
}
