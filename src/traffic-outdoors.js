import * as THREE from 'three'

const {lerp, smoothstep} = THREE.MathUtils
const sides=[-1,1]
const tau=Math.PI*2
const black=0x0b0d10, rubber=0x212327, shadow=0x303337, satin=0x92979c, chrome=0xd6d9d4
const white=0xffffff, ivory=0xfff0d7, beige=0xd1bb93, glass=0x172b3b, smoke=0x10202b
const ruby=0x610e1b, red=0xff1a29, amber=0xff852b, warm=0xffedc4

// Wheelbase, belt line and window corners are shared by both detail levels.
// In particular, switching to the single medium-distance batch must never
// alter the registration of an LED, headlamp halo or direction indicator.
const designs={
  pickup:{w:.968, radius:.399, axle:1.54, nose:2.46, tail:2.46, corner:.161,
    belt:1.17, hood:1.061, roof:1.84, inset:.116, front:-1.13, back:.89, a:-.532, d:.686},
  offroad:{w:.95, radius:.403, axle:1.39, nose:2.22, tail:2.17, corner:.112,
    belt:1.194, hood:1.102, roof:1.96, inset:.073, front:-1.13, back:2.058, a:-.819, d:1.984},
  bus:{w:.931, radius:.335, axle:1.53, nose:2.37, tail:2.37, corner:.201,
    belt:1.061, hood:1.061, roof:2, inset:.077, front:-2.169, back:2.169, a:-1.939, d:2.039},
}

export function outdoorCar(parts, tools){
  makeOutdoor(parts,tools,white,false)
}

export function outdoorMid(body,style,color){
  makeOutdoor({style,compact:true,paint:body,matte:body,shiny:body},null,color,true)
}

function makeOutdoor(parts,tools,color,mid){
  const {style,paint,matte,shiny,lights,compact}=parts
  const {w,radius,axle,nose,tail,corner,belt,hood,roof,inset,front,back,a,d}=designs[style]
  const bus=style==='bus', pickup=style==='pickup', trail=style==='offroad'
  const budget=(hi,lo,far)=>mid?far:compact?lo:hi
  const shade=k=>new THREE.Color(color).multiplyScalar(k)
  const cab=bus?matte:paint, cabColor=bus?ivory:color
  const first=-nose+corner,last=tail-corner
  const shape=trail?10:bus?3:6
  const base=bus?.204:.253
  const waist=w-(trail?.056:.048)
  const height=z=>lerp(hood,belt,smoothstep(z,first,front))
  const width=(y,h)=>w-.02-.069*(1-smoothstep(y,base,base+.154))
    -(w-waist-.02)*smoothstep(y,h-.13,h)+.008*Math.exp(-((y/h-.835)**2)*330)
  const number=budget(16,10,6)
  const arch=radius+(bus?.029:.045)
  const tube=(b,c,points,r,n=5)=>b.path(c,points,r,compact?Math.min(n,4):n)
  const curve=(b,c,count,fn,r,n)=>tube(b,c,Array.from({length:count+1},(_,i)=>fn(i/count)),r,n)

  // x runs from -1 to 1 across either end. The van rounds off much sooner
  // than the upright 4x4, which has a very short return around each corner.
  const face=(f,x,y,extra=0)=>{
    const h=f<0?hood:belt
    const z=(f<0?nose:tail)-corner*Math.abs(x)**shape
    return [width(y,h)*x,y,f*(z+extra)]
  }
  const station=(s,z,y,extra=0)=>[s*(width(y,height(z))+extra),y,z]
  const side=(s,z,t,e=0)=>[s*(waist-inset*t*(.82+.18*t)+e),lerp(belt,roof,t),z]
  const pane=(f,x,t,e=0)=>{
    const z=f<0?lerp(front,a,t):lerp(back,d,t)
    const bow=bus?.134:trail?.038:pickup&&f>0?.033:.096
    return [x*(waist-inset*t*(.82+.18*t)),lerp(belt,roof,t)+.024*(1-x*x),
      z+f*(bow*(1-x*x)+e)]
  }
  const panel=(batch,c,f,left,right,y0,y1,extra=.014,n=budget(8,5,2))=>{
    const at=(y,u)=>typeof y==='function'?y(u):y
    batch.grid(c,n,1,(u,v)=>face(f,lerp(left,right,u),lerp(at(y0,u),at(y1,u),v),extra),(left>right)!==(f<0))
  }
  // A folded edge between the face of a lens and its side return.
  function wrap(batch,c,f,s,x,from,to,outerA,outerB,depth,lip){
    const edge=f<0?first:last
    batch.grid(c,mid?1:batch===lights?2:3,mid||batch===lights?1:3,(u,v)=>{
      const p=face(f,s*x,lerp(from,to,v),depth)
      const q=station(s,edge,lerp(outerA,outerB,v),lip)
      const r=.012*Math.sin(u*Math.PI)
      return [lerp(p[0],q[0],u)+s*r,lerp(p[1],q[1],u),lerp(p[2],q[2],u)+f*r]
    },f!==s)
  }
  const flank=(batch,c,s,z0,z1,y0,y1,extra=.013,n=1)=>
    batch.grid(c,n,1,(u,v)=>station(s,lerp(z0,z1,u),lerp(y0,y1,v),extra),s>0)
  const rect=(batch,c,x,y,z,b,h)=>batch.quad(c,
    [x-b*.5,y-h*.5,z],[x+b*.5,y-h*.5,z],[x+b*.5,y+h*.5,z],[x-b*.5,y+h*.5,z],z<0)
  const ring=(batch,c,x,y,z,inner,outer,n=budget(24,14,9),depth=0)=>{
    batch.grid(c,n,1,(u,v)=>{
      const r=lerp(inner,outer,v),angle=tau*u
      return [x+r*Math.cos(angle),y+r*Math.sin(angle),z+depth*v]
    },z>0)
  }
  const disk=(batch,c,x,y,z,r,n=budget(24,14,9))=>{
    const cap=new THREE.CircleGeometry(r,n)
    if(z<0)cap.rotateY(Math.PI)
    batch.add(cap.translate(x,y,z),c)
  }
  function plate(y,z,x=0){
    const f=Math.sign(z)
    if(mid){
      rect(matte,black,x,y,z,.56,.14)
      rect(matte,0xf5f2e7,x,y,z+f*.008,.518,.104)
      rect(matte,0x114293,x-.226*f,y,z+f*.012,.047,.104)
      for(let j=0;j<5;j++)rect(matte,black,x+(.082*j-.138)*f,y,z+f*.013,.034,.057)
    }else{
      const k=matte.positions.length
      tools.plate(parts,y,z)
      if(x)for(let i=k;i<matte.positions.length;i+=3)matte.positions[i]+=x
    }
  }

  // Pull the two lower edges up at each wheel instead of pasting dark
  // semicircles onto a solid body. A separate return creates the dark wells.
  const sectors=budget(18,10,6)
  const row=[[first,base]]
  const archPoint=(z,u,lift=0)=>{
    const ang=Math.PI*(u-.5),r=arch+lift
    const x=Math.sin(ang),y=Math.max(0,Math.cos(ang))
    const e=trail?.66:1
    return [z+r*Math.sign(x)*Math.abs(x)**e,radius+r*y**e]
  }
  for(const z of [-axle,axle]){
    row.push([z-arch-.02,base])
    for(let i=0;i<=sectors;i++)row.push(archPoint(z,i/sectors))
    row.push([z+arch+.02,base])
  }
  row.push([last,base])
  const levels=mid?[0,.68,1]:compact?[0,.199,.68,.827,1]:[0,.13,.245,.44,.69,.79,.849,.935,1]
  for(const s of sides){
    paint.grid(color,row.length-1,levels.length-1,(u,v,i,j)=>{
      const [z,y]=row[i]
      return station(s,z,lerp(y,height(z),levels[j]))
    },s>0)
    for(const z of [-axle,axle]){
      const arc=(u,v)=>{
        const [q,y]=archPoint(z,u,(mid?-.027:0)+(bus?.034:trail?.075:.05)*v)
        return station(s,q,y,(trail?.04:.029)-.007*v)
      }
      const border=bus?paint:matte
      border.grid(bus?color:rubber,sectors,1,arc,s>0)
      if(!mid){
        matte.grid(black,sectors,1,(u,v)=>{
          const [x,y,q]=arc(u,0)
          return [x-s*.237*v,y-.003*v,q]
        },s<0)
        if(!compact)curve(shiny,trail?0x484c4e:0x888a88,sectors,t=>arc(t,1),.006)
        for(const direction of sides){
          border.grid(bus?color:rubber,2,2,(u,v)=>{
            const q=z+direction*(arch+u*(bus?.034:trail?.075:.05))
            return station(s,q,lerp(base,radius+.013,v),trail?.044:.032)
          },s*direction>0)
        }
      }
      flank(matte,black,s,z-arch-.01,z+arch+.01,.149,2*radius+.022,-.186)
    }
    const span=axle-arch
    flank(matte,trail?black:rubber,s,-span,span,base,base+.108,.041)
    if(!mid){
      matte.box(rubber,s*(w-.038),base+.007,0,.148,.074,2*span)
      shiny.box(bus?ivory:satin,s*(w+.036),base+.012,0,.018,.018,2*span)
      if(!bus){
        matte.box(black,s*(w+.011),base-.027,0,.122,.034,1.744)
        // Perforated side step and its two fluted non-slip pads.
        for(const z of [-.526,.454]){
          matte.box(shadow,s*(w+.046),base-.004,z,.064,.017,.644)
          for(let j=0;j<(compact?4:10);j++){
            const dz=(j+.5)/(compact?4:10)-.5
            matte.box(0x4c5359,s*(w+.052),base+.008,z+.606*dz,.053,.009,.017)
          }
        }
      }else{
        shiny.box(satin,s*(w+.052),base-.027,.066,.094,.035,1.146)
        matte.box(rubber,s*(w+.064),base-.007,.066,.084,.013,1.068)
      }
    }
    cab.grid(cabColor,budget(15,8,2),budget(7,3,1),(u,v)=>
      side(s,lerp(lerp(front,a,v),lerp(back,d,v),u),v),s>0)
  }
  matte.box(black,0,base+.005,0,w*1.72,.126,last-first)
  for(const f of sides){
    const h=f<0?hood:belt
    paint.grid(color,number,levels.length-1,(u,v,i,j)=>face(f,u*2-1,lerp(base,h,levels[j])),f<0)
    cab.grid(cabColor,number,budget(6,3,1),(u,v)=>pane(f,2*u-1,v),f<0)
    if(f<0||!pickup){
      const offset=f<0?first:last
      const cabZ=f<0?front:back
      const cap=bus?matte:paint
      cap.grid(bus?ivory:color,number,budget(7,3,1),(u,v)=>{
        const x=2*u-1,far=face(f,x,h),near=pane(f,x,0)
        const y=lerp(height(lerp(offset,cabZ,v)),belt+.024*(1-x*x),v)
        return [waist*x,y,lerp(far[2],near[2],v)]
      },f<0)
    }
    if(!mid){
      const q=budget(12,7,3)
      curve(matte,black,q,t=>pane(f,1.75*t-.875,.081,.026),.009)
      if(!bus&&f<0)for(const s of sides){
        // Stamped bonnet creases follow the rise of the windscreen cowl.
        const bonnet=(v,x)=>{
          const p=face(-1,x,hood),q=pane(-1,x,0)
          const y=lerp(height(lerp(first,front,v)),belt+.024*(1-x*x),v)
          return [s*x*waist,y,lerp(p[2],q[2],v)]
        }
        curve(matte,shadow,8,u=>bonnet(.04+.943*u,trail?.791:.804-.078*u),.005)
        paint.grid(color,4,q,(u,v)=>{
          const p=bonnet(v,.427+.237*u+.113*v)
          p[1]+=.019*Math.sin(Math.PI*v)*Math.sin(Math.PI*u)
          return p
        },s<0)
      }
    }
  }
  const roofPoint=(u,v)=>{
    const x=2*u-1,p=pane(-1,x,1),q=pane(1,x,1)
    return [p[0],p[1]+(bus?.081:.051)*Math.sin(Math.PI*v)*(1-x*x),lerp(p[2],q[2],v)]
  }
  cab.grid(cabColor,budget(14,8,4),budget(11,5,2),roofPoint,true)

  // A black ceramic border surrounds every pane, with a second layer over
  // the centre that receives the same moving reflections as other traffic.
  function windowAt(surface,tint,flip=false,wide=false){
    const cols=wide?budget(14,9,4):budget(7,4,1), rows=budget(6,3,1)
    if(!mid)matte.grid(black,cols,rows,(u,v)=>surface(u,v,.014),flip)
    shiny.grid(tint,cols,rows,(u,v)=>{
      const dx=mid?0:.023+.017*Math.abs(2*v-1)**6
      const dy=mid?0:.034+.042*Math.abs(2*u-1)**7
      return surface(lerp(dx,1-dx,u),lerp(dy,1-dy,v),.025)
    },flip)
  }
  const screen=(f,l,r,b,t)=>(u,v,e)=>pane(f,lerp(l,r,u),lerp(b,t,v),e)
  const windshield=screen(-1,-.923,.923,.044,.928)
  windowAt(windshield,glass,true,true)
  const rearWindow=screen(1,-.892,.892,.043,.903)
  windowAt(rearWindow,smoke,false,true)
  if(!mid){
    for(const start of [.032,.506]){
      curve(matte,rubber,5,t=>windshield(start+.405*t,.088-.027*t,.04),.011)
      curve(matte,black,4,t=>windshield(start+.38*t,.036+.051*t,.044),.008)
    }
    if(!compact){
      for(let i=0;i<7;i++)shiny.grid(0x392c28,10,1,(u,v)=>rearWindow(.046+.906*u,.17+.112*i+.004*v,.033))
    }
    if(!pickup)curve(matte,black,6,u=>rearWindow(.438+.428*u,.121-.037*u,.043),.013)
    if(pickup)for(const x of [.357,.643])curve(matte,black,4,t=>rearWindow(x,t,.034),.013)
    if(bus)curve(matte,ivory,5,t=>windshield(.5,t,.036),.023)
  }

  for(const s of sides){
    const doorWindows=bus?
      [[-2.081,-.897,-1.899,-.899],[-.826,.689,-.826,.689],[.76,1.937,.76,1.859]]:
      trail?[[-1.058,-.039,-.776,-.039],[.04,1.033,.04,1.031],[1.118,1.938,1.118,1.867]]:
        [[-1.026,-.036,-.489,-.058],[.041,.771,.023,.584]]
    for(const [index,[l,r,p,q]] of doorWindows.entries()){
      const window=(u,v,e)=>side(s,lerp(lerp(l,p,v),lerp(r,q,v),u),.043+.851*v,e)
      windowAt(window,index?smoke:glass,s>0)
      if(!mid){
        curve(bus?shiny:matte,bus?chrome:black,3,u=>window(u,.02,.031),.009)
        if(bus||(!index&&trail)){
          const div=bus&&index===1?.49:.252
          curve(matte,black,4,t=>window(div,t,.034),.017)
        }
        if(bus&&index===2)for(const u0 of [.073,.819]){
          for(let j=0;j<(compact?3:6);j++){
            const du=.114/(compact?3:6)
            matte.grid(j%2?beige:0xdbcdb1,1,2,(u,v)=>
              window(u0+du*(u+j)+.024*Math.sin(v*Math.PI),.052+.892*v,.033),s>0)
          }
        }
      }
    }
    const gaps=bus?[-1.66,-.861,.729]:trail?[-.917,.006,.985]:[-.928,.005,.874]
    for(const z of gaps){
      const low=bus&&z<-1?.738:base+.132
      if(mid)flank(matte,shadow,s,z,z+.016,low,belt,.022)
      else curve(matte,0x252728,budget(9,5,1),u=>station(s,z-.021*(1-u),lerp(low,belt,u),.011),.006)
    }
    for(const z of bus?[-1.022,-.657]:[-.149,trail?.831:.721]){
      flank(matte,black,s,z-.099,z+.099,belt-.191,belt-.137,.018)
      if(!mid)shiny.box(trail?shadow:chrome,s*(w+.015),belt-.155,z,.041,.032,.152)
      if(trail&&!mid)for(const y of [.547,1.045]){
        matte.box(shadow,s*w,y,z-.659,.028,.074,.134)
        matte.box(rubber,s*(w+.015),y,z-.679,.034,.077,.022)
      }
    }
    const z=bus?-1.847:-.876
    if(mid)matte.box(rubber,s*(w+.045),belt+.143,z,.266,.147,.13)
    else{
      if(!bus){
        // A continuous character line catches grazing light above the handles.
        const z0=trail?-.881:-.91,z1=pickup?.851:.964
        flank(paint,shade(.69),s,z0,z1,belt-.236,belt-.214,.012,4)
        flank(paint,shade(1.13),s,z0,z1,belt-.212,belt-.197,.013,4)
        if(trail)flank(matte,rubber,s,z0,z1,.458,.493,.019,3)
      }
      matte.rod(black,[s*(w-.1),belt+.042,z],[s*(w+.03),belt+.154,z],.031)
      matte.oval(rubber,s*(w+.077),belt+.157,z,.147,bus?.117:.097,.089)
      shiny.oval(satin,s*(w+.078),belt+.16,z+.064,.115,bus?.098:.079,.03)
      if(!compact)(bus?matte:paint).oval(bus?ivory:color,s*(w+.073),belt+.172,z-.02,.14,.088,.082)
    }
  }

  // Both corners of the bumpers return onto the flanks. Keep a broad,
  // flat step on the pickup; the bus has a slim chromed impact strip.
  for(const f of sides){
    const y=bus?.292:trail?.421:.405
    const finish=bus?ivory:rubber
    if(trail){
      matte.box(black,0,y,f*((f<0?nose:tail)-.028),1.898,.218,.153)
      if(!mid)matte.box(shadow,0,y+.056,f*((f<0?nose:tail)+.051),1.824,.057,.032)
    }else{
      const low=bus?.196:.226,high=bus?.375:.492
      panel(matte,finish,f,-1,1,low,high,.021,number)
      panel(shiny,bus?chrome:0x656b71,f,-1,1,y-.024,y+.019,.046,number)
      if(!mid)panel(matte,black,f,-1,1,low-.017,low+.049,.024,number)
      for(const s of sides){
        const z=f<0?first:last
        flank(matte,finish,s,z,z-f*(Math.abs(z)-axle-arch),low,high,.054)
        matte.quad(finish,face(f,s,low,.021),face(f,s,high,.021),
          station(s,z,high,.054),station(s,z,low,.054))
      }
    }
  }

  if(pickup){
    // Full-depth box with a grooved bed, wheel tubs, a closed tailgate
    // and two bent brushed-steel sports bars behind the double cab.
    const z0=back+.028,z1=tail-.137,inside=.812,deck=.733
    matte.quad(0x28292b,[-inside,deck,z0],[-inside,deck,z1],[inside,deck,z1],[inside,deck,z0])
    for(const z of [z0,z1]){
      matte.quad(rubber,[-inside,deck,z],[inside,deck,z],[inside,belt,z],[-inside,belt,z])
    }
    for(const s of sides){
      matte.quad(rubber,[s*inside,deck,z0],[s*inside,deck,z1],[s*inside,belt,z1],[s*inside,belt,z0])
      matte.box(black,s*.866,belt+.006,1.598,.14,.037,1.427)
      if(!mid){
        matte.box(0x292a2b,s*.724,.794,axle,.241,.179,.78)
        for(let i=0;i<5;i++)matte.box(0x37383a,s*(.064+.116*i),deck+.01,1.601,.039,.026,1.266)
        tube(shiny,satin,[[s*.754,belt,.979],[s*.756,1.633,.952],[s*.702,1.737,.944],
          [s*.61,1.769,.942],[0,1.769,.942]],.041,8)
        tube(shiny,satin,[[s*.745,1.659,.945],[s*.78,1.608,1.103],[s*.841,1.211,1.631]],.033,7)
        matte.box(rubber,s*.843,1.2,1.644,.111,.063,.21)
      }else{
        shiny.rod(satin,[s*.767,1.174,1.555],[s*.709,1.722,.965],.039,3)
        shiny.rod(satin,[s*.709,1.722,.965],[s*.751,1.19,.965],.039,3)
      }
    }
    if(mid)shiny.box(satin,0,1.722,.965,1.431,.065,.069)
    paint.grid(color,budget(10,6,3),1,(u,v)=>{
      const x=u*2-1
      return v?face(1,x,belt):[x*inside,belt,z1]
    })
    matte.box(black,0,belt+.006,2.379,1.722,.041,.157)
    if(!mid)panel(paint,shade(.77),1,-.731,.731,.588,.998,.009,number)
    if(!mid)panel(paint,color,1,-.707,.707,.609,.962,.017,number)
    rect(matte,black,0,1.055,2.483,.431,.091)
    rect(shiny,satin,0,1.054,2.494,.321,.033)
    if(!mid){
      // Embossed ribs and low, wide satin inlay on the tailgate.
      for(let j=-4;j<=4;j++){
        const x=j*.14
        panel(paint,shade(.62),1,x-.047,x+.047,.653,.806,.026,1)
        panel(paint,shade(1.09),1,x-.043,x+.043,.667,.799,.032,1)
      }
      rect(matte,black,0,.445,2.504,.693,.213)
      shiny.box(satin,0,.313,2.486,1.073,.066,.059)
      disk(shiny,chrome,0,.903,2.504,.061)
      disk(matte,black,0,.903,2.511,.044)
    }
    for(const s of sides){
      if(!mid)curve(matte,black,6,u=>face(1,s*.742,.529+.622*u,.019),.008)
      panel(matte,black,1,s*.76,s*.998,.571,1.135,.018,mid?2:5)
      panel(shiny,ruby,1,s*.78,s*.977,.591,1.113,.028,mid?2:5)
      flank(shiny,ruby,s,2.103,last,.667,1.104,.029)
      wrap(shiny,ruby,1,s,.977,.591,1.113,.667,1.104,.028,.029)
      if(!mid){
        panel(shiny,satin,1,s*.813,s*.953,.789,.846,.037,4)
        for(const y of [.631,.926]){
          panel(lights,red,1,s*.795,s*.957,y,y+.056,.048,4)
          panel(lights,0xff4332,1,s*.795,s*.957,y+.076,y+.097,.048,4)
          panel(lights,red,1,s*.927,s*.956,y,y+.168,.048,2)
        }
        panel(lights,0xa8091b,1,s*.591,s*.838,.357,.391,.059)
        flank(lights,red,s,2.133,last,.967,1.006,.046)
        wrap(lights,red,1,s,.955,.927,.982,.967,1.006,.049,.046)
        for(const x of [.78,.976]){
          matte.grid(black,1,2,(u,v)=>face(1,x*s,.59+.522*v,.032-.051*u),s>0)
        }
        flank(matte,rubber,s,.904,2.146,1.116,1.147,.021,3)
        // Satin trim with a small two-colour badge at the end of each bed side.
        flank(shiny,satin,s,1.824,2.067,.879,.923,.023)
        flank(paint,color,s,1.871,1.908,.873,.932,.032)
        flank(matte,black,s,1.941,1.961,.879,.923,.033)
        panel(matte,rubber,-1,s*.418,s*.977,.258,.356,.059,6)
        panel(shiny,satin,-1,s*.38,s*.632,.31,.365,.071,4)
      }
    }
    if(!mid)rect(lights,red,0,1.819,.769,.438,.034)
    plate(.437,2.523)

    // Chamfered grille with broad crossbars and C-shaped daytime lights.
    const grille=(batch,c,shrink,e)=>{
      batch.grid(c,budget(14,8,2),mid?1:2,(u,v)=>
        face(-1,(u*2-1)*(.585-.078*(1-v)-shrink),lerp(.554+shrink,1.018-shrink,v),e),true)
    }
    grille(shiny,satin,0,.017)
    grille(matte,black,.036,.027)
    if(!mid){
      for(const x of [-.444,-.343,-.249,-.137,0,.137,.249,.343,.444])
        panel(matte,0x353639,-1,x-.012,x+.012,.594,.981,.037,1)
      for(const y of [.668,.915])panel(shiny,satin,-1,-.541,.541,y,y+.026,.046,8)
    }
    panel(shiny,chrome,-1,-.849,.849,.761,.823,.055,number)
    if(!mid){
      disk(shiny,chrome,0,.795,-2.523,.111)
      disk(matte,black,0,.795,-2.531,.087)
      disk(shiny,satin,0,.795,-2.543,.048,6)
    }
    for(const s of sides){
      panel(shiny,0x15191e,-1,s*.561,s*.996,.708,1.013,.028,mid?2:6)
      panel(shiny,0x888d90,-1,s*.612,s*.898,.755,.952,.039,mid?2:4)
      panel(matte,black,-1,s*.642,s*.936,.393,.592,.051,mid?2:3)
      if(!mid){
        flank(shiny,0x263039,s,first,first+.151,.769,.998,.029,3)
        wrap(matte,black,-1,s,.994,.708,1.013,.769,.998,.03,.029)
        wrap(lights,white,-1,s,.951,.962,.993,.952,.986,.056,.04)
        flank(lights,white,s,first,first+.127,.952,.986,.04)
        panel(lights,white,-1,s*.572,s*.951,.961,.994,.056,5)
        panel(lights,white,-1,s*.913,s*.952,.718,.972,.056,3)
        panel(lights,white,-1,s*.675,s*.951,.714,.745,.056)
        for(const y of [.782,.881])panel(lights,0xfff3d9,-1,s*.646,s*.827,y,y+.05,.063,4)
        panel(lights,warm,-1,s*.714,s*.873,.472,.509,.063,3)
      }
    }
    plate(.508,-2.526)
  }

  if(trail){
    // Galvanised roof basket with an open centre, rails and work lamps.
    for(const s of sides){
      matte.box(black,s*.721,2.006,.559,.054,.072,2.491)
      matte.box(shadow,s*.741,2.107,.559,.044,.041,2.475)
      matte.box(rubber,0,2.093,.559+s*1.221,1.496,.044,.057)
      if(mid){
        for(const z of [-.612,.459,1.728])flank(matte,black,s,z,z+.034,2.01,2.11,-.085)
      }else{
        for(const z of [-.615,-.251,.239,.858,1.411,1.751]){
          matte.box(shadow,s*.741,2.057,z,.029,.132,.029)
          matte.box(rubber,s*.367,2.033,z,.73,.027,.049)
        }
        for(const x of [.24,.527]){
          matte.box(black,x*s,2.091,-.711,.197,.095,.075)
          rect(shiny,0xcacdd0,x*s,2.092,-.755,.167,.056)
          if(!compact)for(let k=-2;k<=2;k++)rect(matte,0x555559,x*s+k*.033,2.092,-.76,.006,.056)
        }
        if(!compact)for(let k=0;k<8;k++){
          flank(matte,rubber,s,-1.669+k*.047,-1.642+k*.047,.993,1.056,.023)
        }
        for(const z of [-axle,axle]){
          matte.box(rubber,s*.953,.938,z,.079,.047,.587)
          matte.box(black,s*.874,.271,z+.45,.245,.238,.041)
        }
      }
    }
    if(!mid){
      tube(matte,rubber,[[.922,1.121,-1.153],[.984,1.31,-1.146],[.899,1.849,-.846],[.868,1.944,-.811]],.047,8)
      matte.box(black,.873,1.93,-.849,.111,.102,.164)
      for(const y of [1.907,1.941])rect(shiny,0x696d70,.873,y,-.934,.088,.011)
    }
    // Rear spare is built as a revolved tread and sidewall, with a matching
    // wheel centre and hub cap. It never inherits the axle animation.
    const n=budget(44,23,12), y=1.006
    if(mid){
      matte.add(new THREE.CylinderGeometry(.401,.401,.239,12).rotateX(Math.PI/2)
        .translate(0,y,2.305),black)
      disk(shiny,satin,0,y,2.434,.242,10)
      disk(matte,black,0,y,2.442,.101,8)
    }else{
      matte.box(black,0,y,2.185,.367,.429,.169)
      const tire=compact?[[.018,2.202],[.359,2.202],[.403,2.222],[.403,2.398],[.361,2.431],[.246,2.431]]:
        [[.018,2.202],[.332,2.202],[.386,2.213],[.403,2.248],[.403,2.387],[.38,2.42],[.346,2.431],[.262,2.431],[.24,2.409]]
      matte.grid(0x15171b,n,tire.length-1,(u,v,i,j)=>{
        const [r,z]=tire[j]
        return [r*Math.cos(tau*u),y+r*Math.sin(tau*u),z]
      })
      ring(shiny,chrome,0,y,2.433,.236,.261,n)
      disk(shiny,0x31343b,0,y,2.424,.24,n)
      const point=(r,t,z)=>[r*Math.cos(t),y+r*Math.sin(t),z]
      for(let i=0;i<5;i++){
        const t=i*tau/5
        for(const s of sides){
          const q=t+s*.118
          shiny.quad(satin,point(.055,t-.258,2.448),point(.236,q-.088,2.433),
            point(.236,q+.088,2.433),point(.055,t+.258,2.448))
        }
        if(!compact){
          const [x0,y0]=point(.061,t,0)
          disk(matte,black,x0,y0,2.459,.012,6)
        }
      }
      disk(matte,0x24252a,0,y,2.451,.081,n)
      disk(shiny,satin,0,y,2.455,.041,n)
      if(!compact)for(let i=0;i<36;i++){
        const t=i*tau/36
        matte.quad(0x26282a,point(.404,t,2.248),point(.404,t+.117,2.248),
          point(.404,t+.177,2.391),point(.404,t+.057,2.391))
      }
    }
    for(const s of sides){
      rect(matte,black,s*.75,.809,2.187,.237,.385)
      rect(shiny,ruby,s*.75,.809,2.198,.195,.351)
      if(!mid){
        matte.box(black,s*.75,.809,2.129,.237,.386,.118)
        for(const y0 of [.734,.913]){
          disk(lights,red,s*.748,y0,2.211,.073,budget(12,9,6))
          ring(lights,0xff643f,s*.748,y0,2.216,.034,.051,10)
        }
        panel(lights,0xd91329,1,.556*s,.819*s,.413,.449,.087,3)
        curve(matte,shadow,4,t=>face(1,s*.641,.538+.619*t,.022),.009)
        for(const yy of [.568,1.137]){
          matte.box(black,s*.621,yy,2.168,.136,.054,.072)
          shiny.box(0x65696b,s*.621,yy,2.208,.108,.038,.019)
          matte.box(shadow,s*.621,yy,2.219,.025,.05,.024)
        }
        if(s<0)matte.box(black,-.493,.949,2.201,.129,.054,.084)
      }
    }
    if(!mid)rect(lights,red,0,1.912,2.069,.393,.035)
    plate(.429,2.265)
    // Slotted nose, round lamps, separate wing markers and towing eyes.
    panel(matte,black,-1,-.571,.571,.559,1.053,.012,6)
    for(let i=-3;i<=3;i++){
      panel(paint,color,-1,i*.152-.021,i*.152+.021,.566,1.052,.028,1)
    }
    for(const s of sides){
      const x=.663*s
      rect(matte,rubber,x,.831,-2.233,.316,.342)
      disk(shiny,satin,x,.831,-2.249,.14,budget(24,14,8))
      if(!mid){
        matte.box(rubber,x,.831,-2.184,.312,.338,.098)
        disk(shiny,0x252731,x,.831,-2.259,.123)
        ring(lights,warm,x,.831,-2.269,.095,.116,budget(16,12,8))
        disk(lights,0xfffdde,x,.831,-2.274,.064,budget(16,12,8))
        panel(matte,black,-1,s*.875,s*.987,.949,1.047,.015,4)
        panel(lights,amber,-1,s*.886,s*.979,.964,1.032,.029,4)
        matte.box(black,s*.833,1.103,-1.942,.106,.064,.186)
        rect(shiny,0xf57b27,s*.834,1.104,-2.039,.089,.056)
        tube(matte,0xbc3518,[[s*.469,.395,-2.275],[s*.469,.303,-2.278],
          [s*.577,.303,-2.278],[s*.577,.407,-2.271]],.018)
        if(!compact){
          matte.box(black,s*.567,1.115,-1.971,.068,.084,.054)
          shiny.box(satin,s*.567,1.146,-1.994,.063,.021,.022)
        }
      }
    }
    plate(.43,-2.32)
  }

  if(bus){
    // Cream fibreglass pop-top, raised gutter, striped vent slots and the
    // rolled-up awning distinguish the camper even in the opposite lanes.
    matte.hull(ivory,[[-1.873,.668,1.982,2.053],[-1.66,.742,1.989,2.146],
      [1.667,.742,1.989,2.169],[1.959,.676,1.982,2.067]],true)
    if(!mid){
      matte.box(0x454a52,0,2.152,-.901,.869,.039,.693)
      matte.box(beige,0,2.163,-.901,.813,.027,.628)
      matte.box(0xb7ad94,.833,1.968,.526,.134,.102,2.879)
      matte.box(ivory,.884,1.968,.526,.053,.08,2.786)
    }
    for(const s of sides){
      flank(matte,ivory,s,-2.16,2.16,.981,1.071,.024,2)
      flank(shiny,chrome,s,-2.16,2.16,.961,.996,.028,2)
      if(!mid){
        matte.box(ivory,s*.838,1.983,.047,.061,.025,4.089)
        matte.box(rubber,s*.913,.889,1.307,.043,.028,1.503)
        for(let i=0;i<6;i++)flank(matte,shadow,s,1.821,2.065,.763+i*.031,.779+i*.031,.023)
        if(!compact)for(let i=0;i<6;i++){
          const v=.444+i*.064
          matte.grid(0x4c4945,1,1,(u,t)=>side(s,1.958+.118*u,v+.024*t,.009),s>0)
        }
      }
    }
    for(const f of sides)for(const s of sides){
      const y=f>0?.987:.99
      wrap(matte,ivory,f,s,1,y,belt,.981,belt,.017,.024)
      // Bridge the polished glass-line seal to the horizontal side moulding.
      if(!mid)wrap(shiny,chrome,f,s,.99,.958,.995,.961,.996,.029,.028)
    }
    // A broad two-tone chevron across the bluff nose, rounded headlamps
    // and a row of low horizontal cooling slots.
    matte.grid(ivory,budget(26,12,6),2,(u,v)=>{
      const x=2*u-1
      return face(-1,x,lerp(.462+.537*Math.abs(x)**.72,belt,v),.018)
    },true)
    shiny.grid(chrome,budget(26,12,6),1,(u,v)=>{
      const x=2*u-1
      return face(-1,x,.453+.537*Math.abs(x)**.72+.026*v,.029)
    },true)
    if(!mid){
      disk(shiny,chrome,0,.829,-2.413,.156)
      disk(matte,0x535550,0,.829,-2.422,.129)
      disk(shiny,chrome,0,.829,-2.43,.048,8)
      for(let j=0;j<8;j++){
        const angle=j*tau/8
        const p=(r,q)=>[r*Math.cos(q),.829+r*Math.sin(q),-2.429]
        shiny.quad(ivory,p(.035,angle-.222),p(.035,angle+.222),p(.136,angle+.065),p(.136,angle-.065))
      }
    }
    for(const y of [.394,.443,.492])panel(matte,black,-1,-.369,.369,y,y+.021,.047,budget(8,5,3))
    for(const s of sides){
      const x=s*.631
      const axis=(batch,c,r0,r1,delta,n)=>{
        batch.grid(c,n,1,(u,v)=>{
          const r=lerp(r0,r1,v),dx=r*Math.cos(u*tau)
          return [x+dx,.701+r*Math.sin(u*tau),-2.338+dx*s*.269-delta]
        })
      }
      axis(shiny,chrome,0,.155,0,budget(24,16,8))
      if(!mid){
        shiny.grid(satin,budget(24,16,8),1,(u,v)=>{
          const dx=.153*Math.cos(u*tau)
          return [x+dx,.701+.153*Math.sin(u*tau),-2.338+dx*s*.269+.045*v]
        })
      }
      if(!mid){
        axis(matte,0x44484a,0,.133,.008,budget(24,16,8))
        axis(lights,warm,0,.116,.017,budget(24,16,8))
        axis(lights,0xffffee,0,.082,.022,budget(18,12,8))
        panel(matte,0x59585d,-1,s*.687,s*.905,.877,.957,.037,5)
        panel(lights,amber,-1,s*.699,s*.891,.891,.947,.044,4)
      }
      if(mid)disk(shiny,warm,x,.701,-2.354,.098,7)
      panel(shiny,ruby,1,s*.752,s*.941,.553,.938,.023,4)
      if(!mid){
        panel(lights,red,1,s*.767,s*.93,.575,.689,.043,5)
        panel(shiny,0xe1dfd7,1,s*.767,s*.93,.713,.764,.046,5)
        panel(lights,0xf43e21,1,s*.767,s*.93,.801,.912,.043,5)
        panel(lights,0xff6539,1,s*.772,s*.931,.87,.899,.049,4)
        curve(matte,shadow,6,u=>face(1,s*.708,.43+.551*u,.018),.008)
      }
    }
    panel(matte,ivory,1,-1,1,.987,1.066,.014,number)
    panel(shiny,chrome,1,-1,1,.948,.987,.026,number)
    panel(matte,black,1,-.304,.304,.749,.803,.024,6)
    if(!mid){
      for(let i=0;i<4;i++)panel(matte,rubber,1,-.295,.295,.813+i*.033,.828+i*.033,.039,6)
      rect(lights,red,0,1.976,2.231,.326,.032)
    }
    plate(.297,-2.43)
    plate(.597,2.412)
  }

  for(const z of [-axle,axle]){
    if(mid){
      for(const s of sides){
        const x=s*w
        matte.add(new THREE.CylinderGeometry(radius,radius,.227,9)
          .rotateZ(Math.PI/2).translate(x-s*.1135,radius,z),0x17181b)
        const wheelPoint=(r,t,e)=>[x+s*e,radius+r*Math.cos(t),z+r*Math.sin(t)]
        shiny.grid(bus?ivory:0x888d91,9,1,(u,v)=>wheelPoint(v*radius*.648,u*tau,.006),s>0)
        if(!bus)for(let j=0;j<5;j++){
          const t=j*tau/5
          matte.quad(shadow,wheelPoint(.062,t-.16,.009),wheelPoint(.214,t-.33,.009),
            wheelPoint(.214,t+.33,.009),wheelPoint(.062,t+.16,.009),s>0)
        }
      }
    }else{
      // The camper has steel discs and a domed chrome centre. Use the same
      // axle bindings and animated hardware as the other traffic vehicles.
      tools.wheelPair(bus?{...parts,style:'van'}:parts,z,w,radius,bus?.214:.245)
      if(bus&&!compact)for(const s of sides){
        shiny.oval(chrome,s*(w+.026),radius,z,.034,.101,.101)
      }
    }
  }
  if(mid)return
  for(const s of sides){
    tools.headlightGlow(lights,s*(bus?.631:trail?.663:.669),bus?.701:trail?.831:.851,-nose-.065,bus?.78:.87)
  }
  const firstPoint=parts.indicator.positions.length
  const x=trail?.75:pickup?.786:.743
  tools.rearSignal(parts,x,trail?.817:pickup?.811:.782,tail+.046)
  const p=parts.indicator.positions
  for(let i=firstPoint;i<p.length&&p[i+2]<tail+.058;i+=3){
    p[i]=x+(p[i]-x)*(trail?.653:.491)
    if(!trail)p[i+2]-=corner*Math.abs(p[i]/(w-.018))**shape
  }
}
