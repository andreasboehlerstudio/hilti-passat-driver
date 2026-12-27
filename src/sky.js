import * as T from 'three'

// Tileable, multi-scale cloud cover. Precompute the expensive octaves once;
// mipmaps filter fine wisps on small screens and below the visible horizon.
let weatherMap
function cloudField() {
  if (weatherMap) return weatherMap
  const size=256
  const data=new Uint8Array(size*size)
  const grid=new Float32Array(size*size)
  let seed=812924
  for(let i=0;i<grid.length;i++)grid[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  function noise(x,y,n){
    const mask=n-1
    const ix=x|0,iy=y|0,a=(ix+1)&mask,b=((iy+1)&mask)*size
    const col=ix&mask,row=(iy&mask)*size
    let u=x-ix,v=y-iy
    u*=u*(3-2*u)
    v*=v*(3-2*v)
    return (grid[row+col]*(1-u)+grid[row+a]*u)*(1-v)+(grid[b+col]*(1-u)+grid[b+a]*u)*v
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let f=0,weight=.43
    for(let n=4;n<=256;n*=2){
      f+=weight*(noise(x*n/size+n*.23,y*n/size+n*.42,n)-.5)
      weight*=.62
    }
    data[x+size*y]=Math.max(0,Math.min(255,Math.round(128+300*f)))
  }
  const map=new T.DataTexture(data,size,size,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  weatherMap=map
  return map
}

export function terrainSky(scene, image) {
  const mat = new T.ShaderMaterial({
    uniforms:{
      horizon:{value:new T.Color()},zenith:{value:new T.Color()},dusk:{value:0},skyBase:{value:0},
      landHeight:{value:0},sunY:{value:.15},lightTone:{value:new T.Color()},
      cloud:{value:0},snow:{value:0},sunX:{value:-.29},panorama:{value:image}, heading:{value:0},
      field:{value:cloudField()},pitch:{value:0}, fov:{value:new T.Vector2()}},
    vertexShader:`
      varying vec2 st;
      void main(){
        st = position.xy;
        gl_Position = vec4(st,.99999,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D panorama,field;
      uniform float heading, pitch, sunX, cloud, snow, sunY, skyBase, landHeight, dusk;
      uniform vec3 zenith, horizon, lightTone;
      uniform vec2 fov;

      float discMask=0.;
      // Sample in viewing angles so lane changes never pull the sky with them.
      vec3 atmosphere(vec2 dir) {
        float level=max(0.,dir.y);
        float sky=smoothstep(.0,.54,sqrt(level+.00001));
        float distanceToSun=length(dir-vec2(sunX,sunY));
        float sunHaze=exp(-6.*distanceToSun);
        float sunBand=exp(-9.*abs(level-sunY));
        float evening=1.-smoothstep(.06,.29,sunY);
        vec3 air=mix(horizon,zenith,sky);
        air+=vec3(.19,.035,.012)*sunBand*evening;
        // The tracking camera can see past either edge of the panorama.
        // Fold its horizontal coordinate instead of stretching one column.
        float azimuth=1.-abs(1.-mod(.5+dir.x*.488,2.));
        vec2 uv=vec2(azimuth,.082+dir.y*1.56);
        // Keep the foothills and the region's photographed sky.
        vec3 photo=texture2D(panorama,uv).rgb;
        air=mix(air,photo,skyBase*.66);
        // A cooler upper sky and a warm, low horizon leave separation
        // between the ridgeline and the direct light behind it.
        float high=smoothstep(.075,.39,level);
        air=mix(air,air*vec3(.27,.44,.60)+.14*zenith,high*(.52+.48*evening));
        float hill=1.-smoothstep(.038,.133,dir.y*.104/landHeight);
        vec3 ground=texture2D(panorama,vec2(uv.x,.082+dir.y*1.56*clamp(.104/landHeight,.74,8.))).rgb;
        ground=mix(ground,ground*vec3(.29,.32,.61),dusk)+.068*horizon;

        // High wisps and a lower broken cloud bank have different apparent
        // scales. Compress the strata with their distance to the horizon.
        vec2 p=vec2(.53*dir.x,.98*log(1.+6.*level));
        float upper=texture2D(field,p*vec2(.93,1.8)+vec2(.26,.64)).r;
        vec2 q=vec2(p.x*1.12,p.y*.86)+vec2(.14,.37)+.038*upper;
        float broad=texture2D(field,q).r;
        float detail=texture2D(field,q*3.47+vec2(.21,.45)).r;
        float nearside=texture2D(field,q+vec2(.012*(dir.x-sunX),-.022)).r;
        float layer=broad+.28*(detail-.5)+.1*(upper-.5);
        float shape=smoothstep(.498,.695,layer+.14*cloud);
        float wisps=smoothstep(.47,.85,upper)*smoothstep(.04,.31,level);
        float cover=smoothstep(.008,.066,level)*(.86*shape+.42*wisps*(1.-shape));
        float edge=clamp(.57+2.2*(broad-nearside)+.46*(detail-.5)-.38*shape,.0,1.);
        vec3 ambient=mix(air*vec3(.41,.52,.65)+vec3(.035,.05,.074),vec3(.062,.052,.123),dusk);
        vec3 bright=mix(vec3(1.03,1.,.945),vec3(1.2,.56,.27),evening);
        bright=mix(bright,vec3(.82,.225,.124),dusk);
        vec3 cloudLight=mix(ambient,bright,edge*edge*(.52+.48*sunBand));
        cloudLight+=sunHaze*.46*lightTone*(1.-shape*.6);
        vec3 col=mix(air,cloudLight,cover);
        col+=lightTone*(.26*sunHaze+.89*exp(-26.*distanceToSun))*(1.-.56*cover);
        float disc=1.-smoothstep(.010,.012,distanceToSun);
        discMask=(1.-smoothstep(.011,.015,distanceToSun))*(1.-.75*cover)*(1.-hill);
        col+=vec3(1.,.92,.68)*disc*(1.-.64*cover);
        col=mix(col,ground,hill*(1.-.43*sunHaze));
        if(cloud>.001){
          float luma=dot(ground,vec3(.25,.65,.1));
          vec3 bank=mix(vec3(.39,.46,.54),vec3(.088,.126,.19),sky);
          bank*=1.-.42*cover+.24*(detail-.5)+.18*wisps;
          bank+=vec3(.14,.126,.107)*sunHaze;
          vec3 alpine=mix(vec3(.86,.917,.97),vec3(.35,.47,.68),sky);
          alpine*=1.-.21*cover+.09*(detail-.5);
          vec3 hills=mix(vec3(.15,.21,.286)*(.52+1.29*luma),
            mix(vec3(.32,.43,.57),vec3(.89,.94,.98),clamp(luma*1.1,0.,1.)),snow);
          col=mix(col,mix(mix(bank,alpine,snow),hills,hill),min(1.,cloud*1.09));
        }
        return col;
      }
      void main(){
        vec2 ray = st * fov;
        float forward = max(.001,cos(pitch) + ray.y*sin(pitch));
        vec2 dir = vec2(atan(ray.x,forward)+heading,(ray.y*cos(pitch)-sin(pitch))/forward);
        // Nearly all pixels below this are covered by the road and verge.
        vec3 col=dir.y<-.062?horizon*.32:atmosphere(dir);
        gl_FragColor=vec4(col,1.-.44*discMask);
        #include <colorspace_fragment>
      }`, depthTest:false, depthWrite:false,
  })
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  sky.frustumCulled=false
  sky.renderOrder=-100
  scene.add(sky)
  const u=mat.uniforms
  return (frame,camera)=>{
    const tan = Math.tan(camera.fov*Math.PI/360)
    u.fov.value.set(tan*camera.aspect,tan)
    const area=scene.userData.region
    u.horizon.value.copy(area.horizon)
    u.zenith.value.copy(area.zenith)
    u.lightTone.value.copy(area.light)
    u.dusk.value=area.dusk
    u.skyBase.value=T.MathUtils.smoothstep(area.density,.59,.9)
    u.landHeight.value=Math.max(.007,area.ridge*(1-.83*area.alpine))
    u.sunY.value=frame.sunY
    u.sunX.value=frame.sunX
    u.snow.value=scene.userData.weather.snow
    u.cloud.value=scene.userData.weather.cloud
    u.pitch.value=-camera.rotation.x-frame.elevation
    u.heading.value=frame.heading-camera.rotation.y
  }
}
