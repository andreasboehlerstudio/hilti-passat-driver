import * as T from 'three'
import { instances } from './road.js'
import { urbanAt } from './route.js'
import { sceneryAt, isWaterSide } from './regions.js'

const densityAt=(s,side)=>.52+.36*Math.sin(s*.013+side)+.17*Math.sin(s*.033)

// Taper both the canopy and the planted trees in world space. At 750 m
// before the city the 645 m approach to the landmark is already clear.
// urbanAt also covers the preceding city's outskirts after a lap boundary.
const woodlandAt=s=>1-T.MathUtils.smoothstep(urbanAt(s),.04,.62)

// Dither only the very distant silhouettes. This keeps depth testing and fog
// for the foliage, with no transparent sorting and no movement of the roots.
export function woodlandMaterial(map,snow,range,bank=false){
  const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.49,vertexColors:!bank})
  mat.userData.cloud={value:0}
  mat.customProgramCacheKey=()=>bank?'woodland-skyline':'woodland-tree'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.woodlandSnow=snow
    shader.uniforms.woodlandCover=mat.userData.cloud
    shader.uniforms.fadeRange=range
    shader.vertexShader=`
      uniform vec2 fadeRange;
      varying vec2 woodFade;
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      #ifdef USE_INSTANCING
        woodFade=vec2(smoothstep(fadeRange.x,fadeRange.y,-instanceMatrix[3].z),instanceColor.r*37.);
      #else
        woodFade=vec2(smoothstep(fadeRange.x,fadeRange.y,-position.z),.43);
      #endif
    `)
    shader.fragmentShader=`
      uniform float woodlandSnow,woodlandCover;
      varying vec2 woodFade;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 texel=texture2D(map,vec2(vMapUv.x,abs(vMapUv.y)));
      if(woodFade.x>0.){
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+woodFade.y);
        if(noise<woodFade.x)discard;
      }
      ${bank?`
        float key=texel.b-max(texel.r,texel.g);
        float coverage=1.-smoothstep(.028,.39,key);
        texel.b=min(texel.b,texel.g*.87);
        vec3 pigment=texel.rgb*vec3(1.09,1.05,.86)+vec3(.008,.009,.012);
      `:`
        float white=min(texel.r,min(texel.g,texel.b));
        float coverage=1.-smoothstep(.078,.39,white);
        vec3 pigment=max(vec3(.006,.007,.009),texel.rgb-.87*min(texel.b,.34));
        pigment*=mix(.28,1.,coverage)*mix(vec3(.71,.81,.76),vec3(1.12,1.02,.92),smoothstep(.57,.98,vMapUv.y));
        if(vMapUv.y<0.){
          coverage=1.;
          pigment=clamp(texel.rgb,vec3(.025,.018,.014),vec3(.18,.14,.1));
        }
      `}
      pigment=mix(pigment,pigment*vec3(.54,.65,.89)+vec3(.013,.019,.032),woodlandCover);
      float dusting=smoothstep(.22,.82,vMapUv.y)*(.29+.61*smoothstep(.032,.27,pigment.g));
      pigment=mix(pigment,vec3(.84,.9,.98),woodlandSnow*dusting);
      diffuseColor*=vec4(pigment,coverage*texel.a);
    `).replace('#include <fog_fragment>',`
      #include <fog_fragment>
      #ifdef USE_FOG
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.32*woodFade.x);
      #endif
    `)
  }
  return mat
}

// Sample the bank at fixed world stations. Both the skyline and the texture
// move with those stations, even as the leading section is recycled.
function canopy(scene,grove,side,snow){
  const count=140
  const geo=new T.PlaneGeometry(1,1,count-1,1)
  const {position,uv}=geo.attributes
  position.setUsage(T.DynamicDrawUsage)
  uv.setUsage(T.DynamicDrawUsage)
  const mat=woodlandMaterial(grove,snow,{value:new T.Vector2(310,490)},true)
  mat.color.setHex(side<0?0xbfc6bf:0xf0f0ef)
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false
  scene.add(mesh)
  let last
  const white=new T.Color(0xffffff)
  return frame=>{
    mat.userData.cloud.value=scene.userData.weather?.cloud??0
    const style=scene.userData.region
    if(style)mat.color.copy(style.leaves).lerp(white,.15).multiplyScalar((side<0?.85:1)*(.46+.54*style.brightness))
    const start=Math.floor(frame.distance/4)*4-48
    for(let i=0;i<count;i++){
      const s=start+i*4,z=s-frame.distance
      const extent=T.MathUtils.smoothstep(densityAt(s,side),.21,.65)
      const x=frame.x(z)+side*(37-extent*5+5*Math.cos(s*.053))+(side<0?-6:0)
      const y=frame.y(z)-1
      const area=sceneryAt(s)
      const height=isWaterSide(area,side)?0:(6+extent*15+2.2*Math.sin(s*.071))*woodlandAt(s)*area.density
      position.setXYZ(i,x+side*2,y+height,-z)
      position.setXYZ(i+count,x,y,-z)
      if(start!==last){
        const u=(start%144+i*4)/72+side*.37
        uv.setXY(i,u,1)
        uv.setXY(i+count,u,0)
      }
    }
    position.needsUpdate=true
    if(start!==last)uv.needsUpdate=true
    last=start
  }
}

// One indexed mesh per species. The trunk and tapered forks share the same
// draw as the lobes of the crown. Negative V selects a strip of oak bark.
export function treeGeometry(type){
  const points=[],uv=[],colors=[],indices=[]
  const pine=type===1,shrub=type===3
  const centre=[.508,.494,.463,.456][type]
  const skirt=[.153,.093,.203,.055][type]
  const radius=[.046,.028,.028,.019][type]
  function shoot(path,sides){
    let prev
    for(const [x,y,z,r] of path){
      const offset=points.length/3
      for(let i=0;i<=sides;i++){
        const a=i*Math.PI*2/sides
        const nx=Math.cos(a),nz=Math.sin(a)
        points.push(x+r*nx,y,z+r*nz)
        const light=.56+.51*Math.max(0,-nx*.84-nz*.54)+.14*y
        colors.push(light,light*.95,light*.88)
        uv.push((.47+.064*i/sides)*.25,-.052-.109*Math.min(1,y*3))
        if(prev!==undefined&&i<sides){
          const a=prev+i,b=offset+i
          indices.push(a,b,a+1,b,b+1,a+1)
        }
      }
      prev=offset
    }
  }
  shoot([[0,-.055,0,radius*1.52],[0,.044,0,radius],[0,skirt,0,radius*.92],
    [.008,.36,0,radius*.7],[-.016,.63,.023,radius*.32],[0,.82,.016,.001]],7)
  const branches=shrub?5:pine?8:6
  for(let i=0;i<branches;i++){
    const a=2.4*i+type*.72
    const base=skirt+(shrub?.042:pine?.063:.054)*i
    const reach=(pine?.32:.41)*(1-.054*i)
    const x=reach*Math.cos(a),z=reach*Math.sin(a)
    const tip=base+(pine?.12:shrub?.38:.23)
    shoot([[0,base,0,radius*.59],[x*.45,base+(tip-base)*.63,z*.45,radius*.31],[x,tip,z,.001]],4)
  }
  // Photograph the crown from two fixed axes, bent at the edges and
  // tapered in depth towards the stem. No camera-facing billboards.
  function lobe(angle,width,lift,shade){
    const steps=6
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    const offset=points.length/3
    for(let row=0;row<3;row++){
      const t=row*.5
      for(let i=0;i<=steps;i++){
        const u=i/steps
        const x=(u-centre)*width
        const z=-(.55*x*x+.057*Math.sin(t*Math.PI))
        const y=skirt+t*(1-skirt-lift)
        points.push(x*cosine+z*sine,y,z*cosine-x*sine)
        uv.push((type+.004+.992*u)*.25,skirt+t*(1-skirt))
        const illumination=shade*(.78+.31*t+.09*Math.sin(Math.PI*u))
        colors.push(illumination,illumination,illumination)
        if(row<2&&i<steps){
          const a=offset+row*(steps+1)+i,b=a+steps+1
          indices.push(a,a+1,b,a+1,b+1,b)
        }
      }
    }
  }
  lobe(0,1,0,1)
  lobe(1.53,.91,pine?.028:.069,.91)
  const geo=new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return geo
}

// The verge slopes away from the roadside. Plant the feet into that bank,
// never offset or scale a tree by its distance from the camera.
function ground(x,side,s,density){
  const edge=side>0?12.85:19.38
  const spread=Math.abs(x)
  const base=side>0?.28+(spread-18)*.064:-.12+(spread-22)*.03
  const span=spread-edge-1.55*Math.cos(s*.053)
  if(span>10)return base
  const hill=.48+Math.max(0,density)*(3.45+1.65*Math.sin(s*.102)+.36*Math.cos(s*.46))
  const slope=span<3?.23*span/3:span<7?.23+(span-3)*.115:.69+(span-7)*.103
  return Math.max(base,-.25+hill*slope)
}

export function forest(scene,atlas,grove,profile){
  const snow={value:0},range={value:new T.Vector2()}
  const back=[canopy(scene,grove,-1,snow),canopy(scene,grove,1,snow)]
  const mat=woodlandMaterial(atlas,snow,range)
  const batches=Array.from({length:4},(_,type)=>{
    const mesh=instances(scene,treeGeometry(type),mat,224)
    mesh.setColorAt(0,new T.Color())
    mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    return mesh
  })
  let seed=36578
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const cells=Array.from({length:331},()=>{
    const trees=[]
    for(const side of [-1,1]){
      for(let row=0;row<3;row++){
        const bush=row===0
        const type=bush?3:Math.floor(rng()*3)
        const height=bush?2.1+rng()*3.4:8+10*rng()
        const x=side*(15.9+row*5.25+rng()*5)+(side<0?-6.5:0)
        const width=height*(type===1?.79:.84)*(.87+rng()*.39)
        const shade=(.65+rng()*.49)*(side<0?.85:1)
        const tint=new T.Color().setRGB(shade*(.91+rng()*.21),shade*.95,shade*.83)
        trees.push({x,side,z:rng()*8,type,width,height,tint,angle:(rng()-.5)*1.46-side*.32,
          threshold:rng()*(bush?.44:.64)+.09})
      }
    }
    return trees
  })
  const tmp=new T.Object3D()
  const counts=[0,0,0,0]
  return frame=>{
    mat.userData.cloud.value=scene.userData.weather?.cloud??0
    snow.value=scene.userData.weather?.snow??0
    const style=scene.userData.region
    if(style)mat.color.copy(style.leaves).multiplyScalar(.52+.48*style.brightness)
    for(const layer of back)layer(frame)
    counts.fill(0)
    const limit=profile.compact?216:profile.mode==='ultra'?352:288
    range.value.set(limit*.68,limit)
    const base=Math.floor(frame.distance/8)
    for(let n=-6;n<=limit/8;n++){
      const cell=base+n
      const trees=cells[(cell%cells.length+cells.length)%cells.length]
      // Cache the world-space root and crown dimensions for the whole
      // passage. Leave gaps on the approach to a town to reveal the skyline.
      if(trees.station!==cell){
        trees.station=cell
        for(const tree of trees){
          const s=cell*8+tree.z,density=densityAt(s,tree.side)
          const area=sceneryAt(s)
          const cover=woodlandAt(s),bush=tree.type===3
          const densityScale=bush?.33+.67*cover:cover
          tree.active=!isWaterSide(area,tree.side)&&density*area.density*densityScale>=tree.threshold
          tree.y=ground(tree.x,tree.side,s,density*Math.min(1,area.density*1.45))
          const size=bush?.22+.78*cover:1
          tree.h=tree.height*(.77+density*.41)*size
          tree.w=tree.width*size
        }
      }
      for(const tree of trees){
        const z=cell*8+tree.z-frame.distance
        if(!tree.active||z>limit||z< -40)continue
        tmp.position.set(tree.x+frame.x(z),frame.y(z)+tree.y,-z)
        tmp.rotation.y=tree.angle-frame.yaw(z)
        tmp.scale.set(tree.w,tree.h,tree.w)
        tmp.updateMatrix()
        const i=counts[tree.type]++
        const batch=batches[tree.type]
        batch.setMatrixAt(i,tmp.matrix)
        batch.setColorAt(i,tree.tint)
      }
    }
    for(let i=0;i<4;i++){
      const batch=batches[i]
      batch.count=counts[i]
      batch.instanceMatrix.needsUpdate=true
      batch.instanceColor.needsUpdate=true
    }
  }
}
