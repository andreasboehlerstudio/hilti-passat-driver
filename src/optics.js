import * as T from 'three'

// Screen-space lens pass. Only the periphery streaks with speed. The car
// and distant traffic stay sharp, including on narrow phone displays.
export function makeLens(renderer,profile){
  const stage=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const target=new T.WebGLRenderTarget(1,1,{samples:profile.samples})
  const dimensions=new T.Vector2()
  const uniforms={
    frame:{value:target.texture},
    sun:{value:new T.Vector2()},
    aspect:{value:1},
    velocity:{value:0},
    taps:{value:8},
  }
  const lens=new T.ShaderMaterial({
    uniforms,
    depthTest:false,
    depthWrite:false,
    vertexShader:`
      varying vec2 st;
      varying float visibility;
      uniform sampler2D frame;
      uniform vec2 sun;
      uniform float aspect;
      void main(){
        // Estimate the exposed part of the solar disc once per screen corner.
        float exposed=0.;
        for(int i=0;i<12;i++){
          float a=float(i)*2.39996;
          vec2 offset=vec2(cos(a)/aspect,sin(a))*.004*sqrt(float(i));
          vec3 sampleCol=texture2D(frame,sun+offset).rgb;
          exposed+=smoothstep(.59,.94,dot(sampleCol,vec3(.46,.45,.09)));
        }
        vec2 clip=abs(sun-.5);
        visibility=exposed/12.*(1.-smoothstep(.48,.53,max(clip.x,clip.y)));
        st=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D frame;
      uniform vec2 sun;
      varying float visibility;
      uniform float aspect,velocity;
      uniform int taps;
      void main(){
        vec2 centre=vec2(.5,.63);
        vec2 dir=st-centre;
        float edge=smoothstep(.19,.62,abs(dir.x)*min(1.5,aspect*.8)+abs(dir.y)*.18);
        float nearRoad=1.0-smoothstep(.01,.18,st.y);
        vec2 motion=dir*(edge+.24*nearRoad)*velocity;
        vec3 col=texture2D(frame,st).rgb;
        if(length(motion)>.0005){
          float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
          for(int i=0;i<12;i++){
            if(i>=taps)break;
            float pos=(float(i)+.5+jitter)/float(taps)-.5;
            col+=texture2D(frame,st+motion*pos).rgb;
          }
          col/=float(taps+1);
        }
        float luma=dot(col,vec3(.2126,.7152,.0722));
        col=mix(vec3(luma),col,1.095);
        col=max(vec3(.0),col*1.07-vec3(.010,.008,.004));
        vec2 delta=(st-sun)*vec2(aspect,1.);
        float d=length(delta);
        float glare=.18*exp(-5.4*d)+.71*exp(-28.*d);
        float angle=atan(delta.y,delta.x);
        float ray=pow(abs(cos(angle*5.+.4)),29.)*exp(-16.*d);
        vec2 ghost=(st-.5+(sun-.5)*.57)*vec2(aspect,1.);
        float iris=length(ghost);
        float streak=exp(-abs(delta.y)*175.-abs(delta.x)*8.);
        col+=vec3(1.,.48,.142)*(glare+ray*.36+streak*.073)*visibility;
        col+=vec3(1.,.78,.44)*exp(-58.*d)*visibility;
        col+=vec3(.018,.021,.014)*(1.-smoothstep(.033,.039,iris))*visibility;
        col+=vec3(.073,.029,.012)*exp(-55.*length(ghost+.13*(sun-.5)))*visibility;
        col*=1.-.27*dot(st-.5,st-.5);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  })
  stage.add(new T.Mesh(new T.PlaneGeometry(2,2),lens))
  return (scene,view,alignment,speed)=>{
    renderer.getDrawingBufferSize(dimensions)
    if(target.samples!==profile.samples){
      target.dispose()
      target.samples=profile.samples
    }
    target.setSize(dimensions.x,dimensions.y)
    uniforms.taps.value=profile.compact ? 4 : profile.mode==='ultra' ? 12 : 8
    const fov=Math.tan(view.fov*Math.PI/360)
    const angle=-view.rotation.x-alignment.elevation
    const y=Math.tan(angle+Math.atan(.156))
    const x=Math.tan(alignment.sunX-alignment.heading+view.rotation.y)*(Math.cos(angle)+y*Math.sin(angle))
    uniforms.sun.value.set(.5+.5*x/(fov*view.aspect),.5+.5*y/fov)
    uniforms.aspect.value=view.aspect
    uniforms.velocity.value=profile.motion.matches ? 0 : speed===0 ? .001 : .007+.027*speed/465
    renderer.setRenderTarget(target)
    renderer.render(scene,view)
    renderer.setRenderTarget(null)
    renderer.render(stage,camera)
  }
}
