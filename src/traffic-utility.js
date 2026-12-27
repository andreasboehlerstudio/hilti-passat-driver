import * as THREE from 'three'

const {lerp, smoothstep} = THREE.MathUtils
const white=0xffffff, black=0x080a0d, rubber=0x23252a, satin=0x949ba3, chrome=0xc5cbd1
const night=0x10202b, glass=0x162b39, lens=0x50111c, red=0xff1624
const both=[-1,1]
const sq=x=>x*x

// Shared station lines keep the lamp lenses, panel joints and glass wrapped
// around the same surface as the sheet metal, even on the lightweight model.
export function tallCar(parts, van, tools) {
  const {paint,matte,shiny,lights,compact}=parts
  const {wheelPair, plate, headlightGlow, rearSignal}=tools
  const cuts=(full,mini)=>compact?mini:full
  const rail=(batch,color,n,curve,radius=.006)=>batch.path(color,
    Array.from({length:n+1},(_,i)=>curve(i/n)),radius,cuts(5,3))
  const radius=van?.341:.39
  const axle=[-1.406,1.408], arch=radius+.043, end=2.14
  const crown=van?1.865:1.635
  const nose=van?-1.494:-1.155
  const belt=z=>(van?1.073:1.116)+.044*smoothstep(z,nose,end)
    -(van?.133:.113)*(1-smoothstep(z,-end,nose))
  const width=(z,y)=>{
    const h=y/belt(z)
    const flare=1-smoothstep(Math.abs(Math.abs(z)-1.407),.27,.64)
    return (van?.929:.918)+flare*(van?.006:.022)
      -.023*smoothstep(Math.abs(z),1.85,end)
      -.073*(1-smoothstep(y,.21,.38))-.039*smoothstep(h,.875,1)
      -.015*Math.exp(-sq((h-.56)*5))+.009*Math.exp(-sq((h-.83)*23))
  }
  const front=t=>lerp(nose,van?-.735:-.312,t)+.047*t*(1-t)
  const rear=t=>lerp(end,van?2.085:1.603,t)+.18*t*(1-t)
  const sideX=(z,t)=>width(z,belt(z))-(van?.079:.148)*t*(.68+.32*t)
  const paneSide=(s,z,t,d=0)=>[s*(sideX(z,t)+d),lerp(belt(z),crown,t),z]
  const visor=(sign,x,t,d=0)=>{
    const z=sign>0?rear(t):front(t)
    const bow=sign>0?(van?.108:.079):.126
    return [x*sideX(z,t),lerp(belt(z),crown,t)+.027*(1-x*x),
      z+sign*(bow*(1-x*x)+d)]
  }
  const shell=(sign,x,y,d=0)=>{
    const amount=.176-.034*x*x-.142*x**6
    const cap=(.051*(1-smoothstep(y,.22,.38))+.031*smoothstep(y,.86,belt(sign*end)))
    return [x*width(sign*end,y),y,sign*(end+amount*(1-cap/.176)+d)]
  }
  const divide=(arr,t)=>{
    const f=t*(arr.length-1),i=Math.min(arr.length-2,Math.floor(f))
    return lerp(arr[i],arr[i+1],f-i)
  }
  const skin=(s,z,y,d=0)=>[s*(width(z,y)+d),y,z]
  const samples=cuts(14,9)
  const stops=[-end,-1.96]
  for(const z of axle){
    stops.push(z-arch-.039,z-arch-.015)
    for(let i=0;i<=samples;i++)stops.push(z+arch*Math.sin(Math.PI*(i/samples-.5)))
    stops.push(z+arch+.015,z+arch+.039)
  }
  stops.push(-.71,0,.68,1.96,end)
  stops.sort((a,b)=>a-b)
  const lower=z=>{
    const f=Math.abs(z-(z>0?axle[1]:axle[0]))
    return f>arch+.002?.227:radius+Math.sqrt(Math.max(0,arch*arch-f*f))
  }
  const levels=compact?[0,.17,.42,.71,.85,1]:[0,.155,.245,.403,.62,.753,.864,.946,1]
  for(const s of both){
    paint.grid(white,stops.length-1,levels.length-1,(u,v,i,j)=>{
      const z=stops[i]
      return skin(s,z,lerp(lower(z),belt(z),levels[j]))
    },s>0)
    for(const z of axle){
      // Opaque wheel tubs close the line of sight to the opposite arch.
      matte.box(black,s*.689,radius+.138,z,.033,radius*2-.034,arch*2+.13)
      const arc=(u,t)=>{
        const angle=Math.PI*(u-.5),r=arch+.038*t
        return skin(s,z+r*Math.sin(angle),radius+r*Math.cos(angle),.014-.007*t)
      }
      matte.grid(black,samples,1,(u,v)=>{
        const [x,y,a]=arc(u,0)
        return [x-s*.231*v,y-.009*v,a]
      },s>0)
      matte.grid(0x282b30,samples,1,arc,s>0)
      for(const side of both){
        // Fold the arch back to the rocker so no painted triangle shows
        // through between the bumper, liner and the bottom of the doors.
        matte.grid(0x282b30,1,3,(u,v)=>{
          const a=z+side*(arch+.04*u)
          return skin(s,a,lerp(.22,radius+.005,v),.018-.005*u)
        },s*side>0)
      }
    }
    const sill=1.407-arch+.005
    matte.grid(rubber,6,3,(u,v)=>skin(s,lerp(-sill,sill,u),.22+v*(radius-.219),.021),s>0)
    matte.box(black,s*.875,.235,0,.104,.085,1.926)
    shiny.box(van?0x51555a:satin,s*.928,.296,0,.019,.027,1.847)
    for(const z of van?[-.963,.146,.967]:[-.938,.172,.946]){
      rail(matte,0x292a2d,cuts(10,6),u=>skin(s,z-.047*(1-u),lerp(.35,van&&z>.9?.981:belt(z),u),.005),.006)
    }
  }
  matte.box(black,0,.227,0,1.56,.092,3.98)
  for(const sign of both){
    const high=belt(sign*end)
    const cols=cuts(20,12)
    paint.grid(white,cols,levels.length-1,(u,v,i,j)=>shell(sign,2*u-1,lerp(.227,high,levels[j])),sign<0)
    // Hood and short rear deck meet the bowed glass without flat caps.
    paint.grid(white,cols,cuts(5,3),(u,v)=>{
      const x=u*2-1
      const a=shell(sign,x,high),b=visor(sign,x,0)
      const z=lerp(sign*end,sign>0?end:nose,v)
      return [width(z,belt(z))*x,belt(z)+.027*(1-x*x)*v+
        (sign<0?.02*Math.sin(v*Math.PI)*(1-x*x):0),lerp(a[2],b[2],v)]
    },sign<0)
    paint.grid(white,cols,cuts(5,3),(u,v)=>visor(sign,u*2-1,v),sign<0)
  }
  for(const s of both){
    paint.grid(white,cuts(13,8),cuts(5,3),(u,v)=>paneSide(s,lerp(front(v),rear(v),u),v),s>0)
  }
  const roof=(x,t)=>{
    const z=lerp(front(1),rear(1),t)
    return [x*sideX(z,1),crown+(1-x*x)*(.027+.046*Math.sin(t*Math.PI)),
      z+(1-x*x)*lerp(-.126,van?.108:.079,t)]
  }
  paint.grid(white,cuts(13,9),cuts(9,5),(u,v)=>roof(u*2-1,v),true)
  for(const s of both){
    if(van){
      for(const x of [.21,.47,.74])rail(paint,0xe5e6e9,cuts(9,5),t=>roof(s*x,.09+t*.85),.013)
    }else{
      const rack=u=>{
        const [x,y,z]=roof(s*.87,.068+.82*u)
        return [x,y+.03*Math.sin(Math.PI*u)**.38,z]
      }
      rail(matte,rubber,cuts(12,7),rack,.024)
      rail(shiny,chrome,cuts(12,7),u=>{
        const [x,y,z]=rack(u)
        return [x,y+.012,z]
      },.014)
    }
    if(!compact)rail(matte,0x282b2e,10,u=>roof(s*.956,.05+.91*u))
  }
  // Rounded screen corners and ceramic frit; a second surface carries
  // changing reflections, while the black border remains non-reflective.
  function windowPanel(surface,flip,cols,rows,shade,trim=false){
    for(const [batch,color,inset,d] of [[matte,black,0,.011],[shiny,shade,.036,.018]]){
      batch.grid(color,cols,rows,(u,v)=>{
        const corner=.031*Math.max(0,1-12*Math.min(u,1-u))
        const f=.022*Math.max(0,1-8*Math.min(v,1-v))+.46*inset
        return surface(lerp(f,1-f,u),lerp(corner+inset,1-corner-inset,v),d)
      },flip)
    }
    if(trim)rail(shiny,satin,cols,u=>surface(u,.007,.022),.009)
  }
  const wind=(u,v,d)=>visor(-1,(u*2-1)*lerp(.937,.922,v),.018+.924*v,d)
  windowPanel(wind,true,cuts(14,8),cuts(5,3),glass)
  for(const s of both){
    rail(matte,black,5,t=>wind((s>0?.459:.028)+.395*t,.086-.027*t,.029),.009)
    const sidePane=(u,v,d)=>{
      const t=.023+.907*v
      return paneSide(s,lerp(front(t)+.064,.126-.039*t,u),t,d)
    }
    windowPanel(sidePane,s>0,cuts(9,6),cuts(5,3),glass,!van)
    if(!van){
      matte.grid(black,2,4,(u,t)=>{
        const v=.024+.905*t
        return paneSide(s,lerp(.096-.041*v,.232-.051*v,u),v,.021)
      },s>0)
    }
    if(van){
      rail(matte,black,4,t=>sidePane(.218*(1-t),.018+.289*t,.025),.014)
      for(const [a,b] of [[.205,1.268],[1.317,2.025]]){
        const stamped=(u,v,d)=>{
          const corner=.055*Math.pow(Math.abs(2*v-1),10)
          return paneSide(s,lerp(a+corner,b-corner,u),.073+.786*v,d)
        }
        paint.grid(0xccccce,4,6,(u,v)=>stamped(u,v,.013),s>0)
        paint.grid(0xf8f8fa,4,6,(u,v)=>stamped(.025+u*.95,.031+.938*v,.019),s>0)
      }
      rail(matte,rubber,8,t=>skin(s,1.15+.918*t,1,.013),.024)
      rail(shiny,0x53565b,8,t=>skin(s,1.15+.918*t,1,.029),.009)
      for(const z of [.149,1.29])rail(matte,0x22252c,5,t=>paneSide(s,z,.957*t,.008))
      rail(matte,0x22252c,6,u=>skin(s,.967+.323*u,lerp(.965,belt(1.29),u),.017))
      for(const [a,b] of [[-.897,.918],[1.824,2.127]]){
        matte.grid(rubber,6,1,(u,v)=>skin(s,lerp(a,b,u),.456+.094*v,.014),s>0)
      }
    }else{
      const rearPane=(u,v,d)=>{
        const t=.03+.898*v
        return paneSide(s,lerp(.174-.053*t,rear(t)-.174-.089*t*t,u),t,d)
      }
      windowPanel(rearPane,s>0,cuts(12,8),cuts(5,3),night,true)
      for(const [a,b] of [[.612,.677]]){
        matte.grid(black,1,4,(u,v)=>rearPane(lerp(a,b,u),.016+.964*v,.026),s>0)
      }
      rail(shiny,satin,6,v=>rearPane(1,v,.024),.011)
      rail(shiny,satin,8,u=>rearPane(u,1,.024),.009)
      rail(shiny,satin,8,u=>sidePane(u,1,.024),.009)
    }
    if(!van){
      // A folded door pressing follows the flare at both wheel wells. Keep
      // the B-pillar break visible even when seen from behind on a pass.
      for(const [a,b] of [[-.921,.124],[.149,.889]]){
        const fold=(u,v)=>{
          const z=lerp(a,b,u)+.007*v
          const y=.526+.053*z+[0,.012,.026,.057][v]
          return skin(s,z,y,[-.008,.012,.015,-.012][v])
        }
        paint.grid(0xc3c8cc,4,1,(u,v,i,j)=>fold(u,j),s>0)
        paint.grid(white,4,2,(u,v,i,j)=>fold(u,j+1),s>0)
      }
    }else{
      // Flush rear track end and plastic release on the sliding door.
      matte.box(rubber,s*.937,.996,1.975,.025,.077,.188)
      shiny.box(0x777e81,s*.951,.998,1.985,.006,.019,.118)
    }
    for(const z of van?[.004,.34]:[.017,.787]){
      const [x,y]=skin(s,z,.937,.012)
      // Recessed cup, sculpted handle and its small front pivot.
      matte.grid(0x262831,cuts(9,6),2,(u,v)=>{
        const h=Math.sin(Math.PI*u)**.52
        return skin(s,z+(u-.5)*.212,y+(v-.5)*.066*h,.011)
      },s>0)
      ;(van?matte:paint).grid(van?rubber:white,cuts(8,5),4,(u,v)=>{
        const h=Math.sin(Math.PI*u)**.54
        return [x+s*(.021*h-.009+.018*Math.sin(Math.PI*v)),y+.006+(v-.5)*.032,z+.18*(u-.5)]
      },s>0)
      if(!van)shiny.box(satin,x+s*.029,y+.008,z,.006,.007,.098)
    }
    const mz=van?-1.09:-.861, my=van?1.227:1.209
    matte.rod(black,[s*.85,my-.096,mz],[s*1.013,my,mz],.034)
    matte.oval(rubber,s*1.035,my,mz,.131,van?.121:.074,.089)
    shiny.oval(0x636e7b,s*1.039,my,mz+.054,.114,van?.104:.058,.042)
    if(!compact)paint.oval(white,s*1.037,my+.023,mz-.018,.127,van?.105:.059,.077)
    shiny.box(chrome,s*1.131,my-.011,mz-.05,.054,.013,.022)
  }

  // A local stamped panel follows the compound curve of each end. Left and
  // right light guides use the same path as the housing behind them.
  const panel=(batch,color,sign,side,from,to,base,top,d,cols=6,rows=1)=>{
    const line=(q,u)=>typeof q==='function'?q(u):q
    batch.grid(color,cols,rows,(u,v)=>shell(sign,side*lerp(from,to,u),
      lerp(line(base,u),line(top,u),v),d),side!==sign)
  }
  // Three-quarter corner returns bridge the forward-facing stamped face
  // and the side panels at their actual depths (including applied trims).
  const corner=(target,color,sign,s,q,from,to,d,a,b,e)=>{
    target.grid(color,3,3,(u,v)=>{
      const p=shell(sign,s*q,lerp(from,to,v),d)
      const r=skin(s,sign*end,lerp(a,b,v),e)
      const bulge=.009*Math.sin(Math.PI*u)
      return [lerp(p[0],r[0],u)+s*bulge,lerp(p[1],r[1],u),lerp(p[2],r[2],u)+sign*bulge]
    },sign!==s)
  }
  const boss=(y,z,size)=>{
    const f=Math.sign(z)
    shiny.oval(chrome,0,y,z,size,size,.019)
    matte.oval(black,0,y,z+.01*f,size*.866,size*.866,.014)
    const p=(x,t)=>[x*size,y+size*t,z+.026*f]
    for(const s of both){
      shiny.rod(chrome,p(0,-.52),p(s*.55,.39),.006)
      if(!compact)shiny.rod(chrome,p(s*.55,.39),p(0,.12),.004)
    }
  }
  for(const sign of both){
    // Full-width injection-moulded apron with a folded lower edge.
    const cols=cuts(16,10)
    panel(matte,rubber,sign,1,-1,1,.215,van?.437:.401,.016,cols,3)
    panel(matte,black,sign,1,-1,1,.195,.242,.029,cols)
    for(const s of both){
      const high=van?.437:.401
      matte.grid(rubber,4,3,(u,v)=>{
        const z=lerp(1.407+arch-.002,end,u)
        return skin(s,sign*z,lerp(.215,lerp(radius,high,u),v),.018)
      },s*sign>0)
      corner(matte,rubber,sign,s,1,.215,high,.016,.215,high,.018)
      if(!compact){
        for(const x of [.33,.765]){
          const [px,py,pz]=shell(sign,x*s,van?.387:.449,.027)
          matte.oval(0x48484a,px,py,pz,.015,.015,.01)
        }
      }
    }
  }
  if(van){
    // Offset split loading doors, separate privacy panes, hinges and sills.
    const vanRear=(x,y,d)=>{
      if(y<=belt(end))return shell(1,x,y,d)
      const t=(y-belt(end))/(crown-belt(end))
      return visor(1,x,t,d)
    }
    const addGap=(x,low,high)=>rail(matte,0x25282b,cuts(12,7),u=>vanRear(x,lerp(low,high,u),.011),.008)
    addGap(.184,.458,1.832)
    for(const s of both){
      const a=s<0?-.797:.235,b=s<0?.132:.797
      const pane=(u,v,d)=>visor(1,lerp(a,b,u),.064+.804*v,d)
      windowPanel(pane,false,cuts(8,5),cuts(5,3),night)
      if(!compact){
        for(let i=1;i<=7;i++){
          shiny.grid(0x353639,6,1,(u,v)=>pane(.048+.904*u,.11*i+.005*v,.023))
        }
      }
      rail(matte,black,5,u=>pane(.19+.651*u,.092+.029*u,.031),.012)
      rail(matte,rubber,4,u=>pane(.38+.49*u,.121-.052*u,.037),.009)
      addGap(s*.838,.463,1.747)
      rail(matte,0x34383b,3,u=>vanRear(s*(.838-.071*u*u),1.747+.075*u,.013))
      for(const y of [.611,1.647]){
        const [x,cy,z]=vanRear(s*.838,y,.016)
        matte.box(rubber,x,cy,z-.037,.134,.045,.119)
        shiny.box(satin,x,cy,z+.021,.124,.038,.031)
        matte.box(rubber,x,cy,z+.037,.016,.047,.021)
      }
      // Vertical perimeter lenses blend over the shoulder and turn the
      // corner onto the body sides, rather than floating off the tailgate.
      const lampPoint=(q,y,d)=>{
        const t=smoothstep(y,.778,1.722)
        return [s*q*(.893-.069*t),y,2.151+.483*(1-q)-.025*t+d]
      }
      const lensStrip=(target,color,a,b,low,high,d,rows=4)=>{
        target.grid(color,2,rows,(u,v)=>lampPoint(lerp(a,b,u),lerp(low,high,v),d),s<0)
      }
      for(const k of [.842,.999]){
        matte.grid(0x302529,k<.9?1:3,10,(u,v)=>{
          const y=.717+.844*v
          const a=lampPoint(k,y,.024)
          const t=(y-belt(end))/(crown-belt(end))
          const b=k<.9?vanRear(s*k,y,-.012): t<=0
            ?skin(s,end-.038,y,.017):paneSide(s,rear(t)-.038,t,.018)
          const p=a.map((val,i)=>lerp(val,b[i],u))
          if(k>.9)p[0]+=s*.037*Math.sin(Math.PI*u)
          return p
        })
      }
      lensStrip(matte,black,.842,.999,.717,1.561,.024,10)
      lensStrip(shiny,lens,.851,.993,.733,1.539,.034,10)
      lensStrip(lights,red,.953,.978,.756,1.507,.046,9)
      lensStrip(lights,red,.863,.884,1.201,1.513,.051)
      for(const y of [.764,.852,1.226,1.325,1.425]){
        lensStrip(lights,0xf51622,.869,.959,y,y+.044,.051,1)
        if(!compact)lensStrip(lights,0xff653b,.88,.938,y+.007,y+.015,.055,1)
      }
      lensStrip(shiny,0xbcbcc2,.866,.951,.977,1.041,.051,1)
      lensStrip(shiny,0x71212b,.871,.946,1.051,1.139,.048,2)
      panel(lights,0xbf1624,1,s,.615,.838,.283,.317,.045,4)
      rail(matte,black,5,t=>vanRear(s*.827*t,.457,.019),.008)
      if(!compact)for(let k=0;k<4;k++){
        panel(shiny,chrome,1,s,.45+k*.047,.481+k*.047,.807,.843,.021,1)
      }
    }
    rail(matte,0x343538,cuts(12,8),u=>vanRear(lerp(-.768,.768,u),1.822,.011),.008)
    matte.box(rubber,0,1.844,2.214,.427,.051,.035)
    lights.box(0xde1120,0,1.846,2.236,.368,.022,.013)
    matte.box(black,-.31,.882,2.323,.602,.044,.068)
    shiny.box(0x42474e,-.31,.898,2.36,.497,.019,.016)
    matte.box(black,.264,.898,2.326,.163,.077,.031)
    matte.box(0x3c4041,.274,.901,2.347,.129,.034,.022)
    // Keep the plate on the wider leaf, leaving the central seam visible.
    const start=matte.positions.length
    plate(parts,.756,2.347)
    for(let i=start;i<matte.positions.length;i+=3)matte.positions[i]-=.305
    boss(.987,2.316,.064)
    panel(matte,black,1,1,-.723,.723,.356,.428,.035,12)
    if(!compact)for(let k=-13;k<=13;k++){
      panel(matte,0x3e4144,1,1,k*.05-.007,k*.05+.007,.363,.42,.04,1)
    }
  }else{
    const backGlass=(u,v,d)=>visor(1,(2*u-1)*lerp(.93,.88,v),.028+.886*v,d)
    windowPanel(backGlass,false,cuts(13,8),cuts(6,3),night)
    if(!compact){
      for(let j=1;j<=8;j++){
        shiny.grid(0x393431,8,1,(u,v)=>backGlass(.04+.92*u,.089*j+.003*v,.026))
      }
      rail(matte,black,9,t=>backGlass(.443+.393*t,.112+.025*t,.037),.011)
      rail(matte,0x303337,7,t=>backGlass(.527+.255*t,.077+.059*t,.046),.014)
    }
    // Floating spoiler, recessed brake light and aerial.
    const wing=(u,v,d)=>{
      const x=u*2-1
      const p=visor(1,x*.964,.96)
      return [p[0],p[1]+d-.022*v,p[2]+.217*v-.041*x*x*v]
    }
    paint.grid(white,12,2,(u,v)=>wing(u,v,.026))
    matte.grid(black,12,2,(u,v)=>wing(u,v,-.014),true)
    matte.grid(rubber,12,1,(u,v)=>wing(u,1,lerp(-.014,.026,v)))
    for(const i of [0,1])matte.grid(rubber,2,1,(u,v)=>wing(i,u,lerp(-.014,.026,v)))
    lights.grid(0xf41829,8,1,(u,v)=>wing(.341+.318*u,1.05,lerp(-.004,.012,v)))
    paint.oval(white,0,1.703,1.255,.031,.061,.118)
    // Broad recessed number plate reveal, folded upper lip and rear
    // shoulder. The inner red strip follows the convex hatch curvature.
    panel(paint,0xcacdd3,1,1,-.408,.408,.586,.813,.008,12,3)
    panel(matte,rubber,1,1,-.361,.361,.791,.823,.019,10)
    plate(parts,.69,2.345)
    panel(shiny,0x120f15,1,1,-.811,.811,.945,1.081,.024,20,2)
    panel(lights,0xd91326,1,1,-.726,.726,1.022,1.038,.036,16)
    boss(1.016,2.342,.067)
    for(const s of both){
      const crest=u=>1.078+.029*u
      const base=u=>.969-.075*u*u
      for(const line of [base,crest]){
        matte.grid(black,8,1,(u,v)=>shell(1,s*lerp(.371,.999,u),line(u),lerp(-.003,.033,v)))
      }
      panel(matte,black,1,s,.371,.999,base,crest,.032,10,2)
      panel(shiny,0x591021,1,s,.395,.988,u=>base(u)+.014,u=>crest(u)-.009,.041,10,2)
      panel(lights,red,1,s,.376,.994,u=>1.02+.037*u,u=>1.046+.038*u,.056,8)
      panel(lights,red,1,s,.931,.961,.934,1.07,.052,3)
      for(let i=0;i<5;i++){
        const a=.483+.086*i
        lights.grid(0xff3341,1,1,(u,v)=>shell(1,s*(a+.048*u+.023*v),.97-.005*i+.045*v,.057),s<0)
      }
      corner(matte,black,1,s,.999,.894,1.107,.032,.909,1.077,.018)
      corner(shiny,lens,1,s,.986,.908,1.099,.044,.92,1.075,.026)
      corner(lights,red,1,s,.993,1.057,1.084,.057,1.031,1.053,.035)
      shiny.grid(lens,5,2,(u,v)=>skin(s,1.94+.2*u,.92+.155*v+.047*(1-u)*(1-v),.026),s>0)
      lights.grid(red,4,1,(u,v)=>skin(s,1.956+.184*u,1.031+.022*v+.019*(1-u),.035),s>0)
      rail(matte,0x292a30,6,t=>shell(1,s*(.727+.089*t),lerp(.532,.93,t),.011))
      rail(matte,0x37363a,7,t=>shell(1,s*.729*t,.508+.024*t*t,.009))
      panel(matte,black,1,s,.56,.942,.41,.485,.021,6)
      panel(lights,0xb51020,1,s,.614,.915,.438,.46,.033,6)
      // Satin surround, dark inset and twin trapezoidal outlets.
      const outlet=(batch,color,d,inset)=>{
        batch.grid(color,6,2,(u,v)=>{
          const x=lerp(.514+inset+.038*(1-v),.888-inset-.048*v,u)
          return shell(1,s*x,lerp(.244+inset,.359-inset,v)+.013*u,d)
        },s<0)
      }
      outlet(shiny,satin,.047,0)
      outlet(matte,black,.056,.019)
      if(!compact)outlet(matte,0x191b1d,.059,.03)
    }
    panel(shiny,0x73787e,1,1,-.49,.49,.221,.309,.031,10,2)
    for(let k=-2;k<=2;k++)matte.box(black,k*.132,.251,2.312,.021,.082,.031)
  }

  // Wide van grille versus a deeper SUV intake with faceted cooling blades.
  const lamp=van?.791:.851
  const gap=van?.566:.501
  const cols=cuts(16,10)
  const grille=(batch,color,d,inset)=>{
    batch.grid(color,cols,cuts(4,2),(u,v)=>{
      const x=(u*2-1)*(gap-inset-(van?.042:.115)*(1-v))
      return shell(-1,x,lerp((van?.59:.398)+inset,lamp+.069-inset,v)+x*x*.014,d)
    },true)
  }
  grille(shiny,van?satin:0x5c636b,.016,0)
  grille(matte,black,.029,.016)
  if(van){
    for(const y of [.647,.729,.801]){
      panel(shiny,satin,-1,1,-.531,.531,y,y+.015,.042,cols)
    }
  }else{
    const rows=cuts(7,5)
    for(let i=-rows;i<=rows;i++){
      const n=i/(rows+.94)
      shiny.grid(i%2?0x62676b:0x939aa0,1,2,(u,v)=>{
        const x=n*lerp(.379,.486,v)+.013*u
        return shell(-1,x,.424+.469*v,.038+.015*u)
      },true)
    }
    panel(shiny,satin,-1,1,-.468,.468,.878,.893,.047,cols)
  }
  boss(van?.756:.749,-2.371,van?.062:.073)
  panel(matte,black,-1,1,-.678,.678,.29,van?.493:.436,.042,cols,2)
  for(const y of [.321,.366,.409])panel(matte,0x35373a,-1,1,-.631,.631,y,y+.012,.05,cols)
  panel(shiny,satin,-1,1,-.797,.797,.256,.278,.047,cols)
  plate(parts,.523,-2.362)
  for(const s of both){
    const from=gap-.021
    const base=u=>lamp-.087+.037*u
    const edge=u=>lamp+.066+.046*u
    const tip=(u,v,d)=>skin(s,-end+.18*u,
      lerp(lerp(base(1),edge(1)-.024,u),edge(1)+.018*u,v),d)
    shiny.grid(0x2d3037,4,2,(u,v)=>tip(u,v,.018),s<0)
    shiny.grid(0xa6b5c2,4,1,(u,v)=>tip(u,.703+.142*v,.025),s<0)
    corner(matte,black,-1,s,.994,base(1),edge(1),.027,base(1),edge(1),.018)
    for(const line of [base,edge]){
      matte.grid(black,8,1,(u,v)=>shell(-1,s*lerp(from,.994,u),line(u),lerp(-.003,.027,v)))
    }
    panel(shiny,0x282e34,-1,s,from,.994,base,edge,.024,8,2)
    panel(matte,black,-1,s,gap,.976,u=>base(u)+.016,u=>edge(u)-.011,.036,8,2)
    panel(lights,0xf5faff,-1,s,gap,.956,u=>edge(u)-.038,u=>edge(u)-.016,.053,9)
    panel(lights,0xdedff0,-1,s,.923,.947,lamp-.018,lamp+.074,.052,2)
    panel(shiny,chrome,-1,s,gap+.018,.901,u=>base(u)+.012,u=>base(u)+.022,.042,8)
    for(let i=0;i<2;i++){
      const x=.621+i*.142
      const y=lamp-.012+i*.014
      panel(shiny,0xb6c1ca,-1,s,x-.054,x+.054,y-.034,y+.032,.045,3)
      panel(lights,0xfff1d8,-1,s,x-.036,x+.036,y-.024,y+.022,.055,3)
      if(!compact)panel(lights,white,-1,s,x-.029,x+.029,y-.01,y+.012,.061,2)
    }
    headlightGlow(lights,s*.641,lamp,-2.375,.78)
    const vent=(batch,color,inset,d)=>{
      batch.grid(color,5,3,(u,v)=>{
        const x=lerp(.673+.026*v+inset,.943-.025*v-inset,u)
        return shell(-1,s*x,lerp(.355+inset,.602-inset,v)+.036*u,d)
      },s>0)
    }
    vent(matte,rubber,0,.029)
    vent(matte,black,.028,.041)
    for(const y of [.438,.486,.534]){
      panel(shiny,0x44484c,-1,s,.724,.902,u=>y+.027*u,u=>y+.027*u+.012,.045,4)
    }
    panel(lights,0xfff0d4,-1,s,.728,.898,u=>.544+.021*u,u=>.563+.021*u,.051,4)
    rail(matte,0x44464a,7,u=>{
      const x=s*lerp(.671,.79,u)
      const z=lerp(-end,nose,u)
      const a=shell(-1,x,belt(-end)),b=visor(-1,x,0)
      return [width(z,belt(z))*x,belt(z)+.027*(1-x*x)*u+.02*Math.sin(u*Math.PI)*(1-x*x),lerp(a[2],b[2],u)]
    },.005)
  }

  for(const z of axle)wheelPair(parts,z,.945,radius,.231)
  // Narrow the van's amber element to fit the vertical lens. Retain the
  // broad translucent glow generated by the common indicator helper.
  if(van){
    const first=parts.indicator.positions.length
    rearSignal(parts,.79,1.008,2.273)
    const p=parts.indicator.positions
    // The amber core is a box. The two additive light fans lie beyond
    // its back face and keep their original width.
    for(let i=first;i<p.length&&p[i+2]<2.285;i+=3){
      p[i]=.79+(p[i]-.79)*.316
      p[i+2]-=(p[i]-.79)*.412
    }
  }else rearSignal(parts,.619,1.004,2.352)
}
