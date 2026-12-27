import * as THREE from 'three'
import {mercedes} from './cab-mercedes.js'
import {scania} from './cab-scania.js'
import {man} from './cab-man.js'

const black=0x0b1014, rubber=0x23282c, graphite=0x394147, steel=0x6a737c
const alloy=0xb3bdc6, white=0xffffff, glass=0x122637
const sides=[-1,1]
const types={mercedes,scania,man}

// Heights, widths and rake above the sill. The bottom of the windscreen
// meets a shared hard point, but the glass angle and roof profile vary.
const roofs={
  mercedes:[[2.95,1.203,-7.927],[3.109,1.187,-7.884],[3.38,1.151,-7.776],
    [3.63,1.126,-7.563],[3.813,1.102,-7.258],[3.91,1.066,-6.938],[3.938,1.019,-6.611]],
  scania:[[2.94,1.221,-8.038],[3.102,1.215,-8.028],[3.402,1.192,-7.98],
    [3.682,1.172,-7.941],[3.856,1.164,-7.876],[3.963,1.124,-7.745],[3.999,1.044,-7.461]],
  man:[[2.942,1.204,-7.965],[3.147,1.199,-7.936],[3.213,1.186,-7.907],
    [3.277,1.159,-7.781],[3.442,1.11,-7.413],[3.747,1.079,-6.927],[3.88,1.021,-6.488]]
}

export function tractor(parts,{plate,headlightGlow},mid=false){
  const {paint,matte,shiny,lights,compact,cab}=parts
  const star=cab==='mercedes', swede=cab==='scania'
  const sections=[
    [.273,1.106,-8.007],[.337,1.185,-8.109],[.447,1.224,-8.131],
    [.909,1.234,-8.132],[1.121,1.233,-8.131],[1.815,1.232,-8.13],
    [1.96,1.23,-8.128],...roofs[cab]]
  const [height,top,roofZ]=sections.at(-1)
  const back=-5.677
  function section(y){
    let n=1
    while(n<sections.length-1&&sections[n][0]<y)n++
    const [a,w,z]=sections[n-1], [b,W,Z]=sections[n],t=(y-a)/(b-a)
    return [w+(W-w)*t,z+(Z-z)*t]
  }
  function nose(x,y,offset=0){
    const [w,z]=section(y),r=x/w
    return [x,y,z+.055*r*r+.247*r**18-offset]
  }
  paint.grid(white,mid?10:compact?18:36,sections.length-1,(u,v,i,j)=>{
    const [y,w]=sections[j]
    return nose((u*2-1)*w,y)
  },true)
  const rear=y=>back-Math.max(0,y-3.85)*.35
  paint.grid(0xc9cdcf,1,sections.length-1,(u,v,i,j)=>{
    const [y,w]=sections[j]
    return [(u*2-1)*w,y,rear(y)]
  })
  paint.quad(white,[-top,height,roofZ],[top,height,roofZ],[top,height,rear(height)],[-top,height,rear(height)],true)
  if(!mid)matte.box(black,0,.706,-6.87,1.52,.766,2.37)
  function face(batch,color,a,b,y,h,p,q,d,rows=1,n=mid?4:compact?8:16){
    batch.grid(color,n,rows,(u,v)=>nose((a+(b-a)*u)*(1-v)+(p+(q-p)*u)*v,y+h*v,d),true)
  }
  const band=(batch,c,w,y,h,W,d)=>face(batch,c,-w,w,y,h,-W,W,d)
  const panel=(side,batch,c,a,b,y,h,p,q,d)=>face(batch,c,Math.min(side*a,side*b),
    Math.max(side*a,side*b),y,h,Math.min(side*p,side*q),Math.max(side*p,side*q),d,1,mid?2:compact?3:6)
  // Surround, glazing and visor. Keep these out of the badge panel below.
  const wind=mid?8:compact?12:26
  face(matte,black,-1.167,1.167,1.94,1.059,-1.128,1.128,.032,1,wind)
  face(shiny,glass,-1.121,1.121,1.991,.925,-1.084,1.084,.058,1,wind)
  const visor=star?.091:swede?.129:.19
  face(matte,star?black:rubber,-1.175,1.175,2.897-visor*.22,visor,-1.163,1.163,.098,1,wind)
  if(swede)band(shiny,alloy,1.155,3.008,.047,1.15,.095)
  else if(!star)band(shiny,graphite,1.169,2.857,.031,1.166,.114)
  types[cab](parts,{nose,face,band,panel,headlightGlow,plate,mid})
  for(const side of sides){
    const x=side*1.153
    const bands=sections.slice(4)
    paint.grid(white,1,bands.length-1,(u,v,i,j)=>{
      const [y,w,z]=bands[j]
      return [side*w,y,i?rear(y):z+.302]
    },side>0)
    if(mid){
      const pane=(z0,z1,y,h,tint,lean=0)=>{
        const X=(Y)=>side*(section(Y)[0]+.019)
        matte.quad(tint,[X(y),y,z0],[X(y),y,z1],[X(y+h),y+h,z1+lean],[X(y+h),y+h,z0+lean],side>0)
      }
      pane(-7.747,-6.385,1.95,1.003,glass,swede?.053:.145)
      if(!star)pane(-6.191,-5.84,2.136,.821,glass)
      pane(-6.364,-5.795,.436,.625,steel)
      pane(-6.632,-6.372,1.71,.075,black)
      paint.quad(white,[side*1.222,.352,-7.813],[side*1.222,.352,back],
        [side*1.232,1.121,back],[side*1.232,1.121,-7.813],side>0)
      matte.add(new THREE.RingGeometry(.505,.582,8,1,0,Math.PI)
        .rotateY(side*Math.PI/2).translate(side*1.253,.498,-6.963),graphite)
      matte.box(steel,side*1.031,.662,-5.153,.402,.607,1.828)
      if(star)matte.box(black,side*1.339,2.855,-7.72,.38,.106,.23)
      else {
        matte.box(rubber,side*1.409,2.41,-7.836,.202,.719,.177)
        matte.box(black,side*1.284,2.676,-7.802,.291,.066,.135)
      }
      continue
    }
    // Open front wheel wells, recessed stair treads and door return.
    for(const [a,b] of [[-7.833,-7.52],[-6.406,back]]){
      paint.box(0xcfd3d6,side*1.006,.764,(a+b)*.5,.436,.714,b-a)
    }
    matte.box(black,side*1.225,.711,-6.1,.015,.648,.49)
    for(let i=0;i<3;i++){
      matte.box(steel,side*1.217,.407+.217*i,-6.101,.092,.057,.509)
      shiny.box(alloy,side*1.257,.419+.217*i,-6.101,.018,.023,.47)
    }
    // Stamped panel lines and a sloping door shoulder around the front arch.
    const rib=(c,y,z,w,h,d)=>matte.box(c,side*(section(y)[0]+d),y,z,.011,h,w)
    rib(graphite,1.316,-6.966,1.393,.017,.007)
    rib(steel,1.337,-6.966,1.393,.012,.008)
    rib(graphite,1.844,-7.109,1.036,.016,.009)
    rib(0xe98e20,1.152,-7.676,.17,.063,.008)
    rib(rubber,1.204,-5.941,.357,.067,.009)
    // Door tread recessed above the wheel, with a folded lower lip. The
    // detail follows each cab's taper and stays attached under a reskin.
    const ledge=(u,v,d)=>{
      const y=1.145+.116*v,z=-7.583+1.178*u-.09*v
      return [side*(section(y)[0]+d),y,z]
    }
    matte.grid(graphite,1,1,(u,v)=>ledge(u,v,.011),side>0)
    matte.grid(black,1,1,(u,v)=>ledge(.027+.945*u,.14+.72*v,.016),side>0)
    shiny.grid(steel,1,1,(u,v)=>ledge(u,.118*v,.02),side>0)
    for(let i=0;i<(compact?5:9);i++){
      const d=(i+.45)/(compact?5:9)
      matte.grid(steel,1,1,(u,v)=>ledge(d+.015*u,.19+.56*v,.022),side>0)
    }
    matte.path(rubber,[[side*1.229,1.439,-7.761],[side*1.234,1.939,-7.762],[side*1.21,2.996,-7.617]],.011)
    paint.grid(white,compact?9:18,1,(u,v)=>{
      const dz=(u*2-1)*.557
      return [side*(1.243-.01*v),v?1.122:.486+Math.sqrt(.587**2-dz*dz),-6.963+dz]
    },side>0)
    if(!compact){
      matte.path(rubber,[[side*1.193,3.021,-7.617],[side*1.194,3.021,-6.144],[side*1.192,3.021,-5.765]],.009)
      matte.path(graphite,[[side*1.179,3.303,-7.179],[side*1.183,3.303,-5.869]],.011)
      for(const z of [-6.19,-6.083,-5.976]){
        matte.box(black,side*1.218,.773,z,.097,.012,.045)
        matte.box(black,side*1.218,.556,z,.097,.012,.045)
      }
    }
    const flank=(batch,color,z,y,w,h,offset)=>{
      batch.grid(color,1,1,(u,v)=>[side*(section(y+h*v)[0]+offset),y+v*h,z+u*w+v*(swede?.057:.148)],side>0)
    }
    flank(matte,black,-7.73,1.94,1.378,1.046,.008)
    flank(shiny,glass,-7.683,1.991,1.258,.939,.016)
    flank(matte,black,-6.801,1.968,.046,.999,.025)
    flank(matte,graphite,-7.667,1.958,1.241,.023,.024)
    flank(shiny,steel,-7.642,1.954,1.187,.009,.027)
    if(!compact){
      flank(matte,graphite,-6.343,1.24,.058,.643,.009)
      for(const y of [1.356,1.766])flank(shiny,alloy,-6.339,y,.041,.046,.013)
    }
    if(!star){
      flank(matte,black,-6.26,2.12,.407,.846,.012)
      flank(shiny,glass,-6.21,2.167,.318,.747,.018)
    }
    matte.path(rubber,[[side*1.238,1.123,-6.291],[side*1.237,1.93,-6.291],[side*1.203,2.986,-6.147]],.008,4)
    matte.box(black,side*1.24,1.808,-6.501,.027,.063,.242)
    shiny.box(steel,side*1.257,1.823,-6.49,.018,.021,.206)
    if(star){
      // Slim digital mirror arms in place of large conventional housings.
      matte.path(black,[[x,2.913,-7.729],[side*1.289,2.927,-7.742],[side*1.471,2.892,-7.756]],.047,compact?4:7)
      matte.box(rubber,side*1.476,2.876,-7.733,.164,.112,.286,.07)
      shiny.box(steel,side*1.477,2.867,-7.588,.084,.057,.013)
      matte.box(black,side*1.477,2.87,-7.575,.043,.046,.023)
      panel(side,lights,white,.878,1.047,3.138,.039,.885,1.051,.026)
      panel(side,shiny,graphite,.866,1.065,3.108,.084,.867,1.068,.016)
    }else{
      for(const y of [2.148,2.77]){
        matte.path(rubber,[[x,y,-7.699],[side*1.381,y,-7.855],[side*1.419,y-.058,-7.803]],.032)
      }
      // Two-part mirror shell, with a split between main and convex glass.
      const shell=[[2.008,.052],[2.043,.091],[2.136,.104],[2.653,.104],[2.77,.091],[2.8,.048]]
      matte.grid(rubber,compact?8:14,shell.length-1,(u,v,i,j)=>{
        const [y,r]=shell[j],a=Math.PI*2*u
        return [side*1.421+Math.cos(a)*r,y,-7.812+Math.sin(a)*r]
      },true)
      for(const [y,r] of [shell[0],shell.at(-1)]){
        matte.add(new THREE.CircleGeometry(r,compact?8:14).rotateX(y>2.5?-Math.PI/2:Math.PI/2)
          .translate(side*1.421,y,-7.812),rubber)
      }
      for(const [h,y] of [[.186,2.146],[.451,2.499]]){
        shiny.box(0x546776,side*1.424,y,-7.718,.152,h,.031)
      }
      ;(swede?paint:matte).grid(swede?white:graphite,compact?4:8,2,(u,v)=>{
        const a=(u-.5)*2.46
        return [side*1.421+.112*Math.sin(a),2.203+.541*v,-7.812-.111*Math.cos(a)]
      },true)
      if(swede){
        panel(side,matte,rubber,.68,1.109,3.618,.17,.698,1.09,.043)
        panel(side,lights,white,.747,1.053,3.678,.048,.76,1.053,.066)
        panel(side,shiny,steel,.735,1.076,3.751,.023,.738,1.077,.058)
        flank(matte,rubber,-7.495,3.374,.983,.098,.013)
        flank(shiny,graphite,-7.394,3.422,.794,.025,.02)
      }else{
        panel(side,matte,black,.681,1.109,3.055,.122,.704,1.101,.039)
        panel(side,lights,white,.748,1.078,3.109,.035,.758,1.082,.054)
        paint.path(0xcfd4d9,[[side*1.14,3.307,-7.401],[side*1.112,3.536,-6.616],[side*1.077,3.71,-5.9]],.031)
      }
    }
    matte.path(black,[nose(side*.117,1.986,.06),nose(side*.524,2.039,.063),nose(side*1.026,2.05,.061)],.013)
    matte.path(rubber,[nose(side*.313,1.936,.041),nose(side*.593,2.036,.068)],.012)
    if(!compact){
      paint.path(0xdce1df,[[side*1.201,3.045,-7.34],[side*1.202,3.046,-5.785]],.016)
      for(let j=0;j<4;j++)flank(matte,rubber,-6.038,1.363+j*.102,.252,.047,.015)
    }
  }

}
