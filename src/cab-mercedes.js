// The forward hatch and bumper wrap around the same shell in all tiers.
// No textures: the star, chrome ledges and matrix lamps share the cab meshes.
const rubber=0x101419, black=0x080b10, glass=0x172532
const steel=0x515e69, alloy=0xb3c0c9, chrome=0xeef5fa
const sides=[-1,1]

function emblem({matte,shiny,compact},nose,mid){
  const n=mid?14:compact?22:36
  const y=1.462
  const z=nose(0,y,.051)[2]
  const at=(a,r,d)=>[r*Math.sin(a),y+r*Math.cos(a),z-d]
  const ring=(batch,color,r0,r1,d0,d1)=>batch.grid(color,n,1,(u,v)=>at(u*Math.PI*2,
    v?r1:r0,v?d1:d0),true)
  // Recessed air intake, bevel, and a polished annulus around the star.
  if(!mid)ring(matte,0x353c42,.218,.256,.004,-.027)
  ring(matte,black,0,.228,.005,.005)
  ring(shiny,chrome,.201,.226,.025,.02)
  if(!compact){
    ring(shiny,steel,.222,.237,.02,.004)
    ring(shiny,alloy,.188,.201,.006,.025)
  }
  for(let i=0;i<3;i++){
    const a=2*Math.PI*i/3
    const hub=[0,y,z-.045],tip=at(a,.214,.022)
    // Each spoke has two faces meeting at a raised ridge.
    for(const s of sides){
      const foot=at(a+s*Math.PI/3,.034,.018)
      shiny.quad(s>0?chrome:alloy,hub,tip,at(a+s*.039,.188,.018),foot,s<0)
    }
  }
}

// Chrome model lettering on the hatch. Skip subpixel strokes on phones.
function nameplate(shiny,nose){
  for(const [i,c] of [...'ACTROS L'].entries()){
    const point=(u,v)=>nose(-.47-i*.054-u*.044,1.699+v*.061,.015)
    const bar=(x,y,w,h,dx=0)=>shiny.quad(chrome,point(x,y),point(x+w,y),
      point(x+w+dx,y+h),point(x+dx,y+h),h<0)
    if(c==='A'){
      bar(0,0,.26,1,.338)
      bar(.74,0,.26,1,-.338)
      bar(.189,.296,.622,.172)
    }
    if('CROL'.includes(c))bar(0,0,.235,1)
    if('CTROS'.includes(c))bar(0,.813,1,.187)
    if('COSL'.includes(c))bar(0,0,1,.187)
    if('RS'.includes(c))bar(0,.396,1,.186)
    if(c==='T')bar(.376,0,.248,1)
    if(c==='R'){bar(.765,.48,.235,.52);bar(.277,.483,.305,-.483,.417)}
    if(c==='O')bar(.765,0,.235,1)
    if(c==='S'){bar(0,.5,.235,.5);bar(.765,0,.235,.5)}
  }
}

export function mercedes(parts,{nose,face,band,panel,headlightGlow,plate,mid}){
  const {paint,matte,shiny,lights,compact}=parts
  const count=mid?4:compact?7:12
  const strip=(batch,c,w,y,h,W,d,n=count)=>face(batch,c,-w,w,y,h,-W,W,d,1,n)
  // The smooth top hatch is continuous with the painted shell. A thin
  // black reveal below the windscreen and two tapered chrome wings frame it.
  band(matte,rubber,1.135,1.876,.052,1.147,.017)
  strip(matte,rubber,1.046,1.104,.017,1.06,.023)
  if(!compact)nameplate(shiny,nose)
  for(const s of sides){
    const swept=(batch,c,x0,x1,y0,y1,h0,h1,d,n)=>{
      batch.grid(c,n,1,(u,v)=>nose(s*(x0+(x1-x0)*u),y0+(y1-y0)*u+v*(h0+(h1-h0)*u),d),s>0)
    }
    swept(shiny,rubber,.19,1.083,1.416,1.483,.104,.019,.016,count)
    swept(shiny,chrome,.201,1.043,1.454,1.491,.035,.01,.025,count)
    if(!mid){
      face(matte,0x35383c,s*1.039,s*1.051,1.113,.76,s*1.108,s*1.119,.018,1,1)
      face(paint,0xc0c7ca,s*1.073,s*1.102,1.137,.704,s*1.135,s*1.139,.016,1,2)
      face(matte,black,s*.941,s*1.008,1.716,.046,s*.928,s*.995,.026,1,1)
      face(shiny,steel,s*.953,s*.994,1.733,.012,s*.949,s*.99,.032,1,1)
    }
  }
  emblem(parts,nose,mid)

  // A single tapered cooling opening with slim vanes, set behind a
  // separately painted crossmember and the darker lower air splitter.
  strip(matte,black,.624,.35,.685,.875,.026)
  strip(matte,rubber,.889,1.012,.051,.906,.027)
  if(!mid)strip(shiny,steel,.873,1.047,.015,.887,.031)
  if(!mid){
    const cols=compact?11:21
    for(let i=-cols;i<=cols;i++){
      const x=.704*i/cols
      const y=.42+Math.max(0,Math.abs(x)-.597)*2.65
      face(matte,0x283039,x-.006,x+.006,y,1.003-y,x-.006,x+.006,.031,1,1)
    }
    if(!compact){
      // Alternating rows of small metallic intake vanes catch the sky.
      for(let j=0;j<6;j++){
        const y=.416+j*.103
        const n=9+Math.floor(j/2)
        for(let i=-n;i<n;i++){
          const x=(i+.5)*.064
          face(shiny,0x4a535a,x-.017,x+.017,y,.022,x-.01,x+.009,.035,1,1)
        }
      }
    }
  }
  for(let i=0;i<5;i++){
    const y=.405+i*.128,w=.6+i*.049
    strip(matte,0x2b3136,w,y,.038,w+.015,.041)
    if(!mid)strip(shiny,steel,w,y+.027,.012,w+.01,.046)
  }
  strip(matte,rubber,1.039,.306,.042,1.126,.029)
  strip(paint,0xf5f7f8,1.064,.349,.036,1.116,.043)
  if(!mid)strip(shiny,alloy,.658,.376,.014,.664,.054)
  for(const s of sides){
    // Recessed black lamp pocket with an angular outer lens and a second
    // lower cornering lamp. Keep areas behind the shared lights clear in mid.
    const inset=(b,c,a,e,y,h,p,q,d,n=mid?2:compact?3:6)=>
      face(b,c,s<0?-e:a,s<0?-a:e,y,h,s<0?-q:p,s<0?-p:q,d,1,n)
    inset(matte,rubber,.685,1.126,.407,.407,.819,1.193,.046)
    inset(shiny,glass,.753,1.142,.519,.271,.824,1.168,.059)
    inset(matte,black,.717,1.088,.421,.081,.743,1.124,.053)
    if(mid)continue
    panel(s,shiny,steel,.786,1.131,.559,.169,.851,1.153,.069)
    inset(shiny,alloy,.748,.998,.445,.023,.752,1.005,.065)
    inset(paint,0xc4c9d0,.863,1.178,.848,.134,.909,1.16,.019)
    inset(matte,black,.858,1.148,.817,.021,.871,1.16,.023)
    for(let k=0;k<3;k++){
      const x=.839+k*.091
      inset(shiny,0x29323a,x-.008,x+.084,.576,.117,x+.012,x+.095,.076,1)
      inset(lights,k===1?0xfff6df:0xf0faff,x,x+.072,.609,.056,x+.008,x+.079,.084,1)
    }
    // Long upper DRL with a stepped outline and returning lower corner.
    inset(lights,0xf4faff,.828,1.168,.727,.041,.846,1.173,.083)
    inset(lights,0xf4faff,1.111,1.139,.548,.181,1.135,1.168,.086)
    inset(lights,0xf4faff,1.039,1.134,.535,.026,1.052,1.142,.085)
    inset(lights,0xffac31,1.128,1.172,.489,.028,1.138,1.177,.066)
    if(!compact)inset(lights,0xe5edfc,.805,.931,.462,.021,.815,.937,.069)
    headlightGlow(lights,s*.965,.645,nose(0,.645,.144)[2],.93)
  }
  const plateY=.652
  if(mid)strip(matte,0xe8eae8,.263,plateY-.06,.12,.263,.073,1)
  else plate(parts,plateY,nose(0,plateY,.067)[2])
}
