import * as THREE from 'three';

const { lerp } = THREE.MathUtils;
const chrome = 0xc3cbd2, alloy = 0x7f8993, black = 0x080a0d, rubber = 0x171b21;
const body = 0xffffff, shade = 0xb9bec6, glass = 0x132331, darkGlass = 0x101d29;
const red = 0xff1a35, sides = [-1, 1];

// Left and right bodies share a longitudinal section. Axle centres stay in
// exactly the same place across detail levels and all three silhouettes.
export function roadCar(parts, sport, wagon, tools) {
  const { wheelPair, plate, headlightGlow, rearSignal, fenders } = tools;
  const { paint, matte, shiny, lights, compact } = parts;
  const w = sport ? 1 : wagon ? .928 : .944;
  const l = sport ? 2.34 : wagon ? 2.402 : 2.373;
  const sill = sport ? .138 : .174;
  const belt = sport ? .822 : wagon ? .992 : .972;
  const roof = sport ? 1.218 : wagon ? 1.487 : 1.404;
  const nose = sport ? .587 : wagon ? .782 : .739;
  const deck = sport ? .867 : wagon ? .998 : 1.009;
  const tail = sport ? .707 : wagon ? .845 : .833;
  const wire = compact ? 3 : 5;
  const n = compact ? 6 : 12;
  const frontZ = sport ? -1.372 : wagon ? -1.199 : -1.142;
  const upperZ = sport ? -.403 : wagon ? -.437 : -.294;
  const aftZ = sport ? .492 : wagon ? 1.639 : .799;
  const backZ = sport ? 1.529 : wagon ? 2.143 : 1.794;

  const frontCut = [.307-l, w*.978, sill+.008, nose+.124, w*.838];
  const rearCut = [l-.305, w*.988, sill+.018, deck+.048, w*.87];
  fenders(parts, [
    frontCut,
    [-1.905, w * .987, sill, sport ? .749 : .891, w * .83],
    [-1.397, w, sill, belt - .02, w * .864],
    [-.962, w * .986, sill, belt + .006, w * .897],
    [-.452, w * (sport ? .925 : .974), sill, belt + .009, w * .891],
    [.248, w * (sport ? .918 : .977), sill, belt + .013, w * .88],
    [.924, w * .989, sill, belt + (sport ? .073 : .039), w * .877],
    [1.451, w, sill, belt + (sport ? .123 : .062), w * .856],
    [1.886, w * .994, sill + .01, deck + .059, w * .871],
    rearCut,
  ], .336, .345);
  const hullVertices=paint.positions.length;
  matte.box(black, 0, sill, 0, 1.578, .065, 3.92);

  // The roof, A-posts and glass meet on a single continuous perimeter.
  // [longitudinal position, height, half roof width, half belt width, sill]
  const stations = [
    [frontZ, belt-.053, .755, .824, belt-.088],
    [frontZ+.118, belt+.021, .748, .852, belt-.032],
    [lerp(frontZ,upperZ,.46), lerp(belt,roof,.451), .713, .859, belt-.01],
    [lerp(frontZ,upperZ,.84), lerp(belt,roof,.777), sport ? .604 : .661, .849, belt+.001],
    [upperZ, roof-.087, sport ? .557 : .639, .841, belt+.004],
    [upperZ+.137, roof-.05, sport ? .539 : .627, .837, belt+.007],
    [lerp(upperZ,aftZ,.5), roof-.033, sport ? .54 : .629, .837, belt+.019],
    [aftZ-.157, roof-.049, sport ? .526 : .631, .836, belt+(sport ? .052 : .041)],
    [aftZ, roof-.078, sport ? .547 : .644, .827, belt+(sport ? .071 : .049)],
    [lerp(aftZ,backZ,.254), lerp(roof-.078,deck,.243), sport ? .571 : .666, .818, belt+(sport ? .089 : .053)],
    [lerp(aftZ,backZ,.728), lerp(roof-.078,deck,.691), sport ? .612 : .696, .808, belt+(sport ? .104 : .048)],
    [backZ, deck+(sport ? .048 : .021), sport ? .648 : .724, .804, deck-.03],
  ];
  const section = t => {
    const i = Math.max(0, Math.min(10, Math.floor(t)));
    return stations[i].map((p,k) => lerp(p,stations[i+1][k],t-i));
  };
  function crown(x,t,d=0) {
    const [z,y,r] = section(t);
    const f = 1-x*x;
    return [x*r,y+.035*f+d,z+(t<=4 ? -.069 : t>=8 ? .069 : 0)*f];
  }
  function flank(side,t,v,d=0) {
    const [z,y,r,x,h] = section(t);
    const bevel = 1-Math.pow(Math.max(0,1-v), .702);
    return [side*(lerp(x,r,bevel)+d),lerp(h,y,v),z];
  }
  function skin(target,tint,from,to,range) {
    target.grid(tint,n,to-from,(u,v)=>crown((u*2-1)*range,lerp(from,to,v)),true);
  }
  skin(shiny,glass,0,4,1);
  skin(paint,body,4,8,1);
  skin(shiny,darkGlass,8,11,1);
  // Side panes and the painted, radiused cant rails share edge vertices.
  for (const s of sides) {
    const at = (t,v,d)=>flank(s,t,v,d);
    const pane = (batch,tint,a,b,low,high,depth,steps) =>
      batch.grid(tint,steps,compact ? 2 : 4,(u,v)=>at(lerp(a,b,u),lerp(low,high,v),depth),s>0);
    const last = wagon ? 10 : sport ? 8 : 9;
    pane(paint,body,0,1,0,1,0,1);
    pane(shiny,darkGlass,1,last,0,.92,0,last-1);
    pane(paint,body,1,last,.92,1,0,last-1);
    pane(paint,body,last,11,0,1,0,11-last);
    for(const t of (sport ? [1,last] : [1,5.91,wagon ? 7.16 : 7.87,last])){
      const dt = t===5.91 ? .076 : .054;
      const rake = t===1 ? 0 : t===last ? -.16 : -.115;
      matte.grid(black,1,compact ? 2 : 4,(u,v)=>at(t+rake*v+dt*(2*u-1),.92*v,.007),s>0);
    }
    const edge = Array.from({length:last},(_,i)=>i+1);
    const rim = sport ? rubber : chrome;
    shiny.path(rim,edge.map(i=>at(i,.912,.004)),.011,wire);
    shiny.path(rim,edge.map(i=>at(i,.014,.006)),.009,wire);
    if (!sport) {
      matte.path(rubber,[4,5,6,7,8].map(t=>crown(.973*s,t,.003)),.006,wire);
      if (wagon) {
        const rail = [4.85,5.15,6,7,7.77,8.04].map((t,i)=>crown(.913*s,t,i===0||i===5 ? .003 : .055));
        shiny.path(alloy,rail,.023,wire);
      }
    }
    // Rubber window channels and a narrow bright return at the D pillar.
    matte.grid(black,1,compact?3:6,(u,v)=>at(last-.15*v-.085*u,.93*v,.012),s>0);
    if(!compact&&!sport)shiny.path(chrome,[0,.2,.4,.6,.8,1].map(v=>at(last-.15*v-.069,.923*v,.015)),.007,4)
    // Mirror stalk, body-colour cap and inset reflective back.
    const mz = sport ? -.884 : -.801;
    matte.rod(rubber,at(2.4,.064),[s*.981,belt+.078,mz],.024,wire);
    matte.oval(black,s*1.004,belt+.072,mz,.123,.064,.089);
    paint.oval(body,s*1.004,belt+.092,mz-.014,.126,.055,.086);
    shiny.oval(alloy,s*1.004,belt+.078,mz+.054,.106,.045,.04);
    shiny.grid(chrome,compact?4:8,1,(u,v)=>{
      const a=lerp(-1.06,.22,u)
      return [s*(1.004+.125*Math.cos(a)),belt+.068+.008*v,mz-.008+.093*Math.sin(a)]
    },s>0)
    // Concave pull cups and narrow, body-colour handles.
    for(const [x,y,z] of sport ? [[.919,.709,.324]] : [[w*.974,belt-.122,.026],[w*.986,belt-.101,.793]]){
      matte.oval(0x293039,s*x,y,z,.012,.031,.105);
      paint.oval(body,s*(x+.013),y+.009,z,.018,.02,.108);
      if (!compact) shiny.box(chrome,s*(x+.031),y+.009,z,.005,.009,.145);
    }
    // The sill turns in below the door, then folds out to a painted
    // rocker panel. A short lower strip covers the undertray's end.
    const sillEdge = [[.992,sill+.112,-1.034],[.969,sill+.121,-.842],[.958,sill+.117,-.47],
      [.963,sill+.128,.338],[.988,sill+.146,.844],[.996,sill+.177,1.005]];
    const rocker=(i,t)=>{
      const [x,y,z]=sillEdge[i]
      const d=[-.042,.004,.012,.007,-.009][t],e=[-.017,.003,.021,.063,y-sill][t]
      return [s*(x*w+d),sill+e,z]
    }
    matte.grid(rubber,5,1,(u,v,i,j)=>rocker(i,j),s>0)
    paint.grid(sport ? shade : body,5,3,(u,v,i,j)=>rocker(i,j+1),s>0)
    shiny.path(sport ? rubber : alloy,sillEdge.map((_,i)=>rocker(i,2)),.008,wire)
    if(!sport){
      // A subtle crease sweeps up toward the rear wheel. Pull the ends
      // back into the stamped side instead of using a floating box.
      const flankStops=[[-.956,.979,.315],[-.452,.969,.339],[.152,.973,.368],[.247,.975,.375],[.899,.986,.412]]
      const fold=(i,j,d=0)=>{
        const [z,x,y]=flankStops[i]
        return [s*(x*w+d+[-.011,.001,.004,-.007][j]),y+[0,.012,.02,.055][j],z+.003*j]
      }
      paint.grid(0xc9cdd2,4,1,(u,v,i,j)=>fold(i,j),s>0)
      paint.grid(body,4,2,(u,v,i,j)=>fold(i,j+1),s>0)
      for(const i of [0,2,4])matte.grid(0x282c33,1,3,(u,v,k,j)=>{
        const [x,y,z]=fold(i,j,.004)
        return [x,y,z+.006*u]
      },s>0)
    }
    if (sport) {
      // Swept air feed into the rear haunch, with painted turning vane.
      const lip = [[.946,.318,.375],[.969,.537,.595],[.984,.67,.68],[.996,.714,.948]];
      matte.grid(black,3,1,(u,v,i)=>{
        const [x,y,z]=lip[i];
        return [s*lerp(x,1,v),lerp(y,.317,v),lerp(z,.952,v)];
      },s<0);
      paint.path(shade,lip.map(([x,y,z])=>[s*x,y,z]),.024,wire);
    }
  }
  const across = (batch,color,t,a,b,d,radius,count=n)=>
    batch.path(color,Array.from({length:count+1},(_,i)=>crown(lerp(a,b,i/count),t,d)),radius,wire);
  across(matte,black,4,-1,1,.002,.013);
  across(matte,black,8,-1,1,.002,.013);
  across(matte,black,10.87,-1,1,.002,.012);
  if (!compact) {
    for(let i=1;i<9;i++){
      const t=8+i*.322;
      matte.grid(0x554844,n,1,(u,v)=>crown(1.87*u-.935,t+.011*v,.003),true);
    }
  }
  if (wagon) {
    matte.path(black,[crown(0,10.82,.017),crown(.57,10.55,.022)],.016,wire);
    across(matte,black,10.55,.24,.89,.025,.014,5);
    paint.box(body,0,roof-.047,aftZ+.085,1.354,.049,.186,-.014);
    matte.box(black,0,roof-.079,aftZ+.085,1.283,.034,.177);
    lights.box(red,0,roof-.079,aftZ+.179,.462,.016,.009);
  } else if(!sport) {
    across(lights,red,10.71,-.274,.274,.006,.009,5);
  }

  // Match the eight flank vertices of Batch.hull. At the ends of the
  // bumper, bend the full stack of pressings back to these same vertices.
  // Lights, grilles and trim are sampled on this very surface too.
  function cap(cut,levels,offsets) {
    const [z,width,low,high,top]=cut;
    const h=high-low;
    return {z, high, h, top,levels,offsets,
      x:[width*.895,width*.965,width*.99,width*.984,width,width*.994,Math.min(width*.992,top+.048),top],
      y:[0,.107,.205,.329,.722,.762,.905,.975].map(t=>low+h*t)};
  }
  const front=cap(frontCut,[sill+.015,sill+.04,sill+.087,sill+.142,nose-.155,nose-.083,nose-.024,nose+.007],
    [-.046,.003,.021,.022,.012,.017,.007,-.021]);
  const rear=cap(rearCut,[sill+.016,sill+.062,sill+.135,sill+.227,tail-.1,tail+.046,deck-.026,deck+.001],
    [-.044,.004,.024,.027,.008,.013,.017,-.008]);
  const breaks=compact ? [0,.38,.632,.731,.803,.86,.92,.968,1] :
    [0,.215,.438,.574,.687,.735,.777,.815,.854,.892,.929,.966,1];
  function face(sign,x,y,d=0){
    const c=sign<0 ? front : rear;
    let j=0;
    while(j<6 && c.levels[j+1]<y)j++;
    const t=(y-c.levels[j])/(c.levels[j+1]-c.levels[j]);
    const pick=a=>lerp(a[j],a[j+1],t);
    const k=Math.abs(x)/w;
    const u=Math.max(0,(k-.687)/.313);
    const turn=u*u;
    const width=k<=.687 ? Math.abs(x) : lerp(.687*w,pick(c.x),1-(1-u)*(1-u));
    const offset=d ? .001+d*.34 : 0;
    const z=lerp(l+pick(c.offsets)-.033*k*k,Math.abs(c.z),turn)+offset*(1-u);
    return [Math.sign(x)*(width+offset*u),lerp(y,pick(c.y),turn*(3-2*u)),sign*z];
  }
  for(const sign of sides){
    const c=sign<0 ? front : rear;
    const ring=breaks;
    const last=ring.length-1;
    const section=(i,j)=>face(sign,Math.sign(i)*w*ring[Math.abs(i)],c.levels[j]);
    const start=paint.indices.length;
    const firstColour=paint.colors.length
    paint.grid(body,last*2,7,(u,v,i,j)=>section(i-last,j),sign<0);
    // Match the flank's occlusion around each bumper corner.
    const levels=[.23,.42,.68,.59,.93,1.12,.96,1]
    for(let i=0;i<8;i++)for(let j=-last;j<=last;j++){
      const ramp=THREE.MathUtils.smoothstep(ring[Math.abs(j)],.51,1)
      const factor=lerp(1,levels[i],ramp)
      const offset=firstColour+3*(i*(2*last+1)+j+last)
      for(let k=0;k<3;k++)paint.colors[offset+k]*=factor
    }
    for(const row of [0,7]){
      const target=row ? paint : matte;
      target.grid(row ? body : black,last*2,row ? 4 : 1,(u,v,i)=>{
        const [x,y,z]=section(i-last,row);
        const ratio=Math.abs(x)/c.top;
        const crown=c.high-c.h*(.004+.021*Math.max(0,(ratio-.6)/.4));
        const rise=row ? .011*(1-ratio*ratio)*Math.sin(Math.PI*v) : 0;
        return [x,lerp(y,row ? crown : c.y[0],v)+rise,lerp(z,c.z,v)];
      },row ? sign<0 : sign>0);
    }
    // Reuse the hull's existing side vertices so normals interpolate
    // across the front and rear wings. Batch.hull stores cap copies last.
    const positions=paint.positions;
    const seam=new Map();
    const key=i=>Math.round(positions[i]*1e5)+','+Math.round(positions[i+1]*1e5);
    for(let i=0;i<hullVertices;i+=3) {
      if(Math.abs(positions[i+2]-c.z)<.00001 && !seam.has(key(i)))seam.set(key(i),i/3);
    }
    for(let j=start;j<paint.indices.length;j++){
      const i=paint.indices[j]*3;
      if(Math.abs(positions[i+2]-c.z)<.00001)paint.indices[j]=seam.get(key(i)) ?? i/3;
    }
  }
  function panel(batch,color,sign,x0,x1,lo0,lo1,hi0,hi1,d){
    // Include each shoulder vertex. A single quad would disappear under
    // the curved corner at oblique angles, especially at compact detail.
    const delta=x1-x0;
    const steps=[0,1];
    for(const k of breaks)for(const dir of sides){
      const t=(w*k*dir-x0)/delta;
      if(t>.001 && t<.999 && (k!==0 || dir>0))steps.push(t);
    }
    steps.sort((a,b)=>a-b);
    const rows=Math.max(1,Math.ceil(Math.abs(hi0-lo0)/.048));
    batch.grid(color,steps.length-1,rows,(a,v,i)=>{
      const u=steps[i];
      return face(sign,lerp(x0,x1,u),lerp(lerp(lo0,lo1,u),lerp(hi0,hi1,u),v),d);
    },sign*delta<0);
  }
  const flat = (batch,tint,sign,width,y,h,d)=>
    panel(batch,tint,sign,-width,width,y,y,y+h,y+h,d);
  const F=-1, R=1;
  // Integrated lower grille, split rear apron and bright bumper reveal.
  flat(matte,black,F,w*.463,sill+.045,nose-sill-.228,.049);
  for(let i=1;i<=5;i++){
    const y=lerp(sill+.04,nose-.17,i/6);
    flat(matte,0x353942,F,w*.447,y,.008,.052);
  }
  flat(matte,black,R,w*.905,sill+.027,.188,.064);
  flat(shiny,sport ? black : rubber,F,w*.854,sill+.018,.031,.067);
  if(sport){
    // The carbon lip returns under the nose, tying the vanes to the floor.
    const splitter=(u,v)=>{
      const x=u*2-1;
      const back=face(F,x*.891,sill+.021,.107)
      return [back[0],back[1]+.009*x*x,back[2]+.32*v]
    }
    matte.grid(black,12,1,splitter);
    shiny.grid(0x282e36,12,1,(u,v)=>{
      const [x,y,z]=splitter(u,0)
      return [x,y+.018*v,z]
    });
  }
  flat(shiny,sport ? rubber : alloy,R,w*.829,sill+.211,.016,.063);
  const plateY = sport ? .479 : wagon ? .603 : .609;
  const frontY = sport ? .334 : .424;
  plate(parts,plateY,l+.033);
  plate(parts,frontY,-l-.045);
  rearSignal(parts,w*.67,tail-.011,l+.024);
  wheelPair(parts,-1.406,w+.017,.336,.232);
  wheelPair(parts,1.408,w+.017,.345,sport ? .31 : .237);

  // Fine horizontal bars on the saloon and upright bright vanes on the
  // estate leave the coupe's low, black intake immediately identifiable.
  const grilleHeight = sport ? .085 : wagon ? .184 : .163;
  const grilleW = w*(sport ? .396 : wagon ? .369 : .409);
  const grilleY = nose-grilleHeight-.071;
  const grille = (batch,tint,a,b,u,v,d)=>{
    function g(x,y){
      const scallop=1-.065*Math.pow(Math.abs(2*y-1),4);
      const width=grilleW*(1+.127*(y-.5));
      return face(F,x*width*scallop,grilleY+y*grilleHeight,d);
    }
    batch.grid(tint,compact ? 5 : 10,compact ? 3 : 6,
      (s,t)=>g(lerp(a,b,s),lerp(u,v,t)),true);
  };
  if(!sport) {
    grille(shiny,wagon ? chrome : alloy,-1.035,1.035,-.054,1.057,.042);
    grille(matte,black,-1,1,0,1,.046);
    if(wagon) {
      for(let i=-9;i<=9;i++){
        const x=i*.101;
        shiny.quad(0xa6b1c0,
          face(F,x*grilleW*.908,grilleY+.008,.048),face(F,x*grilleW*.908+.009,grilleY+.008,.048),
          face(F,x*grilleW*1.03+.009,nose-.077,.048),face(F,x*grilleW*1.03,nose-.077,.048),true);
      }
    } else {
      for(let i=1;i<=5;i++) flat(shiny,0x596068,F,grilleW*(.893+.021*i),grilleY+i*.026,.006,.049);
    }
  }
  for(const sign of sides) {
    const y = sign<0 ? nose-.129 : tail+.003;
    const r = sport ? .037 : .047;
    const z = sign*(l+(sign<0 ? .036 : .031));
    shiny.oval(chrome,0,y,z,r,r,.008);
    shiny.oval(black,0,y,z+sign*.005,r*.83,r*.82,.007);
    for(const s of sides) {
      shiny.quad(chrome,[0,y+r*.73,z+sign*.014],
        [s*r*.72,y,z+sign*.014],[0,y-r*.73,z+sign*.014],
        [s*r*.38,y,z+sign*.014],s*sign>0);
    }
  }
  if(!sport) {
    flat(shiny,0x30363c,R,.368,plateY+.073,.021,.047);
    flat(shiny,chrome,R,.328,plateY+.092,.01,.049);
    for(const s of sides){
      const seam = [[.672,deck-.012],[.658,tail-.093],[.613,plateY-.065],
        [.554,plateY-.099],[.48,plateY-.107],[0,plateY-.107]];
      matte.path(rubber,seam.map(([x,y])=>face(R,s*x,y,.035)),.0045,wire);
      paint.grid(shade,1,1,(u,v)=>face(R,s*lerp(.289,.365+.057*v,u),
        plateY+lerp(-.076-.024*u,.072,v),lerp(.032,.022,u)),s<0);
      shiny.box(0xd9dfe4,s*.183,plateY+.07,l+.052,.054,.009,.023);
    }
  } else {
    flat(matte,black,R,w*.81,plateY-.09,.19,.052);
    // Air slots, individual diffusers and twin kick-up on the ducktail.
    for(let i=-3;i<=3;i++) {
      matte.box(rubber,i*.128,sill+.04,l-.036,.021,.123,.286,-.192);
    }
    shiny.box(black,0,deck+.099,1.774,1.235,.029,.609,.17);
    for(let i=0;i<6;i++) matte.box(rubber,0,deck+.158-i*.016,1.511+.1*i,1.269,.022,.069,.29);
    for(const s of sides) {
      matte.box(black,s*.482,deck+.073,l-.162,.06,.22,.11,-.26);
      matte.box(rubber,s*.482,deck+.013,l-.145,.114,.044,.193,-.06);
    }
    shiny.grid(0x22262a,n,3,(u,v)=>{
      const x=u*2-1;
      return [.934*x,deck+.147+.034*Math.pow(x,4)+.039*v-.018*Math.sin(Math.PI*v),l-.24+.192*v-.053*x*x];
    },true);
    matte.path(black,Array.from({length:n+1},(_,i)=>{
      const x=2*i/n-1;
      return [.934*x,deck+.186+.034*Math.pow(x,4),l-.048-.053*x*x];
    }),.012,wire);
  }

  for(const s of sides){
    const lens = (batch,tint,sign,a,b,y,h,pitch,d) =>
      panel(batch,tint,sign,w*s*a,w*s*b,y,y+pitch,y+h,y+h+pitch,d);
    // Swept headlamps with a tinted lens, recessed projector modules,
    // a bent daylight strip and a lower side intake.
    const fy=nose-(sport ? .136 : .149);
    const inner=wagon ? .394 : .437;
    const rise=wagon ? .017 : .028;
    if(sport){
      // A thin, upswept blade and three upright projector cells above
      // the full-depth cooling ducts give the coupe its own face.
      const blade=(batch,c,a,b,lo,hi,h,k,d)=>
        panel(batch,c,F,s*w*a,s*w*b,fy+lo,fy+hi,fy+lo+h,fy+hi+k,d);
      blade(shiny,black,.485,.932,-.009,-.058,.061,.16,.041);
      blade(shiny,0x243449,.552,.914,-.005,-.037,.051,.125,.044);
      blade(lights,0xf5ffff,.485,.926,.032,.078,.015,.019,.052);
      blade(lights,0xc0e9ff,.84,.926,-.041,.078,.014,.018,.053);
      for(let j=0;j<3;j++){
        const a=.623+j*.072
        blade(lights,0xf1fbff,a,a+.036,-.006,-.007,.039+j*.009,.046+j*.009,.051)
      }
      blade(shiny,black,.931,.986,-.045,.025,.147,.089,.041);
      blade(lights,0xedfeff,.924,.987,.078,.101,.019,.017,.05);
      panel(matte,black,F,s*.427,s*.93,sill+.04,sill+.028,fy-.043,fy-.087,.062)
      for(let j=0;j<4;j++){
        const a=.499+j*.095
        panel(matte,0x373f48,F,s*a,s*(a+.028),sill+.06,sill+.106,fy-.083,fy-.071,.072)
      }
      lens(shiny,0x303a43,F,.458,.923,sill+.038,.013,.012,.074)
      for(let j=0;j<2;j++){
        const x=(.389+.025*j)*s
        shiny.quad(black,[x,sill+.028,-l-.085],[x+.014*s,sill+.028,-l-.085],
          [x+.158*s,fy-.053,-l-.061],[x+.127*s,fy-.053,-l-.061])
      }
    }else{
      lens(shiny,black,F,inner-.02,.945,fy-.042,.122,rise,.041);
      lens(shiny,0x384556,F,inner,.935,fy-.034,.097,rise,.044);
      if(wagon){
        lens(lights,0xe3f6ff,F,inner,.928,fy+.006,.021,rise,.051)
        lens(lights,0xe3f6ff,F,.594,.631,fy-.027,.066,.015,.052)
        for(const x of [.681,.791]){
          lens(lights,0xffffff,F,x,x+.077,fy+.043,.022,.003,.052)
        }
      }else{
        lens(lights,0xf3fcff,F,inner,.929,fy+.043,.021,rise,.051);
        lens(lights,0xd7e9ff,F,inner,inner+.146,fy-.022,.049,.015,.05);
        for(let i=0;i<(compact ? 2 : 4);i++){
          const a=.622+i*.065;
          const y=fy-.019+rise*((a-inner)/(.935-inner));
          lens(lights,0xf7fbff,F,a,a+.045,y,.046,.006,.051);
        }
      }
      lens(shiny,0x192132,F,.937,.989,fy-.034+rise,.119,.021,.041);
      lens(lights,0xebfbff,F,.922,.986,fy+(wagon?.006:.043)+rise,.019,.016,.051);
      lens(matte,black,F,.541,.929,sill+.067,fy-sill-.156,.039,.057);
      lens(shiny,alloy,F,.53,.91,sill+.055,.017,.032,.069);
      if(wagon){
        lens(shiny,0x55616a,F,.658,.748,sill+.102,fy-sill-.224,.019,.063)
        lens(lights,0xe6f4ff,F,.708,.897,sill+.122,.021,.024,.067)
        lens(shiny,chrome,F,.552,.921,sill+.081,.015,.042,.067)
      }else for(let i=0;i<(compact ? 2 : 4);i++) {
        const y=lerp(sill+.076,fy-.083,(i+1)/(compact ? 3 : 5));
        lens(matte,0x30353a,F,.565,.887,y,.011,.014,.061);
      }
    }
    headlightGlow(lights,s*.645,fy+rise*.54,-l-.061,sport ? .78 : .84);
    if(!compact){
      // A bonnet seam follows the folded top, including the short
      // transition section in front of the wheel arch.
      const k=.574;
      const [x0,y0,z0]=face(F,s*w*k,front.levels[7]);
      const hoodPoint=(x,z,h,top,low=sill)=>
        [x,h-(h-low)*(.004+.021*Math.max(0,(Math.abs(x)/top-.6)/.4))+.003,z];
      const cut=hoodPoint(x0,front.z,front.high,front.top,front.y[0]);
      const crease=Array.from({length:5},(_,i)=>{
        const v=i/4;
        const arc=.011*(1-(x0/front.top)**2)*Math.sin(Math.PI*v);
        return [x0,lerp(y0+.003,cut[1],v)+arc,lerp(z0,front.z,v)];
      });
      crease.push(hoodPoint(s*.555,-1.905,sport ? .749 : .891,w*.83),
        hoodPoint(s*.579,-1.797,sport ? .76 : .904,w*.84),
        hoodPoint(s*.606,-1.397,belt-.02,w*.864),
        hoodPoint(s*.627,frontZ,belt-.02+.026*(frontZ+1.397)/.435,w*.881));
      matte.path(0x30353d,crease,.0039,wire);
    }

    // Curved optical guides follow the rear quarter around the corner.
    const low=tail-.067;
    const a= sport ? .112 : wagon ? .263 : .306;
    const slope = sport ? .014 : wagon ? .032 : .048;
    const level=x=>low+slope*(x-a)/(.945-a);
    const strip=(batch,tint,x0,x1,y,h,d)=>
      lens(batch,tint,R,x0,x1,level(x0)+y,h,level(x1)-level(x0),d);
    strip(shiny,sport ? 0x120e19 : 0x28030b,a-.029,.946,-.009,.143,.044);
    strip(shiny,0x610720,a-.012,.932,.003,.121,.047);
    strip(lights,red,a,.925,.087,.025,.052);
    strip(lights,0xff9383,a+.012,.912,.101,.006,.055);
    // A lateral return fades into the painted rear fender.
    const wrap = (batch,color,y,h,d)=>{
      batch.grid(color,compact ? 3 : 6,h>.06 ? 3 : 1,(u,v)=>{
        const k=lerp(.914,1,u);
        return face(R,s*w*k,level(k)+(y+v*h)*(1-.55*u)+.056*u,d+.021);
      },s<0);
    };
    wrap(shiny,0x490817,.003,.117,.002);
    wrap(lights,red,.085,.023,.006);
    if (sport) {
      strip(lights,red,0,a,.087,.025,.052);
      strip(lights,0xf90723,.353,.916,.017,.017,.053);
      for(let j=0;j<7;j++){
        const x=.385+j*.074;
        panel(lights,red,R,s*w*x,s*w*(x+.035),level(x)+.037,level(x)+.049,
          level(x)+.071,level(x)+.081,.054);
      }
    } else if (wagon) {
      strip(lights,0xf31529,.397,.905,.014,.018,.054);
      for(let j=0;j<4;j++) strip(lights,red,.716+.049*j,.743+.049*j,.036,.048,.054);
      strip(shiny,alloy,.424,.674,.042,.022,.053);
    } else {
      strip(lights,red,.371,.888,.011,.017,.054);
      strip(shiny,alloy,.588,.829,.039,.017,.054);
      for(let j=0;j<3;j++)strip(lights,red,.386+.059*j,.426+.059*j,.034,.033,.053);
    }
    lens(lights,0xcb1423,R,.566,.828,sill+.263,.021,.011,.041);
    // Deep tips with rolled rims in the rear diffuser.
    for(const x of (sport ? [.557,.721] : [.607])){
      const cx=x*s, cy=sill+.115;
      const rx=sport ? .076 : .122, ry=sport ? .071 : .044;
      const count=compact ? 8 : 14;
      const ring=(u,k,z)=>{
        const t=u*Math.PI*2;
        return [cx+rx*k*Math.cos(t),cy+ry*k*Math.sin(t),l+z];
      };
      shiny.grid(alloy,count,1,(u,v)=>ring(u,1,-.089+v*.16));
      shiny.grid(chrome,count,1,(u,v)=>ring(u,1-.158*v,.071));
      matte.grid(black,count,1,(u,v)=>ring(u,.85*(1-v),.07-.019*v));
    }
  }
}
