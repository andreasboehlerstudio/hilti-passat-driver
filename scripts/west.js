// The same miniature-building vocabulary is used throughout western Europe.
// +Z is the street-facing side. Sizes here are relative to the ornament.
export function west(id, kit) {
  const {T,group,box,cyl,ball,beam,roof,windows}=kit
  const ivory=0xffeed3,stone=0xd9b98a,ochre=0xc48e53,white=0xf6f1e8,limestone=0xe6d4b8
  const ink=0x20323e,slate=0x334354,iron=0x384148,glass=0x37647e,sky=0x79a9bd
  const green=0x328172,jade=0x64ab95,brass=0xe1aa41,brick=0xb34b31,tile=0x973b28
  const signs=[-1,1]
  function row(n,span,fn,x=0){
    for(let i=0;i<n;i++)fn(x+(n===1?0:span*(i/(n-1)-.5)),i)
  }
  function poly(points,cx,y,z,depth,color) {
    const s=new T.Shape(points.map(([a,b])=>new T.Vector2(a,b)))
    const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:false})
    const part=new T.Mesh(g,new T.MeshStandardMaterial({color}))
    part.position.set(cx,y,z-depth/2)
    group.add(part)
  }
  function pediment(x,y,z,w,h,d,c=ivory) {
    poly([[-w/2,0],[0,h],[w/2,0]],x,y,z,d,c)
    box(x,y,z,w*1.05,.14,d+.1,white)
    for(const k of signs)beam(x+k*w*.52,y,z+d/2,x,y+h,z+d/2,.095,white)
  }
  function arch(x,y,z,w,h,d,color,rise=w*.45) {
    const pts=[[-w/2,0],[-w/2,h],[w/2,h],[w/2,0]]
    for(let i=0;i<=26;i++){
      const a=i/26*Math.PI
      pts.push([w*.465*Math.cos(a),rise*Math.sin(a)])
    }
    poly(pts,x,y,z,d,color)
    for(let i=0;i<15;i++){
      const a=(i+.5)*Math.PI/15
      box(x+w*.474*Math.cos(a),y+rise*Math.sin(a),z+d/2,.22,w*.104,.14,i%2?stone:limestone)
        .rotation.z=Math.atan2(rise*Math.cos(a),-w*.474*Math.sin(a))-Math.PI/2
    }
  }
  function col(x,y,z,h,r,c=ivory){
    cyl(x,y+h/2,z,r*.84,r,h,c,12)
    for(const yy of [y+.09,y+h-.09])box(x,yy,z,r*2.7,.18,r*2.7,c)
  }
  function drum(x,y,z,r,h,c,n=12){
    cyl(x,y+h/2,z,r,r,h,c,32)
    for(const yy of [y,y+h])cyl(x,yy,z,r*1.09,r*1.09,.14,ivory)
    for(let i=0;i<n;i++){
      const a=i/n*2*Math.PI
      box(x+Math.sin(a)*r,y+h*.51,z+Math.cos(a)*r,2.7*r/n,h*.63,.10,ink,a)
    }
  }
  function dome(x,y,z,r,h,c,finial=true){
    cyl(x,y,z,r*1.05,r*1.05,.2,c)
    ball(x,y,z,r,h,r,c)
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      let tx=x+r*Math.sin(a),ty=y,tz=z+r*Math.cos(a)
      for(let j=1;j<=6;j++){
        const t=j*Math.PI/12
        const nx=x+r*Math.sin(a)*Math.cos(t),ny=y+h*Math.sin(t),nz=z+r*Math.cos(a)*Math.cos(t)
        beam(tx,ty,tz,nx,ny,nz,.026*r,c===slate?brass:green)
        tx=nx;ty=ny;tz=nz
      }
    }
    if(finial){
      cyl(x,y+h+.13*r,z,.16*r,.16*r,.36*r,brass)
      ball(x,y+h+.37*r,z,.16*r,.16*r,.16*r,brass)
      cyl(x,y+h+.64*r,z,.014,.052*r,.6*r,brass)
    }
  }
  function cross(x,y,z,h=1.1){
    beam(x,y,z,x,y+h,z,.053,brass)
    beam(x-h*.29,y+h*.69,z,x+h*.29,y+h*.69,z,.05,brass)
  }
  function clock(x,y,z,r){
    ball(x,y,z,r,r,.12,brass)
    ball(x,y,z+.055,r*.85,r*.85,.11,ivory)
    for(const [a,b] of [[-.45,.22],[.1,.68]])beam(x,y,z+.18,x+r*a,y+r*b,z+.18,.042,ink)
  }
  function block(x,y,z,w,h,d,c,cols,rows,top=slate){
    box(x,y+h/2,z,w,h,d,c)
    windows(x,y+h*.51,z+d/2+.03,w*.86,h*.82,cols,rows)
    box(x,y+h,z,w+.22,.22,d+.22,ivory)
    box(x,y+.12,z,w+.16,.24,d+.14,stone)
    if(top)roof(x,y+h+.65,z,w+.31,1.3,d+.36,top)
  }
  function houses(n,w,y,z,colors=[ivory,stone,ochre,limestone],scale=1){
    row(n,w-w/n,(x,i)=>{
      const h=scale*(2.25+((i*7+id)%11)*.19)
      block(x,y,z+Math.sin(i)*.45,w/n-.07,h,2.4,colors[i%colors.length],2,h>3?3:2,i%3?tile:slate)
    })
  }
  function parapet(x,y,z,w,n,c=ivory) {
    box(x,y+.62,z,w,.14,.18,c)
    row(n,w-.1,px=>box(px,y+.29,z,.115,.62,.115,c),x)
  }
  function tower(x,z,w,h,c=glass,lines=6){
    box(x,h/2,z,w,h,w*.78,c)
    for(const f of signs){
      box(x+f*w*.48,h/2,z,.17,h+.24,.82*w,limestone)
      box(x+f*w*.502,h/2,z,.11,h*.97,w*.43,ink)
    }
    row(lines,w*.83,px=>box(px,h/2,z+.4*w,.057,h,.09,sky),x)
    for(let y=.63;y<h;y+=.66)box(x,y,z,w+.04,.063,w*.8,slate)
    box(x,h,z,w+.16,.2,w*.82,white)
    box(x,h+.23,z,w*.63,.35,w*.47,slate)
  }
  function pin(x,y,z,r,h,wall,cap){
    drum(x,y,z,r,h,wall,8)
    cyl(x,y+h+r*1.4,z,.025,r*1.1,r*2.9,cap,8)
    ball(x,y+h+r*2.9,z,.12,.12,.12,brass)
  }

  switch(id) {
    case 15: { // Barcelona, four fluted bell spires over the Eixample
      houses(11,26,0,-3.9,[0xf1c778,0xe68c5c,ivory,stone],1.2)
      const blue=0x2698b9
      cyl(8.7,3.8,-1.2,1.55,1.7,7.6,blue,32)
      ball(8.7,7.5,-1.2,1.55,2.8,1.55,blue)
      for(let j=0;j<20;j++){
        const r=j<15?1.69-j*.008:1.55*Math.cos((j-15)*.182)
        cyl(8.7,.4+j*.48,-1.2,r,r,.109,j<5?0xce6338:sky)
      }
      const sand=0xd79c55
      block(-1.9,0,0,8.7,4.7,4,sand,8,2,tile)
      for(const k of signs){
        pin(-1.9+1.36*k,4,-.92,.88,6.45,stone,ivory)
        for(let j=0;j<2;j++){
          const x=-1.9+k*(1.15+j*2.22),h=10.4-1.42*j
          cyl(x,h*.5,1.66,.47,1.13,h,sand,12)
          for(let t=0;t<6;t++){
            const r=1.1-(t+.5)*.11
            cyl(x,h*(t+.5)/6,1.66,r+.06,r+.06,.14,ivory,12)
            for(const q of signs)box(x+q*.17,h*(t+.5)/6,1.65+r,.14,h/9,.12,0x563829)
          }
          cyl(x,h+.92,1.66,.12,.55,2,stone,10)
          for(let t=0;t<3;t++)ball(x,h+1.6+t*.36,1.66,.34-.036*t,.32,.34-.036*t,[green,brick,brass][t])
          cross(x,h+2.42,1.66,.83)
        }
      }
      cyl(-1.9,7.15,-1.9,.05,2.1,14.3,limestone,10)
      cross(-1.9,14,-1.9,1.6)
      pediment(-1.9,3.45,2.5,4.25,4.2,.9,stone)
      cross(-1.9,7.7,2.62)
      row(3,3,x=>{box(x,1.37,2.6,.92,2.7,.28,ink);ball(x,2.65,2.6,.46,.74,.15,ink)},-1.9)
      break
    }
    case 16: { // Madrid, Metropolis rotunda and the tall Gran Vía façades
      row(6,19,(x,i)=>{
        const h=[5.7,7.8,7.2,6,9,6.1][i]
        block(x,0,-2.8,3.91,h,3.5,i%2?ivory:limestone,3,5,slate)
        for(let j=1;j<5;j++)box(x,j*h/5,-.91,3.99,.1,.4,white)
      })
      for(const k of signs) {
        block(4.5*k,0,.4,5.4,6.1,3.1,white,4,4,null)
        for(let j=1;j<4;j++)parapet(k*4.5,j*1.52,2.33,5.6,20,iron)
        row(5,5.2,x=>col(x,0,2.13,6.1,.14),4.5*k)
        parapet(4.5*k,6.1,2.14,5.3,16)
      }
      drum(0,0,1.45,2.55,3.5,limestone,15)
      drum(0,3.54,1.45,2.25,4,ivory)
      for(let i=0;i<12;i++){
        const a=(i+.5)*Math.PI/6
        col(2.42*Math.sin(a),3.5,1.45+2.42*Math.cos(a),4.18,.19)
        ball(2.49*Math.sin(a),7.88,1.45+2.49*Math.cos(a),.25,.44,.25,white)
      }
      cyl(0,7.64,1.45,2.73,2.78,.52,ivory)
      cyl(0,7.89,1.45,2.59,2.59,.18,brass)
      dome(0,8,1.45,2.37,3.02,slate,false)
      ball(0,11.38,1.45,.31,.52,.33,iron)
      ball(0,12.05,1.45,.22,.24,.22,iron)
      for(const k of signs)ball(k*.54,11.98,1.45,.28,.97,.15,ink).rotation.z=-k*.63
      break
    }
    case 17: { // Lisbon, 25 de Abril suspension bridge
      const red=0xcc3924, rust=0x8e291b
      box(0,3.78,0,32,.48,2.58,iron)
      for(const side of signs){
        const z=side*1.18
        for(const y of [2.91,3.78,4.16])box(0,y,z,32,.14,.14,red)
        row(54,31.4,(x,i)=>beam(x-.31,2.94,z,x+.31,3.78,z,.063,red))
        row(54,31.4,x=>beam(x+.31,2.94,z,x-.31,3.78,z,.063,rust))
        const f=x=>Math.abs(x)<=8?5.15+6.6*x*x/64:11.75-(Math.abs(x)-8)*.89
        for(let i=0;i<64;i++){
          const x=i*.5-16
          beam(x,f(x),z,x+.5,f(x+.5),z,.103,red)
          beam(x,f(x),z,x,4.03,z,.026,rust)
        }
      }
      for(const x of [-8,8]){
        box(x,.66,0,2.12,1.32,4.8,limestone)
        for(const k of signs){
          box(x,6.46,1.54*k,.65,11,.59,red)
          box(x,11.98,1.54*k,.77,.24,.81,rust)
        }
        for(let y=1.4;y<11.5;y+=2.02){
          box(x,y,0,.55,.31,3.5,red)
          for(const k of signs)beam(x,y,1.54*k,x,y+2.02,-1.54*k,.125,red)
        }
        box(x,11.63,0,.6,.51,3.7,red)
      }
      break
    }
    case 18: { // Bordeaux, symmetrical pavilions and fountain
      for(const x of [-10.2,-5.27,0,5.27,10.2]){
        const pavilion=x===0||Math.abs(x)>8
        const w=x===0?6.1:4.7,h=pavilion?6.5:5.7,z=pavilion?.22:-.8
        block(x,0,z,w,h,4,limestone,4,3,null)
        box(x,h*.36,z,w+.14,.25,4.14,ivory)
        roof(x,h+.99,z,w+.16,2,4.08,slate)
        row(3,w*.71,px=>{
          box(px,h+.43,z+1.63,.65,.82,.59,ivory)
          box(px,h+.46,z+1.94,.39,.56,.05,ink)
          roof(px,h+.97,z+1.64,.77,.33,.68,slate)
        },x)
        if(pavilion){
          pediment(x,h,2.51,w,1.52,.62)
          row(5,w*.9,px=>col(px,2.2,2.65,h-2.2,.15),x)
          for(const k of signs)box(x+k*1.72,h+1.54,z-.12,.62,2.4,.74,stone)
        }
      }
      cyl(0,.27,5.78,2.26,2.42,.54,stone)
      cyl(0,.57,5.78,2.15,2.1,.09,sky)
      for(const k of [-1,0,1])ball(.42*k,1.5,5.78,.31,1,.29,green)
      for(const y of [2.4,3.54]){
        cyl(0,y,5.78,3.68-y*.84,.32,.5,green)
        cyl(0,y+.49,5.78,.11,.21,.9,green)
      }
      break
    }
    case 19: { // Paris, four separate trussed legs, curved opening
      const bronze=0x875032,rail=0x53392b
      const profile=[[0,4.45,1.59],[4.18,2.78,1.39],[7.88,1.50,1.03],[11.52,.86,.66],[18.3,.27,.39]]
      for(const k of signs)for(const d of signs){
        const at=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
        for(let i=1;i<profile.length;i++){
          const n=i===4?8:4
          for(let j=0;j<n;j++){
            const [y,x,w]=at(profile[i-1],profile[i],j/n)
            const [v,u,h]=at(profile[i-1],profile[i],(j+1)/n)
            for(const q of signs){
              beam(x*k+q*w/2,y,x*d,u*k+q*h/2,v,u*d,.119,bronze)
              beam(x*k+q*w/2,y,x*d,u*k-q*h/2,v,u*d,.067,rail)
              beam(x*k,y,x*d+q*w/2,u*k,v,u*d+q*h/2,.095,bronze)
              beam(x*k,y,x*d+q*w/2,u*k,v,u*d-q*h/2,.052,rail)
            }
            box(k*x,y,d*x,w,.082,w,bronze)
          }
        }
        box(k*4.45,.26,d*4.45,2.04,.52,2.04,stone)
        if(d<0)continue
        for(let i=0;i<16;i++){
          const a=Math.PI*i/16,b=a+Math.PI/16
          const p=Math.cos(a)*3.95,q=Math.sin(a)*3.77
          beam(p,q,3.28*k,Math.cos(b)*3.95,Math.sin(b)*3.77,3.28*k,.139,bronze)
          beam(3.28*k,q,p,3.28*k,Math.sin(b)*3.77,Math.cos(b)*3.95,.139,bronze)
          if(Math.abs(p)<3.3)beam(p,q,k*3.28,p,4.18,k*3.28,.071,bronze)
        }
      }
      for(const [w,y] of [[7.5,4.18],[4.6,7.88],[1.68,18.3]]){
        box(0,y,0,w,.53,w,rail)
        box(0,y+.29,0,w+.2,.14,w+.2,bronze)
        box(0,y-.26,0,w+.1,.1,w+.1,brass)
      }
      cyl(0,19.12,0,.35,.64,1.26,bronze)
      cyl(0,20.18,0,.052,.11,1.77,iron)
      ball(0,21.04,0,.097,.097,.097,brick)
      houses(11,25,0,-8,[ivory,stone,limestone],.79)
      break
    }
    case 20: { // Luxembourg, stone double arch and outer colonnades
      for(const z of [-1.33,1.33]){
        arch(0,.2,z,15.2,6.83,1.07,0xc3a17a,6.26)
        for(const k of signs){
          box(k*7.52,3.65,z,1.05,7.3,1.35,stone)
          box(k*7.52,7.22,z,1.55,.45,1.67,ivory)
          box(k*7.52,.72,z,2.29,1.44,2.52,limestone)
          arch(k*10.4,3,z,5.14,4.1,1.16,stone,3.28)
          box(k*12.98,3.66,z,1.34,7.32,1.5,limestone)
          box(k*8.46,1.5,z,1.25,3,1.24,stone)
        }
        parapet(0,7.62,z*1.35,27.7,64,ink)
      }
      box(0,7.34,0,27.8,.52,3.95,limestone)
      box(0,7.64,0,27.8,.11,3.73,slate)
      block(-10.52,7.5,-4,4.3,3.34,3.4,stone,4,2)
      pin(-11.56,10.9,-4,.71,2.8,limestone,green)
      break
    }
    case 21: { // Saarbrücken, Ludwigskirche
      block(0,0,-.8,17,5.6,4.1,ivory,10,2,slate)
      block(0,0,0,7.1,6.74,7.22,limestone,4,2,slate)
      row(4,5.9,x=>col(x,0,3.76,6.64,.24,ivory))
      pediment(0,6.69,3.74,7.6,1.88,.75)
      box(0,1.43,3.68,1.55,2.84,.22,iron)
      block(-5.96,0,0,3.95,8.33,4,ivory,2,3,null)
      clock(-5.96,7.03,2.13,.91)
      drum(-5.96,8.46,0,1.55,1.89,ivory,8)
      dome(-5.96,10.33,0,1.77,1.62,slate,false)
      cyl(-5.96,12.28,0,.2,.83,1.39,slate)
      cross(-5.96,13,0,1.35)
      for(const k of signs)for(const x of [3.95,6.76,8.41]){
        col(k*x,0,1.4,5.67,.24)
        ball(k*x,6.02,1.43,.22,.59,.22,ivory)
      }
      break
    }
    case 22: { // Mainz, red sandstone Romanesque cathedral
      const red=0xba563c
      block(0,0,-.31,17,4.5,5.6,red,15,2,slate)
      block(0,4.43,-.44,13,2.6,3.5,red,11,1,slate)
      for(const k of signs){
        const x=6.01*k
        for(const q of signs)pin(x+q*2.15,0,2.61,.78,8.35-(q===k?.78:0),red,slate)
        drum(x,0,0,2.94,7.8,red,14)
        drum(x,7.85,0,2.32,2.7,red)
        if(k===-1){
          cyl(x,12.54,0,.12,2.61,4,slate,8)
          cross(x,14.53,0)
        }else{
          dome(x,10.57,0,2.35,1.68,slate,false)
          drum(x,12.11,0,1,1.46,red,8)
          cyl(x,14.5,0,.07,1.2,1.89,slate,8)
          cross(x,15.4,0)
        }
      }
      row(8,8.21,x=>box(x,2.33,2.55,.35,4.62,.65,0x923c2b))
      break
    }
    case 23: { // Wiesbaden, copper dome and columned Kurhaus
      block(0,0,-.5,25,5,5,limestone,18,2,green)
      for(const k of signs){
        block(k*10.74,0,0,4.17,5.76,6.1,ivory,3,2,green)
        parapet(k*10.74,5.81,3.07,4.46,11)
      }
      drum(0,5.64,-.2,4.22,2.32,limestone,22)
      dome(0,8,-.2,4.14,3.12,jade)
      block(0,0,.33,10.65,5.84,5.78,ivory,5,2,null)
      for(let j=0;j<4;j++)box(0,j*.15+.075,4,11.8-.34*j,.15,4.3-.45*j,limestone)
      row(6,9.42,x=>col(x,.5,4.63,5.48,.41))
      box(0,6.1,4,11.11,.63,2.22,ivory)
      pediment(0,6.48,4.01,11.41,2.09,2.36,stone)
      ball(0,7.42,5.19,.73,.61,.09,ivory)
      break
    }
    case 24: { // Frankfurt, Messeturm and Commerzbank
      for(const [x,z,w,h,c] of [[-13,-2,3.8,7.7,glass],[-9,0,3.8,14.7,0xb0785a],[-5.7,-3,3,11,slate],[-2,0,4.2,9,sky],[2,-3,4.2,18.43,glass],[6,0,3.1,14,ink],[9.2,-1,3.2,11,glass],[12.52,-3,3,6.12,slate]])tower(x,z,w,h,c)
      box(-9,15.48,0,2.4,1.52,2.4,brick)
      cyl(-9,17.74,0,0,1.88,3.21,stone,4).rotation.y=Math.PI/4
      for(const x of [.1,3.89])box(x,9.7,-1.25,.62,19.4,.74,ivory)
      for(let j=0;j<5;j++)box(2,j*3.48+3,-1.21,4.03,1.42,.39,j%2?limestone:sky)
      beam(2,18,-2,2,21.5,-2,.12,iron)
      cyl(-4.61,6.1,1,1.35,1.35,12.2,glass,24)
      for(let j=1;j<=20;j++)cyl(-4.61,j*.61,1,1.4,1.4,.077,sky)
      houses(13,28,0,3.32,[stone,ivory,0xdb8770],.65)
      break
    }
    case 25: { // Erfurt, overhanging half-timbered bridge houses
      const tones=[0xdac581,0xc97461,0xf6e9c2,0xa0bfba,0xe3aa6a,0xe0bca3,0xf0cd91]
      row(6,20,x=>arch(x,0,0,4,2.66,4.24,0x966d50,2.09))
      row(7,24,x=>{
        box(x,1.14,0,.8,2.28,5.3,stone)
        cyl(x,2.38,2.6,.01,.58,.67,limestone,6)
      })
      box(0,2.78,0,24.49,.47,4.62,iron)
      row(10,21.6,(x,i)=>{
        const h=3.63+(i*3%7)*.29
        const c=tones[i%7],wood=i%3?0x643834:0x384843
        box(x,3+h/2,0,2.39,h,4.7,c)
        roof(x,3.85+h,0,4.99,1.72,2.45,i%4?tile:slate,Math.PI/2)
        pediment(x,3+h,2.32,2.4,1.67,.1,c)
        box(x,h+3.51,2.45,.52,.65,.1,iron)
        windows(x,3+h/2,2.38,1.82,h*.83,2,3)
        row(3,2.22,px=>box(px,3+h/2,2.48,.113,h,.13,wood),x)
        for(let j=0;j<=3;j++)box(x,3+h*j/3,2.48,2.4,.12,.13,wood)
        for(const k of signs){
          beam(x,3+h,2.48,x+k*1.12,h+3.91,2.48,.073,wood)
          beam(x+k*1.16,2.67,1.55,x+k*1.16,3.24,2.46,.13,wood)
        }
        box(x+.88,h+4.18,-.4,.4,1.57,.48,brick)
      })
      pin(-9.8,0,-3.15,1.34,11.76,limestone,green)
      break
    }
    case 26: { // Dresden, Frauenkirche above the Brühl terrace
      houses(11,28,0,-4,[stone,limestone,0xd39878,ivory],1.2)
      const x=2.79
      block(x,0,-.62,8.52,7.25,6.53,stone,5,3,null)
      drum(x,6.97,-.62,3.65,3.58,limestone,16)
      dome(x,10.48,-.62,3.84,4.34,stone,false)
      drum(x,14.63,-.62,1.08,1.33,ivory,8)
      dome(x,16,-.62,1.15,.88,green,false)
      cross(x,16.91,-.62,1.37)
      for(const side of signs){
        pin(x+side*3.79,0,2,.86,8.79,limestone,slate)
        pin(x+side*3.79,0,-3,.86,8.79,limestone,slate)
      }
      block(-7.31,0,0,9.56,6.12,5.67,ivory,8,2,green)
      row(8,9.23,px=>col(px,0,3,5.96,.21),-7.31)
      drum(-9.73,6.27,0,1.45,3.42,stone,8)
      dome(-9.73,9.68,0,1.69,1.81,green,false)
      pin(-9.73,11.21,0,.75,1.56,stone,green)
      row(8,24.5,px=>arch(px,0,5,3.5,2.34,1.8,0xb39168,1.84))
      parapet(0,2.36,5.84,28,60)
      break
    }
    case 27: { // Prague, Charles Bridge, Gothic gateway and statues
      row(5,22,x=>arch(x,0,0,5.5,3.34,3.41,0x917456,2.73))
      row(6,27.5,(x,i)=>{
        box(x,1.67,0,.78,3.34,4.6,stone)
        box(x,3.91,1.52,.79,1.33,.79,stone)
        cyl(x,5.22,1.52,.21,.53,1.49,iron,9)
        ball(x,6.15,1.52,.23,.27,.25,iron)
        beam(x,5.67,1.51,x+.4,5.97,1.51,.115,iron)
        if(i%2===0)cross(x-.33,5.26,1.21,1.33)
      })
      box(0,3.38,0,27.9,.25,4,limestone)
      box(0,3.78,1.78,27.81,.68,.39,stone)
      const x=7
      block(x,3.45,-1.58,5.82,8.38,4.92,0xb89c75,4,3,null)
      box(x,5.13,1.03,2.15,3.32,.19,ink)
      ball(x,6.74,1.04,1.08,1.08,.12,ink)
      roof(x,13.43,-1.58,5.97,3.5,5.31,ink)
      for(const side of signs)for(const k of signs)pin(x+side*2.52,10.57,-1.58+k*2,.53,1.96,stone,slate)
      houses(7,18,0,-8,[0xe0b688,limestone,ivory],1.28)
      for(const i of [-11,-8.25])pin(i,0,-7.42,1.07,8.2,limestone,ink)
      break
    }
    case 28: { // Warsaw, stepped Palace of Culture and the glass towers
      tower(-11,-1,4,10.15,sky)
      tower(-6.75,-2.14,3.39,15.17,glass)
      tower(7.21,-1.84,3.68,13.76,glass)
      tower(11.04,-1.61,3.43,8.7,slate)
      for(const [w,h,y,n] of [[13,3.42,0,13],[8.6,3.7,3.42,8],[5.3,5.27,7.12,6],[4.32,2.12,12.39,4],[3.16,3.25,14.51,3]]){
        block(0,y,.6,w,h,w*.6,limestone,n,Math.round(h/1.26),null)
        row(n+1,w-.04,x=>box(x,y+h/2,.67+w*.3,.13,h,.15,ivory))
        for(const k of signs)cyl(k*w*.46,y+h+.43,.56+w*.26,.04,.32,1.27,stone,4)
      }
      clock(0,16.16,1.72,.9)
      cyl(0,18.54,.6,.42,2.12,1.63,green,4).rotation.y=Math.PI/4
      beam(0,19.21,.6,0,22.69,.6,.139,iron)
      ball(0,20.33,.6,.44,.44,.44,brass)
      break
    }
    case 29: { // Berlin, TV tower, red town hall and Berliner Dom
      const x=4.26
      cyl(x,8.77,-1,.49,1.03,17.54,limestone,32)
      ball(x,15.33,-1,2.08,2.08,2.08,0xb0bec5)
      for(const j of [-1,0,1])cyl(x,15.33+j*.28,-1,2.12,2.12,.149,j===0?glass:ink,32)
      cyl(x,17.41,-1,.45,.68,.64,white)
      for(let i=0;i<10;i++)cyl(x,17.95+i*.48,-1,.278-.021*i,.29-.021*i,.5,i%2?white:0xec2e25)
      block(-5.41,0,-.78,10.6,5.58,5.88,stone,8,2,null)
      drum(-5.41,5.62,-.78,3.04,2.7,limestone,16)
      dome(-5.41,8.33,-.78,3.14,3.29,jade,false)
      pin(-5.41,11.41,-.78,.51,.68,ivory,green)
      for(const k of signs){
        const px=-5.41+4.3*k
        drum(px,0,1.42,1.06,5.99,limestone,8)
        dome(px,6.02,1.42,1.16,1.57,green)
      }
      pediment(-5.41,5.13,2.61,5.75,1.38,1.14)
      row(4,4.53,px=>col(px,0,3.02,5.12,.25),-5.41)
      block(10,0,0,9.24,4.32,5,brick,9,3,null)
      block(10,0,1.06,2.79,9,2.83,brick,3,5,null)
      clock(10,7.52,2.61,.68)
      row(6,2.83,px=>box(px,9.32,2.45,.27,.52,.31,brick),10)
      houses(12,28,0,-4,[ivory,limestone,stone],1.32)
      break
    }
  }
}
