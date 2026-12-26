import * as T from 'three'

// Weather changes with distance, never with the frame rate. Water on the
// asphalt and snow in the fields last longer than the shower itself.
export function weatherAt(distance,mode='auto',out={}){
  const pos=distance%28100
  const band=(a,b,c,d)=>T.MathUtils.smoothstep(pos,a,b)*(1-T.MathUtils.smoothstep(pos,c,d))
  const rain=band(770,1140,1550,2020)+band(7420,8030,9250,9740)+band(17800,18250,19100,19750)+band(23500,24100,25200,26200)
  const snow=band(2990,3670,4600,5500)+band(11200,11900,13600,14500)+band(20900,21600,21800,22500)
  out.rain=mode==='auto'?rain:Number(mode==='rain')
  out.snow=mode==='auto'?snow:Number(mode==='snow')
  out.cloud=mode==='auto'?Math.max(.92*snow,band(440,1070,1610,2330),band(6940,7910,9330,10170),
    band(17450,18150,19200,20200),band(23100,23980,25300,26600)):out.rain+.92*out.snow
  out.wet=mode==='auto'?Math.max(.52*snow,band(850,1200,1680,2810),band(7500,8100,9550,10810),
    band(17860,18340,19500,20500),band(23600,24200,25600,27600)):out.rain+.52*out.snow
  return out
}

export function createWeather(scene,profile){
  const climate=scene.userData.weather=weatherAt(0)
  const clear=new T.Color(0xab9c89), rainFog=new T.Color(0x8899ac), snowFog=new T.Color(0xd0dfeb)
  // One fixed particle pool. Each droplet is projected at two points along
  // its shutter path, so streaks widen towards the camera in perspective.
  const source=new T.PlaneGeometry(1,1)
  const geometry=new T.InstancedBufferGeometry()
  geometry.index=source.index
  geometry.setAttribute('position',source.attributes.position)
  const n=4400, seeds=new Float32Array(4*n)
  let seed=812
  for(let i=0;i<seeds.length;i++)seeds[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  geometry.setAttribute('drop',new T.InstancedBufferAttribute(seeds,4))
  const uniforms={
    resolution:{value:720},distance:{value:0},elapsed:{value:0},wind:{value:0},exposure:{value:0},
    snow:{value:0},amount:{value:0},aspect:{value:1},centre:{value:0}
  }
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec4 drop;
      uniform float resolution,distance,elapsed,wind,exposure,snow,amount,aspect,centre;
      varying vec2 local;
      varying float opacity;
      void main(){
        float z=mod(drop.z*47.+distance,47.)-38.;
        float t=elapsed*(.84+.28*drop.w);
        float x=centre+(drop.x-.5)*35.+snow*.54*sin(t*1.7+drop.z*94.);
        float y=mod(12.*drop.y-t*mix(14.,1.95,snow),12.);
        vec3 p=vec3(x,y,z);
        float depth=cameraPosition.z-z;
        float falloff=smoothstep(.75,3.,depth)*(1.-smoothstep(24.,41.,depth));
        opacity=falloff*amount*mix(.51,.91,snow)*(.51+.49*drop.w);
        vec4 a=projectionMatrix*viewMatrix*vec4(p,1.);
        vec3 tail=vec3(-1.85,mix(14.,1.95,snow),-wind)*exposure*(.58+.64*drop.w);
        vec4 b=projectionMatrix*viewMatrix*vec4(p+tail,1.);
        vec2 delta=(b.xy/max(.1,b.w)-a.xy/max(.1,a.w))*vec2(aspect,1.);
        vec2 axis=normalize(delta+vec2(.000001,0.));
        float size=clamp(8./max(1.,depth),.69,2.7)*(.60+.7*drop.w);
        float r=max(2.85/resolution,mix(.0039,.0085,snow)*size);
        opacity*=clamp(size*.96,.45,1.);
        vec2 offset=axis*position.y*(length(delta)+1.4*r)+vec2(axis.y,-axis.x)*position.x*r;
        a.xy+=offset*vec2(1./aspect,1.)*a.w;
        gl_Position=a;
        local=position.xy*2.;
      }
    `,
    fragmentShader:`
      varying vec2 local;
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.84,.92,1.,opacity*(1.-smoothstep(.05,1.,dot(local,local))));
      }
    `
  })
  const precipitation=new T.Mesh(geometry,material)
  precipitation.frustumCulled=false
  precipitation.renderOrder=8
  scene.add(precipitation)

  // Soft wheel spray hugs the tarmac behind the player's rear tires.
  const sprayGeo=new T.BufferGeometry()
  sprayGeo.setAttribute('position',new T.Float32BufferAttribute(seeds.slice(0,3*144),3))
  const sprayUniforms={elapsed:uniforms.elapsed,wet:{value:0},pixels:{value:0}}
  const spray=new T.Points(sprayGeo,new T.ShaderMaterial({
    uniforms:sprayUniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float elapsed,wet,pixels;
      varying float haze;
      void main(){
        float t=fract(position.z+elapsed*1.9);
        float side=position.x<.5?-1.:1.;
        vec3 p=vec3(side*(.82+t*(.33+fract(position.x*2.)*1.2)),.07+t*position.y*.59,1.96+3.45*t);
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(pixels*(.21+.83*t)/max(.3,-v.z),1.,144.);
        haze=wet*.16*(1.-smoothstep(.18,1.,t))*smoothstep(0.,.16,t);
      }
    `,fragmentShader:`
      varying float haze;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(.59,.67,.75,haze*(1.-smoothstep(0.,1.,dot(p,p))));
      }
    `
  }))
  spray.frustumCulled=false
  spray.renderOrder=4
  scene.add(spray)
  return (run,camera,mode,shot,pixels,odometer=run.distance)=>{
    // Use the physical route station, including the selected departure.
    // The automatic cycle can leave wet roads in cities without dusting
    // a Mediterranean shoreline with snow. Explicit weather always wins.
    const landscape=scene.userData.region
    weatherAt(odometer,mode,climate)
    if(landscape&&mode==='auto'){
      const winter=landscape.wintry
      climate.rain*=1-winter
      climate.snow=Math.max(winter,climate.snow*(.55*landscape.alpine+.34*winter))
      climate.cloud=Math.max(climate.rain*.92,climate.snow*.37,climate.cloud*(.085+.49*landscape.alpine))
      climate.wet=Math.max(climate.wet*(.42+.58*climate.rain),landscape.dusk*.49,climate.snow*.37)
    }
    const {rain,snow,cloud,wet}=climate
    scene.fog.color.copy(landscape?.haze||clear).lerp(rainFog,cloud).lerp(snowFog,snow*.62)
    scene.fog.density=.00254+cloud*.00169+snow*.00030
    const reduced=profile.motion.matches,compact=profile.compact
    const amount=Math.max(rain,snow)
    const speed=shot?28:run.speed/3.6
    spray.visible=wet>.01&&!reduced
    spray.position.x=run.x
    sprayUniforms.pixels.value=pixels
    sprayUniforms.wet.value=wet*Math.min(1,speed/67)*.65
    uniforms.resolution.value=pixels
    uniforms.elapsed.value=run.tick/60
    precipitation.visible=amount>.015
    if(precipitation.visible){
      geometry.instanceCount=Math.floor((compact?1550:profile.mode==='ultra'?4400:3120)*(1-.32*snow))
      uniforms.centre.value=run.x
      uniforms.aspect.value=camera.aspect
      uniforms.distance.value=run.distance%47
      uniforms.wind.value=speed
      uniforms.exposure.value=(.012-.0105*snow)*(reduced?.24:1)
      uniforms.snow.value=Number(snow>rain)
      uniforms.amount.value=amount*(reduced?.28:1)
    }
    return climate
  }
}
