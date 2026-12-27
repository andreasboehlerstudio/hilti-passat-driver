// The last millimetres of recess and relief follow the actual cab surface.
// Keep the wordmark, chrome and all lamp optics in the existing batches.
export function man(parts,{nose,face,band,panel,headlightGlow,plate,mid}){
  const {paint,matte,shiny,lights,compact}=parts
  const black=0x070b0e, rubber=0x15191e, graphite=0x293137, gunmetal=0x474f56
  const chrome=0xcad3db, alloy=0x9ca8af, white=0xffffff, pearl=0xf2f4f3
  const sides=[-1,1]
  const detail=!mid&&!compact

  // Keep the radiator openings shallow and broad. At distance only the
  // silhouette of the three vanes and the black mask above are needed.
  function strip(target,c,bottom,y,height,top,d){
    const radius=Math.max(top,bottom)
    if(radius>1.02&&!mid)band(target,c,bottom,y,height,top,d)
    else{
      const n=mid ? (radius>1 ? 7 : 3) : radius<.5 ? 2 : compact ? 4 : 8
      face(target,c,-bottom,bottom,y,height,-top,top,d,1,n)
    }
  }
  strip(matte,black,1.121,1.859,.079,1.13,.027)
  strip(shiny,rubber,.851,1.449,.412,1.067,.032)
  strip(matte,black,.717,1.006,.451,.851,.028)
  strip(shiny,chrome,.855,1.448,.028,.879,.052)
  strip(matte,black,.509,.384,.552,.676,.028)
  strip(matte,rubber,1.082,.316,.072,1.163,.041)
  strip(paint,white,1.177,.955,.052,1.183,.041)
  strip(matte,black,1.174,1.007,.013,1.171,.043)
  if(!mid){
    strip(matte,graphite,.881,1.475,.018,.899,.043)
    strip(shiny,gunmetal,1.047,1.84,.013,1.049,.057)
    strip(shiny,alloy,1.075,.368,.012,1.112,.055)
    strip(matte,graphite,.527,.418,.051,.542,.042)
    strip(shiny,gunmetal,.551,.471,.009,.556,.051)
    strip(matte,rubber,.592,.743,.037,.611,.041)
    strip(shiny,gunmetal,.612,.781,.012,.616,.052)
    strip(shiny,graphite,.623,.858,.038,.637,.042)
    strip(matte,black,.147,.798,.095,.147,.057)
    strip(shiny,0x263647,.114,.813,.067,.114,.064)
  }
  for(const [j,y] of [1.052,1.192,1.332].entries()){
    const width=.714+j*.044
    strip(matte,graphite,width,y,.066,width+.021,.047)
    if(!mid)strip(shiny,gunmetal,width+.005,y+.055,.014,width+.023,.058)
    if(detail)strip(matte,rubber,width,y,.013,width+.003,.061)
  }
  if(detail){
    for(let i=-13;i<=13;i++){
      const x=i*.051
      face(matte,0x22282e,x-.006,x+.006,1.027,.417,x-.006,x+.006,.036,1,1)
    }
  }

  // Local positive x reads from left to right while facing the cab.
  // Letter positions are measured in units of the cap height.
  const glyph=(x,y,d)=>nose(-x*.163,1.526+y*.163,d)
  const stroke=(x,y,w,h,lean=0)=>{
    function surface(c,dy,d){
      shiny.quad(c,glyph(x,y+dy,d),glyph(x+w,y+dy,d),
        glyph(x+w+lean,y+h+dy,d),glyph(x+lean,y+h+dy,d))
    }
    if(!mid)surface(0x747f89,-.043,.056)
    surface(pearl,0,.063)
  }
  // M
  stroke(-1.912,0,.246,1)
  stroke(-.983,0,.246,1)
  stroke(-1.431,.236,.214,.764,-.398)
  stroke(-1.431,.236,.214,.764,.398)
  // A
  stroke(-.634,0,.272,1,.452)
  stroke(.356,0,.272,1,-.452)
  stroke(-.34,.192,.68,.197)
  stroke(-.14,.794,.28,.206)
  // N
  stroke(.729,0,.249,1)
  stroke(1.663,0,.249,1)
  stroke(1.569,0,.302,1,-.792)

  // Lion badge between the two shallow upturned chrome brows.
  strip(shiny,chrome,.193,1.716,.095,.226,.056)
  if(!mid){
    const mark=(x,y)=>nose(-x,1.716+y,.061)
    const shape=(ax,ay,bx,by,cx,cy,dx,dy)=>matte.quad(rubber,mark(ax,ay),mark(bx,by),mark(cx,cy),mark(dx,dy))
    shape(-.078,.03,.067,.033,.074,.061,-.065,.057)
    shape(-.109,.043,-.064,.027,-.049,.072,-.085,.079)
    shape(-.132,.053,-.103,.045,-.076,.071,-.125,.065)
    shape(-.103,.014,-.081,.014,-.057,.042,-.077,.042)
    shape(-.048,.013,-.024,.013,-.037,.043,-.057,.043)
    shape(.01,.014,.038,.014,.063,.043,.039,.043)
    shape(.079,.014,.105,.014,.065,.052,.045,.052)
    shape(.061,.053,.111,.056,.13,.073,.102,.069)
    shape(-.119,.009,.116,.009,.116,.015,-.119,.015)
  }

  for(const side of sides){
    const wing=(target,c,a,b,y,h,p,q,d)=>{
      if(mid){
        // Keep a vertex on the rounded outer cheek at medium distance.
        const n=Math.max(b,q)>1.12 && b-a>.24 ? 3 : 1
        if(side>0)face(target,c,a,b,y,h,p,q,d,1,n)
        else face(target,c,-b,-a,y,h,-q,-p,d,1,n)
      }else panel(side,target,c,a,b,y,h,p,q,d)
    }
    // A diagonal shoulder around the radiator and a second intake in
    // the outer cab cheek. The broad V continues around the badge.
    wing(shiny,chrome,.177,1.021,1.782,.029,.2,1.038,.057)
    wing(matte,rubber,.718,.804,1.024,.419,.852,.918,.042)
    wing(matte,black,1.026,1.152,1.132,.704,1.107,1.163,.028)
    if(!mid){
      wing(shiny,gunmetal,.749,.775,1.055,.389,.874,.902,.052)
      wing(paint,0xc0c6ce,.813,.849,1.046,.39,.922,.972,.031)
      wing(paint,0xe5e8ec,1.048,1.128,1.155,.648,1.122,1.153,.047)
      wing(shiny,graphite,1.137,1.155,1.137,.687,1.151,1.168,.059)
      wing(matte,rubber,.985,1.133,1.087,.038,1.028,1.15,.036)
      if(detail){
        for(let i=0;i<5;i++){
          const x=1.032+i*.016
          wing(matte,graphite,x,x+.045,1.22+i*.099,.018,x+.002,x+.048,.035)
        }
      }
    }

    // The light opening flares outward as it rises. The two angled
    // projector pods and the continuous running light sit inside the bezel.
    wing(matte,black,.676,1.18,.419,.518,.789,1.189,.048)
    wing(shiny,0x35424f,.726,1.17,.588,.321,.822,1.183,.067)
    wing(matte,black,.701,1.161,.45,.116,.72,1.16,.062)
    wing(shiny,gunmetal,.722,1.131,.452,.093,.751,1.117,.076)
    wing(matte,graphite,.524,.614,.405,.513,.693,.742,.04)
    if(!mid){
      wing(shiny,black,.769,1.142,.651,.194,.823,1.161,.078)
      wing(shiny,alloy,.741,1.143,.587,.022,.752,1.151,.081)
      wing(shiny,graphite,.609,.652,.412,.493,.736,.778,.053)
      wing(shiny,chrome,.813,1.143,.864,.033,.818,1.155,.081)
      wing(lights,0xf5fcff,.816,1.157,.857,.031,.825,1.161,.092)
      wing(lights,0xf5fcff,.773,.802,.715,.156,.819,.852,.094)
      wing(lights,0xf5fcff,1.133,1.165,.637,.225,1.146,1.172,.092)
      wing(lights,0xffac37,.992,1.111,.604,.019,1.002,1.116,.091)
      wing(lights,0xffefd7,.797,.951,.478,.026,.81,.949,.084)
      for(const x of [.847,.995]){
        wing(shiny,0x9badbf,x-.015,x+.116,.68,.137,x+.003,x+.124,.085)
        wing(lights,0xfff4dd,x,x+.099,.704,.082,x+.015,x+.106,.097)
        if(detail){
          wing(lights,white,x+.016,x+.094,.733,.033,x+.026,x+.093,.103)
          wing(shiny,chrome,x-.009,x+.106,.665,.013,x-.003,x+.111,.088)
        }
      }
      headlightGlow(lights,.959*side,.747,-8.244,1.05)
    }
  }
  strip(matte,graphite,.438,.502,.207,.457,.042)
  if(mid){
    strip(shiny,gunmetal,.598,.783,.022,.607,.044)
    strip(shiny,gunmetal,.558,.462,.02,.566,.044)
    face(matte,pearl,-.258,.258,.543,.115,-.258,.258,.067,1,1)
    face(matte,graphite,-.181,.213,.579,.043,-.181,.213,.07,1,1)
  }else{
    plate(parts,.605,-8.208)
  }
}
