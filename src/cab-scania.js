// Scania S 770. All the grille ribs, badges and lamp guides are modelled
// against the shared cab skin. The lamps remain visible at the middle LOD.
const black=0x07080b, recess=0x111419, rubber=0x1b1e22, graphite=0x363a40
const steel=0x747e86, alloy=0xb3bac0, bright=0xe6e9e9, white=0xffffff
const sides=[-1,1]
const mix=(a,b,t)=>a+(b-a)*t

// Lettering runs from right to left in local X because the viewer faces +Z.
// End the loops at their corners. This keeps the letters distinct when the
// whole radiator is only a few pixels high.
function stamping(batch, color, nose, text, x, y, height, stretch, depth) {
  const size=height*stretch
  const widths={S:1.074,C:1.094,A:1.194,N:1.092,I:.298,'7':.72,'0':.79,' ':.201,V:1,'8':.752}
  const spacing=.103
  const advance=Array.from(text).reduce((a,c)=>a+widths[c]+spacing,-spacing)
  let origin=x+advance*.5*size
  function cut(a,b,c,d,e,f,g,h){
    const p=(u,v)=>nose(origin-u*size,y+v*height,depth)
    batch.quad(color,p(a,b),p(c,d),p(e,f),p(g,h))
  }
  const bar=(u,v,w,h)=>cut(u,v,u+w,v,u+w,v+h,u,v+h)
  for(const key of text){
    const w=widths[key]
    switch(key){
      case 'S':
        cut(.041,.831,.251,.783,.962,.783,1.001,1)
        cut(.041,.831,1.001,1,.229,1,.107,.962)
        cut(.041,.831,.037,.644,.303,.628,.301,.795)
        cut(.037,.644,.178,.472,.326,.655,.302,.719)
        cut(.178,.472,.896,.309,.867,.531,.27,.68)
        cut(.759,.367,.729,.203,1.043,.184,1.053,.359)
        cut(.746,.532,.78,.318,1.053,.359,.87,.533)
        cut(.009,.231,.05,0,.85,0,1.043,.184)
        cut(.009,.231,1.043,.184,.731,.281,.57,.239)
        break
      case 'C':
        cut(.198,.83,.492,.772,1.061,.772,1.085,1)
        cut(.056,.728,.319,.645,.53,.836,.198,.83)
        cut(.056,.728,.012,.516,.293,.516,.32,.685)
        cut(.012,.516,.075,.246,.338,.297,.293,.516)
        cut(.075,.246,.264,.063,.563,.23,.315,.35)
        cut(.264,.063,.458,0,1.089,0,1.059,.234)
        cut(.264,.063,1.059,.234,.498,.234,.358,.327)
        cut(.198,.83,1.085,1,.459,1,.301,.94)
        break
      case 'A':
        cut(0,0,.298,0,.739,1,.438,1)
        cut(.892,0,w,0,.748,1,.459,1)
        bar(.25,.171,.681,.191)
        break
      case 'N':
        bar(0,0,.273,1)
        bar(.819,0,.273,1)
        cut(.25,.633,.824,0,.846,.358,.268,1)
        break
      case 'I':
        bar(0,0,w,1)
        break
      case '7':
        bar(0,.808,w,.192)
        cut(.092,0,.317,0,.72,.819,.494,.827)
        break
      case '0':
      case '8':
        bar(0,0,.179,1)
        bar(w-.179,0,.179,1)
        bar(.161,.816,w-.322,.184)
        bar(.161,0,w-.322,.184)
        if(key==='8')bar(.161,.409,w-.322,.182)
        break
      case 'V':
        cut(0,1,.398,0,.573,0,.225,1)
        cut(.439,0,.614,0,1,1,.78,1)
        break
    }
    origin-=(w+spacing)*size
  }
}

export function scania(parts,{nose,face,band,panel,headlightGlow,plate,mid}) {
  const {paint,matte,shiny,lights,compact}=parts
  const count=(full,lite,far)=>mid?far:compact?lite:full
  const across=count(12,6,4)
  const strip=(batch,c,y,h,w,W,z,n=across)=>{
    if(Math.max(w,W)<=1.086){
      face(batch,c,-w,w,y,h,-W,W,z,1,n)
    }else{
      // Denser samples at the curved ends stop the cab cutting through.
      batch.grid(c,Math.max(8,n),1,(u,v)=>nose(
        Math.sin((u-.5)*Math.PI)*mix(w,W,v),y+h*v,z),true)
    }
  }
  const corner=(s,batch,c,a,b,y,h,p,q,z,n=count(5,3,1))=>
    face(batch,c,s<0?-b:a,s<0?-a:b,y,h,s<0?-q:p,s<0?-p:q,z,1,n)

  // A separate dark panel for the wordmark and two successively narrower
  // open grilles. The floating blades lift at the tips with the cab colour
  // showing through between grille sections.
  strip(matte,black,1.874,.064,1.151,1.171,.039)
  strip(matte,rubber,1.562,.316,1.013,1.086,.034)
  strip(matte,black,1.002,.569,.783,1.015,.031)
  strip(matte,black,.385,.555,.585,.754,.034)
  strip(matte,rubber,.321,.072,1.123,1.17,.057)
  strip(paint,white,.938,.058,1.181,1.193,.048)
  stamping(shiny,bright,nose,'SCANIA',0,1.641,.167,1.356,.058)
  if(!mid){
    strip(shiny,steel,1.861,.016,1.075,1.082,.053)
    strip(shiny,graphite,1.571,.036,1.012,1.022,.052)
    strip(matte,black,.295,.042,1.09,1.129,.042)
    strip(shiny,steel,.349,.017,1.117,1.126,.068)
    // Slender fins are recessed behind the blades, not separate meshes.
    if(!compact){
      for(let j=-15;j<=15;j++){
        const x=j*.052, edge=.013
        face(matte,0x282b30,x-edge,x,1.014,.535,x+.022,x+.022+edge,.041,1,1)
      }
      for(let j=-9;j<=9;j++){
        const x=j*.063
        face(matte,0x202328,x,x+.014,.42,.49,x+.048,x+.062,.045,1,1)
      }
    }
  }

  function blade(y,h,width,rise,cap){
    const n=count(12,7,4)
    function bevel(batch,c,low,high,off0,off1){
      batch.grid(c,n,1,(u,v)=>{
        const q=u*2-1, k=mix(low,high,v)
        return nose(q*(width+.025*k),y+k*h+rise*q**4,mix(off0,off1,v))
      },true)
    }
    if(mid){
      bevel(matte,cap?steel:graphite,0,1,.063,.064)
    }else{
      if(!compact)bevel(matte,rubber,0,.261,.033,.062)
      bevel(matte,cap?0x484e54:graphite,compact?0:.261,.812,.062,.07)
      bevel(shiny,cap?alloy:steel,.812,1,.07,.051)
    }
  }
  blade(1.421,.074,.943,.055,true)
  blade(1.217,.073,.865,.057,false)
  blade(1.018,.084,.783,.059,true)
  blade(.752,.066,.692,.038,false)
  blade(.561,.066,.619,.047,true)
  if(!mid){
    blade(.411,.047,.573,.028,false)
    strip(matte,black,.843,.085,.718,.743,.058)
    stamping(shiny,bright,nose,'770 S',.566,.854,.061,1.087,.079)
    stamping(shiny,alloy,nose,'V8',-.61,.854,.061,1.026,.08)
  }

  for(const s of sides){
    // Flared upper shoulders and narrow vertical outboard air guides.
    corner(s,matte,rubber,.838,1.012,1.027,.738,1.037,1.144,.016)
    corner(s,paint,white,.828,.976,1.019,.764,1.054,1.126,.03)
    corner(s,matte,black,1.047,1.122,1.061,.722,1.137,1.178,.028)
    if(!mid){
      corner(s,paint,0xcdced3,.813,.867,1.014,.823,1.035,1.086,.041)
      corner(s,shiny,graphite,1.067,1.091,1.082,.681,1.148,1.161,.04)
      corner(s,matte,black,.983,1.174,1.301,.014,1.001,1.178,.046)
      if(!compact){
        for(let i=0;i<3;i++){
          const y=1.123+i*.18,x=.852+i*.061
          corner(s,matte,black,x,x+.116,y,.038,x+.027,x+.138,.049,3)
          corner(s,shiny,steel,x+.011,x+.114,y+.032,.008,x+.022,x+.12,.057,3)
        }
        corner(s,matte,graphite,1.142,1.155,1.057,.68,1.181,1.199,.045)
      }
    }

    // Moulded one-piece headlamp. The bright brow and angled return run
    // around the corner; a separate low fog lamp sits in the bumper.
    corner(s,matte,black,.716,1.174,.563,.339,.819,1.201,.036,count(8,5,3))
    corner(s,shiny,0x444b54,.748,1.159,.591,.275,.838,1.181,.05,count(7,4,3))
    corner(s,matte,black,.754,1.126,.402,.137,.723,1.158,.039,count(6,4,3))
    if(!mid){
      panel(s,shiny,0x727d86,.793,1.143,.661,.123,.817,1.154,.061)
      corner(s,shiny,black,.771,1.132,.593,.05,.79,1.141,.061)
      corner(s,shiny,steel,.781,1.062,.428,.079,.773,1.103,.054)
      // Satin reflector buckets under the outer lens.
      if(!compact){
        for(const x of [.89,1.042]){
          const projector=(batch,c,r0,r1,depth)=>{
            batch.grid(c,10,1,(u,v)=>{
              const a=u*Math.PI*2,r=mix(r0,r1,v)
              return nose(s*(x+r*Math.cos(a)),.719+r*.895*Math.sin(a),depth)
            },s<0)
          }
          projector(matte,black,0,.074,.067)
          projector(shiny,alloy,.055,.07,.07)
          projector(lights,0xfffcf4,0,.05,.082)
        }
      }else{
        for(const x of [.89,1.042]){
          corner(s,lights,0xfffaeb,x-.051,x+.049,.679,.084,x-.043,x+.056,.08,1)
        }
      }
      corner(s,lights,white,.817,1.176,.814,.042,.831,1.181,.078,count(7,4,2))
      corner(s,lights,white,.788,.818,.661,.175,.835,.865,.081,2)
      corner(s,lights,white,1.136,1.167,.743,.099,1.15,1.18,.081,2)
      corner(s,lights,0xfde5bf,.809,1.036,.442,.043,.82,1.057,.069,3)
      corner(s,lights,0xffad39,1.043,1.134,.605,.037,1.044,1.135,.079,2)
      if(!compact){
        corner(s,shiny,alloy,.846,1.162,.867,.008,.85,1.166,.066)
        corner(s,matte,black,.643,.672,.418,.091,.665,.698,.047,2)
      }
      const [x,y,z]=nose(s*.967,.72,.095)
      headlightGlow(lights,x,y,z,1.15)
    }
  }

  strip(matte,black,.593,.181,.34,.363,.075,count(6,4,2))
  const y=.68
  const z=nose(0,y,.09)[2]
  if(mid){
    matte.quad(0xf5f2e7,[.26,y-.056,z],[-.26,y-.056,z],[-.26,y+.056,z],[.26,y+.056,z])
  }else{
    plate(parts,y,z)
  }
}
