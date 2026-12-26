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
      void main(){
        st=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D frame;
      uniform vec2 sun;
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
        float glare=exp(-6.5*d)*.23 + exp(-28.*d)*.5;
        float light=dot(texture2D(frame,clamp(sun,.01,.99)).rgb,vec3(.6,.35,.05));
        float angle=atan(delta.y,delta.x);
        float ray=pow(max(0.,cos(angle*8.)),16.)*exp(-19.*d);
        col+=vec3(1.,.50,.17)*(glare+ray*.19)*(.12+.88*light);
        col+=vec3(.56,.28,.085)*exp(-65.*d)*smoothstep(.45,.87,light);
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
    uniforms.velocity.value=profile.motion.matches ? 0 : .007+.027*speed/465
    renderer.setRenderTarget(target)
    renderer.render(scene,view)
    renderer.setRenderTarget(null)
    renderer.render(stage,camera)
  }
}
