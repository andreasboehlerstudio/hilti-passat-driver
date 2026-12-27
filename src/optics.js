import * as T from 'three'
import { routeAt } from './route.js'

// Screen-space lens pass. Only the periphery streaks with speed. The car
// and distant traffic stay sharp, including on narrow phone displays.
export function makeLens(renderer,profile){
  const stage=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const target=new T.WebGLRenderTarget(1,1,{samples:profile.samples})
  const dimensions=new T.Vector2()
  const point=new T.Vector3()
  const mvp=new T.Matrix4()
  const bounds=new T.Box3()
  // Keep the focus region attached to the moving estate instead of the HUD.
  const body=new T.Box3(new T.Vector3(-.98,.02,-2.05),new T.Vector3(.98,1.54,2.44))
  const handheld=matchMedia('(any-pointer: coarse)')
  const uniforms={
    frame:{value:target.texture},
    sun:{value:new T.Vector2()},
    aspect:{value:1},
    velocity:{value:0},
    bank:{value:0},
    daylight:{value:1},
    centre:{value:new T.Vector2()},
    focus:{value:new T.Vector4()},
    resolution:{value:dimensions},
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
      uniform float aspect,daylight;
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
        visibility=daylight*exposed/12.*(1.-smoothstep(.48,.53,max(clip.x,clip.y)));
        st=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D frame;
      uniform vec2 sun;
      varying float visibility;
      uniform float aspect,velocity,bank;
      uniform int taps;
      uniform vec2 centre,resolution;
      uniform vec4 focus;
      void main(){
        vec4 pixel=texture2D(frame,st);
        vec3 col=pixel.rgb;
        if(velocity>0.){
          // Approximate optical flow from forward motion. Nearby shoulders
          // and tarmac cross the frame fastest, distant vehicles stay clear.
          vec2 dir=st-centre;
          float side=smoothstep(.15,.55,abs(dir.x));
          float road=smoothstep(.09,.64,-dir.y);
          vec2 box=(abs(st-focus.xy)-focus.zw)*vec2(aspect,1.);
          float freeSpace=smoothstep(.002,.059,max(box.x,box.y));
          float flow=mix(side,.85+.15*side,road)*freeSpace;
          vec2 trail=dir*velocity*flow;
          vec2 pixels=trail*resolution;
          if(dot(pixels,pixels)>1.){
            // Stratify the exposure across subpixels. The pattern is stable
            // over time, including on mobile with only a few texture reads.
            float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
            float weight=1.;
            for(int i=0;i<12;i++){
              if(i>=taps)break;
              float t=(float(i)+jitter)/float(taps)-.5;
              float w=1.-1.9*t*t;
              col+=w*texture2D(frame,st+trail*t).rgb;
              weight+=w;
            }
            col/=weight;
          }
        }
        // Refract the visible skyline in short, broken bands. Only the road
        // shader marks exposed water, so traffic and guardrails stay sharp.
        if(pixel.a<.49){
          float depth=bank-st.y;
          float swell=pixel.a-.25;
          float weight=smoothstep(-.006,.019,depth)*(1.-smoothstep(.108,.29,depth));
          vec2 ripple=vec2(swell*.053/aspect,swell*.18)*(.42+6.*abs(depth));
          vec2 mirror=vec2(st.x,bank+depth*.91)+ripple;
          vec3 reflection=texture2D(frame,mirror).rgb;
          vec3 highlight=texture2D(frame,mirror+vec2(.002/aspect,.005)).rgb;
          vec3 tint=(reflection*.71+highlight*.29)*vec3(.87,.87,.96);
          col=mix(col,tint,weight*.59);
          col+=max(vec3(0.),tint-.31)*weight*.4;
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
  function render(scene,view,alignment,speed,player,sunStrength){
    const weather=scene.userData.weather
    const cover=Math.max(weather?.rain??0,weather?.snow??0)
    uniforms.daylight.value=T.MathUtils.clamp(sunStrength ?? (1-cover),0,1)
    renderer.getDrawingBufferSize(dimensions)
    if(target.samples!==profile.samples){
      target.dispose()
      target.samples=profile.samples
    }
    target.setSize(dimensions.x,dimensions.y)
    const mobile=handheld.matches&&Math.min(innerWidth,innerHeight)<=1024
    const ultra=profile.mode==='ultra'
    uniforms.taps.value=profile.compact ? 4 : mobile ? (ultra?8:5) : (ultra?12:9)
    const fov=Math.tan(view.fov*Math.PI/360)
    const angle=-view.rotation.x-alignment.elevation
    const coast=scene.userData.region
    if(coast.waterLeft||coast.waterRight){
      const z=routeAt(alignment.distance).remaining
      const range=T.MathUtils.clamp(z,100,460)
      const shore=(alignment.y(range)-view.position.y-.72)/(range+view.position.z)
      const skyline=T.MathUtils.lerp(Math.atan(shore),-alignment.elevation,1-T.MathUtils.smoothstep(z,90,200))
      uniforms.bank.value=.5+.5*Math.tan(skyline-view.rotation.x)/fov
    }else uniforms.bank.value=.5+.5*Math.tan(angle)/fov
    const y=Math.tan(angle+Math.atan(alignment.sunY??.156))
    const x=Math.tan(alignment.sunX-alignment.heading+view.rotation.y)*(Math.cos(angle)+y*Math.sin(angle))
    uniforms.sun.value.set(.5+.5*x/(fov*view.aspect),.5+.5*y/fov)
    uniforms.aspect.value=view.aspect
    const strength=profile.compact ? .59 : mobile ? .83 : 1
    const exposure=T.MathUtils.clamp((speed-105)/360,0,1)
    uniforms.velocity.value=profile.motion.matches||speed<=0 ? 0 :
      strength*(.004+.073*Math.pow(exposure,1.24))
    if(uniforms.velocity.value){
      view.updateMatrixWorld()
      point.copy(view.position)
      point.z-=100
      point.project(view)
      uniforms.centre.value.set(.5+.5*point.x,.5+.5*point.y)
      if(player){
        player.updateWorldMatrix(true,false)
        mvp.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse)
        mvp.multiply(player.matrixWorld)
        bounds.copy(body).applyMatrix4(mvp)
        const {min,max}=bounds
        uniforms.focus.value.set(.5+.25*(min.x+max.x),.5+.25*(min.y+max.y),
          .25*(max.x-min.x),.25*(max.y-min.y))
      }else uniforms.focus.value.set(.5,.32,.25/Math.max(.7,view.aspect),.24)
    }
    renderer.setRenderTarget(target)
    renderer.render(scene,view)
    renderer.setRenderTarget(null)
    renderer.render(stage,camera)
  }

  return render
}
