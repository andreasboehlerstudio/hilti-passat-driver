import * as THREE from 'three';

const { lerp } = THREE.MathUtils;
const tau=Math.PI*2;
const sides=[-1,1];
const black=0x080a0e, rubber=0x191d21, graphite=0x343b42, chrome=0xc8d1d8, alloy=0x8e969f;
const glass=0x142533, lens=0x28394a, ivory=0xf5f2e7, garnet=0x520718;
const profiles={
  hatch:{w:.92,l:2.14,h:1.445,axles:[-1.301,1.304],r:.329,sill:.162,
    nose:.832,belt:.963,deck:1.012,lamp:.704,tail:.819,
    wind:-1.169,pillar:-.397,aft:1.406,back:1.989,rw:.671},
  coupe:{w:.955,l:2.345,h:1.318,axles:[-1.376,1.296],r:.342,sill:.171,
    nose:.854,belt:.903,deck:.936,lamp:.666,tail:.774,
    wind:-.87,pillar:-.138,aft:.566,back:1.931,rw:.614},
  mini:{w:.88,l:2.05,h:1.547,axles:[-1.288,1.286],r:.307,sill:.187,
    nose:.936,belt:1.007,deck:1.018,lamp:.75,tail:.791,
    wind:-1.096,pillar:-.545,aft:1.531,back:1.91,rw:.692},
};

// Use one set of body sections at both LODs. The same curved end panels
// carry the permanently visible running lights and the simplified lenses.
function model(parts,tools,mid,color){
  const {style,compact,paint,matte,shiny,lights}=parts;
  const {w,l,h,axles,r,sill,nose,belt,deck,lamp,tail,wind,pillar,aft,back,rw}=profiles[style];
  const coupe=style==='coupe', mini=style==='mini', hatch=style==='hatch';
  const steps=mid ? 3 : compact ? 6 : 12;
  const trim=mini ? black : coupe ? chrome : graphite;
  const roof=mini ? shiny : paint;
  const lid=mini ? ivory : color;
  const arc=mini ? .224 : coupe ? .163 : .176;
  const roll=x=>arc*Math.pow(Math.abs(x)/w,5)+.028*(x/w)**2;
  // Step the front and rear through a rolled bumper, number plate inset,
  // then round the top edge of the bonnet and luggage compartment.
  function recess(sign,x,y){
    const t=y-sill;
    const lip=sill+(coupe ? .227 : mini ? .194 : .158);
    const top=sign===1 ? deck : nose;
    const underside=.075*Math.max(0,1-t/.137)**2;
    const cap=(coupe ? .042 : .066)*Math.max(0,1-(top-y)/.118)**2;
    const bumper=.024*Math.max(0,1-Math.abs(y-lip)/.117);
    return roll(x)+underside+cap-bumper;
  }
  const end=(sign,x,y,depth=0)=>[x,y,sign*(l-recess(sign,x,y)+depth)];
  const rise=z=>{
    if(z<wind)return lerp(nose,belt,Math.pow((z+l)/(l+wind),.7));
    if(z>back)return lerp(deck+.024,deck,(z-back)/(l-back));
    return lerp(belt,deck+.024,(z-wind)/(back-wind));
  };
  const lip=r+.03;
  const width=z=>{
    const f=Math.min(1,Math.abs(z-(z<0?axles[0]:axles[1]))/.741);
    return w*(1-(coupe ? .055 : .032)*f*f-.038*Math.max(0,1-(l-Math.abs(z))/.233));
  };
  // Each cross section runs from under the rocker up around the shoulder
  // to the centreline. The arch follows the actual wheel centre and radius.
  const stations=[-l,.208-l];
  for(const z of axles){
    stations.push(z-lip-.022);
    const count=mid ? 4 : compact ? 10 : 16;
    for(let i=0;i<=count;i++)stations.push(z+lip*Math.sin(Math.PI*(i/count-.5)));
    stations.push(z+lip+.022);
  }
  stations.push(0,wind,back,l-.21,l);
  const cuts=[...new Set(stations)].sort((a,b)=>a-b);
  const profile=mid ? [[.92,0],[1,.74],[.867,.969],[0,1]] :
    [[.906,0],[.967,.067],[.983,.162],[.965,.298],[.992,.68],[1,.746],
      [.994,.787],[.957,.897],[.878,.975],[.572,.996],[0,1]];
  function edge(z,i,s){
    const W=width(z), high=rise(z);
    const [x,t]=profile[i];
    const dz=Math.abs(z-(z<0 ? axles[0] : axles[1]));
    const opening=dz<=lip+.00001;
    const low=opening ? r+Math.sqrt(Math.max(0,lip*lip-dz*dz)) : sill;
    const X=s*(opening ? lerp(W+.004,W*x,Math.pow(t,1.3)) : W*x);
    const Y=Math.max(lerp(sill,high,t),lerp(low,high,t*t*t));
    const bend=Math.max(0,1-(l-Math.abs(z))/.521);
    return [X,Y,z-Math.sign(z)*recess(Math.sign(z),X,Y)*bend*bend];
  }
  const joins=profile.length-1;
  for(const s of sides){
    const start=paint.colors.length;
    paint.grid(color,cuts.length-1,joins,(u,v,i,j)=>edge(cuts[i],j,s),s>0);
    // Shadow below the waistline, with a bright shoulder highlight.
    const shade=mid ? [.36,1.07,1,1] : [.22,.41,.69,.66,.98,1.15,.98,.91,.98,1,1];
    for(let j=0;j<=joins;j++)for(let i=0;i<cuts.length*3;i++)paint.colors[start+j*cuts.length*3+i]*=shade[j];
  }
  for(const sign of sides){
    // Share the perimeter with the side surfaces all the way to the crown.
    paint.grid(color,steps*2,joins,(u,v,i,j)=>{
      const [x,y]=edge(l*sign,j,1);
      return end(sign,(2*u-1)*x,y);
    },sign<0);
  }
  if(!mid)matte.box(black,0,sill+.019,0,w*1.678,.047,2*l-.726);

  for(const s of sides){
    for(const z of axles){
      const samples=mid ? 5 : compact ? 9 : 18;
      const arcPoint=(u,v)=>{
        const a=(u-.5)*Math.PI;
        const rad=lip+(hatch ? .019 : mini ? .036 : .014)*v;
        return [s*(width(z+rad*Math.sin(a))+.012),r+rad*Math.cos(a),z+rad*Math.sin(a)];
      };
      if(!mid)(mini ? matte : paint).grid(mini ? graphite : color,samples,1,arcPoint,s<0);
      matte.grid(black,samples,1,(u,v)=>{
        const [x,y,d]=arcPoint(u,0);
        return [x-s*.013,lerp(y,sill,v),d];
      },s>0);
    }
    const start=axles[0]+lip, stop=axles[1]-lip;
    const rail=(t,y,d)=>{
      const z=lerp(start,stop,t);
      return [s*(width(z)*.992+d),y,z];
    };
    matte.grid(hatch ? graphite : rubber,mid ? 3 : 8,1,(u,v)=>rail(u,sill-.003+.092*v,.001),s>0);
    if(!mid){
      shiny.grid(coupe ? chrome : hatch ? 0x9b1920 : alloy,8,1,
        (u,v)=>rail(u,sill+.062+.017*v,.009),s>0);
    }
  }

  // A low swept cabin on the fastback, a steep rear hatch on the hot
  // hatch and a nearly upright black glasshouse under the mini's white lid.
  const stationsCab=[
    [wind, .83*w, belt-.035],
    [lerp(wind,pillar,.44), .798*w, lerp(belt,h,.435)],
    [pillar,rw,h-.084],
    [pillar+.149,rw-.012,h-.047],
    [lerp(pillar,aft,.47),rw-.009,h-.032],
    [aft-.134,rw-.007,h-.047],
    [aft,rw,h-.075],
    [lerp(aft,back,.46),lerp(rw,.789*w,.46),lerp(h-.071,deck+.023,.415)],
    [back-.04,.803*w,deck-.012],
  ];
  function cabin(t){
    const j=Math.min(7,Math.floor(t));
    return stationsCab[j].map((x,i)=>lerp(x,stationsCab[j+1][i],t-j));
  }
  function top(x,t,d=0){
    const [z,W,y]=cabin(t);
    const bow=1-x*x;
    return [x*W,y+.032*bow+d,z+.047*bow*(t<2 ? -1 : t>6 ? 1 : 0)];
  }
  function flank(s,t,v,d=0){
    const [z,W,y]=cabin(t);
    return [s*(lerp(width(z)*.926,W,v*(.69+.31*v))+d),lerp(rise(z)-.037,y,v),z];
  }
  const span=mid ? 4 : compact ? 8 : 14;
  for(const [from,to] of [[0,2],[6,8]]){
    shiny.grid(glass,span,2,(u,v)=>top(2*u-1,lerp(from,to,v)),true);
    if(!mid) {
      const strip=from===0 ? 1.94 : 6.035;
      matte.grid(black,span,1,(u,v)=>top(2*u-1,strip+.041*v,.003),true);
    }
  }
  roof.grid(lid,span,4,(u,v)=>top(u*2-1,2+4*v),true);
  for(const s of sides){
    const edgePoint=(i,v,d)=>flank(s,i,v,d);
    const last=7;
    const pane=(batch,tint,a,b,floor,ceil,d,cols)=>{
      batch.grid(tint,cols,mid ? 1 : 3,(u,v)=>edgePoint(lerp(a,b,u),lerp(floor,ceil,v),d),s>0);
    };
    pane(shiny,glass,0,last,0,.931,0,last);
    pane(roof,lid,0,last,.931,1,0,last);
    pane(mini ? shiny : paint,mini ? black : color,last,8,0,1,0,8-last);
    // Keep the side blades in front of the glass, following its curvature.
    const posts=mini ? [3.87,5.55] : coupe ? [5.06] : [3.77,5.63];
    for(const i of posts){
      const size=i<4 ? .092 : .059;
      pane(matte,black,i-size,i+size,0,.94,.009,1);
    }
    const edgeLine=(v,d)=>Array.from({length:last+1},(_,i)=>edgePoint(i,v,d));
    if(!mid){
      shiny.path(trim,edgeLine(.918,.008),coupe ? .015 : .011,compact ? 3 : 5);
      shiny.path(mini ? chrome : trim,edgeLine(.047,.01),mini ? .017 : .011,compact ? 3 : 5);
      const pillars=[.028,.476,1,1.56,2].map(t=>top(s,t,.003));
      (mini ? matte : paint).path(mini ? black : color,pillars,.024,compact ? 4 : 6);
      if(!compact)matte.path(black,[6,7,8].map(t=>top(s*.982,t,.002)),.012,4);
      // Flush vertical door reveals and inset pull handles.
      const doors=coupe ? [-.777,.694] : [wind+.267,.136,.871];
      for(const z of doors){
        const crease=[1,2,3,4,5,6,7,8].map(j=>{
          const [x,y]=edge(z,j,s);
          return [x+s*.008,y,z-.033*(1-profile[j][1])];
        });
        matte.path(0x282b30,crease,.0042,3);
      }
      for(const z of (coupe ? [.503] : [-.011,.699])){
        const x=s*width(z), y=rise(z)-.142;
        matte.box(rubber,x*.994,y,z,.022,.038,.184);
        shiny.box(hatch ? graphite : chrome,x*1.009,y+.002,z,.017,.024,.169);
      }
    }
    const mz=wind+.284;
    const housing=mini ? shiny : paint, col=mini ? ivory : color;
    if(mid){
      const a=[s*(w-.065),belt+.048,mz], b=[s*(w+.144),belt+.041,mz];
      const c=[s*(w+.143),belt+.137,mz-.04], d=[s*(w-.062),belt+.15,mz-.04];
      housing.quad(col,a,b,c,d);
      matte.quad(black,b,[s*(w+.116),belt+.047,mz+.12],[s*(w+.136),belt+.129,mz+.077],c);
    }
    else {
      matte.rod(black,flank(s,.725,.262),[s*(w+.034),belt+.065,mz],.024,4);
      matte.oval(black,s*(w+.046),belt+.079,mz,.123,.068,.094);
      housing.oval(col,s*(w+.046),belt+.097,mz-.014,.126,.062,.086);
      shiny.oval(alloy,s*(w+.046),belt+.079,mz+.059,.102,.049,.037);
    }
  }
  if(mini){
    // Wide overhanging two-tone roof with a rubber perimeter seal.
    const brim=(x,t,d)=>{
      const [a,y,z]=top(x,t);
      return [a*1.052,y+d,z+.028*(t-4)];
    };
    roof.grid(ivory,span,4,(u,v)=>brim(2*u-1,2+4*v,.02),true);
    for(const s of sides){
      matte.grid(rubber,4,1,(u,v)=>brim(s,2+4*u,-.025+.045*v),s>0);
      shiny.grid(ivory,span,1,(u,v)=>brim(u*2-1,4+s*2,-.019+.039*v),s<0);
    }
  }else if(hatch){
    shiny.box(black,0,h-.039,aft+.132,1.41,.054,.284,-.056);
    for(const s of sides)matte.box(black,s*.608,h-.094,aft+.063,.078,.115,.234,.13);
    if(!mid)lights.box(0xff2034,0,h-.048,aft+.277,.47,.018,.012);
  }
  if(!mid){
    if(!compact){
      for(let j=1;j<10;j++){
        const t=6+j*.189;
        matte.grid(0x5d5851,span,1,(u,v)=>top(1.86*u-.93,t+.012*v,.005),true);
      }
    }
    if(!coupe){
      matte.path(black,[top(-.042,7.98,.024),top(.59,7.75,.026)],.014,4);
      matte.path(black,[.206,.541,.876].map(x=>top(x,7.75,.027)),.011,4);
    }
  }

  if(!mid){
    // Pressed bonnet and tailgate lines run all the way to the shut line.
    for(const s of sides){
      const cut=s*(coupe ? .414 : .543);
      const bonnet=cuts.filter(z=>z<=wind).map(z=>{
        const i=profile.length-2, a=edge(z,i,s), b=edge(z,i-1,s);
        const t=(cut-a[0])/(b[0]-a[0]);
        return [cut,lerp(a[1],b[1],t)+.002,lerp(a[2],b[2],t)];
      });
      if(!compact)matte.path(graphite,bonnet,.0039,3);
      if(!coupe){
        const inner=mini ? .489 : .582;
        const seam=[[inner+.011,deck-.032],[inner,tail+.025],[inner-.025,tail-.117],
          [inner-.056,mini ? .403 : .469],[inner-.116,mini ? .381 : .448],[0,mini ? .381 : .448]];
        matte.path(rubber,seam.map(([x,y])=>end(1,s*x,y,.009)),.005,3);
      }
    }
    if(coupe){
      paint.grid(color,compact ? 8 : 16,5,(u,v)=>{
        const x=u*2-1;
        const z=lerp(-l+.262,wind-.059,v);
        const bulge=.063*Math.sin(Math.PI*v)*Math.pow(1-x*x,2);
        return [.398*x,rise(z)-.011+bulge,z];
      },true);
    }
  }

  // Wrap every light lens, grille and metal strip around the same rounded
  // end profile. Positive Z is the tail and negative Z is the bonnet.
  function band(batch,tint,sign,x0,x1,y,dy,d,slope=0){
    const count=Math.max(1,Math.ceil(Math.abs(x1-x0)*steps*.89));
    const bands=mid ? 1 : Math.max(1,Math.ceil(dy/.068));
    batch.grid(tint,count,bands,(u,v)=>end(sign,lerp(x0,x1,u),y+slope*u+dy*v,d),sign*(x1-x0)<0);
  }
  const bar=(batch,c,sign,half,y,dy,d)=>band(batch,c,sign,-half,half,y,dy,d);
  function circle(batch,c,sign,x,y,rx,ry,inner,d,rise=0){
    const count=mid ? 6 : batch===lights ? compact ? 9 : 12 : compact ? 12 : 24;
    const edge=(u,v)=>{
      const scale=lerp(inner,1,v);
      return end(sign,x+rx*scale*Math.cos(u*tau),y+ry*scale*Math.sin(u*tau),d+rise*(1-v));
    };
    if(inner>0)batch.grid(c,count,1,edge,sign>0);
    else{
      // One shared centre avoids a ring of zero-area triangles. This is
      // particularly important for lamp discs retained at medium distance.
      const offset=batch.positions.length/3, tint=new THREE.Color(c);
      batch.positions.push(...edge(0,0));
      batch.colors.push(tint.r,tint.g,tint.b);
      for(let i=0;i<count;i++){
        batch.positions.push(...edge(i/count,1));
        batch.colors.push(tint.r,tint.g,tint.b);
        const j=offset+i+1,k=offset+(i+1)%count+1;
        if(sign>0)batch.indices.push(offset,j,k);
        else batch.indices.push(offset,k,j);
      }
    }
  }
  const rearPlate=mini ? .489 : coupe ? .512 : .587;
  const frontPlate=mini ? .463 : coupe ? .411 : .43;
  bar(matte,black,1,.789*w,sill+.022,.159,.022);
  bar(shiny,coupe ? chrome : graphite,1,.796*w,sill+.181,coupe ? .048 : .022,.03);
  if(coupe){
    bar(shiny,chrome,-1,.888*w,.51,.057,.032);
    bar(matte,rubber,-1,.877*w,.518,.019,.037);
    bar(matte,black,-1,.806*w,.571,.214,.015);
    bar(shiny,chrome,-1,.813*w,.785,.016,.023);
    bar(shiny,black,1,.832*w,tail-.122,.252,.017);
    bar(shiny,chrome,1,.832*w,tail+.127,.02,.021);
    if(!mid)for(let i=0;i<5;i++)bar(matte,0x535960,-1,.392,.588+i*.037,.009,.021);
  }else if(mini){
    bar(matte,rubber,-1,.771*w,.271,.102,.018);
    bar(shiny,chrome,-1,.517,.389,.325,.013);
    bar(shiny,black,-1,.496,.408,.285,.019);
    if(!mid)for(let i=0;i<4;i++)bar(shiny,alloy,-1,.479,.532+i*.042,.012,.024);
    bar(shiny,chrome,1,.349,rearPlate+.077,.021,.026);
  }else{
    bar(matte,rubber,-1,.759,.255,.279,.016);
    bar(shiny,black,-1,.796,lamp-.069,.147,.014);
    bar(shiny,0xb2192a,-1,.785,lamp-.054,.019,.023);
    bar(shiny,black,1,.788,tail-.066,.133,.012);
    bar(shiny,graphite,1,.329,rearPlate+.073,.023,.023);
    if(!mid){
      lights.box(0xfb162a,0,tail+.024,l+.029,.651,.014,.011);
      for(let j=0;j<4;j++)bar(matte,graphite,-1,.728,.289+.061*j,.012,.022);
      for(let i=-2;i<=2;i++)matte.box(black,i*.167,.244,l-.024,.019,.13,.194,-.19);
    }
  }

  for(const s of sides){
    const row=(batch,c,sign,a,b,y,dy,d,rise=0)=>band(batch,c,sign,s*a,s*b,y,dy,d,rise);
    if(coupe){
      // A twin sealed-beam nose and paired recessed rear lenses.
      for(const x of [.481,.688]){
        circle(shiny,chrome,-1,s*x,lamp,.102,.102,0,.03,.004);
        circle(shiny,alloy,-1,s*x,lamp,.085,.085,0,.039,.011);
        circle(shiny,chrome,1,s*x,tail,.101,.101,0,.025,.004);
        circle(shiny,garnet,1,s*x,tail,.088,.088,0,.032,.002);
        if(!mid){
          circle(lights,0xffefd4,-1,s*x,lamp,.074,.074,0,.052);
          circle(lights,0xff3d26,1,s*x,tail,.077,.077,.649,.041);
          circle(lights,0xc81118,1,s*x,tail,.042,.042,0,.041);
        }
      }
      if(!mid){
        row(shiny,0xd58427,-1,.557,.719,.412,.052,.019);
        // Three pressed extractor slots behind the front wheel.
        for(let i=0;i<3;i++){
          const z=-.925+i*.046;
          matte.box(rubber,s*width(z)*.993,.713,z,.016,.099,.022,-.221);
        }
      }
    }else if(mini){
      const x=s*.631;
      circle(shiny,chrome,-1,x,lamp,.133,.149,0,.022,.005);
      circle(shiny,glass,-1,x,lamp,.116,.131,0,.031,.012);
      // Tall outer rear lenses, pale reversing slit and concentric DRL.
      circle(shiny,black,1,s*.642,tail,.113,.171,0,.02,.003);
      circle(shiny,garnet,1,s*.642,tail,.096,.156,0,.029,.003);
      if(!mid){
        circle(lights,0xfffaeb,-1,x,lamp,.101,.114,.844,.046);
        circle(lights,0xffefd5,-1,x,lamp,.061,.053,0,.053);
        circle(lights,0xff263a,1,s*.642,tail,.084,.144,.802,.041);
        for(let i=-1;i<=1;i++)row(lights,i ? 0xf12d2e : 0xd89073,1,.591,.693,tail-.01+i*.04,.019,.045);
      }
    }else{
      row(shiny,lens,-1,.372,.789,lamp-.072,.137,.025,.038);
      row(shiny,garnet,1,.322,.806,tail-.081,.138,.022,.044);
      row(shiny,black,-1,.503,.787,.29,.238,.024,.021);
      if(!mid){
        row(lights,0xe7fbff,-1,.38,.771,lamp+.018,.025,.04,.031);
        row(lights,0xf2faff,-1,.467,.622,lamp-.028,.045,.041,.013);
        row(lights,0xff2944,1,.319,.791,tail+.012,.023,.037,.036);
        row(lights,0xff303c,1,.428,.792,tail-.046,.015,.037,.026);
        for(let k=0;k<4;k++){
          const x=.534+.055*k;
          row(lights,0xf01b22,1,x,x+.033,tail-.02+.008*k,.033,.036,.006);
        }
        for(const sign of sides)row(shiny,0xbc1327,sign,.493,.702,sill+.261,.026,.043,.012);
      }
    }
    const tx=mini ? .539 : .587;
    if(!mid&&(!mini||s<0)){
      const center=s*tx;
      const count=compact ? 9 : 16;
      const pipe=(u,k,d)=>[center+.086*k*Math.cos(u*tau),sill+.111+.054*k*Math.sin(u*tau),l+d];
      shiny.grid(alloy,count,1,(u,v)=>pipe(u,1,lerp(-.118,.028,v)));
      shiny.grid(chrome,count,1,(u,v)=>pipe(u,1-.184*v,.028));
      matte.grid(black,count,1,(u,v)=>pipe(u,.817*(1-v),.027-.011*v));
    }
    const py=s>0 ? rearPlate : frontPlate;
    if(mid){
      for(const [tint,width,height,d] of [[black,.286,.068,.04],[ivory,.264,.051,.047],[graphite,.163,.017,.05]]){
        const z=s*(l+d);
        matte.quad(tint,[-width,py-height,z],[width,py-height,z],[width,py+height,z],[-width,py+height,z],s<0);
      }
    }else{
      tools.plate(parts,py,s*(l+.04));
      tools.headlightGlow(lights,.606*s,lamp,-l-.061,mini ? .685 : .805);
      const h0=s>0 ? (mini ? .732 : coupe ? tail : tail-.008) : (mini ? .818 : lamp);
      circle(shiny,chrome,s,0,h0,.051,.041,0,.036);
      circle(shiny,black,s,0,h0,.038,.03,0,.041);
      bar(shiny,chrome,s,.028,h0-.006,.012,.044);
    }
  }
  if(mid){
    // One opaque batch, including ten-sided tyres with a recessed hub.
    for(const z of axles)for(const s of sides){
      const point=(u,k,d)=>[s*(w+d),r*(1+k*Math.cos(tau*u)),z+r*k*Math.sin(tau*u)];
      matte.grid(rubber,9,1,(u,v)=>point(u,1,.013-.201*v));
      matte.grid(black,9,1,(u,v)=>point(u,v,.013));
      shiny.grid(alloy,8,1,(u,v)=>point(u,v*.652,.017));
      for(let i=0;i<5;i++){
        const a=i/5;
        shiny.quad(graphite,point(a-.044,.132,.02),point(a-.049,.566,.02),
          point(a+.049,.566,.02),point(a+.044,.132,.02));
      }
    }
  }else{
    tools.rearSignal(parts,mini ? .604 : .579,tail,l+.034);
    for(const z of axles)tools.wheelPair(parts,z,w+.014,r,mini ? .187 : .223);
  }
}

export function compactCar(parts,tools){
  model(parts,tools,false,0xffffff);
}

export function compactMid(body,style,color){
  model({style,compact:true,paint:body,shiny:body,matte:body},null,true,color);
}
