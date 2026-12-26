import * as T from 'three'

// A distant mountain range with ridged relief. Build once, in cylindrical
// strips, ordered from the back ridge towards the nearer forested slopes.
export function highlands(scene,profile){
  const cols=profile.compact?262:448,rows=profile.compact?22:39
  let seed=81274
  const hash=new Float32Array(65536)
  for(let i=0;i<hash.length;i++)hash[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  function noise(x,z){
    const a=Math.floor(x),b=Math.floor(z),f=x-a,g=z-b
    const n=(a+251*b)&65535
    return (hash[n]*(1-f)+hash[(n+1)&65535]*f)*(1-g)+(hash[(n+251)&65535]*(1-f)+hash[(n+252)&65535]*f)*g
  }
  const pos=[],uv=[],indices=[]
  for(let j=0;j<=rows;j++){
    const t=j/rows,r=1120-600*t
    for(let i=0;i<=cols;i++){
      const u=i/cols,a=(u-.5)*3.3
      const x=u*18+17.119,y=t*2.7
      let f=1,amp=.42,rock=0
      for(let o=0;o<6;o++){
        rock+=(1-Math.abs(2*noise(x*f,y*f)-1))*amp
        f*=2.13
        amp*=.49
      }
      const main=Math.max(0,1-Math.abs(y-.96-.26*Math.cos(x*3))*.94)
      const ridge=.35+.26*Math.cos(x*2.2)+.39*main
      const h=(.13+(.27+.67*rock)*ridge+rock*.27)*(1-.9*t*t)-.088*t
      pos.push(r*Math.sin(a),r*h*.23,-r*Math.cos(a))
      uv.push(h,t)
      if(i<cols&&j<rows){
        const p=j*(cols+1)+i
        indices.push(p,p+1,p+cols+1,p+1,p+cols+2,p+cols+1)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const uniforms={haze:{value:new T.Color()},sunTint:{value:new T.Color()},ridge:{value:.2},
    cover:{value:0},alpine:{value:0},bearing:{value:0},dry:{value:0},tex:{value:new T.DataTexture(
      Uint8Array.from(hash,v=>v*255),256,256,T.RedFormat)}}
  const tex=uniforms.tex.value
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  const mat=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,depthTest:false,depthWrite:false,
    vertexShader:`
      uniform float ridge;
      varying vec3 slope,point;
      varying vec2 height;
      void main(){
        height=uv;
        slope=normal;
        point=position;
        vec3 pos=position;
        pos.y*=ridge/.23;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        gl_Position.z=.99997*gl_Position.w;
      }`,
    fragmentShader:`
      uniform vec3 haze,sunTint;
      uniform float cover,alpine,bearing,dry;
      uniform sampler2D tex;
      varying vec2 height;
      varying vec3 slope,point;
      void main(){
        vec3 n=normalize(slope);
        if(n.y<0.) n=-n;
        vec2 p=point.xy+.17*point.z;
        float grain=texture2D(tex,p*.002).r;
        float coarse=texture2D(tex,p*.00049).r;
        float crags=coarse*.64+grain*.36;
        float light=clamp(dot(n,normalize(vec3(bearing*3.,.61,.14)))+.16*(grain-.5),0.,1.);
        vec3 rock=mix(vec3(.028,.057,.091),vec3(.39,.36,.33)*sunTint,light);
        float frost=smoothstep(.70,.80,height.x+.37*n.y+.37*crags-.24+.17*cover);
        vec3 white=mix(vec3(.29,.386,.55),sunTint*1.13,light);
        vec3 high=mix(rock,white,frost);
        vec3 woods=mix(vec3(.029,.069,.053),vec3(.29,.128,.057),dry);
        vec3 foot=woods*(.24+.88*light+.58*crags);
        vec3 col=mix(foot,high,alpine*smoothstep(.02,.34,height.x));
        col*=.66+.56*crags;
        float mist=clamp(.17+.46*(1.-height.y)+.11*cover,.06,.82);
        gl_FragColor=vec4(mix(col,haze,mist),1.);
      }`
  })
  const mesh=new T.Mesh(geometry,mat)
  mesh.frustumCulled=false
  mesh.renderOrder=-90
  scene.add(mesh)
  return frame=>{
    const style=scene.userData.region
    mesh.visible=style.alpine>.001||style.dry>.01
    if(!mesh.visible)return
    uniforms.ridge.value=style.ridge*Math.max(style.alpine,style.dry)
    uniforms.haze.value.copy(scene.fog.color)
    uniforms.sunTint.value.copy(style.light)
    uniforms.alpine.value=style.alpine
    uniforms.dry.value=style.dry
    uniforms.bearing.value=frame.sunX
    uniforms.cover.value=scene.userData.weather.snow
    // Moving the sun at a regional boundary must not turn the mountains.
    mesh.rotation.set(frame.elevation,frame.heading,0,'YXZ')
  }
}
