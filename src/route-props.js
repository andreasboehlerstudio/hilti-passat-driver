import * as T from 'three'
import { routeAt, stagesForMenu, LANDMARK_LEAD } from './route.js'
import { region, overpassAhead } from './regions.js'
import { alignment } from './road.js'

// Shared primitive batches, independent of the number of buildings.
// Window bays, roof tiles and corrugated metal are shaded in object metres.
// No atlas, downloads or per-building textures are needed.
function finishes(snow,dusk) {
  const mat=new T.MeshLambertMaterial()
  const grain=new Uint8Array(128*128)
  let seed=1059
  for(let i=0;i<grain.length;i++)grain[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24
  const strata=new T.DataTexture(grain,128,128,T.RedFormat)
  strata.wrapS=strata.wrapT=T.RepeatWrapping
  strata.magFilter=T.LinearFilter
  strata.minFilter=T.LinearMipMapLinearFilter
  strata.generateMipmaps=true
  strata.needsUpdate=true
  mat.onBeforeCompile=shader=>{
    shader.uniforms.routeSnow=snow
    shader.uniforms.routeDusk=dusk
    shader.uniforms.routeStrata={value:strata}
    shader.vertexShader=`
      attribute float finish;
      varying vec3 localMetres;
      varying vec3 localFace;
      varying vec3 span;
      varying float surfaceKind;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      localMetres=position*span;
      localFace=normal;
      surfaceKind=finish;
      // Collapse the upper pair of gable vertices under the pitched roof.
      if(finish==9.)transformed.x*=.5-position.y;
      // Bow sections use the shared box batch, tapering to a slim stem.
      if(finish==11.)transformed.x*=.59-.82*position.z;
      if(finish==8.){
        float ragged=sin(21.*position.x+17.*position.z+11.*position.y);
        // Long, tapering cypresses have a broad skirt and a narrower crown.
        float taper=span.y>9.?1.-.70*position.y:1.;
        transformed.xz*=taper*(1.+.135*ragged);
        transformed.y+=.034*ragged;
      }
      if(finish==12.){
        // Slope the orchard terrace back into the hillside.
        transformed.xz*=vec2(1.)+(.5-position.y)*vec2(.31,.14);
      }
    `)
    shader.fragmentShader=`
      varying vec3 localMetres;
      varying vec3 localFace;
      varying vec3 span;
      varying float surfaceKind;
      uniform float routeSnow,routeDusk;
      uniform sampler2D routeStrata;
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=localMetres;
      float kind=floor(surfaceKind+.5);
      float u=abs(localFace.x)>.6?p.z:p.x;
      float height=clamp(p.y/span.y+.5,0.,1.);
      if(kind==1. && abs(localFace.y)<.5){
        // Bays divide evenly into this building. A double-height podium,
        // inset spandrels, a dark soffit and the reflection of neighbouring
        // blocks give the window wall depth from a single draw.
        float width=abs(localFace.x)>.6?span.z:span.x;
        float variant=fract(span.y*.137);
        float columns=floor(width/(1.63+.87*variant));
        vec2 st=vec2((u/width+.5)*columns,height*floor(span.y/3.37));
        vec2 aa=clamp(fwidth(st),.005,1.);
        vec2 q=fract(st);
        vec2 halfPane=vec2(.46-.1*variant,.41-.14*variant);
        vec2 panes=1.-smoothstep(halfPane-aa*.5,halfPane+aa*.5,abs(q-.5));
        vec2 cell=floor(st);
        float hash=fract(52.982*fract(dot(cell,vec2(.06711056,.00583715))+variant));
        float horizon=.32+.14*sin(floor(cell.x*.4)*24.+variant*57.);
        float view=smoothstep(horizon-.065,horizon+.07,height);
        vec3 sky=mix(vec3(.23,.36,.48),vec3(.14,.20,.32),routeDusk);
        vec3 glass=mix(vec3(.04,.066,.087),sky,view)*(.63+.18*hash+.23*height);
        float trim=1.-smoothstep(.032-aa.x*.55,.032+aa.x*.55,abs(q.x-.5));
        float reveal=smoothstep(.86-aa.y*.5,.92+aa.y*.5,q.y);
        float inset=panes.x*panes.y*(1.-.44*trim);
        // Vary the blind height and depth along each bay without changing
        // geometry or creating more draw calls for the office district.
        float detailed=1.-smoothstep(.24,.81,max(aa.x,aa.y));
        float shutter=smoothstep(.67+.26*hash-aa.y,.76+.26*hash+aa.y,q.y);
        float edge=smoothstep(.05,.23+aa.x,q.x);
        glass*=1.-detailed*(.38*shutter+.27*(1.-edge));
        glass+=vec3(.17,.067,.042)*routeDusk*view*view*(1.-height);
        float lamps=max(routeDusk,.48*routeSnow);
        if(hash>.94-.22*lamps) {
          glass=mix(vec3(.35,.235,.12),vec3(.58,.47,.29),fract(hash*283.));
          totalEmissiveRadiance+=glass*(1.1-.62*shutter*detailed)*inset*lamps;
        }
        // A washed strip of reflected skyline is strongest near the
        // horizon. The glass panes keep a cool edge even in golden light.
        diffuseColor.rgb=mix(diffuseColor.rgb,glass,inset);
        diffuseColor.rgb*=(1.-.41*reveal)*mix(.44,1.,smoothstep(.0,.32,height));
        diffuseColor.rgb*=.57+.43*smoothstep(.01,.65,span.y*.5-p.y);
      }else if(kind==2. || kind==3.){
        float axis=kind>2.5?p.z:u;
        float stripes=sin(axis*18.)*(1.-smoothstep(.06,.32,fwidth(axis)));
        diffuseColor.rgb*=.91+.14*stripes;
        if(kind==3.){
          float tile=fract(p.x*2.35);
          float seam=smoothstep(.75,1.,tile)*(1.-smoothstep(.08,.31,fwidth(p.x)));
          diffuseColor.rgb*=1.-.46*seam;
        }else{
          diffuseColor.rgb*=.62+.38*smoothstep(.0,.47,height);
        }
      }else if(kind==6. || kind==9.){
        float plaster=texture2D(routeStrata,vec2(u,p.y)*.035).r;
        float shelter=smoothstep(.52,1.,height);
        diffuseColor.rgb*=(.86+.25*plaster)*(1.-.47*shelter);
      }else if(kind==7.){
        // Recessed glass on chalet windows and ship decks.
        float extent=abs(localFace.x)>.6?span.z:span.x;
        float window=(u+extent*.5)*floor(1.+extent*.54)/extent;
        float frame=1.-smoothstep(.022,.069,abs(fract(window)-.5));
        float line=frame*(1.-smoothstep(.15,.55,fwidth(window)));
        vec3 glass=mix(vec3(.024,.042,.058),vec3(.21,.32,.41),height);
        diffuseColor.rgb=glass*(1.-line*.68);
        totalEmissiveRadiance+=vec3(.69,.34,.11)*routeDusk*height;
      }else if(kind==8.){
        vec2 leaf=vec2(p.x+p.z,p.y);
        float grove=texture2D(routeStrata,leaf*.021).r;
        float vein=texture2D(routeStrata,leaf*.084).r;
        float roots=smoothstep(.0,.75,height+.16*grove);
        diffuseColor.rgb*=(.24+.92*grove+.59*vein)*(.28+.99*roots+.23*localFace.y);
        diffuseColor.rgb+=vec3(.029,.033,.011)*vein*roots;
      }else if(kind==12.){
        vec2 field=abs(localFace.y)>.5?p.xz:vec2(u,p.y);
        float rock=texture2D(routeStrata,field*vec2(.021,.048)).r;
        float sediment=texture2D(routeStrata,field*vec2(.003,.011)).r;
        float ivy=smoothstep(.31,.74,sediment+.44*(rock-.5));
        vec3 soil=diffuseColor.rgb*(.46+.72*rock+.38*sediment);
        diffuseColor.rgb=mix(soil,soil*vec3(.48,.78,.46),ivy)*(.41+.58*height);
      }else if(kind==10.){
        // A damp plinth, irregular runoff marks and wide concrete joints.
        vec2 wall=vec2(u,p.y);
        float stain=texture2D(routeStrata,wall*vec2(.026,.002)).r;
        float seam=abs(fract((u+.32)/4.)-.5)*4.;
        float crack=(1.-smoothstep(.025,.075,seam))*(1.-smoothstep(.08,.33,fwidth(u)));
        diffuseColor.rgb*=mix(.48,.93,height)*(.83+.34*stain-.31*crack);
      }else if(kind==5.){
        // Deformed sediment bands, vertical runoff and fine scree. Filter
        // in texture space so the far face does not shimmer at speed.
        vec2 st=vec2(p.z+.7*p.x,p.y-.08*p.z+.06*p.x);
        float erosion=texture2D(routeStrata,st*vec2(.0028,.00054)).r;
        st.y+=erosion*2.7+.51*sin(.34*st.x);
        float strata=texture2D(routeStrata,st*vec2(.0018,.009)).r;
        float grit=texture2D(routeStrata,st*.038).r;
        float ledge=smoothstep(.48,.84,strata+.24*(grit-.5));
        // Forested shoulders, strata and shaded fissures share the same
        // three filtered noise samples, even on the compact terrain.
        float cover=smoothstep(.52,.92,localFace.y+.52*erosion+.26*grit-.26*ledge);
        float crease=smoothstep(.19,.62,erosion+.22*(strata-.5));
        vec3 shale=diffuseColor.rgb*(.43+.64*grit+.56*ledge)*(.46+.72*crease);
        vec3 scrub=vec3(.044,.067,.024)*(.12+1.55*grit+.31*strata);
        diffuseColor.rgb=mix(shale,scrub,cover)*(.35+.72*height);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.75,.81),routeSnow*ledge*.32);
      }else if(kind==4.){
        totalEmissiveRadiance+=diffuseColor.rgb*(.25+2.*routeDusk);
      }
      float top=smoothstep(.35,.91,localFace.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.86,.92),routeSnow*.84*top);
    `).replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        // Keep foothill rock darker than the distant ridge. Compress the
        // haze smoothly, without a hard edge or a change to nearby stone.
        vec3 surface=gl_FragColor.rgb;
        #include <fog_fragment>
        if(kind==5.)gl_FragColor.rgb=mix(surface,gl_FragColor.rgb,1./(1.+4.6*fogFactor));
      #endif
    `)
  }
  return mat
}

const timber=0x594132, siding=0xead7b4, clay=0x944932, slate=0x454954
const steel=0x696e73, chalk=0xd4d3c9, graphite=0x343b44, rust=0x9d4534
const box=0, pole=1, boulder=2, spindle=3, outcrop=4
// A broad skirt below terrain, stepped shoulders and a ragged crest.
// Vertices on both sides of the cylinder seam follow the same displacement.
function rockFace(compact){
  const geo=new T.CylinderGeometry(.24,.5,1,compact?13:19,compact?6:9)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),t=pos.getY(i)+.5
    const a=Math.atan2(z,x)
    const ridge=.13*Math.sin(5*a+.83*t)+.06*Math.sin(11*a-3*t)
    const r=(1+ridge+.067*Math.sin(t*23+4*a)+.034*Math.cos(a*17+t*31))*(1-.66*t**4)
    const y=t-.5+t*(.046*Math.sin(3*a)+.035*Math.cos(8*a+3*t))
    pos.setXYZ(i,x*r+.085*t*t,y,z*r+.043*t)
  }
  geo.computeVertexNormals()
  return geo
}
const stride=224,offset=158
const up=new T.Vector3(0,1,0)

// All transforms below are generated once in the station's tangent frame.
// A station spans -112..112 m longitudinally and has its own seeded layout.
function station(number,compact) {
  const s=number*stride+offset
  const leg=routeAt(s)
  const {type}=region(leg.city)
  let seed=(Math.imul(number+3,13013)^Math.imul(leg.index+17,2654435761))>>>0
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pick=list=>list[Math.floor(rand()*list.length)]
  const objects=[],rotors=[]
  const temp=new T.Object3D()
  let parts=objects
  let base=new T.Matrix4()
  function place(x,y,z,angle=0) {
    base=new T.Matrix4().makeRotationY(angle).setPosition(x,y,z)
  }
  function save(shape,color,finish=0) {
    temp.updateMatrix()
    parts.push({shape,color:new T.Color(color),finish,matrix:new T.Matrix4().multiplyMatrices(base,temp.matrix)})
  }
  function block(x,y,z,w,h,d,color,shape=box,roll=0,finish=0) {
    temp.position.set(x,y+h*.5,z)
    temp.scale.set(w,h,d)
    temp.rotation.set(0,0,roll)
    save(shape,color,finish)
  }
  function beam(x,y,z,X,Y,Z,width,color,depth=width) {
    const dir=new T.Vector3(X-x,Y-y,Z-z)
    temp.position.set((x+X)/2,(y+Y)/2,(z+Z)/2)
    temp.scale.set(width,dir.length(),depth)
    temp.quaternion.setFromUnitVectors(up,dir.normalize())
    save(box,color)
  }

  function windmill(x,z,h) {
    const angle=(x<0?.29:-.29)+.22*rand()
    place(x,0,z,angle)
    block(0,-6,0,5.6,8,5.6,steel,pole)
    block(0,0,0,3.8,h,3.8,chalk,pole)
    block(0,h*.78,0,3.89,1.3,3.89,rust,pole)
    block(0,h-2,-.8,4,4,8,chalk)
    block(0,h+2,-2,.6,.62,.6,rust,box,0,4)
    block(0,h-2.45,3.98,4.9,4.9,4.9,chalk,boulder)
    const hub=base.clone().multiply(new T.Matrix4().makeTranslation(0,h,4.4))
    const spin={hub,phase:rand()*6.28,rate:.76+rand()*.32,parts:[]}
    rotors.push(spin)
    parts=spin.parts
    const radius=h*.46
    for(let i=0;i<3;i++){
      base=new T.Matrix4().makeRotationZ(i*2*Math.PI/3)
      beam(0,0,0,0,radius*.24,0,1.32,chalk,.91)
      beam(0,radius*.21,0,.84,radius*.60,0,2.1,chalk,.51)
      beam(.84,radius*.59,0,1.2,radius*.91,0,1.33,chalk,.4)
      beam(1.2,radius*.9,0,1.3,radius,0,.91,rust,.36)
    }
    parts=objects
  }

  function windpark(side) {
    windmill(side*(61+rand()*17),32,48+rand()*12)
    windmill(side*(108+rand()*21),-39,52+rand()*16)
    if(!compact)windmill(side*174,18,57)
  }

  function chalet(x,z,southern=false) {
    place(x,3,z,Math.sign(x)*(-.35-rand()*.39))
    const plaster=southern?pick([0xe3bd89,0xe8cda2,0xdfb683]):siding
    const roof=southern?clay:pick([0x4b3935,0x6a4536,0x423e3e])
    block(0,-7,0,16,8,12,0x958877,box,0,10)
    block(0,1,0,16,8,12,plaster,box,0,6)
    block(0,8.94,0,16,.75,12.12,timber)
    block(0,9.16,0,15.2,3.54,11.98,southern?plaster:timber,box,0,9)
    // The true gable now meets a ridge, projecting fascia and rain gutters.
    block(0,12.6,0,.49,.35,15.36,roof)
    block(0,.82,0,16.35,.28,12.35,0x68594d)
    for(const dir of [-1,1]){
      block(dir*4.75,10,0,10.82,.52,15.1,roof,box,-dir*.472,3)
      block(dir*9.47,7.53,0,.25,.35,15.18,timber)
      block(dir*8.01,1,0,.18,7.96,12.18,timber)
      beam(0,12.48,7.51,dir*9.67,7.53,7.51,.27,timber,.28)
      block(dir*8.25,.25,5.75,.16,7.56,.16,steel,pole)
    }
    block(4,8,-2,1.1,5,1.1,plaster)
    block(4,13,-2,1.28,.34,1.28,roof)
    block(0,10,6.03,1.7,1.8,.12,graphite)
    for(const f of [0,1]) {
      const y=1.65+f*3.86
      for(const wx of [-6,-3,0,3,6]){
        block(wx,y,6.08,1.46,2.15,.19,0x233440,box,0,7)
        if(!compact)block(wx,y-.12,6.18,1.83,.18,.38,0xcac1ab)
        block(wx,y,6.22,.11,2.11,.12,siding)
        if(southern)for(const d of [-1,1])block(wx+d*.99,y,6.1,.48,2.17,.19,0x41574c)
      }
      for(const wz of [-4,0,4])block(-Math.sign(x)*8.12,y,wz,.14,2.2,1.68,graphite,box,0,7)
    }
    if(!southern){
      for(const mx of [-7.8,-4.52,-1.5,1.5,4.52,7.8])block(mx,1,6.08,.24,7.88,.18,timber)
      block(0,4.53,6.47,16.9,.45,2.75,timber)
      for(let j=0;j<=21;j++)block(j*.77-8.1,4.96,7.65,.5,1.04,.22,timber)
      block(0,5.95,7.65,16.88,.21,.31,timber)
      for(const w of [-5,0,5])block(w,5.9,7.87,2.8,.44,.49,0x932e27)
    }
  }

  function crags(side) {
    const count=compact?5:7
    place(side*70,0,-8)
    for(let j=0;j<count;j++){
      const t=j/(count-1),ridge=Math.sin(t*Math.PI)
      const high=6+ridge*(8+rand()*9)+rand()*4
      const x=side*(rand()*17-4)
      const z=t*130-65+rand()*8
      const stone=pick([0x645e55,0x514f48,0x5c5952,0x5e5e58])
      block(x,-10,z,45+rand()*16,high+10,47+rand()*17,stone,outcrop,0,5)
      block(x-side*17,-7,z+5,35,10+high*.36,42,0x505348,outcrop,0,5)
    }
  }

  function grove(side,vineyard) {
    place(side*54,0,8,side*.13)
    block(0,-7,0,45,11,101,vineyard?0x767642:0x958457,box,0,12)
    const count=compact?5:8
    for(let i=0;i<count;i++){
      const x=i*5-17
      if(vineyard) {
        for(const z of [-27,13,39]){
          block(x,4.45,z,2.65,2.8,z===-27?42:19,pick([0x485a2c,0x5c692f,0x6b712e]),box,0,8)
          for(const d of [-1,1])block(x,4,z+d*(z===-27?21:10),.28,3.68,.29,timber)
        }
      } else {
        for(let j=0;j<7;j++){
          const z=j*13-42+rand()*3
          const a=x+rand()
          block(a,3,z,.64,4,.78,timber,pole,rand()*.26)
          block(a,5.6,z,5.36,3.5+rand()*1.7,5.84,pick([0x626c4c,0x586348,0x797e54]),boulder,0,8)
        }
      }
    }
    for(let i=0;i<7;i++){
      const h=12+rand()*6
      const x=-side*18.6,z=37-i*12.7
      block(x,3,z,.53,4,.5,timber,pole)
      block(x,5,z,3.25,h,3.25,pick([0x263e2c,0x354932,0x263727]),spindle,(rand()-.5)*.097,8)
    }
  }

  // Port handling cranes stand on solid quays with an open waterside face.
  function harbour(side) {
    place(side*64,0,0)
    block(0,-10,0,50,12,152,0x646363,box,0,10)
    for(let k=-65;k<=65;k+=13){
      block(-side*24.94,-1.7,k,1.5,3.8,1.25,graphite)
      block(-side*23.35,2,k,.86,.61,.86,0xd18d35,pole)
    }
    block(-side*24.9,1,0,1.3,1.6,151,0x928779)
    const paint=pick([0x9d4731,0x46656b,0xb47334,0x315e69])
    for(const z of [-38,33]) {
      for(const d of [-1,1]){
        for(const a of [-1,1]){
          beam(a*12,2,z+d*6,a*7,23,z+d*6,1.86,paint)
          block(a*12,2,z+d*6,3,2,4,steel)
        }
        beam(-7,23,z+d*6,7,23,z+d*6,2.4,paint)
        beam(4*side,22,z+d*6,-4*side,45,z+d*6,1.49,paint)
        beam(-7*side,23,z+d*6,-4*side,45,z+d*6,1.38,paint)
        beam(24*side,25,z+d*6,-4*side,45,z+d*6,.39,graphite)
        beam(-4*side,45,z+d*6,-37*side,27,z+d*6,.34,graphite)
        beam(-4*side,45,z+d*6,-23*side,26,z+d*6,.27,graphite)
        beam(-7*side,24,z+d*6,-37*side,27,z+d*6,1.39,paint)
      }
      block(7*side,23,z,35,2.41,13,paint)
      block(15*side,25,z,12,4.8,11,chalk,box,0,2)
      block(-4*side,44,z,2,1.8,14,paint)
      block(-10*side,19,z,4,4,8,0x456071)
      for(const d of [-1,1])beam(-20*side,25,z+d*4,-20*side,12,z+d*4,.19,graphite)
      block(-20*side,11,z,3,1,12,0xc17e34)
    }
    const colors=[0x903d2a,0x775548,0x284859,0x4e6766,0xb78a53,0x536045,0xaca89b]
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const count=1+Math.floor(rand()*3)
      for(let k=0;k<count;k++)block(11*side,2.04+2.84*k,i*13+j*3-24,12,2.78,2.87,pick(colors),box,0,2)
    }
  }

  function ship(side) {
    place(side*(66+rand()*36),0,-20,.18*side)
    for(const [y,w,h,color] of [[-6,15,7,0x75392e],[1,15.2,5,0x283e45],[6,15.5,.4,chalk]]){
      block(0,y,-4.75,w,h,76.5,color)
      block(0,y,38.375,w,h,9.25,color,box,0,11)
    }
    for(let j=0;j<3;j++){
      block(0,6.4+j*3.1,-2,14-j,3.2,71-j*6,chalk)
      block(0,7.44+j*3.1,-2,14.2-j,.97,71.25-j*6,0x254556,box,0,7)
      block(0,8.91+j*3.1,-2,14.68-j,.25,71.68-j*6,0x9eaead)
    }
    block(0,15,18,11,3,14,chalk)
    block(0,16.3,18,11.3,1.3,14.2,graphite,box,0,7)
    for(const dir of [-1,1]){
      block(dir*7.45,7.47,-4,.12,.17,74,steel)
      for(let j=0;j<=6;j++)block(dir*7.45,6.4,-41+j*(74/6),.14,1.1,.14,steel)
      beam(dir*7.45,7.54,33,dir*1.17,7.54,42.84,.17,steel)
      block(dir*1.17,6.4,42.84,.32,1.29,.32,dir===1?0x2d945b:0xaf3723,pole,0,4)
    }
    block(0,15,-18,5,7,8,rust)
    block(0,21,-18,5.25,2,8.2,graphite)
    block(0,18,16,.47,8,.49,steel)
    block(0,24,16,5.9,.4,.45,chalk)
  }

  function beacon(side) {
    place(side*66,0,-13)
    for(let i=0;i<20;i++)block(rand()*44-22,-7,rand()*41-20,14+rand()*9,10+rand()*4,21,pick([0x746e63,0x645c54,0x4c4947]),boulder)
    block(0,2,0,9,28,9,chalk,pole)
    block(0,16,0,9.12,6,9.12,rust,pole)
    block(0,30,0,12,1.3,12,graphite,pole)
    block(0,31,0,7.5,4,7.5,0xe3c68a,pole,0,4)
    block(0,35,0,9,1.8,9,rust,pole)
    block(0,36,0,7,4,7,rust,spindle)
    block(0,39,0,.24,4,.26,steel)
    for(const dx of [-3,0,3])block(dx,31,3,.32,4,.4,graphite)
    block(10,3,-3,14,7,11,chalk)
    block(10,10,-3,15,1.5,12,rust)
  }

  function cableBridge() {
    // All stays remain outboard of the full motorway section, including
    // counterflow and roadside signs. The only crossbeam is 42 m up.
    place(-3.25,0,0)
    const concrete=pick([0xb4b3ad,0xbfc4c1,0xc3b39f])
    const wire=pick([0xb7b9b8,0xc3a777,0xa4a8a9])
    const h=57+rand()*13
    for(const dir of [-1,1]){
      const x=dir*28.5
      block(x,-11,0,9.6,15,13,0x736f6d,box,0,10)
      block(x,3.78,0,10.22,.62,13.55,concrete)
      block(dir*11.54,h+.43,0,.57,.45,.57,0xea5126,pole,0,4)
      beam(x,2,0,dir*11.5,h,0,3.8,concrete,5.3)
      block(dir*11.55,h-.43,0,4,.86,5.3,graphite)
      for(const dz of [-1,1]){
        const count=compact?8:12
        for(let i=0;i<count;i++){
          const t=i/(count-1)
          const y=h-3-26*t
          const at=dir*(28.5-17*(y-2)/(h-2))
          const z=dz*(94-69*t)
          beam(at,y,0,x,1,z,.23,wire)
          block(x,.55,z,.9,1.15,1.42,steel)
        }
      }
      block(x,-.78,0,2.2,1.89,192,concrete)
      for(const z of [-90,-47,47,90])block(x,-8,z,1.9,8,3.8,steel)
    }
    block(0,42,0,35,2.58,4.3,concrete)
    block(0,41.68,0,34,.4,4.1,steel)
  }

  function industrial(side) {
    place(side*68,0,0,-side*.08)
    block(0,-8,0,70,10,101,0x746e62,box,0,10)
    block(7,2,0,38,19,53,0x88887e,box,0,2)
    block(7,20.8,0,39,1.2,54,slate)
    for(let i=0;i<4;i++){
      const x=-27+13*i
      block(x,2,34,11,15,11,chalk,pole)
      block(x,15,34,11.4,1.18,11.4,steel,pole)
      block(x,16,34,11,4,11,0xa89984,boulder)
    }
    for(const x of [-19,0]){
      const h=45+rand()*18
      block(x,2,-33,6,h,6,0x917865,pole)
      for(let i=0;i<4;i++)block(x,h-19+i*5,-33,6.15,5,6.15,i%2?chalk:rust,pole)
      block(x,h+1,-33,6.67,1,6.67,slate,pole)
    }
    for(let k=0;k<4;k++){
      block(-20+k*9,2,30,1,6,.86,steel)
      block(-20+k*9,8,20,.96,1.37,21,0x6a726a)
    }
  }

  // Roadside lighting is part of each stationary city cell. Solve the
  // world-space shoulder once and transform it into the station's frame.
  // Lamp housings and short galvanized arms reuse the existing box batch.
  function streetLights(){
    const road=alignment(s)
    const stationAngle=Math.atan(road.heading)
    const inverse=new T.Matrix4().makeRotationY(stationAngle)
    const bridge=overpassAhead(s-120)-120
    for(const z of [-84,-28,28,84]){
      if(Math.abs(z-bridge)<9)continue
      for(const dir of [-1,1]){
        const edge=dir<0?-21.65:15.15
        const local=new T.Vector3(road.x(z)+road.heading*z+edge,road.y(z)+road.elevation*z,-z)
        local.applyMatrix4(inverse)
        place(local.x,local.y,local.z,stationAngle-Math.atan(road.yaw(z)+road.heading))
        block(0,-.55,0,.24,10.36,.24,steel)
        if(!compact){
          block(0,-.5,0,.53,1.77,.53,graphite)
          block(0,1.03,0,.37,.31,.37,steel)
        }
        beam(0,9.69,0,-dir*1.31,10.31,0,.15,steel)
        block(-dir*1.86,10.2,0,1.27,.23,.49,graphite)
        block(-dir*1.89,10.13,0,1.16,.104,.465,0xffdca2,box,0,4)
      }
    }
  }

  function offices(side) {
    const n=compact?2:3
    for(let i=0;i<n;i++){
      const h=22+rand()*42+(i===0?13:0)
      const tone=pick([0x969187,0xadb3af,0x91857e,0x67696b,0xbeb39b])
      const variant=Math.floor(h*13)%3
      place(side*(53+i*23+rand()*12),0,(i-1)*46,-side*(.06+.23*variant))
      block(0,-5,0,27,h+5,23,tone,box,0,1)
      block(0,h,0,27.7,.93,23.7,slate)
      if(variant===0){
        block(4,h,4,11,4,8,steel,box,0,2)
        block(-6,h,-6,.43,11,.43,steel)
      }else if(variant===1){
        block(1,h,0,21,6.8,18,tone,box,0,1)
        block(1,h+6.8,0,22,.55,19,graphite)
      }else{
        block(0,h+.93,1,27.54,.56,22,graphite)
        for(const x of [-7,7])block(x,h,-2,7,2.1,13,slate,box,0,2)
      }
      // A retaining wall and a planted terrace meet the raised motorway
      // verge, including on the downhill side of the district.
      block(0,-8,0,41,11.44,38,0x726f68,box,0,10)
      block(0,3.44,0,41.42,.24,38.44,slate)
      for(const az of [-1,1]){
        block(-side*18.56,3.5,az*9.15,2.4,1.52,16.9,0x3c522b,box,0,8)
      }
      block(0,-6,0,34,14,30,0x8e857c,box,0,1)
      block(0,8,0,35,1,31,graphite)
      // Dark roof reveals, a glazed stairwell and rhythmically spaced
      // spandrels distinguish the tall slabs from their retail podium.
      block(0,h-.84,0,27.28,.84,23.28,graphite)
      const corner=(variant===2?side:-side)*11.38
      block(corner,9,10.9,3.38,h-5,4.32,0x627788,box,0,1)
      block(corner,h+4,10.9,3.71,.56,4.65,graphite)
      block(0,5.02,16,15,.53,3.48,steel)
      for(const x of [-6.75,6.75])block(x,-1,16.9,.45,6.13,.45,steel,pole)
      for(const x of [-12.87,12.87])block(x,8,11.66,.86,h-6,.89,tone)
      if(!compact){
        for(let l=18;l<h-6;l+=13.4)block(0,l,0,27.56,.39,23.56,slate)
        for(const z of [-11,11])block(-side*13.4,8,z,.8,h-7,.96,tone)
        for(const z of [-5,1,7])block(side*7,h,z,4.2,2.35,4,0xa0a5a9,box,0,2)
      }
    }
  }

  // Keep the entire cell out of the approach. A bridge reaches 112 m
  // from its station, plus up to 33 m of longitudinal offset on a bend.
  // Protect the back of the preceding city too, including across laps.
  const reach=145
  const fromStart=leg.progress*stagesForMenu[leg.index].length
  // Choose the bridge span only when no concrete overpass crosses its stays.
  const side=(number+leg.index)%2===0?1:-1
  const roadBridge=Math.abs(517.5-((s+164)%1035))
  const clear=roadBridge>119
  const first=fromStart<80+reach-LANDMARK_LEAD+stride
  const phase=(number+leg.index)%5
  if(leg.remaining>LANDMARK_LEAD+645+reach && fromStart>80+reach-LANDMARK_LEAD) {
    switch(type){
      case 'coast':
        if(clear&&(first||phase===1||phase===2))cableBridge()
        else if(leg.city==='Zürich'){
          chalet(-43,7)
          if(phase%2)ship(1)
        } else if(phase===3)ship(1)
        else if(leg.city==='Barcelona')grove(-1,false)
        else if(phase===0&&leg.city==='Kopenhagen')windpark(-1)
        else beacon(1)
        break
      case 'port':
        if(!first&&phase===4&&clear)cableBridge()
        else if(!first&&phase===2)beacon(-side)
        else {
          harbour(side)
          if(first||phase===3)ship(-side)
        }
        break
      case 'river':
        if(clear&&(first||phase===0||phase===4))cableBridge()
        else if(phase===2)ship(1)
        else if(leg.city==='Potsdam'||leg.city==='Schwerin')chalet(-46,-7)
        else if(phase===1)offices(-1)
        else chalet(-49,-7,true)
        break
      case 'plain':
        if(first||phase===1||phase===4)windpark(side)
        else if(phase===2)industrial(-side)
        else chalet(side*46,7)
        break
      case 'alps':
        if(first||phase!==1)crags(-side)
        if(first||phase%2)chalet(side*44,10)
        break
      case 'south':case 'vine':
        grove(side,type==='vine')
        if(first||phase!==4)chalet(-side*42,-5,true)
        else windpark(-side)
        break
      case 'city':
        streetLights()
        if(!first&&phase===3)industrial(side)
        else {
          offices(side)
          if(first||phase===1)offices(-side)
        }
        break
      default:
        if(leg.city==='Saarbrücken'||phase===3)industrial(side)
        else if(phase===1||phase===4)crags(-side)
        else chalet(side*42,0)
    }
  }
  return {number,s,objects,rotors}
}

// alignment() subtracts a tangent from both the road's centreline and
// grade. Apply this same view transform once to the entire landscape,
// leaving each building's dimensions, window grid and azimuth fixed.
export function roadView(matrix,frame){
  return matrix.set(
    1,0,frame.heading,0,
    0,1,frame.elevation,0,
    0,0,1,0,
    0,0,0,1
  )
}

// Place objects in camera-relative world metres before applying roadView.
// Recover the station's absolute slope instead of turning it with the player.
export function stationPose(matrix,frame,z){
  const angle=Math.atan(frame.yaw(z)+frame.heading)
  return matrix.makeRotationY(-angle).setPosition(
    frame.x(z)+frame.heading*z,
    frame.y(z)+frame.elevation*z,
    -z
  )
}

export function createRouteProps(scene,profile) {
  let compact=profile.compact
  const snow={value:0},dusk={value:0}
  const material=finishes(snow,dusk)
  const shapes=[new T.BoxGeometry(),new T.CylinderGeometry(.5,.5,1,10),
    new T.DodecahedronGeometry(.5,0),new T.SphereGeometry(.5,7,5),rockFace(compact)]
  const capacity=[960,384,384,64,70]
  function withFinish(geometry,i){
    return geometry.setAttribute('finish',new T.InstancedBufferAttribute(new Float32Array(capacity[i]),1))
  }
  const batches=shapes.map((geometry,i)=>{
    const mesh=new T.InstancedMesh(withFinish(geometry,i),material,capacity[i])
    mesh.count=0
    mesh.frustumCulled=false
    mesh.matrixAutoUpdate=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return mesh
  })
  const slots=new Array(5)
  const local=new T.Matrix4(),matrix=new T.Matrix4(),hub=new T.Matrix4(),rot=new T.Matrix4()
  let changed=false,previousStart=-1,previousEnd=-1
  function write(parts,transform) {
    for(const obj of parts) {
      const mesh=batches[obj.shape]
      const i=mesh.count++
      mesh.setMatrixAt(i,matrix.multiplyMatrices(transform,obj.matrix))
      if(changed){
        mesh.setColorAt(i,obj.color)
        mesh.geometry.attributes.finish.setX(i,obj.finish)
      }
    }
  }
  return (frame,run)=>{
    snow.value=scene.userData.weather?.snow??0
    dusk.value=scene.userData.region?.dusk??0
    // Include the longest quay and cable run beyond the camera's far plane.
    const start=Math.max(0,Math.ceil((frame.distance-150-offset)/stride))
    const end=Math.floor((frame.distance+765-offset)/stride)
    changed=start!==previousStart||end!==previousEnd
    if(compact!==profile.compact){
      compact=profile.compact
      const rocks=batches[outcrop]
      rocks.geometry.dispose()
      rocks.geometry=withFinish(rockFace(compact),outcrop)
      // Rebuild every cached station, including its material assignments,
      // even if the driver is still in the same stretch of road.
      slots.fill(undefined)
      changed=true
    }
    previousStart=start
    previousEnd=end
    for(const mesh of batches)mesh.count=0
    for(let i=start;i<=end;i++){
      const index=i%slots.length
      if(slots[index]?.number!==i)slots[index]=station(i,compact)
      const item=slots[index]
      const z=item.s-frame.distance
      stationPose(local,frame,z)
      write(item.objects,local)
      for(const wheel of item.rotors){
        const angle=wheel.phase+wheel.rate*run.tick/60
        hub.multiplyMatrices(local,wheel.hub).multiply(rot.makeRotationZ(angle))
        write(wheel.parts,hub)
      }
    }
    for(const mesh of batches) {
      mesh.visible=mesh.count!==0
      if(!mesh.visible)continue
      roadView(mesh.matrix,frame)
      mesh.matrixWorldNeedsUpdate=true
      mesh.instanceMatrix.needsUpdate=true
      if(changed){
        mesh.instanceColor.needsUpdate=true
        mesh.geometry.attributes.finish.needsUpdate=true
      }
    }
  }
}
