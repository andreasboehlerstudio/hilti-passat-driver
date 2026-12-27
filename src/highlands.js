import * as T from 'three'

// A distant mountain range with ridged relief. Build once, in cylindrical
// strips, ordered from the back ridge towards the nearer forested slopes.
export function highlands(scene,profile,grove){
  let seed=81274
  const hash=new Float32Array(65536)
  for(let i=0;i<hash.length;i++)hash[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  function noise(x,z){
    const a=Math.floor(x),b=Math.floor(z),f=x-a,g=z-b
    const n=(a+251*b)&65535
    return (hash[n]*(1-f)+hash[(n+1)&65535]*f)*(1-g)+(hash[(n+251)&65535]*(1-f)+hash[(n+252)&65535]*f)*g
  }
  function range(compact){
    const cols=compact?262:448,rows=compact?22:39
    const pos=[],uv=[],indices=[],layers=[]
    // Spend the same vertex budget over the wider range seen by the
    // side camera. Preserve full angular resolution straight ahead.
    const bearing=u=>{
      const a=(u-.5)*3.3
      const outer=Math.max(0,Math.abs(a)-.92)
      return a+Math.sign(a)*outer*outer*1.85
    }
    for(let j=0;j<=rows;j++){
      const t=j/rows,r=1120-600*t
      for(let i=0;i<=cols;i++){
        const u=i/cols,a=bearing(u)
        const x=u*18+17.119,y=t*2.7
        let f=1,amp=.42,rock=0
        for(let o=0;o<6;o++){
          rock+=(1-Math.abs(2*noise(x*f,y*f)-1))*amp
          f*=2.13
          amp*=.49
        }
        const main=Math.max(0,1-Math.abs(y-.96-.26*Math.cos(x*3))*.94)
        const ridge=.35+.26*Math.cos(x*2.2)+.39*main
        const h=(.12+(.21+.69*rock)*ridge+rock*.28)*(1-.9*t*t)-.134*t
        pos.push(r*Math.sin(a),r*h*.23,-r*Math.cos(a))
        uv.push(h,t)
        layers.push(0)
        if(i<cols&&j<rows){
          const p=j*(cols+1)+i
          indices.push(p,p+1,p+cols+1,p+1,p+cols+2,p+cols+1)
        }
      }
    }
    // Two overlapping shoulders in front of the peaks. Small, irregular
    // gaps along the tree line break up the horizon without alpha cutouts.
    for(let layer=1;layer<=2;layer++){
      const start=pos.length/3, r=510-layer*48, count=cols*2
      for(let i=0;i<=count;i++){
        const u=i/count,a=bearing(u),k=15*layer+u*7
        const roll=.45+.16*Math.cos(k*5)+.39*noise(k*2,layer)
        const h=(.013+roll*roll*.34)*(.39+.61*(layer===1?1:.24))+
          .048*(noise(k*13,1)-.5)+.019*(noise(k*111,4)-.5)
        const x=r*Math.sin(a),z=-r*Math.cos(a)
        pos.push(x,r*h*.23,z,x,-.22*r,z)
        uv.push(h,h,-1,h)
        layers.push(layer,layer)
        if(i<count){
          const p=start+2*i
          indices.push(p,p+1,p+2,p+2,p+1,p+3)
        }
      }
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('layer',new T.Float32BufferAttribute(layers,1))
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return geometry
  }
  let compact=profile.compact
  const uniforms={grove:{value:grove},haze:{value:new T.Color()},sunTint:{value:new T.Color()},ridge:{value:.2},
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
      attribute float layer;
      varying float front;
      varying vec3 slope,point;
      varying vec2 height;
      void main(){
        front=layer;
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
      varying float front;
      uniform float cover,alpine,bearing,dry;
      uniform sampler2D tex,grove;
      varying vec2 height;
      varying vec3 slope,point;
      void main(){
        vec3 n=normalize(slope);
        if(n.y<0.) n=-n;
        // Sample along and across the slope. Snow settles on the upper
        // shelves, with exposed stone on near-vertical faces and in gullies.
        vec2 p=point.xy+point.z*vec2(.31,-.23);
        float broad=texture2D(tex,p*.00019).r;
        vec2 q=vec2(p.x-.34*p.y,p.y)+vec2(.4,.13)*23.*broad;
        float strata=texture2D(tex,q*vec2(.0009,.00025)).r;
        float cut=texture2D(tex,(q+12.*strata)*vec2(.0021,.00072)).r;
        float grain=texture2D(tex,p*.0042).r;
        float crags=broad*.26+strata*.36+cut*.24+grain*.14;
        float side=dot(n,normalize(vec3(bearing*3.,.46,.12)))+.56*(crags-.5);
        float light=smoothstep(.03,.93,side);
        vec3 rock=mix(vec3(.021,.040,.072),vec3(.39,.34,.31)*sunTint,light);
        float cap=height.x+.32*n.y+.54*(crags-.5)+.11*cover;
        float frost=smoothstep(.71,.81,cap)*smoothstep(.04,.44,n.y+.49*(cut-.42));
        vec3 white=mix(vec3(.31,.41,.58),sunTint*1.14,light);
        vec3 high=mix(rock,white,frost);
        vec3 woods=mix(vec3(.018,.064,.046),vec3(.22,.098,.039),dry);
        float pattern=texture2D(tex,p*vec2(.0034,.001)).r;
        vec3 foot=woods*(.45+.73*light+.48*pattern);
        vec3 col=mix(foot,high,alpine*smoothstep(.09,.35,height.x));
        float mist=clamp(.17+.38*(1.-height.y)+.11*cover+.18*(1.-smoothstep(.06,.36,height.x)),.06,.82);
        if(front>.5){
          // Overlap two scales of canopy detail across the sloping bank.
          float altitude=height.y-height.x;
          vec2 hillUV=vec2(atan(point.x,-point.z)*5.85,.39-1.6*altitude+.066*strata);
          vec3 foliage=texture2D(grove,hillUV).rgb;
          foliage.b=min(foliage.g*.87,foliage.b);
          vec3 pine=texture2D(grove,vec2(hillUV.x*2.7,.26+.2*grain)).rgb;
          float treetops=clamp(2.2*foliage.g+2.9*pine.g+.38*broad,.08,1.14);
          float drift=smoothstep(.33,1.12,treetops+.13*grain+.31*height.x);
          vec3 spruce=woods*(.36+1.12*treetops+.41*cut)+.25*foliage;
          col=mix(spruce,vec3(.18,.28,.39)*(.64+.58*treetops),cover*(.18+.74*drift));
          mist=.53-.139*front+.046*broad+.068*cover+.124*smoothstep(.04,.31,altitude);
        }
        col*=.55+.79*crags;
        gl_FragColor=vec4(mix(col,haze,mist),1.);
      }`
  })
  const mesh=new T.Mesh(range(compact),mat)
  mesh.frustumCulled=false
  mesh.renderOrder=-90
  scene.add(mesh)
  return frame=>{
    const style=scene.userData.region
    mesh.visible=style.alpine>.001||style.dry>.01
    if(!mesh.visible)return
    if(compact!==profile.compact){
      compact=profile.compact
      mesh.geometry.dispose()
      mesh.geometry=range(compact)
    }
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
