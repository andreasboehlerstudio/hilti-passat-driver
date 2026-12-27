import * as THREE from 'three'

const black=0x171b21, steel=0x54606b, silver=0xadb9c2, white=0xf5f6ef
const cyan=0x05b8dd, navy=0x0d2755, gold=0xffbc08, green=0x0a4539
const rust=0xad3021, indigo=0x242141, lime=0xd4f529, orange=0xf68022
const pairs=[-1,1]
const names=['NORD','ARVO','KAIX','EISX','VELO','WALD']
const base=[0xe6e8e7,0xb7c4c9,rust,white,indigo,green]
const ink=[navy,black,white,navy,lime,white]

// Four-letter marks made of solid strokes. Each stroke is one indexed quad.
// Local x runs left to right on the viewed panel, even on the opposite side.
function lettering(batch,variant,point,slant=0){
  const color=ink[variant]
  for(const [i,c] of [...names[variant]].entries()){
    const p=(x,y)=>point((i-1.5)*1.21+x-.5+slant*(y-.5),y-.5)
    const bar=(x,y,w,h,lean=0)=>batch.quad(color,p(x,y),p(x+w,y),p(x+w+lean,y+h),p(x+lean,y+h),h<0)
    if('REKLOD'.includes(c))bar(0,0,.225,1)
    if('REOS'.includes(c))bar(0,.792,1,.208)
    if('RES'.includes(c))bar(0,.396,1,.208)
    if('ELOS'.includes(c))bar(0,0,1,.208)
    if('OR'.includes(c))bar(.775,c==='R'?.5:0,.225,c==='R'?.5:1)
    if(c==='R')bar(.319,.5,.296,-.5,.412)
    if(c==='S'){bar(0,.5,.225,.5);bar(.775,0,.225,.5)}
    if(c==='I'){bar(.369,0,.262,1);bar(.112,.792,.776,.208);bar(.112,0,.776,.208)}
    if(c==='K'){bar(.12,.43,.32,.57,.56);bar(.14,.57,.31,-.57,.55)}
    if(c==='X'){bar(0,0,.29,1,.71);bar(.71,0,.29,1,-.71)}
    if(c==='A'||c==='V'){
      const y=c==='A'?0:1,h=c==='A'?1:-1
      bar(0,y,.248,h,.345)
      bar(.752,y,.248,h,-.345)
      if(c==='A'){bar(.204,.238,.59,.19);bar(.345,.853,.31,.147)}
    }
    if(c==='W'){
      bar(0,1,.216,-1,.18);bar(.784,1,.216,-1,-.18)
      bar(.178,0,.19,.696,.238);bar(.632,0,.19,.696,-.238)
    }
    if(c==='D'){
      bar(.22,0,.5,.208);bar(.22,.792,.5,.208);bar(.775,.226,.225,.548)
      for(const y of [0,1]){
        const d=y?-.226:.226
        batch.quad(color,p(.72,y),p(1,y+d),p(.775,y+d),p(.602,y+d*.92),y>0)
      }
    }
  }
}

function panel(batch,s,x,y,z,w,h,color,offset=0){
  const a=s*x,b=z-w*.5,d=z+w*.5
  batch.quad(color,[a,y,b],[a,y,d],[a,y+h,d+offset],[a,y+h,b+offset],s>0)
}

// Each haulier has a matching cab visor, nameplate and door accents.
export function cabTrim({variant:v,matte:b},nose){
  if(!v)return
  const accent=[0,gold,white,cyan,lime,orange][v]
  const backing=v===1?gold:base[v]
  b.grid(backing,6,1,(u,t)=>nose((u-.5)*1.392,3.126+t*.259,.014),true)
  lettering(b,v,(a,h)=>nose(-a*.253,3.256+h*.203,.032))
  b.grid(accent,12,1,(u,t)=>nose((u-.5)*2.107,1.79+.026*t,.028),true)
  for(const s of pairs){
    panel(b,s,1.245,1.515,-6.979,1.283,.062,accent,-.048)
    panel(b,s,1.245,1.452,-6.934,1.281,.023,accent,-.016)
  }
}
function back(batch,c,x,y,z,w,h){
  batch.quad(c,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z])
}
function disc(batch,c,x,y,z,r,n){
  batch.add(new THREE.CircleGeometry(r,n).translate(x,y,z),c)
}

// At very long range use the broad identifying colours only. Tiny bodies
// become instanced geometry, with no glass or emissive surfaces of their own.
function silhouette(b,v){
  b.box(black,0,.91,1.336,2.476,.492,13.414)
  if(v===1){
    b.add(new THREE.CylinderGeometry(1.165,1.165,12.888,10).rotateX(Math.PI/2)
      .translate(0,2.43,1.33),base[1])
    for(const s of pairs)panel(b,s,1.168,2.12,1.33,12.48,.634,gold)
    back(b,gold,0,2.43,7.799,1.97,.62)
    b.box(steel,0,3.664,1.26,.625,.166,11.38)
  }else if(v===5){
    b.box(0x754324,0,2.183,1.29,2.279,2.03,12.844)
    b.box(0x8c4c25,0,3.425,1.29,1.523,.548,12.819)
    for(const s of pairs){
      for(const z of [-4.7,-1.34,2,5.25,7.38])panel(b,s,1.17,1.124,z,.137,2.38,orange)
      panel(b,s,1.213,1.279,1.29,9.45,.788,green)
    }
    for(let i=0;i<8;i++)disc(b,0xd39853,(i%4-1.5)*.51,i>3?2.978:2.477,7.731,.236,5)
    back(b,green,0,1.693,8.094,2.449,.893)
  }else{
    const start=v===2?-4.105:-5.344,z=(8.081+start)*.5
    const height=v===2?3.79:v===4?3.855:3.942
    b.box(base[v],0,(height+1.141)*.5,z,2.476,height-1.141,8.081-start)
    b.box(steel,0,height-.051,z,2.53,.102,8.081-start)
    const accent=[navy,gold,white,cyan,lime][v]
    for(const s of pairs){
      panel(b,s,1.252,1.413,z,8.034-start,.257,accent)
      back(b,steel,s*.968,(height+1.146)*.5,8.104,.071,height-1.146)
      back(b,accent,s*.579,2.935,8.124,.714,.299)
    }
    back(b,black,0,(height+1.146)*.5,8.1,.059,height-1.146)
  }
  back(b,black,0,.821,8.104,2.412,.228)
  back(b,silver,0,.422,8.081,2.405,.137)
}

// Intermediate shadows, running gear and signal lenses are handled by the
// shared vehicle code. Use the same hard points as the full trailer.
function runningGear(b){
  b.box(0x394147,0,1.055,1.362,2.531,.191,13.484)
  b.box(black,0,.828,7.978,2.456,.312,.202)
  b.box(silver,0,.409,8.014,2.423,.159,.138)
  back(b,white,0,.816,8.104,.518,.117)
  for(const s of pairs){
    for(const y of [.51,.776])b.box(silver,s*1.163,y,.661,.073,.116,5.571)
    for(const z of [-1.905,.379,3.126])panel(b,s,1.108,.464,z,.084,.543,black)
    b.box(black,s*1.019,.471,7.217,.46,.66,.077)
    back(b,black,s*.928,.825,8.12,.611,.241)
    back(b,0x700815,s*.928,.829,8.136,.563,.176)
    back(b,0xd91b24,s*.789,.411,8.094,.45,.041)
    b.box(black,s*.797,.599,8.007,.122,.457,.142)
    b.quad(0xd71123,[s*.47-.11,.905,8.107],[s*.47,.731,8.107],
      [s*.47+.11,.905,8.107],[s*.47,.916,8.107])
  }
}

function upperLamps(lights,x,y,z){
  if(lights)for(const s of pairs)back(lights,0xff252b,s*x,y,z,.114,.048)
}

// Common door jambs, with an ISO container header, insulated reefer door
// or canvas curtain tailboard. Keep a gap between the two painted marks.
function doors({matte:b,shiny,lights,compact},v,mid,nord,start){
  const sea=v===2,curtain=v===4
  const height=sea?3.79:curtain?3.855:3.942
  const header=sea?0x712419:curtain?indigo:silver
  b.box(header,0,height-.051,(8.096+start)*.5,2.528,.102,8.096-start)
  b.box(steel,0,(height+1.12)*.5,8.059,2.495,height-1.12,.096)
  const rear=(color,x,y,w,h,z=8.135)=>back(b,color,x,y,z,w,h)
  for(const s of pairs){
    const x=s*.614
    rear(base[v],x,(height+1.105)*.5,1.175,height-1.326,8.117)
    if(sea)for(const y of [1.587,1.945,2.333,3.396]){
      rear(0x81261b,x,y,1.092,.154,8.122)
      rear(0xbf4633,x,y+.033,1.05,.084,8.126)
    }
    const edge=sea?gold:0xc71d25
    rear(edge,s*1.155,(height+1.096)*.5,.047,height-1.449)
    for(const y of [1.225,height-.196])rear(edge,x,y,1.077,.042)
    rear(0xcd1220,x,1.781,.583,.186)
    rear(0xffb521,x,1.781,.487,.111,8.14)
    if(!sea){
      rear(v===4?lime:navy,x,2.386,1.071,.127)
      rear(v===4?white:cyan,x,2.491,1.071,.033)
    }
    for(const xx of [.139,.987]){
      const r=xx*s
      rear(steel,r,(1.154+height)*.5,.056,height-1.203,8.154)
      if(mid)rear(silver,r+.008,(1.154+height)*.5,.023,height-1.204,8.177)
      else shiny.path(silver,[[r,1.147,8.171],[r,height-.067,8.171]],.022,compact?5:9)
      const dx=s*(xx>.5?-1:1)
      rear(black,r+dx*.093,1.422,.235,.093,8.186)
      rear(silver,r+dx*.115,1.435,.193,.038,8.198)
      if(!mid)for(const y of [1.21,2.086,3.171,height-.165]){
        b.box(steel,r,y,8.162,.097,.083,.061)
        if(!compact)shiny.box(silver,r,y,8.191,.046,.09,.024)
      }
    }
    for(const y of [1.429,2.102,2.924,height-.334]){
      rear(steel,s*1.15,y,.198,.077,8.154)
      if(!mid){
        shiny.box(silver,s*1.22,y,8.166,.066,.103,.071)
        rear(silver,s*1.128,y,.161,.044,8.171)
        if(!compact)for(const r of [1.08,1.151])rear(black,s*r,y,.014,.015,8.173)
      }
    }
    if(!mid||sea){
      for(const y of [1.201,height-.055]){
        rear(header,s*1.162,y,.137,.107,8.158)
        rear(black,s*1.159,y,.072,.052,8.165)
      }
    }
  }
  if(v===0)nord(b,(a,h)=>[(a-3.92)*.355+Math.sign(a-3.92)*.143,2.785+h*.355,8.138],true)
  else lettering(b,v,(a,h)=>[.296*a+Math.sign(a)*.166,2.897+.464*h,8.143])
  upperLamps(lights,1.158,height-.054,8.192)
}

function refrigerated({matte:b,shiny,compact},mid){
  b.box(white,0,2.51,-5.144,1.935,2.33,.492)
  b.box(navy,0,2.92,-5.344,1.763,.816,.108)
  for(const s of pairs){
    panel(b,s,.996,1.42,-5.14,.383,2.261,navy)
    for(let i=0;i<6;i++)panel(b,s,1.006,2.702+i*.114,-5.142,.268,.035,silver)
    if(!mid){
      const n=compact?8:16
      disc(b,black,.441*s,2.924,-5.401,.337,n)
      disc(shiny,silver,.441*s,2.924,-5.408,.088,n)
      for(let j=0;j<7;j++){
        const a=j*2*Math.PI/7
        const p=(r,t)=>[s*.441+r*Math.sin(a+t),2.924+r*Math.cos(a+t),-5.406]
        b.quad(steel,p(.076,0),p(.316,.24),p(.31,.58),p(.072,.41))
      }
    }
  }
}

function boxFreight(parts,v,mid,nord){
  const {matte:b,compact}=parts
  const sea=v===2, reefer=v===3, curtain=v===4
  const start=sea?-4.105:reefer?-4.89:-5.344
  const height=sea?3.786:curtain?3.851:3.936
  const z=(start+8.064)*.5,length=8.064-start
  b.box(base[v],0,(height+1.141)*.5,z,sea||curtain?2.36:2.469,height-1.141,length)
  if(reefer)refrigerated(parts,mid)
  for(const s of pairs){
    const side=(c,y,h,x=1.248)=>panel(b,s,x,y,z,length,h,c)
    side(sea?0x7d281f:steel,1.147,.099,1.249)
    side(sea?gold:0xffbd36,1.208,.037,1.256)
    side(sea?0x702519:silver,height-.155,.113,1.248)
    for(const end of [start,8.029]){
      b.box(sea?0x762219:silver,s*1.216,(height+1.14)*.5,end,.093,height-1.13,.098)
      for(const y of [1.199,height-.067])panel(b,s,1.266,y-.05,end,.1,.091,sea?gold:steel)
    }
    if(sea){
      // Alternating folded webs, with a stencilled white wordmark.
      const ribs=mid?24:compact?35:47
      b.grid(rust,4*ribs,1,(u,t,i)=>[s*([0,3].includes(i%4)?1.211:1.248),
        1.243+(height-1.388)*t,start+length*u],s>0)
      lettering(b,v,(a,h)=>[s*1.263,2.483+1.164*h,z-s*a*1.586])
      for(const end of [start+.272,7.764]){
        panel(b,s,1.264,1.396,end,.107,2.071,0x76241a)
        if(!mid)for(let k=0;k<8;k++)panel(b,s,1.269,2.151+k*.135,end,.073,.086,white)
      }
      panel(b,s,1.264,3.368,z,2.757,.087,gold)
      if(!mid){
        for(let i=0;i<9;i++)panel(b,s,1.267,1.492,z+s*(3.46+.102*i),.065,.149,white)
        for(let i=0;i<4;i++)panel(b,s,1.269,3.373,z-s*(4.56+.115*i),.051,.193,black,.097)
      }
    }else if(curtain){
      // Shallow folds are cut into the cloth itself. The tarp sits above
      // the deck and is tensioned by short black belts and silver buckles.
      const folds=mid?18:compact?24:36
      b.grid(indigo,folds*3,mid?1:compact?2:4,(u,t,i)=>{
        const billow=.026*Math.sin(Math.PI*t)
        const ripple=.023*Math.sin(i*2.08+t*1.22)
        return [s*(1.203+billow+ripple),1.25+(height-1.375)*t,start+length*u]
      },s>0)
      for(let j=0;j<21;j++){
        const at=start+.209+j*(length-.418)/20
        panel(b,s,1.266,1.17,at,.066,.497,black)
        panel(b,s,1.271,1.373,at,.092,.088,silver)
        if(!mid&&!compact){
          b.box(steel,s*1.255,1.621,at,.052,.054,.106)
          panel(b,s,1.278,1.393,at,.05,.037,black)
        }
      }
      lettering(b,v,(a,h)=>[s*1.269,2.744+1.153*h,z-s*1.698*a],.217)
      for(let j=0;j<3;j++)for(const d of pairs)
        panel(b,s,1.261,2.139,z+d*(4.658+j*.458),.277,1.179,j===0?white:lime,-s*.568)
      side(lime,1.764,.082,1.261)
    }else if(reefer){
      side(navy,1.259,.284)
      side(cyan,1.564,.092)
      // Layered ice shelf and a six-armed crystal on the forward quarter.
      for(let i=0;i<14;i++){
        const a=start+i*length/14,w=length/14
        const peak=1.761+.358*(.5+.5*Math.sin(i*2.7))
        b.quad(i%2?0x73ddfc:0x9de6fb,[s*1.242,1.615,a],[s*1.242,1.615,a+w],
          [s*1.242,peak-.097,a+w*.632],[s*1.242,peak,a+w*.426],s>0)
      }
      lettering(b,v,(a,h)=>[s*1.256,2.819+1.139*h,z-s*(1.317*a+1.033)],.083)
      for(let j=0;j<6;j++){
        const a=Math.PI*j/3
        const point=(r,w)=>[s*1.258,2.752+r*Math.sin(a)+w*Math.cos(a),
          z+s*(4.069+r*Math.cos(a)-w*Math.sin(a))]
        b.quad(cyan,point(0,-.076),point(.932,-.076),point(.932,.076),point(0,.076))
        for(const d of pairs)b.quad(cyan,point(.418,0),point(.598,0),point(.813,d*.272),point(.694,d*.32))
      }
      for(let j=0;j<8;j++)panel(b,s,1.249,2.438+.131*j,start+.384,.404,.048,steel)
    }else{
      b.quad(navy,[s*1.247,1.319,-5.329],[s*1.247,1.319,7.964],
        [s*1.247,1.512,7.964],[s*1.247,1.784,-5.329],s>0)
      side(0x058daa,1.816,.062)
      nord(b,(a,h)=>[s*1.251,2.472+h*.916,1.329-s*(a-3.065)*.916])
    }
  }
  doors(parts,v,mid,nord,start)
}

function tanker({matte:b,shiny,compact,lights},mid){
  const n=mid?14:compact?20:36
  const tank=mid?b:shiny
  const rings=[[-5.252,.931],[-5.123,1.091],[-4.905,1.176],[7.512,1.176],[7.806,1.091],[7.944,.931]]
  const circle=(u,r,z)=>[r*Math.cos(u*2*Math.PI),2.453+r*Math.sin(u*2*Math.PI),z]
  tank.grid(base[1],n,rings.length-1,(u,v,i,j)=>circle(u,rings[j][1],rings[j][0]))
  for(const z of [-5.252,7.944])disc(b,base[1],0,2.453,z,.931,n)
  for(const z of [-4.732,-2.841,5.441,7.369]){
    // Keep the chord between vertices clear of the curved yellow band,
    // including on the low-resolution shell, so the steel hoop stays solid.
    b.grid(steel,Math.max(28,n),1,(u,v)=>circle(u,1.211,z+.082*v))
    b.box(steel,0,1.352,z,1.935,.404,.17)
  }
  for(const s of pairs){
    b.grid(gold,1,mid?6:12,(u,v)=>{
      const h=1.193*(v-.5)
      return [s*Math.sqrt(1.195**2-h*h),2.453+h,-4.607+11.928*u]
    },s>0)
    // Subdivide the vertical strokes to follow the cylindrical shell.
    const wrap={quad:(c,a,bottom,right,left)=>{
      const slices=Math.abs(left[1]-a[1])>.35?4:1
      b.grid(c,1,slices,(u,v)=>{
        const h=THREE.MathUtils.lerp(a[1],left[1],v)*.888
        const dx=u?THREE.MathUtils.lerp(bottom[0],right[0],v):THREE.MathUtils.lerp(a[0],left[0],v)
        return [s*Math.sqrt(1.213**2-h*h),2.453+h,1.365-s*dx*1.52]
      })
    }}
    lettering(wrap,1,(a,h)=>[a,h],.104)
    b.box(steel,s*.292,3.813,1.141,.036,.043,11.749)
    if(!mid)for(let i=0;i<6;i++)b.box(steel,s*.292,3.705,-4.541+i*2.293,.035,.238,.035)
    b.box(steel,s*1.062,1.295,7.997,.288,.221,.115)
  }
  b.box(silver,0,3.616,1.14,.656,.077,11.853)
  for(const z of [-3.634,-.277,3.152,6.12])b.box(steel,0,3.717,z,.44,.129,.505)
  back(b,gold,0,2.509,7.97,1.699,.672)
  lettering(b,1,(a,h)=>[a*.308-.075,2.503+h*.423,7.994])
  b.quad(0xd71914,[-.195,1.897,7.953],[0,1.694,7.953],[.195,1.897,7.953],[0,2.096,7.953])
  for(const x of [.808,1.111])b.box(steel,x,2.417,8.086,.034,2.547,.044)
  for(let j=0;j<10;j++)b.box(silver,.959,1.274+.257*j,8.09,.341,.033,.036)
  b.box(silver,.814,2.26,7.846,.045,.045,.469)
  for(const x of [.808,1.111]){
    b.path(silver,[[x,3.674,8.092],[x,3.783,7.799],[.291,3.803,7.064]],.022,4)
  }
  if(!mid){
    for(const s of pairs){
      for(const z of [-3.61,6.192]){
        // Diamond placards and paired brackets for the dispensing hose.
        b.quad(0xd71914,[s*1.214,2.442,z-.246],[s*1.214,2.212,z],
          [s*1.214,2.442,z+.246],[s*1.214,2.672,z],s<0)
        b.box(steel,s*1.026,1.331,z,.173,.398,.129)
      }
      shiny.path(silver,[[s*1.056,1.349,-4.211],[s*1.056,1.349,6.577]],.088,compact?6:9)
      for(const z of [-4.33,6.493])b.box(black,s*1.054,1.349,z,.204,.212,.133)
    }
    back(b,black,-.509,1.961,7.96,.367,.247)
    back(b,orange,-.509,1.961,7.978,.335,.207)
    back(b,black,-.509,1.961,7.986,.335,.014)
  }
  upperLamps(lights,1.084,1.303,8.064)
}

function timber({matte:b,lights,compact},mid){
  const n=mid?6:compact?8:13
  for(let row=0;row<5;row++){
    const count=[4,3,4,3,2][row]
    for(let i=0;i<count;i++){
      const x=(i-(count-1)*.5)*.542,y=1.41+row*.451
      const length=12.593+.372*Math.sin(i*3+row*7)
      const r=.264+.005*Math.sin(i+row)
      const end=1.311+length*.5
      b.add(new THREE.CylinderGeometry(r,r,length,n,1,true).rotateX(Math.PI/2).translate(x,y,1.311),
        [0x6a371c,0x844c27,0x94582f,0x59311b][(i+row)%4])
      disc(b,0xd0985d,x,y,end,r,n)
      disc(b,0xc0874d,x,y,2.622-end,r,n)
      if(!mid){
        disc(b,0xb47c41,x,y,end+.01,r*.72,n)
        disc(b,0xd8a166,x,y,end+.021,r*.61,n)
      }
    }
  }
  for(const s of pairs){
    for(const z of [-4.675,-1.426,1.84,4.817,7.432]){
      b.box(orange,s*1.139,2.337,z,.131,2.475,.147)
      panel(b,s,1.212,1.163,z,.078,2.294,0x984018)
    }
    b.box(green,s*1.216,1.763,1.325,.055,1.035,9.164)
    lettering(b,5,(a,h)=>[s*1.262,1.766+.717*h,1.322-s*a*1.426])
    panel(b,s,1.259,1.289,1.325,9.074,.039,orange)
    for(const z of [-3.47,2.381,6.431]){
      b.grid(gold,1,3,(u,v,i,j)=>[s*[1.112,1.112,.537,0][j],
        [1.207,2.67,3.494,3.503][j],z+.114*u],s>0)
    }
  }
  b.box(green,0,1.684,8.01,2.421,1.036,.123)
  lettering(b,5,(a,h)=>[a*.449,1.692+h*.585,8.098])
  for(const y of [1.254,2.084])back(b,orange,0,y,8.102,2.388,.057)
  upperLamps(lights,1.111,2.086,8.118)
}

export function cargoBody(parts,variant,nord,mid=false,tiny=false){
  if(tiny)return silhouette(parts.matte,variant)
  if(mid)runningGear(parts.matte)
  if(variant===1)tanker(parts,mid)
  else if(variant===5)timber(parts,mid)
  else boxFreight(parts,variant,mid,nord)
}
