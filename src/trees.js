import * as T from 'three'
import { instances } from './road.js'
import { urbanAt } from './route.js'
import { sceneryAt, isWaterSide } from './regions.js'

const densityAt=(s,side)=>.52+.36*Math.sin(s*.013+side)+.17*Math.sin(s*.033)

// Taper both the canopy and the planted trees in world space. At 750 m
// before the city the 645 m approach to the landmark is already clear.
// urbanAt also covers the preceding city's outskirts after a lap boundary.
const woodlandAt=s=>1-T.MathUtils.smoothstep(urbanAt(s),.04,.62)

// Alpha-test leaf cutouts, then fade only the distant silhouette. Drawing
// both faces in one pass keeps the instanced trees at one draw per species.
export function woodlandMaterial(map,snow,range,bank=false){
  const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.49,vertexColors:!bank})
  mat.transparent=true
  mat.forceSinglePass=true
  mat.userData.cloud={value:0}
  // Tree geometry stays in world space. Only the light moves with the
  // selected route, so the crown's bright edge follows the actual sun.
  mat.userData.sun={value:new T.Vector3(-.2,-.98,1)}
  mat.customProgramCacheKey=()=>bank?'woodland-skyline':'woodland-tree'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.woodlandSnow=snow
    shader.uniforms.woodlandCover=mat.userData.cloud
    shader.uniforms.fadeRange=range
    shader.uniforms.woodlandSun=mat.userData.sun
    shader.vertexShader=`
      uniform vec2 fadeRange;
      uniform vec3 woodlandSun;
      varying vec2 woodFade;
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      #ifdef USE_INSTANCING
        // An approximate radial crown normal keeps the leaf cards from
        // lighting like flat perpendicular walls in backlit conditions.
        vec2 radial=instanceMatrix[0].xz*position.x+instanceMatrix[2].xz*position.z;
        float wrap=dot(woodlandSun.xy,radial)*inversesqrt(dot(radial,radial)+.54);
        float edge=smoothstep(-.28,.97,wrap*.78+position.y*.59);
        woodFade=vec2(smoothstep(fadeRange.x,fadeRange.y,-instanceMatrix[3].z),edge*woodlandSun.z);
      #else
        woodFade=vec2(smoothstep(fadeRange.x,fadeRange.y,-position.z),0.);
      #endif
    `)
    shader.fragmentShader=`
      uniform float woodlandSnow,woodlandCover;
      varying vec2 woodFade;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 texel=texture2D(map,vec2(vMapUv.x,abs(vMapUv.y)));
      ${bank?`
        float key=texel.b-max(texel.r,texel.g);
        float coverage=1.-smoothstep(.028,.39,key);
        texel.b=min(texel.b,texel.g*.87);
        vec3 pigment=texel.rgb*vec3(1.09,1.05,.86)+vec3(.008,.009,.012);
        pigment*=mix(vec3(.48,.58,.68),vec3(1.13,1.11,1.),smoothstep(.10,.95,vMapUv.y));
      `:`
        float white=min(texel.r,min(texel.g,texel.b));
        float coverage=1.-smoothstep(.09,.45,white);
        vec3 pigment=max(vec3(.007,.009,.011),texel.rgb-.73*min(texel.b,.34));
        // Translucent yellow leaves along sun-facing crown edges, cool
        // occlusion between branches and around the feet of each tree.
        float canopy=smoothstep(.15,.94,vMapUv.y);
        float rim=woodFade.y*(.25+.75*canopy)*(1.-woodlandCover);
        pigment*=mix(.34,1.,coverage)*mix(vec3(.63,.74,.78),vec3(1.26,1.16,.96),canopy);
        pigment+=vec3(.92,.56,.14)*rim*(.026+.82*pigment.g);
        if(vMapUv.y<0.){
          coverage=1.;
          float bark=smoothstep(.047,.134,-vMapUv.y);
          pigment=clamp(texel.rgb,vec3(.022,.016,.014),vec3(.20,.15,.11))
            *mix(.23,1.,bark)*(.81+.43*woodFade.y);
        }
      `}
      pigment=mix(pigment,pigment*vec3(.54,.65,.89)+vec3(.013,.019,.032),woodlandCover);
      float dusting=smoothstep(.12,.79,vMapUv.y)*(.32+.68*smoothstep(.021,.20,pigment.g));
      pigment=mix(pigment,vec3(.84,.9,.98),woodlandSnow*dusting);
      diffuseColor*=vec4(pigment,coverage*texel.a);
    `).replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        // Let thinning foliage reveal the hillside. Dense fog in rain and
        // snow should still leave the tree line darker than the sky.
        vec3 foliage=gl_FragColor.rgb;
        #include <fog_fragment>
        float veil=1./(1.+2.8*fogFactor);
        gl_FragColor.rgb=mix(foliage,gl_FragColor.rgb,veil);
      #endif
      gl_FragColor.a=1.-woodFade.x;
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
  mesh.renderOrder=-1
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
export function treeGeometry(type,compact=false){
  const points=[],uv=[],colors=[],indices=[]
  const pine=type===1,shrub=type===3
  const centre=[.508,.494,.463,.456][type]
  const skirt=[.153,.093,.203,.055][type]
  const radius=[.039,.023,.024,.021][type]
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
        uv.push((.472+.059*i/sides)*.25,-.046-.11*Math.min(1,Math.max(0,y*4)))
        if(prev!==undefined&&i<sides){
          const a=prev+i,b=offset+i
          indices.push(a,b,a+1,b,b+1,a+1)
        }
      }
      prev=offset
    }
  }
  shoot([[0,-.095,0,radius*1.91],[0,.014,0,radius*1.38],[0,Math.min(.066,skirt*.69),0,radius],[0,skirt,0,radius*.92],
    [.008,.36,0,radius*.7],[-.016,.63,.023,radius*.32],[0,.82,.016,.001]],compact?5:7)
  const branches=shrub?5:pine?8:6
  for(let i=0;i<branches;i++){
    const a=2.4*i+type*.72
    const base=skirt+(shrub?.042:pine?.063:.054)*i
    const reach=(pine?.32:.41)*(1-.054*i)
    const x=reach*Math.cos(a),z=reach*Math.sin(a)
    const tip=base+(pine?.12:shrub?.38:.23)
    shoot([[0,base,0,radius*.59],[x*.45,base+(tip-base)*.63,z*.45,radius*.31],[x,tip,z,.001]],compact?3:4)
  }
  // Wrap the photographed leaf clusters around the structural branches.
  // Unequal offsets keep the lobes from meeting along a visible seam.
  function lobe(angle,width,lift,shade,bulge,steps){
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    const offset=points.length/3
    for(let row=0;row<3;row++){
      const t=row*.5
      for(let i=0;i<=steps;i++){
        const u=i/steps
        const x=(u-centre)*width
        const envelope=Math.sin(t*Math.PI)
        const z=bulge*(.41+envelope)*(1-2.8*x*x)-.18*x*x
        const y=skirt+t*(1-skirt-lift)+envelope*.035*Math.sin(u*9+angle)
        points.push(x*cosine+z*sine,y,z*cosine-x*sine)
        uv.push((type+.004+.992*u)*.25,skirt+t*(1-skirt))
        const illumination=shade*(.57+.53*t+.11*Math.sin(Math.PI*u))
        colors.push(illumination,illumination,illumination)
        if(row<2&&i<steps){
          const a=offset+row*(steps+1)+i,b=a+steps+1
          indices.push(a,a+1,b,a+1,b+1,b)
        }
      }
    }
  }
  lobe(0,1,0,1,.065,6)
  lobe(1.53,.91,pine?.028:.069,.91,-.071,5)
  if(!compact)lobe(-.84,.85,pine?.105:.16,.87,.13,4)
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
  let compact=profile.compact
  const snow={value:0},range={value:new T.Vector2()}
  const back=[canopy(scene,grove,-1,snow),canopy(scene,grove,1,snow)]
  const mat=woodlandMaterial(atlas,snow,range)
  const batches=Array.from({length:4},(_,type)=>{
    const mesh=instances(scene,treeGeometry(type,compact),mat,224)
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
    // Keep roots, instance buffers and draw calls intact across quality changes.
    if(compact!==profile.compact){
      compact=profile.compact
      for(const [type,mesh] of batches.entries()){
        mesh.geometry.dispose()
        mesh.geometry=treeGeometry(type,compact)
      }
    }
    mat.userData.cloud.value=scene.userData.weather?.cloud??0
    snow.value=scene.userData.weather?.snow??0
    const style=scene.userData.region
    const bearing=(frame.sunX??style?.bearing??0)-frame.heading
    mat.userData.sun.value.set(Math.sin(bearing),-Math.cos(bearing),style?.brightness??1)
    if(style)mat.color.copy(style.leaves).multiplyScalar(.52+.48*style.brightness)
    for(const layer of back)layer(frame)
    counts.fill(0)
    const limit=compact?216:profile.mode==='ultra'?352:288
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
        tmp.rotation.y=tree.angle-Math.atan(frame.yaw(z)+frame.heading)
        tmp.scale.set(tree.w,tree.h,tree.w)
        tmp.updateMatrix()
        // The root already includes the camera slope. Apply the same
        // change of basis to the crown as to nearby stationary buildings.
        const m=tmp.matrix.elements
        m[0]+=frame.heading*m[2]
        m[1]+=frame.elevation*m[2]
        m[8]+=frame.heading*m[10]
        m[9]+=frame.elevation*m[10]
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
