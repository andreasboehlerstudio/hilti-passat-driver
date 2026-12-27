import * as THREE from 'three'
import { cabTrim, cargoBody } from './traffic-trailers.js'

const black=0x0b1014, rubber=0x23282c, graphite=0x394147, steel=0x6a737c
const alloy=0xb3bdc6, pearl=0xe6e8e7, white=0xffffff, glass=0x122637
const navy=0x12304a, ice=0x058daa, amber=0xffaa29, red=0xff2427
const sides=[-1,1]
const axles=[-6.963,-3.584,4.197,5.406,6.615]

// A two-colour fictional carrier. Lay the same vector mark on both sides
// and on the split doors. Each panel's local X points right to its viewer.
export function livery(batch,point,rear=false){
  const quad=(c,x,y,w,h,lean=0)=>batch.quad(c,point(x,y),point(x+w,y),point(x+w+lean,y+h),point(x+lean,y+h),h<0)
  if(!rear)for(const [x,c] of [[0,navy],[.53,ice]]){
    quad(c,x,0,.39,.5,.46)
    quad(c,x+.46,.5,.39,.5,-.46)
  }
  // N O R D. Cut the last two corners to distinguish the D on small screens.
  for(const x of [1.71,2.44,2.86,3.59,4.01,5.16])quad(navy,x,0,.24,1)
  quad(navy,1.71,1,.26,-1,.71)
  for(const x of [2.86,4.01])quad(navy,x+.24,.78,.49,.22)
  quad(navy,3.1,0,.49,.22)
  quad(navy,4.74,.4,.24,.6)
  quad(navy,4.25,.4,.49,.2)
  quad(navy,4.39,.4,.28,-.4,.36)
  quad(navy,5.4,0,.46,.22)
  quad(navy,5.4,.78,.46,.22)
  quad(navy,5.89,.27,.24,.46)
  for(const y of [0,1]){
    const dy=y?-.27:.27
    batch.quad(navy,point(5.86,y),point(6.13,y+dy),
      point(5.89,y+dy),point(5.75,y+dy*.815),y>0)
  }
  if(rear)return
  quad(ice,0,-.17,6.13,.052)
  // Wide tracking keeps the smaller LOGISTIK legible as the trailer passes.
  const text=['L','O','G','I','S','T','I','K']
  for(const [i,c] of text.entries()){
    const x=i*.835,y=-.535,w=.28,h=.278,b=.059
    const bar=(dx,dy,width,height,lean)=>quad(navy,x+dx,y+dy,width,height,lean)
    if('LOGK'.includes(c))bar(0,0,b,h)
    if('LOGS'.includes(c))bar(0,0,w,b)
    if('OGST'.includes(c))bar(0,h-b,w,b)
    if(c==='O')bar(w-b,0,b,h)
    if(c==='G'){bar(w-b,0,b,h*.57);bar(w*.53,h*.57-b,w*.47,b)}
    if(c==='S'){bar(0,h*.48,b,h*.52);bar(0,h*.5-b*.5,w,b);bar(w-b,0,b,h*.5)}
    if('IT'.includes(c))bar((w-b)*.5,0,b,h)
    if(c==='K'){
      bar(.03,h*.5,.087,h*.5,.158)
      bar(.03,h*.5,.087,-h*.5,.158)
    }
  }
}

function chassis(parts,wheelPair){
  const {compact,matte,shiny,lights}=parts
  matte.box(black,0,.79,-5.24,1.386,.359,5.36)
  matte.box(graphite,0,1.073,1.36,2.528,.163,13.473)
  // Suspended spare under the bed, cradled between the landing gear and
  // rear axles. Its horizontal sidewall remains visible through the guards.
  matte.add(new THREE.CylinderGeometry(.502,.502,.297,compact?10:20)
    .translate(-.41,.701,1.558),rubber)
  for(const z of [1.32,1.796]){
    matte.box(graphite,-.41,.536,z,.984,.043,.063)
    for(const x of [-.89,.07])matte.box(steel,x,.785,z,.034,.502,.043)
  }
  for(const z of axles){
    wheelPair(parts,z,1.234,.498,.403)
    matte.box(black,0,.512,z,1.97,.183,.199)
  }
  for(const side of sides){
    const x=side*1.253
    matte.box(rubber,side*.557,.906,1.17,.142,.289,13.32)
    for(const z of axles){
      const n=compact?9:18
      matte.add(new THREE.RingGeometry(.511,.582,n,1,-.12,Math.PI+.24)
        .rotateY(side*Math.PI/2).translate(x,.498,z),z===axles[0]?graphite:rubber)
      matte.grid(rubber,n,1,(u,v)=>{
        const angle=Math.PI*u
        return [side*(1.253-v*.464),.498+.552*Math.sin(angle),z+.552*Math.cos(angle)]
      },side<0)
    }
    matte.box(graphite,side*1.022,.672,-5.151,.422,.662,1.892)
    shiny.box(alloy,side*1.206,.676,-5.15,.064,.576,1.747)
    for(const z of [-5.735,-4.573]){
      matte.box(rubber,side*1.231,.675,z,.056,.61,.087)
      shiny.box(steel,x,.675,z,.019,.604,.042)
    }
    matte.box(black,side*1.03,.473,-2.994,.431,.641,.056)
    matte.box(rubber,side*1.02,.475,7.212,.445,.65,.082)
    // The mud flap bends away from the contact patch. Three raised ribs
    // and a retroreflective chevron break up the black rubber face.
    const flap=(u,v,d)=>[side*(.8+.442*u),.151+.489*v,7.312-.061*v+d]
    matte.grid(black,1,1,(u,v)=>flap(u,v,0),side<0)
    shiny.grid(steel,1,1,(u,v)=>flap(u,.954+.044*v,.003),side<0)
    for(let i=0;i<3;i++){
      matte.grid(0x282e34,1,1,(u,v)=>flap(.125+i*.31+.114*u,.28+.663*v,.004),side<0)
      matte.grid(i===1?pearl:0xbc1721,1,1,(u,v)=>flap(.118+i*.246+.207*u+.093*v,.067+.113*v,.004),side<0)
    }
    matte.box(steel,side*.813,.655,-2.233,.166,.688,.226)
    matte.box(graphite,side*.813,.278,-2.233,.352,.096,.382)
    for(const z of [-1.905,.379,3.126])matte.box(graphite,side*1.108,.732,z,.071,.586,.096)
    for(const y of [.507,.774]){
      matte.box(alloy,side*1.171,y,.67,.085,.131,5.564)
      if(!compact)matte.box(steel,side*1.206,y-.042,.67,.024,.021,5.548)
    }
    for(let i=0;i<6;i++){
      const z=-5.15+i*2.613
      matte.box(black,x,1.072,z,.037,.086,.173)
      lights.box(amber,side*1.273,1.074,z,.018,.042,.118)
    }
    if(!compact){
      matte.box(rubber,side*1.028,.642,2.402,.351,.507,1.392)
      matte.box(graphite,side*1.211,.643,2.407,.026,.434,1.277)
      for(const z of [1.907,2.806])shiny.box(alloy,side*1.234,.777,z,.033,.062,.105)
      matte.box(black,side*1.008,.637,4.783,.444,.314,.048)
    }
  }
}

function nordBox(parts){
  const {compact,matte,shiny,lights}=parts
  matte.box(pearl,0,2.525,1.329,2.47,2.754,13.49)
  matte.box(alloy,0,3.916,1.339,2.548,.067,13.568)
  matte.box(graphite,0,2.517,8.073,2.529,2.762,.049)
  const rear=(batch,c,x,y,z,w,h)=>batch.quad(c,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],
    [x+w/2,y+h/2,z],[x-w/2,y+h/2,z])
  for(const side of sides){
    const sx=side*1.249
    // Extruded rails, flush panel seams and amber conspicuity tape.
    matte.box(steel,sx,1.177,1.302,.041,.067,13.386)
    matte.box(alloy,sx,3.843,1.306,.043,.115,13.413)
    matte.box(steel,sx,3.81,1.306,.046,.023,13.413)
    for(const z of [-5.391,8.035])matte.box(alloy,sx,2.488,z,.045,2.731,.115)
    const panel=(c,z,y,w,h,depth=1.242)=>{
      const x=side*depth
      matte.quad(c,[x,y,z],[x,y,z+w],[x,y+h,z+w],[x,y+h,z],side>0)
    }
    for(let i=0;i<12;i++){
      const z=-5.322+i*1.106
      panel(0xc9d1d2,z,1.452,.011,2.337)
      panel(0xffc040,z,1.228,1.028,.035,1.248)
      if(!compact)panel(white,z+.012,1.451,.014,2.337)
    }
    const stripe=(c,y,h,d)=>matte.quad(c,[sx,y,-5.329],[sx,y,7.964],
      [sx,y+h,7.964],[sx,y+h+d,-5.329],side>0)
    stripe(navy,1.319,.193,.272)
    stripe(ice,1.816,.066,-.012)
    livery(matte,(a,b)=>[side*1.251,2.472+b*.916,1.329-side*(a-3.065)*.916])
    // Paired insulated doors and perimeter seals.
    const cx=side*.614
    matte.box(pearl,cx,2.496,8.101,1.166,2.637,.047)
    rear(matte,0xc71d25,side*1.163,2.5,8.13,.041,2.579)
    for(const y of [1.212,3.771])rear(matte,0xc71d25,cx,y,8.13,1.118,.041)
    for(const x of [.139,.987]){
      const r=side*x
      shiny.path(alloy,[[r,1.153,8.168],[r,3.872,8.168]],.023,compact?5:9)
      for(const y of [1.236,2.092,3.184,3.739]){
        matte.box(steel,r,y,8.154,.093,.076,.044)
        if(!compact)shiny.box(alloy,r,y,8.191,.053,.085,.021)
      }
      const dx=side*(x>.5?-1:1)
      matte.box(rubber,r+dx*.091,1.429,8.162,.232,.098,.049)
      shiny.box(alloy,r+dx*.108,1.433,8.198,.219,.039,.037)
      if(!compact)matte.box(steel,r+dx*.173,1.435,8.218,.041,.086,.042)
    }
    for(const y of [1.442,2.102,2.903,3.609]){
      matte.box(steel,side*1.153,y,8.151,.183,.069,.042)
      shiny.box(alloy,side*1.229,y,8.175,.049,.122,.062)
      if(!compact){
        rear(shiny,alloy,side*1.122,y,8.174,.132,.052)
        for(const x of [1.084,1.16])rear(matte,rubber,side*x,y,8.177,.018,.017)
      }
    }
    rear(matte,0xcd1220,cx,1.782,8.134,.586,.195)
    rear(matte,0xffb521,cx,1.782,8.137,.496,.119)
    rear(matte,navy,cx,2.386,8.134,1.075,.118)
    rear(matte,ice,cx,2.469,8.134,1.075,.032)
    // Pressed door skins, corner gussets and recessed barrel latches.
    for(const y of [1.554,1.986,2.607,3.291,3.62]){
      rear(matte,0xc0c8cc,cx,y,8.126,1.094,.009)
      rear(matte,0xfffffd,cx,y+.011,8.126,1.094,.008)
    }
    for(const x of [.139,.987]){
      const r=side*x
      rear(matte,0x939fa7,r-.018,2.503,8.127,.059,2.539)
      for(const y of [1.185,3.832]){
        matte.box(graphite,r,y,8.162,.082,.093,.069)
        shiny.box(alloy,r,y,8.183,.051,.056,.052)
      }
      if(!compact)for(const y of [1.236,2.092,3.184,3.739]){
        for(const dx of [-.037,.037]){
          rear(matte,black,r+dx,y,8.178,.009,.01)
        }
      }
    }
    rear(lights,red,side*1.164,3.902,8.131,.114,.048)
  }
  livery(matte,(a,b)=>[(a-3.92)*.355+Math.sign(a-3.92)*.143,2.785+b*.355,8.138],true)
}

function safetyFrame(parts,{plate,rearSignal}){
  const {compact,matte,shiny,lights}=parts
  matte.box(rubber,0,.833,7.971,2.445,.332,.192)
  matte.box(alloy,0,.412,8.014,2.422,.144,.139)
  shiny.box(steel,0,.363,8.087,2.41,.03,.017)
  const rear=(batch,c,x,y,z,w,h)=>batch.quad(c,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],
    [x+w/2,y+h/2,z],[x-w/2,y+h/2,z])
  for(const side of sides){
    for(const y of [.367,.469])rear(shiny,steel,side*1.117,y,8.091,.074,.014)
    if(!compact){
      for(const x of [.772,.82]){
        rear(matte,rubber,x*side,.585,8.085,.034,.039)
        rear(shiny,alloy,x*side,.585,8.088,.015,.017)
      }
      for(let j=0;j<13;j++){
        const x=side*(.205+.063*j)
        rear(shiny,steel,x,1.13,8.127,.019,.016)
      }
    }
    // Protection buffers, lower crash bar and modular LED clusters.
    matte.box(graphite,side*.797,.599,8.007,.122,.457,.142)
    matte.box(black,side*1.137,1.052,8.132,.203,.162,.148)
    rear(matte,0xe63929,side*.786,.42,8.091,.452,.042)
    rear(matte,graphite,side*1.174,.417,8.094,.063,.133)
    for(let i=0;i<4;i++)rear(shiny,pearl,side*(.26+.066*i),.422,8.092,.043,.021)
    if(!compact){
      matte.box(black,side*.662,.643,8.076,.121,.064,.125)
      rear(matte,pearl,side*.662,.647,8.142,.092,.032)
      for(let j=0;j<3;j++)rear(matte,0x15181c,side*(.738+j*.081),.424,8.093,.009,.05)
    }
    matte.box(black,side*.928,.825,8.093,.611,.241,.077)
    shiny.box(0x700815,side*.928,.829,8.135,.569,.176,.032)
    for(let i=0;i<5;i++){
      const x=side*(.775+i*.089)
      rear(lights,red,x,.813,8.157,.068,.071)
      rear(lights,0xff6d45,x,.856,8.159,.062,.016)
    }
    rear(lights,0xfff0cc,side*.693,.816,8.158,.048,.095)
    rear(lights,red,side*.939,.893,8.157,.495,.019)
    const x=side*.47
    for(const [r,z,c] of [[.119,8.113,alloy],[.108,8.117,0xca111f],[.081,8.121,0xec2223]]){
      matte.quad(c,[x-r,.837+r*.65,z],[x,.837-r,z],[x+r,.837+r*.65,z],[x,.837+r*.675,z])
    }
  }
  if(parts.variant!==1&&parts.variant!==5){
    // Central running speed decals, with real circular outlines and digits.
    for(const [index,bars] of [0x7f,0x6f].entries()){
      const x=-.717+index*.255,y=2.16,n=compact?12:24
      matte.add(new THREE.CircleGeometry(.107,n).translate(x,y,8.132),0xb41720)
      matte.add(new THREE.CircleGeometry(.087,n).translate(x,y,8.136),0xfafaf5)
      for(const dir of [-1,1]){
        const mask=dir<0?bars:0x3f
        for(let i=0;i<7;i++)if(mask&(1<<i)){
          const dx=[0,1,1,0,-1,-1,0][i],dy=[2,1,-1,-2,-1,1,0][i]
          rear(matte,black,x+dir*.031+.021*dx,y+.022*dy,8.14,dx?.012:.049,dx?.046:.012)
        }
      }
    }
    // Motorway carrier data plate.
    rear(matte,navy,.598,2.16,8.132,.393,.197)
    rear(matte,pearl,.598,2.16,8.135,.362,.165)
    for(let i=0;i<5;i++){
      rear(matte,graphite,.577,2.111+i*.022,8.138,.284,.009)
    }
    rear(matte,ice,.598,2.219,8.138,.328,.016)
  }
  plate(parts,.816,8.108)
  rearSignal(parts,.989,.819,8.183)
}

export function semi(parts,tools){
  cabTrim(parts)
  chassis(parts,tools.wheelPair)
  if(parts.variant)cargoBody(parts,parts.variant,livery)
  else nordBox(parts)
  safetyFrame(parts,tools)
}

export function trailerFar(body,variant=0,tiny=false){
  cargoBody({matte:body,shiny:body,compact:true},variant,livery,true,tiny)
}
