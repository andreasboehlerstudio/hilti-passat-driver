// Small architectural studies for the first 14 stages of the tour.
// Local units are intentionally independent of the driving simulation.
export function east(id, kit) {
  const {box:b, cyl:c, ball:o, beam:line, roof:r, windows:w} = kit
  const pi = Math.PI
  const sides = [-1,1]
  const stone=0xcebba0, light=0xf5e7cc, white=0xfff4dd, shade=0xb19c85
  const glass=0x233541, door=0x52382e, slate=0x394751, green=0x46837b
  const tile=0xad5037, brick=0xab5e45, gold=0xe6b552, copper=0x659582
  const repeat=(n,fn)=>{for(let i=0;i<n;i++)fn(i)}
  function cross(x,y,z,s=1){
    line(x,y,z,x,y+s,z,.036*s,gold)
    line(x-.23*s,y+.65*s,z,x+.23*s,y+.65*s,z,.036*s,gold)
  }
  function steps(x,z,width,count=4){
    repeat(count,i=>b(x,.065+i*.13,z-i*.24,width-i*.15,.13,1.3,stone))
  }
  function arch(x,y,z,width,height,edge=light,fill=glass){
    const rr=width/2, spring=y+height-rr
    b(x,(spring+y)/2,z,width,spring-y,.09,fill)
    o(x,spring,z,rr,rr,.059,fill)
    for(const sign of sides)b(x+sign*(rr+.034),(spring+y)/2,z+.03,.075,spring-y,.15,edge)
    repeat(7,i=>{
      const point=j=>[x+Math.cos(j*pi/7)*(rr+.03),spring+Math.sin(j*pi/7)*(rr+.03),z+.06]
      line(...point(i),...point(i+1),.061,edge)
    })
  }
  function lancet(x,y,z,width,height,edge=stone){
    const peak=y+height,base=peak-width*.69
    b(x,(base+y)*.5,z,width,base-y,.065,glass)
    o(x,base,z,width*.49,width*.62,.036,glass)
    for(const s of sides){
      const X=x+s*(width*.5+.024)
      b(X,(y+base)*.5,z+.02,.08,base-y,.14,edge)
      line(X,base,z+.04,x,peak,z+.04,.063,edge)
    }
    b(x,y+height*.48,z+.05,.047,height*.94,.048,edge)
    b(x,base-.12,z+.05,width,.06,.05,edge)
  }
  function rose(x,y,z,rad){
    o(x,y,z,rad*1.14,rad*1.14,.095,light)
    o(x,y,z+.08,rad,rad,.062,glass)
    repeat(12,i=>{
      const a=i*pi/6
      line(x,y,z+.15,x+Math.cos(a)*rad,y+Math.sin(a)*rad,z+.15,.037,stone)
    })
    o(x,y,z+.15,rad*.23,rad*.23,.09,gold)
  }
  function clock(x,y,z,rad){
    o(x,y,z,rad*1.12,rad*1.12,.08,gold)
    o(x,y,z+.07,rad,rad,.07,slate)
    repeat(12,i=>o(x+Math.cos(i*pi/6)*rad*.83,y+Math.sin(i*pi/6)*rad*.83,z+.15,.04,.04,.025,gold))
    line(x,y,z+.16,x-.44*rad,y+.41*rad,z+.16,.035,gold)
    line(x,y,z+.16,x+.3*rad,y+.68*rad,z+.16,.029,gold)
  }
  function column(x,y,z,h,rad=.15){
    c(x,y+h/2,z,rad*.84,rad,h,light,10)
    for(const Y of [y+.12,y+h-.12])b(x,Y,z,rad*2.7,.24,rad*2.7,white)
  }
  function drum(x,y,z,rad,h,wall,cap){
    c(x,y+h*.5,z,rad,rad,h,wall,24)
    for(const Y of [y,y+h])c(x,Y,z,rad*1.09,rad*1.09,.16,light)
    repeat(16,i=>{
      const a=i*pi/8, X=x+Math.sin(a)*rad,Z=z+Math.cos(a)*rad
      b(X,y+h*.48,Z,rad*.19,h*.67,.055,glass,a)
    })
    o(x,y+h,z,rad*1.02,rad*1.18,rad*1.02,cap)
    c(x,y+h+rad*1.16,z,rad*.17,rad*.23,rad*.34,light,12)
    o(x,y+h+rad*1.34,z,rad*.16,rad*.15,rad*.16,gold)
  }
  function palace(x,y,z,width,h,d,cols,rows,wall=stone,cap=slate){
    const front=z+d/2
    b(x,y+h*.5,z,width,h,d,wall)
    for(const level of [.05,.92,1])b(x,y+h*level,z,width+.18,.135,d+.18,light)
    r(x,y+h+.47,z,width+.26,.95,d+.3,cap)
    w(x,y+h*.489,front+.036,width*.91,h*.80,cols,rows)
    for(const s of sides){
      b(x+s*(width*.5-.14),y+h*.5,front,.24,h,.21,light)
      w(x+s*(width*.5+.037),y+h*.48,z,d*.84,h*.73,Math.max(2,Math.round(d/1.26)),rows,s*pi/2)
    }
  }
  function town(x,z,n,base=0,scale=1){
    const width=2.68*scale
    repeat(n,i=>{
      const X=x+(i-(n-1)/2)*width,H=(3.05+((i*7+id)%4)*.36)*scale,Z=z+(i%3)*.10
      const palette=[0xffe6bc,0xeabba2,0xdfdbcc,0xf2cc79,0xd18c6d]
      b(X,base+H/2,Z,width-.025,H,2.4,palette[(id+i)%5])
      b(X,base+H,Z,width,.12,2.54,light)
      r(X,base+H+.54,Z,width+.06,1.05,2.61,i%3===0?slate:tile)
      w(X,base+H*.58,Z+1.23,width*.83,H*.6,3,3)
      b(X-.68*scale,base+.43,Z+1.225,.49,.87,.09,door)
      b(X+.69*scale,base+H+.84,Z-.28,.26,.88,.29,brick)
    })
  }
  function terrace(width,y,z,depth=6){
    b(0,y/2,z,width,y,depth,shade)
    b(0,y,z,width+.18,.18,depth+.19,light)
    const front=z+depth/2
    for(let i=0;i<width;i+=2)b(i-width/2+.24,y*.46,front+.05,.22,y*.91,.22,stone)
    line(-width/2,y+.46,front,width/2,y+.46,front,.044,slate)
    for(let i=0;i<=width;i+=.8)b(i-width/2,y+.24,front,.06,.48,.06,slate)
  }
  function spire(x,y,z,radius,h,color){
    c(x,y+h*.5,z,.013,radius,h,color,8)
    repeat(8,i=>{
      const a=i*pi/4
      line(x+radius*Math.cos(a),y,z+radius*Math.sin(a),x,y+h,z,.027,light)
    })
    o(x,y+h,z,.09,.13,.09,gold)
  }
  function gothic(x,h,wall,cap,tip){
    b(x,h/2,1.2,2.32,h,2.6,wall)
    for(const level of [.37,.66,.94,1])b(x,h*level,1.2,2.54,.18,2.72,light)
    for(const s of sides){
      b(x+s*1.1,h*.5,2.49,.21,h,.39,stone)
      lancet(x+s*.43,h*.696,2.565,.49,h*.214)
      spire(x+s*1.09,h,2.49,.22,1.52,cap)
    }
    lancet(x,h*.403,2.56,1,h*.21)
    arch(x,.12,2.56,1.14,2.66,stone,door)
    c(x,h+.43,1.2,1.05,1.24,.85,wall,8)
    spire(x,h+.8,1.2,1.15,tip,cap)
    cross(x,h+tip+.8,1.2,.7)
  }
  switch(id){
    case 1: // Basel, twin sandstone towers and the steep tiled nave
    case 9: { // Zagreb, lighter limestone and higher matching needle spires
      const basel=id===1,wall=basel?0xb3614c:0xe4d9c2, cap=basel?0x794634:0x779595
      town(-8.1,-.77,4,0,.99)
      town(8.1,-.89,4,0,.99)
      b(0,3.8,-1.47,8.48,7.6,6.83,wall)
      r(0,9.17,-1.47,7.16,3.28,8.51,basel?tile:slate,pi/2)
      if(basel){
        for(const s of sides)repeat(8,j=>{
          const x=s*(4.22-j*.52),y=7.65+j*.4
          b(x,y,-1.44,.22,.11,6.71,j%2?0x598573:gold)
        })
      }
      for(const s of sides){
        gothic(s*3.1,basel?(s<0?10.26:9.83):10.24,wall,cap,basel?3.79:5.48)
        for(let i=0;i<5;i++){
          const z=-4.53+i*1.29
          b(s*4.29,3.18,z,.39,6.36,.27,wall)
          spire(s*4.29,6.33,z,.29,1.66,cap)
        }
      }
      b(0,5.08,1.97,4.04,5.1,.19,wall)
      for(let j=0;j<20;j++)b(0,7.65+j*.14,1.97,(20-j)*.204,.15,.19,wall)
      for(const s of sides)line(0,10.48,2.1,s*2.08,7.61,2.1,.11,light)
      rose(0,5.92,2.125,1.13)
      arch(0,.27,2.1,2.42,3.86,stone,door)
      b(0,1.75,2.19,.108,3.1,.17,stone)
      cross(0,10.45,2.07)
      steps(0,3.28,4.3)
      break
    }
    case 2: { // Bern, green dome and long arcaded wings
      for(const s of sides){
        palace(s*7.66,0,-.8,8.2,5.08,4.92,8,3,stone)
        palace(s*10.54,0,-.7,3.63,5.83,5.79,3,3,0xd1bb9c)
        drum(s*5.77,5.34,-.81,1.13,.77,stone,copper)
        repeat(5,j=>arch(s*(4.32+j*.96),.2,1.72,.67,1.64))
      }
      palace(0,0,0,7.39,6.42,5.5,6,3)
      b(0,2.97,2.9,7.72,.27,1.07,light)
      repeat(6,j=>column(-3.1+j*1.24,2.98,3.26,3.53,.2))
      repeat(3,j=>arch((j-1)*1.95,.43,2.82,1.29,2.29,light,door))
      b(0,6.54,3.15,7.93,.36,.95,light)
      repeat(12,i=>b(0,6.75+.098*i,3.15,7.75*(12-i)/12,.1,.79,stone))
      for(const s of sides)line(0,7.9,3.57,s*3.89,6.72,3.57,.108,light)
      drum(0,6.67,-.29,3.17,2.32,stone,green)
      cross(0,13.55,-.29,1.03)
      steps(0,4.05,8.1)
      break
    }
    case 3: // Zürich, riverfront
    case 10: { // Ljubljana, castle above the old town
      const swiss=id===3
      terrace(28,1.11,-2.63,6.1)
      b(0,.034,1.87,28,.071,3.31,0x45848d)
      repeat(36,i=>b(((i*37)%109)/4-13.2,.079,.55+(i*17%27)*.1,.36+(i%6)*.18,.013,.028,0xb8d4cd))
      town(-.3,-1.66,10,1.22)
      if(swiss){
        palace(-4.81,1.19,-3.69,4.31,6.52,3.31,4,3,light,green)
        b(-5.3,8.74,-3.33,1.84,3.77,1.87,light)
        clock(-5.3,9.29,-2.35,.76)
        spire(-5.3,10.47,-3.33,1.34,6.17,green)
        palace(4.8,1.32,-3.5,6.02,6.35,3.48,5,3,stone,tile)
        for(const s of sides){
          const x=4.8+s*1.71
          b(x,6.38,-2.4,1.85,9.13,1.91,stone)
          for(const d of sides)arch(x+d*.34,8.66,-1.41,.4,1.53)
          b(x,10.78,-2.4,2.13,.25,2.02,light)
          c(x,11.38,-2.4,.84,.91,1.08,slate,8)
          o(x,11.9,-2.4,.93,.87,.94,slate)
          cross(x,12.7,-2.4,.86)
        }
      }else{
        o(1,2.48,-4.58,10.33,5.72,3.9,0x627045)
        palace(1.6,7.14,-4.65,10.37,2.74,2.91,9,2,stone,tile)
        c(-3.72,8.01,-4.29,1.55,1.78,4.47,light,12)
        c(-3.72,10.88,-4.29,.04,1.69,1.33,tile,12)
        palace(4.15,9.12,-4.49,2.71,3.86,2.71,2,2,white,tile)
        line(4.15,13.61,-4.49,4.15,15.46,-4.49,.045,slate)
        for(const [j,color] of [white,0x325bb2,0xbc332c].entries())b(4.92,15.12-j*.25,-4.49,1.54,.25,.044,color)
      }
      // A low balustraded span above the water.
      b(0,1.23,2,11.84,.32,1.85,light)
      for(const x of [-5.59,-2,2,5.59])b(x,.62,2,.61,1.22,1.85,stone)
      for(const z of [1.12,2.88]){
        line(-5.9,1.98,z,5.9,1.98,z,.066,light)
        repeat(29,i=>b(i*.41-5.74,1.69,z,.087,.59,.082,stone))
      }
      break
    }
    case 4: { // Munich, brick towers capped by twin copper onion domes
      town(-8.27,-.8,4,0,1.03)
      town(8.27,-1,4,0,1.03)
      b(0,4.35,-1.52,9.32,8.7,6.69,brick)
      r(0,10.38,-1.52,9.59,3.56,6.97,tile)
      for(const s of sides){
        const x=s*3.24
        b(x,6.18,1.38,2.87,12.36,2.87,brick)
        for(const level of [4.23,8.61,10.06,12.28])b(x,level,1.38,3.06,.14,3.01,stone)
        clock(x,9.36,2.865,.67)
        for(const dx of [-.81,0,.81]){
          lancet(x+dx,10.28,2.852,.41,1.68,brick)
          lancet(x+dx,4.66,2.852,.34,3.52,brick)
        }
        c(x,12.65,1.38,1.31,1.53,.57,green,16)
        o(x,13.45,1.38,1.47,1.27,1.47,green)
        c(x,14.67,1.38,.14,.76,.73,green)
        cross(x,14.99,1.38,.77)
      }
      for(const x of [-1,0,1])lancet(x,3.48,1.9,.65,4.62,stone)
      arch(0,.2,1.85,2.1,2.63,light,door)
      steps(0,2.83,3.3)
      break
    }
    case 5: { // Hohensalzburg
      o(0,.35,-1,14.13,5.47,6.11,0x73775c)
      o(-1,.58,-2,10.98,6.27,5.68,0x8c8868)
      palace(-.21,5.14,-2.61,9.71,5.46,4.2,9,4,white,slate)
      palace(-3.85,7.17,-2.16,3.8,5.41,3.71,3,3,light,slate)
      palace(5.35,5.25,-2.21,3.95,4,4.75,4,3,white,tile)
      for(const s of sides){
        b(s*5,5.22,.96,10.14,3.42,1.42,light)
        repeat(13,i=>b(s*(.19+i*.797),7.05,.96,.49,.43,1.4,white))
        for(const [offset,h] of [[3.52,9],[9.78,7.28]]){
          const x=s*offset
          c(x,(h+2.7)/2,1.42,1.31,1.58,h-2.7,white,12)
          c(x,h,1.42,1.48,1.48,.31,stone,12)
          c(x,h+.85,1.42,.09,1.62,1.69,slate,12)
          repeat(5,j=>{
            const a=(j-2)*.48
            b(x+Math.sin(a)*1.36,h-.8,1.42+Math.cos(a)*1.36,.145,.51,.09,glass,a)
          })
        }
      }
      arch(0,4.33,1.71,1.58,2.1,stone,door)
      line(-3.85,13.43,-2.16,-3.85,15.2,-2.16,.042,slate)
      for(const [j,color] of [tile,white,tile].entries())b(-2.87,15-j*.29,-2.16,1.96,.29,.06,color)
      break
    }
    case 6: { // Schönbrunn
      const ochre=0xe6b057
      palace(0,0,-1.62,25.9,5.36,4.2,28,3,ochre,0x625e61)
      for(const s of sides){
        palace(s*11.52,0,-.22,4.3,6.13,5.86,4,3,ochre,slate)
        repeat(6,i=>b(s*(3.52+i*1.08),3.29,.57,.17,3.97,.25,light))
        repeat(4,i=>b(s*(4.15+i*1.51),5.87,-1.27,.41,1.29,.58,stone))
        repeat(5,i=>o(s*(1.1+i*.7),7.42,2.15,.12,.27,.12,white))
      }
      palace(0,0,0,7.33,6.65,4.18,7,3,ochre)
      b(0,2.4,2.36,7.61,.28,.96,white)
      repeat(8,i=>column(i-.35*10,2.51,2.32,4,.125))
      repeat(3,i=>arch(2.07*(i-1),.31,2.16,1.35,1.97,light,door))
      b(0,6.92,2.23,7.51,.59,.56,light)
      o(0,7.71,2.36,.83,.97,.18,white)
      clock(0,7.79,2.53,.61)
      for(const s of sides){
        line(0,8.5,2.46,1.78*s,7.22,2.46,.119,white)
        line(s*.08,8.69,2.42,s*.52,9.26,2.42,.13,gold)
      }
      steps(0,3.7,8)
      break
    }
    case 7: { // Bratislava, red roofs on four white corner towers
      terrace(24,1.79,-.56,8.26)
      palace(0,1.87,-.47,14.38,6.33,5.08,13,4,white,tile)
      r(0,8.94,-.46,14.36,1.66,5.43,tile)
      for(const s of sides)for(const d of sides){
        const x=s*(d>0?7:5.72),z=d*2.39,h=d>0?10.3:11.92
        palace(x,1.89,z,2.44,h-1.89,2.58,2,4,white,tile)
        c(x,h+.99,z,.29,2.11,2.08,tile,4).rotation.y=pi/4
        c(x,h+2.23,z,.19,.28,.5,slate,8)
        o(x,h+2.59,z,.25,.25,.25,copper)
        line(x,h+2.79,z,x,h+3.46,z,.04,gold)
      }
      arch(0,2.01,2.16,1.89,2.42,stone,door)
      b(0,4.72,2.35,3.2,.24,.89,light)
      steps(0,5.08,5.93,15)
      break
    }
    case 8: { // Budapest, Danube facade
      terrace(30,.83,0,6.69)
      palace(0,.95,-.56,28.17,4.36,4.23,28,3,white,brick)
      for(const s of sides){
        for(const x of [4.25,9.47,13.24]){
          const X=s*x, height=x>12?7:8.09
          palace(X,.93,.52,2.71,height-.93,3.78,2,3,light,brick)
          for(const d of sides){
            const xx=X+.99*d
            b(xx,height*.55,2.49,.43,height*.93,.47,white)
            spire(xx,height,2.49,.39,2.21,stone)
          }
          lancet(X,3.31,2.53,1.06,2.7,white)
        }
        repeat(11,j=>arch(s*(3.53+j*.96),1.01,2.76,.66,1.74,white))
        b(s*8.46,2.82,2.04,11.31,.24,1.59,white)
        for(const x of [2.41,3.18]){
          c(s*x,7.52,.57,.34,.49,5.73,white,8)
          spire(s*x,10.26,.57,.53,2.68,light)
        }
      }
      palace(0,.93,0,5.14,6.43,5.4,4,3,white,tile)
      for(const x of [-1.4,0,1.4])lancet(x,2.31,2.8,.89,4.1,stone)
      drum(0,7.82,-.6,2.62,2.46,white,0xa14534)
      repeat(16,i=>{
        const a=i*pi/8,X=2.69*Math.sin(a),Z=-.60+2.69*Math.cos(a)
        c(X,9.08,Z,.14,.18,2.5,light,8)
        c(X,10.77,Z,.014,.19,.98,stone,8)
      })
      cross(0,14.14,-.6,1.21)
      break
    }
    case 11: { // Venice, campanile and San Marco
      palace(0,0,-2.28,27,5,3.85,26,3,stone,tile)
      for(const x of [-10.91,10.91])repeat(5,i=>arch(x-2+i,.08,-.28,.78,2.03))
      b(-7.17,6.81,1.3,2.44,13.62,2.44,brick)
      for(const x of [-8,-7.59,-7.16,-6.73,-6.3])b(x,5.94,2.55,.14,11.58,.11,0x814531)
      b(-7.17,12.76,1.3,2.8,2.73,2.8,light)
      repeat(4,i=>arch(-8.1+i*.629,11.83,2.75,.41,1.76))
      b(-7.17,13.95,1.3,3.05,.26,3.05,white)
      c(-7.17,15.95,1.3,.085,2.09,3.93,green,4).rotation.y=pi/4
      o(-7.17,18.16,1.3,.17,.4,.14,gold)
      b(2.4,2.95,.25,14.28,5.9,4.69,white)
      for(const [x,z,radius,y] of [[2.4,-1.73,2.01,7.63],[-1.53,-1.19,1.61,6.2],[6.36,-1.13,1.61,6.2],[2.43,1.19,1.56,6.63]]){
        drum(x,y,z,radius,1.14,stone,0x718782)
      }
      repeat(5,i=>{
        const x=2.41+(i-2)*2.77
        arch(x,.2,2.68,2.29,3.21,stone,door)
        arch(x,3.81,2.68,2.28,i===2?3.11:2.22,stone,i===2?glass:0xb4844d)
        for(const s of sides)column(x+s*1.22,.21,2.89,3.18,.12)
        spire(x+1.35,5.69,2.42,.19,1.45,stone)
      })
      b(2.4,3.61,2.81,14.43,.23,.7,light)
      break
    }

    case 12: { // Roma · Colosseo, facciata e cavea
      const bays=36, a=10.6, d=6.3, span=2*pi/bays
      const ellipse=(angle,k=1)=>[a*k*Math.sin(angle),d*k*Math.cos(angle)]
      repeat(bays,i=>{
        const angle=i*span, [x,z]=ellipse(angle)
        const ry=Math.atan2(d*Math.sin(angle),a*Math.cos(angle))
        const width=span*Math.hypot(d*Math.sin(angle),a*Math.cos(angle))
        const high=i>14||i<2
        const levels=high?3:i<4||i>11?2:1
        b(x,.13,z,width*1.07,.26,1.52,stone,ry)
        const [u,v]=ellipse(angle,.76)
        const innerH=high?5.93:3.37
        b(u,innerH/2,v,width*.82,innerH,.49,0x855640,ry)
        b(u,innerH,v,width*.83,.14,.67,shade,ry)
        for(let l=0;l<levels;l++){
          const y=.26+l*2.35
          const [X,Z]=ellipse(angle-span/2)
          const edge=l===0?0xcaaa80:l===1?0xd4b689:0xd9bf99
          b(X,y+1.04,Z,width*.30,2.1,1.08,edge,ry)
          c(X+.51*Math.sin(ry),y+1.02,Z+.51*Math.cos(ry),.118,.16,2.05,light,9)
          b(x,y+2.06,z,width*1.07,.39,1.13,edge,ry)
          b(x,y+2.31,z,width*1.09,.135,1.28,light,ry)
          const point=j=>{
            const t=j*pi/6,dx=Math.cos(t)*width*.36
            return [x+dx*Math.cos(ry)+.37*Math.sin(ry),y+1.29+Math.sin(t)*.67,z-dx*Math.sin(ry)+.37*Math.cos(ry)]
          }
          repeat(6,j=>line(...point(j),...point(j+1),.18,edge))
        }
        if(high){
          b(x,8.35,z,width*1.04,2.18,.92,stone,ry)
          b(x,9.45,z,width*1.08,.23,1.23,light,ry)
          if(i%2)b(x+.47*Math.sin(ry),8.43,z+.47*Math.cos(ry),width*.43,.87,.09,door,ry)
          else b(x+.47*Math.sin(ry),8.43,z+.47*Math.cos(ry),width*.68,1.26,.11,shade,ry)
        }
      })
      break
    }
    case 13: { // Milano · Duomo
      const ivory=0xf6e9d9, marble=0xe6cfbd
      steps(0,4.35,19.5,6)
      const pinn=(x,y,z,h)=>{
        b(x,y+h*.24,z,.28,h*.48,.29,ivory)
        b(x,y+h*.44,z,.43,.15,.43,light)
        spire(x,y+h*.48,z,.25,h*.52,ivory)
        o(x,y+h,z,.069,.17,.069,white)
      }
      for(let i=-2;i<=2;i++){
        const s=Math.abs(i),x=i*3.48, H=8.85-s*1.57
        b(x,H/2,0,3.54,H,7,marble)
        r(x,H+.82,0,7.09,1.67,3.58,ivory,pi/2)
        for(const y of [.68,3.37,H-.31,H])b(x,y,3.51,3.54,.18,.27,ivory)
        arch(x,.72,3.58,s===0?2.16:1.55,2.53,ivory,0x483a32)
        for(const side of sides){
          lancet(x+side*.52,3.74,3.56,.74,s===0?3.62:H-4.1,ivory)
          line(x+side*1.78,H,3.58,x,H+1.72,3.58,.105,white)
          for(const z of [-3,-1.27,.6,2.21,3.64]){
            const X=x+side*1.58
            b(X,H*.5,z,.31,H,.49,ivory)
            pinn(X,H,z,s===0?2.01:1.73)
          }
          for(const y of [1.32,2.11,4.11,4.97])pinn(x+side*1.43,y,3.87,.71)
        }
        if(!s)rose(x,8.24,3.64,.72)
        pinn(x,H+1.58,3.58,1.44)
      }
      for(const side of sides){
        w(side*8.74,3.59,0,6.42,3.1,5,1,side*pi/2)
        town(side*10.47,-2.14,2,0,.68)
      }
      c(0,10.03,-1,.91,1.37,2.47,ivory,8)
      spire(0,11.21,-1,.88,2.72,ivory)
      repeat(8,i=>pinn(Math.sin(i*pi/4)*1.12,9.51,Math.cos(i*pi/4)*1.12-1,2.68))
      o(0,14.18,-1,.14,.41,.14,gold)
      break
    }
    case 14: { // Lyon · Notre-Dame de Fourvière
      terrace(20.3,1.18,-.21,7.41)
      terrace(15.7,2.51,-.61,6.49)
      palace(0,2.53,-1.49,11.49,6.27,4.35,9,2,light,0x688681)
      b(0,5.73,1.16,7.6,6.43,2.36,light)
      r(0,10.11,.22,4.53,2.44,7.88,stone,pi/2)
      for(const s of sides){
        line(0,11.33,2.54,s*3.94,8.9,2.54,.134,white)
        for(const z of [-2.29,1.44]){
          const x=s*(z<0?5.18:3.93), H=z<0?9.44:10.23
          b(x,(H+2.47)/2,z,2.18,H-2.47,2.19,stone)
          for(const y of [3.44,7.41,H-.33,H])b(x,y,z,2.43,.19,2.42,light)
          for(const side of sides){
            arch(x+side*.43,7.77,z+1.13,.53,H-8.19,light)
            b(x+side*.93,(H+2.57)/2,z+1.11,.17,H-2.57,.23,light)
            for(const sign of sides)spire(x+side*.96,H,z+sign*.94,.23,1.17,white)
          }
          c(x,H+.34,z,1.05,1.17,.71,light,8)
          c(x,H+1.56,z,.14,1.24,1.93,0x9aaba3,8)
          cross(x,H+2.49,z,.64)
        }
        town(s*8.49,-1.78,2,1.2,.72)
      }
      repeat(3,i=>arch((i-1)*1.68,2.61,2.4,1.33,2.91,stone,door))
      repeat(4,i=>column((i-1.5)*1.67,2.62,2.69,3.02,.16))
      b(0,5.76,2.63,5.91,.27,.87,white)
      rose(0,7.55,2.5,1.29)
      repeat(9,i=>arch((i-4)*.51,9.13,2.49,.34,.92-Math.abs(i-4)*.1,white,shade))
      o(0,11.63,2.41,.23,.54,.19,gold)
      o(0,12.27,2.41,.17,.18,.17,gold)
      break
    }
  }
}
