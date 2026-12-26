// Original miniature landmarks for the offline gallery renderer.
// Local units vary per city. All front elevations face +Z.
export function north(id, kit) {
  const {T,group,box:b,cyl:c,ball:o,beam:line,roof,windows:win}=kit
  const ivory=0xffefcf, stone=0xd4b68f, sand=0xe6bc79, gold=0xf6b535,
    brass=0xb57b37, ochre=0xf2bc59, copper=0x488b7a, verd=0x246459,
    slate=0x374858, lead=0x526576, tile=0xb44930, brick=0xa44935,
    wine=0x7d3527, red=0xe65635, ink=0x162633, glass=0x28455e,
    white=0xf5f3ed, silver=0xacbbc5, grass=0x709a3d, hedge=0x337044, dark=0x173e34
  const pair=[-1,1], tau=2*Math.PI
  function row(n,x,step,fn){
    for(let i=0;i<n;i++)fn(x+(i-(n-1)/2)*step,i)
  }
  function ring(n,x,z,r,fn){
    for(let i=0;i<n;i++){
      const a=i*tau/n
      fn(x+r*Math.sin(a),z+r*Math.cos(a),a)
    }
  }
  function mesh(v,col){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(v,3))
    g.computeVertexNormals()
    group.add(new T.Mesh(g,new T.MeshStandardMaterial({color:col,side:T.DoubleSide})))
  }
  function panel(x,y,z,w,h,col){
    mesh([x-w/2,y,z, x+w/2,y,z, x,y+h,z],col)
  }
  function arch(x,y,z,w,h,r,col,n=14){
    let xx=x+w/2,yy=y
    for(let i=1;i<=n;i++){
      const a=Math.PI*i/n,X=x+w/2*Math.cos(a),Y=y+h*Math.sin(a)
      line(xx,yy,z,X,Y,z,r,col)
      xx=X;yy=Y
    }
  }
  function pin(x,y,z,h,metal=brass){
    c(x,y+h/2,z,.012,h*.045,h,metal,8)
    o(x,y+h*.78,z,h*.081,h*.081,h*.081,gold)
  }
  function trees(x,z,n,gap,h=1.5){
    row(n,x,gap,(X,i)=>{
      const s=h*(.84+.16*Math.sin(i*3.1+x+i*.55))
      c(X,.35*s,z,.045*s,.068*s,.70*s,0x765540,7)
      o(X,.78*s,z,.42*s,.49*s,.39*s,[hedge,0x578943,dark,0x447f38][i%4])
      o(X-.12*s,.99*s,z,.31*s,.32*s,.30*s,i%2?0x659939:0x438345)
    })
  }
  function wing(x,z,w,h,d,paint,top,n=6,m=2,r=.94){
    b(x,h/2,z,w,h,d,paint)
    b(x,.18,z,w+.14,.36,d+.14,stone)
    b(x,h,z,w+.18,.22,d+.20,ivory)
    for(let j=1;j<m;j++)b(x,.28+(h-.48)*j/m,z,w+.09,.095,d+.09,stone)
    win(x,h*.5+.09,z+d/2+.03,w*.89,h*.82,n,m)
    for(const s of pair){
      b(x+s*(w/2-.13),h*.52,z+d/2+.035,.21,h-.31,.14,ivory)
      win(x+s*(w/2+.03),h*.5+.09,z,d*.84,h*.82,Math.max(1,Math.round(d/1.2)),m,s*Math.PI/2)
    }
    roof(x,h+.1+r/2,z,w+.26,r,d+.3,top)
    b(x,h+.1+r,z,w+.3,.09,.13,top)
  }
  function arcade(x,y,z,w,h,n,col=ivory){
    const d=w/n, r=d*.365
    b(x,y+h*.5,z-.15,w,h,.19,ink)
    row(n+1,x,d,X=>{
      c(X,y+h*.44,z+.12,d*.069,d*.1,h*.88,col,8)
      for(const Y of [.1,h-r-.03])b(X,y+Y,z+.12,d*.30,.18,.39,col)
    })
    row(n,x,d,X=>arch(X,y+h-r-.03,z+.12,d*.91,r,.072,col,9))
    b(x,y+h+.09,z+.04,w+.5,.2,.62,col)
  }
  function gable(x,y,z,w,h,col,trim=ivory,n=5){
    for(let j=0;j<n;j++){
      const W=w*(n-j)/n,Y=y+(j+.5)*h/n
      b(x,Y,z,W,h/n,.34,col)
      b(x,Y+h/(2*n),z,W+.09,.085,.45,trim)
      if(j<n-1)for(const d of pair)b(x+d*W*.28,Y,z+.196,w*.076,h/n*.60,.05,ink)
    }
    pin(x,y+h,z,.53)
  }
  function turret(x,z,r,h,cap,paint,metal,lantern=false){
    c(x,h/2,z,r,r*1.07,h,paint,12)
    for(const Y of [.2,h-.91,h-.05])c(x,Y,z,r*1.13,r*1.13,.14,ivory,12)
    for(const Y of [h-1.42,h-.48])ring(8,x,z,r,(X,Z,a)=>b(X,Y,Z,r*.32,.56,.056,ink,a))
    const y=h+cap*.27
    c(x,y,z,lantern?r*.36:r*.18,r*1.24,cap*.54,metal,12)
    if(lantern){
      c(x,h+cap*.62,z,r*.35,r*.40,.22*cap,slate,8)
      c(x,h+cap*.71,z,r*.52,r*.52,.08*cap,gold,8)
    }
    c(x,h+cap*.77,z,.026,r*(lantern?.6:.19),cap*.46,metal,12)
    pin(x,h+cap,z,.6)
  }
  function dome(x,y,z,r,metal=copper){
    c(x,y+.27*r,z,r*.95,r,.54*r,stone,16)
    ring(16,x,z,r*.975,(X,Z,a)=>b(X,y+.27*r,Z,r*.165,.37*r,.06,glass,a))
    c(x,y+.56*r,z,r*1.08,r*1.1,r*.14,ivory,24)
    o(x,y+.56*r,z,r*1.06,1.03*r,r*1.06,metal)
    ring(12,0,0,1,(dx,dz)=>{
      for(let j=0;j<6;j++){
        const a=j*tau/24,A=a+tau/24,s=1.075*r
        line(x+s*dx*Math.cos(a),y+r*(.56+1.03*Math.sin(a)),z+s*dz*Math.cos(a),
          x+s*dx*Math.cos(A),y+r*(.56+1.03*Math.sin(A)),z+s*dz*Math.cos(A),r*.018,verd)
      }
    })
    c(x,y+1.7*r,z,r*.16,r*.22,.35*r,brass,12)
    o(x,y+1.90*r,z,r*.22,r*.21,r*.22,metal)
    pin(x,y+2.06*r,z,.61*r)
  }
  function clock(x,y,z,r){
    o(x,y,z,r,r,r*.18,gold)
    o(x,y,z+.055,r*.9,r*.9,r*.18,ink)
    for(let i=0;i<12;i++){
      const a=i*tau/12
      o(x+r*.76*Math.sin(a),y+r*.76*Math.cos(a),z+r*.26,.03,.03,.024,ivory)
    }
    for(const [a,d] of [[-.94,.55],[1.12,.8]])
      line(x,y,z+r*.29,x+r*d*Math.sin(a),y+r*d*Math.cos(a),z+r*.29,.034,ivory)
  }
  function quay(w,z,h=.46){
    b(0,h/2,z-2.6,w,h,5.2,0x887567)
    b(0,h,z-2.59,w+.15,.15,5.31,stone)
    row(Math.round(w/1.4),0,1.35,x=>c(x,h+.19,z-.07,.072,.10,.38,slate,10))
  }
  function yacht(x,z,k=1){
    b(x,k*.29,z,k*3.3,k*.56,k*.83,ink)
    b(x,k*.54,z,k*3.35,.1,k*.89,ivory)
    b(x+k*.31,k*.78,z,k*1.6,k*.4,k*.70,tile)
    line(x,k*.48,z,x,k*3.68,z,.043,stone)
    line(x,k*3.58,z,x-k*1.72,k*.57,z,.013,lead)
    line(x,k*3.58,z,x+k*1.72,k*.57,z,.013,lead)
    panel(x-k*.67,k*.91,z+.03,k*1.15,k*1.68,white)
  }
  function belfry(x,z,y,h,w,col){
    const d=w/2
    b(x,y+h/2,z,w,h,w,col)
    for(const s of pair)for(const t of pair){
      const X=x+s*d,Z=z+t*d
      b(X,y+h*.51,Z,w*.14,h*1.02,w*.14,stone)
      c(X,y+h*1.09,Z,.01,w*.13,h*.2,slate,6)
    }
    for(const f of [.28,.58,.96,1])b(x,y+h*f,z,w+.3,.17,w+.3,stone)
    for(const f of [.17,.43,.77])for(const s of pair){
      b(x+s*d*.33,y+h*f,z+d,w*.18,h*.19,.095,ink)
      panel(x+s*d*.33,y+h*(f+.09),z+d+.051,w*.18,.35,ink)
      b(x+d,y+h*f,z+s*d*.33,.095,h*.19,w*.18,ink)
    }
    c(x,y+h*1.27,z,.025,w*.60,h*.54,ink,8)
    ring(8,0,0,1,(dx,dz)=>{
      const P=(f,a)=>[x+Math.sin(a)*w*.62*(1-f),y+h*(1+.54*f),z+Math.cos(a)*w*.62*(1-f)]
      const a=Math.atan2(dx,dz)
      line(...P(0,a),...P(1,a),.055,col)
      for(let j=0;j<7;j++){
        line(...P(j/8,a),...P(j/8,a+tau/8),.044,col)
        line(...P(j/8,a),...P((j+1)/8,a+tau/8),.043,col)
      }
    })
    pin(x,y+h*1.54,z,.8)
  }
  function church(x,z,h,col){
    b(x,h*.22,z-1.6,4.6,h*.44,6,col)
    roof(x,h*.49,z-1.6,4.9,h*.16,6.1,slate,Math.PI/2)
    for(const d of pair){
      belfry(x+d*1.69,z,0,h*.65,1.58,col)
      // Deeply recessed stained-glass bays, buttresses and pinnacles flanking the portal.
      const X=x+d*1.61
      for(const offset of [-.49, .49]){
        b(X+offset,h*.236,z+1.47,.17,h*.472,.33,0x897f71)
        c(X+offset,h*.503,z+1.47,0,.146,h*.082,slate,6)
      }
      for(const y of [.205,.439]){
        b(X,h*y,z+1.55,1.27,.13,.35,0xaca18b)
      }
      for(const offset of [-.19,.19]){
        b(X+offset,h*.307,z+1.425,.29,h*.157,.12,ink)
        panel(X+offset,h*.384,z+1.5,.29,.45,ink)
      }
      b(X,.79,z+1.455,.68,1.58,.15,ink)
      panel(X,1.57,z+1.5,.68,.58,ink)
      for(let j=1;j<=6;j++){
        b(x+2.32*d,h*.19,z-j*.75,.16,h*.38,.21,col)
        b(x+2.30*d,h*.29,z-j*.75+.3,.09,h*.22,.25,ink)
      }
    }
    o(x,h*.32,z+1.414,.77,.77,.08,glass)
    for(let i=0;i<10;i++)line(x,h*.32,z+1.51,x+.77*Math.cos(i*tau/10),h*.32+.77*Math.sin(i*tau/10),z+1.51,.045,stone)
    b(x,1,z+1.42,1.2,2,.07,ink)
    panel(x,2,z+1.46,1.2,.98,ink)
    panel(x,h*.44,z+1.42,1.9,h*.11,stone)
  }
  function rowhouse(x,z,w,h,col,kind=0){
    b(x,h/2,z,w,h,3.8,col)
    b(x,h,z,w+.12,.14,4,ivory)
    win(x,h*.57,z+1.93,w*.9,h*.69,3,4)
    for(const s of pair)b(x+s*(w/2-.085),h/2,z+1.91,.12,h,.09,stone)
    b(x,.79,z+1.92,w*.73,1.38,.1,ink)
    b(x,1.52,z+2,w*.88,.16,.29,ivory)
    if(kind===0){
      roof(x,h+.68,z,w+.1,1.31,4.06,tile)
      for(const s of pair){
        const X=x+s*w*.24
        b(X,h+.53,z+1.61,.71,.83,.72,ivory)
        b(X,h+.53,z+1.99,.43,.59,.08,glass)
        roof(X,h+1.11,z+1.61,.86,.37,.93,slate,Math.PI/2)
      }
    }else{
      roof(x,h+1.01,z,w,1.96,3.82,slate,Math.PI/2)
      if(kind===1)gable(x,h,z+2.06,w,2.38,col)
      else{
        b(x,h+.68,z+2,w*.81,1.5,.4,col)
        o(x,h+1.49,z+2,w*.4,.92,.19,col)
        arch(x,h+1.48,z+2.18,w*.81,.96,.095,ivory)
        win(x,h+1,z+2.24,w*.71,1.73,2,2)
      }
    }
    b(x+w*.33,h+1.18,z-.34,.38,1.9,.45,brick)
    b(x+w*.33,h+2.1,z-.34,.51,.19,.56,stone)
  }

  switch(id){
    case 30: { // Sanssouci, gilded garden front above six terraces
      for(let j=0;j<6;j++){
        const z=5.1-j*.51,y=.25+j*.31
        b(0,y/2,z-3,18.3,y,6,stone)
        for(const s of pair){
          b(s*5,y,z,7.89,.32,.54,j%2?hedge:grass)
          b(s*5,y-.1,z+.31,7.88,.17,.1,dark)
        }
        for(let i=0;i<3;i++)b(0,y-.09+i*.106,z+.25-i*.17,2.18,.14,.45,ivory)
      }
      b(0,.925,-.3,18.4,1.85,5.5,grass)
      b(0,3.52,0,17.4,3.4,4,ochre)
      b(0,5.2,0,17.9,.31,4.52,ivory)
      roof(0,5.65,0,17.52,.68,4.32,copper)
      row(18,0,.94,x=>{
        b(x,3.5,2.02,.58,2.27,.09,glass)
        o(x,4.59,2.04,.29,.26,.055,glass)
        b(x,3.61,2.12,.041,2.36,.055,stone)
        c(x+.42,3.51,2.18,.095,.135,3.1,ivory,10)
        o(x+.42,4.73,2.17,.23,.33,.23,stone)
        pin(x,5.34,2.1,.68)
      })
      c(0,3.59,.66,2.51,2.51,3.5,ochre)
      ring(16,0,.66,2.51,(x,z,a)=>{
        b(x,3.55,z,.56,2.35,.17,glass,a)
        b(x+.43*Math.cos(a),3.62,z-.43*Math.sin(a),.21,3.37,.39,ivory,a)
      })
      dome(0,5.16,.65,2.13)
      break
    }
    case 31: { // Magdeburg, cathedral and riveted lifting span
      church(-3.55,-.35,11.8,0x927c66)
      trees(3.9,.9,6,1.55,3.37)
      quay(17,2)
      for(const x of [-7,1.4,6.9]){
        b(x,.86,3,.98,1.7,1.78,stone)
        if(x>0)for(const z of [2.4,3.6]){
          b(x,3.48,z,.59,4.4,.51,wine)
          b(x,5.65,z,.89,.33,.71,red)
        }
      }
      for(const z of [2.46,3.54]){
        for(const y of [1.73,2.53])b(0,y,z,16.9,.17,.16,wine)
        for(let j=0;j<22;j++)line(-8.35+j*.76,1.73+(j%2)*.8,z,-7.59+j*.76,2.53-(j%2)*.8,z,.093,tile)
      }
      b(0,1.62,3,17,.29,1.4,lead)
      break
    }
    case 32: { // Schwerin
      quay(18,3.95)
      wing(0,-.36,13,5.3,5,ochre,slate,14,4,1.32)
      wing(-1.3,1,6.2,7.2,3,sand,slate,6,4)
      gable(-1.3,7.3,2.6,3,1.65,ochre)
      dome(-1.3,7.97,-.8,1.99,gold)
      for(const [x,z,r,h,l] of [[-7,1.3,1.1,6.1,3],[-4.7,2.5,.8,7.1,3.4],[2.1,2.4,.7,7.5,2.95],[5.3,1.7,1.53,7.9,3.5],[7.4,.5,.75,5.9,2.8],[-5.8,-1.7,.84,9.12,2.7]]){
        turret(x,z,r,h,l,ochre,verd,true)
      }
      for(const x of [-5.7,3.3,6.64])gable(x,5.23,2.21,1.4,1.65,stone,ivory,4)
      arcade(-1.2,.47,2.8,4.9,1.54,5)
      break
    }
    case 33: { // Hamburg, rippling glass facade above Kaispeicher A
      const top=(t,u)=>8.4+1.23*Math.cos(3*tau*t+.4*u)+2.75*(1-t)**5+1.6*t**8+.91*u
      b(0,1.94,0,17,3.88,6,0x904136)
      b(0,4.14,0,16.75,.71,5.87,ink)
      for(const s of pair){
        if(s>0)win(0,2.1,s*3.04,16.8,2.83,39,5)
        win(8.52*s,2.1,0,5.96,2.83,14,5,Math.PI/2)
      }
      b(0,4.51,0,17.41,.2,6.32,white)
      for(let j=0;j<52;j++){
        const t=(j+.5)/52,x=17.3*(t-.5),w=17.3/52
        for(let i=0;i<8;i++){
          const u=i/7,z=3.12-(i+.5)*.78,H=top(t,u)
          b(x,(4.61+H)*.5,z,w+.001,H-4.61,.78,0x5287a5)
          b(x,H,z,w+.012,.14,.82,white)
          if(i===0||j===0||j===51){
            for(let k=0;k<Math.floor((H-4.64)/.48);k++){
              const Y=4.83+k*.48
              const hue=[0x9ac4d7,0x427aa4,0x6097ba,glass,0xb7d9de][(i+j*j+k*11+j*k)%5]
              if(i===0)b(x,Y,3.13,w*.91,.43,.045,hue)
              else b(j===0?-8.66:8.66,Y,z,.05,.43,.66,hue)
            }
          }
        }
        const Y=top(t,0)
        if(j%2===0)b(x,(Y+4.57)*.5,3.15,.048,Y-4.57,.056,silver)
        const rise=.44+.24*Math.cos(t*tau*2)
        b(x,4.55+rise*.5,3.17,w,rise,.058,glass)
      }
      break
    }
    case 34: { // Kiel, ferry and port beacon
      b(0,.68,0,14.4,1.36,3.2,0x153b5c)
      for(let j=0;j<8;j++){
        b(-7.3-j*.17,.7+j*.07,0,.38,1.4+j*.14,3.16-j*.38,0x16385f)
        b(0,1.53+j*.48,0,14.45-j*.46,.49,3.17-j*.13,white)
        b(0,1.56+j*.48,1.61-j*.065,13.4-j*.51,.21,.05,j===3?red:glass)
        row(21,0,.57-j*.024,x=>b(x,1.56+j*.48,1.65-j*.065,.078,.28,.05,white))
      }
      b(-4.33,5.61,0,2.04,.74,3.33,white)
      b(-4.33,5.72,0,2.13,.37,3.41,glass)
      b(-4.33,6,0,2.19,.18,3.49,white)
      for(const x of [-3.88,-1.22])o(x,6.33,0,.4,.45,.4,white)
      b(2.4,6.12,0,2.3,1.96,1.74,red)
      b(2.4,7.21,0,2.31,.45,1.75,ink)
      row(6,0,1.56,x=>o(x,3.2,1.52,.68,.22,.21,0xfa811e))
      for(let j=0;j<7;j++)c(7.5,.57+j*1.14,-2,1.06-j*.087,1.15-j*.087,1.14,j%2?white:red,24)
      c(7.5,8,-2,1.05,1.05,.21,slate)
      c(7.5,8.52,-2,.59,.59,1,glass)
      c(7.5,9.33,-2,.04,.94,.71,red)
      pin(7.5,9.66,-2,.87)
      yacht(-4.5,3,.83)
      break
    }
    case 35: case 39: { // Nyhavn and Herengracht
      const dutch=id===39
      quay(20.7,2.67)
      const palette=dutch?[wine,0x30383f,brick,ivory,0x342d2a,0x653329,0x702e21]:[ochre,0xc64e33,0xffdf8d,0x379397,0xd6442d,0xfea831,0x5886b6]
      row(7,0,2.92,(x,i)=>{
        const h=[6.7,8,7.35,6.64,8.28,7.73,6.21][i]
        rowhouse(x,-.1+.2*Math.sin(i),2.88,h,palette[i],dutch?1+i%2:0)
        if(!dutch)b(x,1.81,2.31,2.58,.22,1.01,i%2?red:ivory).rotation.x=.23
      })
      if(dutch){
        trees(-5.65,2.47,2,5.8,4.29)
        for(let j=0;j<3;j++){
          const x=j*6-6
          arch(x,.17,4.2,5.66,1.13,.34,brick)
          for(const d of pair)b(x+d*2.83,.77,4.2,.53,1.54,.95,wine)
        }
        b(0,1.62,4.2,18.3,.51,1.03,brick)
        b(0,2.46,4.7,18.3,.09,.08,ink)
        row(42,0,.43,x=>b(x,2.2,4.7,.05,.58,.05,ink))
      }else{
        yacht(-5,3.5,1.48);yacht(3.8,3.3,1.31)
        line(-5,5.42,3.42,3.8,4.62,3.31,.022,ivory)
        row(17,-.6,.47,(x,i)=>panel(x,5.09-(x+.6)*.09,3.46,.38,-.37,[red,white,gold][i%3]))
      }
      break
    }
    case 36: { // Bremen Renaissance Rathaus
      wing(0,-.75,15,5.88,4.1,0xb9764e,tile,14,3,2.98)
      arcade(0,0,1.86,14.66,2.76,11,stone)
      b(0,3.11,1.9,15,.41,.42,stone)
      row(29,0,.5,x=>c(x,3.49,1.94,.062,.1,.49,ivory,7))
      b(0,3.8,1.94,15,.12,.27,ivory)
      row(11,0,1.33,x=>{
        b(x,4.77,1.49,.91,1.73,.27,glass)
        b(x,4.72,1.68,.083,1.84,.12,stone)
        b(x,5.16,1.68,.92,.106,.12,stone)
        b(x+.62,4.74,1.67,.17,2.31,.38,ivory)
        o(x+.62,5.58,1.87,.17,.22,.16,gold)
      })
      for(const x of [-5.47,0,5.47]){
        gable(x,5.96,1.6,x===0?4.7:2.79,x===0?3.68:2.58,brick)
        for(const s of pair)turret(x+s*(x===0?2.36:1.41),1.6,.26,6.28,1.41,stone,verd)
      }
      clock(0,7.03,1.91,.54)
      for(const x of [-6.9,6.9])pin(x,8.86,-.75,1.52)
      break
    }
    case 37: { // Neues Rathaus, Hannover
      wing(0,0,18,4,4,stone,tile,16,3,1.85)
      wing(0,.7,6.32,6.5,5,0xd7b08a,tile,6,4,1.3)
      dome(0,7.14,-.27,2.91)
      arcade(0,.15,3.42,4.5,2.77,3)
      panel(0,5.85,3.27,5.6,1.52,ivory)
      clock(0,5.77,3.42,.62)
      for(const s of pair){
        turret(s*7.8,1.38,1.43,5.6,3.65,stone,verd,true)
        turret(s*3.14,2.78,.66,6.87,2.4,ivory,copper,true)
        trees(s*7,3.6,3,2.4,2.22)
      }
      break
    }
    case 38: { // Düsseldorf, Rheinturm and twisted harbour offices
      const x=-2.6
      c(x,5.25,0,.37,.87,10.5,white)
      c(x,10.6,0,1.66,.47,1.65,stone)
      c(x,11.86,0,1.4,1.74,1.08,glass)
      for(const y of [11.36,11.84,12.42])c(x,y,0,1.78-(y-11)*.22,1.78-(y-11)*.22,.13,white)
      c(x,12.67,0,.59,1.56,.52,slate)
      c(x,13.58,0,.31,.52,1.31,white)
      for(let j=0;j<7;j++)c(x,14.4+j*.46,0,.16-j*.017,.17-j*.017,.46,j%2?white:red)
      for(let j=0;j<24;j++)o(x,.94+j*.36,.86-j*.016,.055,.07,.07,j%5?gold:red)
      for(const [X,z,h,tint] of [[-8,-1,6,tile],[2,.45,8,white],[6,0,6,silver],[9,-1,7,brick]]){
        for(let i=0;i<h;i++){
          const a=.27*Math.sin(i*.62+X),u=X+.38*Math.cos(i*.46)
          b(u,.42+i*.82,z,3.8,.85,3.54,tint,a)
          win(u+1.79*Math.sin(a),.44+i*.82,z+1.79*Math.cos(a),3.7,.73,5,1,a)
          b(u,.82+i*.82,z,3.99,.084,3.72,lead,a)
        }
      }
      quay(23,3)
      break
    }
    case 40: { // Brussels, guildhouses and the Gothic town hall
      wing(-3,0,11.56,5.19,3.31,stone,slate,12,3,2.1)
      arcade(-3,.26,1.86,11.49,1.95,10)
      row(12,-3,.96,x=>{
        pin(x,5.25,1.71,1.07)
        b(x,5.81,1.32,.42,.71,.64,ivory)
        b(x,5.88,1.67,.27,.39,.07,ink)
        panel(x,6.17,1.65,.71,.62,stone)
      })
      belfry(-2,1.73,0,9.21,2.12,ivory)
      pin(-2,14.49,1.73,1)
      row(3,6.46,2.64,(x,i)=>{
        const h=[6.5,7.44,6.06][i]
        rowhouse(x,-.1,2.64,h,[brick,stone,ochre][i],1+(i%2))
        for(let j=0;j<5;j++)b(x,1.45+j*(h-1.5)/4,1.93,2.67,.145,.32,gold)
        for(const s of pair)pin(x+s*1.03,h,1.86,1)
      })
      break
    }
    case 41: { // Köln, twin spires and railway arches
      church(-3,-.56,12.8,0x645957)
      wing(-7,-1,3.65,3.11,4,0xb87e59,slate,3,2)
      wing(1.34,-1,3.1,3.73,3,sand,tile,3,2)
      quay(18,1.64)
      for(const x of [1.73,7.22]){
        for(const z of [1.9,3.31]){
          arch(x,1.65,z,5.58,1.92,.17,verd)
          arch(x,1.64,z,5.41,1.58,.11,copper)
          row(11,x,.45,X=>{
            const h=Math.sqrt(1-((X-x)/2.79)**2)*1.92
            line(X,1.49,z,X,1.66+h,z,.047,verd)
            line(X,1.65+h,z,X,1.65+h,2.68,.06,verd)
          })
        }
        for(const s of pair)c(x+s*2.75,.73,2.6,.47,.63,1.46,stone,10)
        b(x,1.51,2.6,5.71,.32,1.84,verd)
      }
      break
    }
    case 42: case 43: { // Stuttgart and Karlsruhe
      const fan=id===43, paint=fan?ochre:stone
      wing(0,-1.7,17,4.96,3.87,paint,tile,18,3,1.19)
      wing(0,-.8,5.57,5.88,3.25,paint,slate,6,3,.94)
      for(const s of pair){
        const x=s*8.46
        wing(x,1.08,3.55,5.21,6.66,paint,tile,3,3,1.56)
        gable(x,5.35,4.42,3.33,1.18,paint,ivory,3)
        trees(s*5.19,3.91,2,1.73,1.79)
      }
      row(6,0,.93,x=>{
        c(x,2.61,1.03,.12,.19,5.22,ivory)
        b(x,5.19,1.03,.52,.33,.57,stone)
      })
      b(0,5.48,1.08,5.92,.33,.88,ivory)
      panel(0,5.65,1.51,5.97,1.47,ivory)
      panel(0,5.74,1.55,5.01,1.15,paint)
      clock(0,6.12,1.61,.39)
      if(fan){
        turret(0,-4,1.65,9.22,3.1,ochre,wine,true)
        for(const s of pair)row(3,3.9*s,1.13,x=>pin(x,5.25,.25,.81))
      }else{
        dome(0,5.86,-1.56,1.96,copper)
        b(-2.41,.63,4.86,1.17,1.26,1.17,lead)
        c(-2.41,4.21,4.86,.23,.33,5.93,0x75635c)
        b(-2.41,7.24,4.86,.88,.22,.88,gold)
        o(-2.41,7.79,4.86,.26,.61,.26,verd)
        for(const s of pair)line(-2.41,7.97,4.86,-2.41+s*.57,8.48,4.8,.093,copper)
      }
      break
    }
    case 44: { // Freiburg, sandstone minster with a pierced octagonal spire
      belfry(-1.83,.81,0,9.3,2.91,0xab5541)
      b(1.39,2.4,-1.03,8.13,4.81,4.2,0xb26b53)
      roof(1.39,6.12,-1.03,8.4,2.83,4.62,0x536e71)
      for(const s of pair)turret(3.96,-1+s*1.82,.54,6.04,2.68,0xac5946,verd)
      row(6,2.54,.91,x=>{
        b(x,2.79,1.14,.42,2.31,.17,glass)
        panel(x,3.92,1.24,.42,.73,glass)
        line(x+.33,4.3,1.02,x+.33,1.77,2.13,.14,stone)
      })
      clock(-1.83,6.96,2.38,.75)
      b(-1.83,1.09,2.31,1.8,2.18,.16,ink)
      panel(-1.83,2.17,2.4,1.8,1.33,ink)
      rowhouse(-7.3,0,3.11,4.89,ochre,0)
      rowhouse(-4.84,0,1.76,3.7,ivory,0)
      rowhouse(7.43,0,3.66,4.37,brick,0)
      break
    }
    default: throw Error('Unknown northern landmark '+id)
  }
}
