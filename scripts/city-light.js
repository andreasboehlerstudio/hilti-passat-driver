import * as T from 'three'

// Screen-space atmosphere and reflections are baked into the thumbnails only.
const vertexShader=`
  varying vec2 coord;
  void main(){coord=uv; gl_Position=vec4(position.xy,1.,1.);}
`
const noise=`
  float hash(vec2 p){
    vec3 n=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    n+=dot(n,n.yzx+19.19);
    return fract((n.x+n.y)*n.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),
               mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),u.x),u.y);
  }
`
function quad(fragmentShader,values){
  const mat=new T.ShaderMaterial({
    vertexShader,fragmentShader,depthTest:false,depthWrite:false,
    uniforms:Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]))
  })
  const m=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  m.frustumCulled=false
  m.renderOrder=-99
  return m
}
export function atmosphere(area,sun,id){
  return quad(`
    varying vec2 coord;
    uniform vec3 zenith,horizon;
    uniform vec2 sun;
    uniform float seed,dusk;
    ${noise}
    void main(){
      vec2 p=coord*vec2(6.,13.)+seed;
      float v=.58*noise(p)+.265*noise(p*2.7)+.115*noise(p*6.)+.04*noise(p*13.);
      float altitude=smoothstep(.37,1.14,coord.y);
      vec3 sky=mix(horizon,zenith,pow(altitude,.61));
      sky=mix(sky,mix(horizon,vec3(1.,.945,.84),.55),smoothstep(.51,.81,v)*.58*altitude);
      float r=length((coord-sun)*vec2(1.7778,1.));
      vec3 glow=mix(vec3(1.,.63,.304),vec3(1.,.238,.08),dusk);
      sky+=glow*(.68*exp(-r*13.)+.19*exp(-r*3.)+3.4*exp(-r*56.));
      sky+=vec3(2.8,2.1,1.65)*(1.-smoothstep(.031,.035,r));
      gl_FragColor=vec4(sky,1.);
    }`,{horizon:area.horizon,zenith:area.zenith,sun,seed:id*3.149,dusk:area.dusk})
}
export function finish(image,area,sun,shore,waterLine){
  return quad(`
    varying vec2 coord;
    uniform vec2 sun;
    uniform float shore,waterLine;
    uniform sampler2D frame;
    uniform vec3 water;
    ${noise}
    void main(){
      vec2 uv=coord;
      vec3 c=texture2D(frame,uv).rgb;
      float r=length((uv-sun)*vec2(1.7778,1.));
      float sunlight=smoothstep(.8,2.,texture2D(frame,sun).r);
      if(shore>0. && uv.y<shore && uv.y>waterLine && c.b>.053 && c.b<.061 && c.r<.005 && c.g<.012){
        float depth=shore-uv.y;
        vec2 p=uv*vec2(75.,302.);
        float wave=noise(p)+.4*noise(p*2.1)-.7;
        vec2 st=vec2(uv.x+.012*wave,shore+depth+(.035+depth*.39)*wave);
        c=mix(texture2D(frame,st).rgb,water,.45);
        c+=sunlight*vec3(1.,.63,.29)*exp(-abs(sun.x-uv.x+wave*.115)*28.)*max(wave+.17,.0)*3.;
      }
      vec2 v=uv-.5;
      c+=sunlight*vec3(1.,.47,.178)*(.096*exp(-r*3.9)+.035*exp(-r*1.7));
      c*=1.08-.6*dot(v,v);
      c=(c*(2.25*c+.16))/(c*(2.16*c+.79)+.218);
      c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.12);
      c+=vec3(.013,.018,.036)*(1.-c)*.64;
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,{frame:image,sun,shore,waterLine,water:area.sea.clone().convertSRGBToLinear()})
}
