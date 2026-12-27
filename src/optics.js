import * as T from 'three'
import { routeAt } from './route.js'
import { MAX_SPEED } from './sim.js'

// The sky shader uses alpha .56..1 for the solar disc. Water owns the
// range below .49. Player paint writes .52, other opaque geometry 1. A truck or
// road sign can occlude the light even when its RGB has clipped to white.
export function projectSun(out,alignment,view){
  const pitch=-view.rotation.x-alignment.elevation
  const y=Math.tan(pitch+Math.atan(alignment.sunY))
  const x=Math.tan(alignment.sunX-alignment.heading+view.rotation.y)*(Math.cos(pitch)+y*Math.sin(pitch))
  const fov=Math.tan(view.fov*Math.PI/360)
  return out.set(.5+.5*x/(fov*view.aspect),.5+.5*y/fov)
}

// Keep all optics in the game's existing full-screen render. The HUD is
// drawn separately. Cut the secondary reflections for reduced motion.
export function filmSettings(out,area,weather,profile){
  const cloud=weather.cloud
  const twilight=area.dusk
  const evening=1-T.MathUtils.smoothstep(area.height,.06,.29)
  const warmth=(1-cloud)*(.19+.81*evening)
  const exposure=(.91+.14*twilight+.06*weather.snow-.04*weather.rain)
  const flares=profile.motion.matches ? .22 : profile.compact ? .78 : 1
  return out.set(warmth,exposure,flares,twilight)
}

const filmGLSL=`
      // Soft octagonal pupils travel along the optical axis. Keep the
      // physical aspect even on portrait phones and ultra-wide displays.
      float pupil(vec2 p,float radius){
        vec2 q=abs(p)/radius;
        float r=max(max(q.x,q.y),.7071*(q.x+q.y));
        return (1.-smoothstep(.76,1.14,r))*(.36+.64*smoothstep(.35,.91,r));
      }
      vec3 optics(vec2 uv){
        vec2 scale=vec2(aspect,1.);
        vec2 p=(uv-.5)*scale,axis=(sun-.5)*scale;
        vec2 d=p-axis;
        float dist=length(d);
        float warmth=film.x;
        vec3 amber=mix(vec3(1.,.8,.60),vec3(1.,.415,.117),warmth);
        float corona=.105*exp(-5.55*dist)+.58*exp(-25.*dist);
        vec3 result=amber*corona+vec3(1.,.82,.52)*exp(-45.*dist);
        // Long barrel reflections and a thin anamorphic core at the light.
        float vertical=abs(d.y);
        float horizontal=abs(d.x);
        float line=exp(-vertical*min(resolution.y*.59,740.)-horizontal*3.6);
        float haze=exp(-vertical*101.-horizontal*4.8);
        vec3 glass=mix(amber,vec3(.27,.58,1.),smoothstep(.02,.46,horizontal));
        result+=glass*(.43*line+.103*haze)*film.z;
        if(dist<.22){
          float angle=atan(d.y,d.x+.000001);
          float star=pow(abs(cos(angle*6.+.42)),42.);
          result+=amber*.32*star*exp(-dist*16.)*(1.-smoothstep(.16,.22,dist));
        }
        // Sparse internal reflections, displaced from the light. The
        // central region near the vanishing point stays readable.
        float offset=smoothstep(.07,.38,length(axis));
        vec3 ghosts=vec3(.126,.047,.005)*pupil(p-axis*.52,.034);
        ghosts+=vec3(.008,.045,.055)*pupil(p+axis*.41,.021);
        ghosts+=vec3(.011,.034,.027)*pupil(p+axis*.64,.049);
        ghosts+=vec3(.059,.017,.007)*pupil(p+axis*1.14,.093);
        vec2 rim=p+axis*.88;
        float ring=length(rim);
        ghosts+=vec3(.025,.013,.008)*exp(-88.*abs(ring-.156));
        return result+ghosts*(film.z*offset);
      }
      vec3 grade(vec3 rgb){
        // Keep saturated paint, indicators and brake lamps distinct from
        // the cooler fill light. Roll the shoulder off before adding flare.
        float luma=dot(rgb,vec3(.2126,.7152,.0722));
        float low=1.-smoothstep(.025,.36,luma);
        float rich=smoothstep(.03,.24,max(max(rgb.r,rgb.b),rgb.g)-min(min(rgb.r,rgb.b),rgb.g));
        vec3 col=max(vec3(0.),mix(vec3(luma),rgb,1.028+.081*rich));
        col*=mix(vec3(1.055,1.,.94),vec3(.656,.81,.953),low*(1.-.72*rich));
        col*=film.y*(.73+.33*smoothstep(.025,.29,luma)+.18*rich);
        col+=vec3(.001,.002,.0035)*low;
        vec3 hi=max(col-.64,vec3(0.));
        col=min(col,vec3(.64))+hi/(1.+hi*.95);
        return col;
      }
`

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
    radius:{value:.01},
    meter:{value:new T.Vector3()},
    film:{value:new T.Vector4()},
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
      uniform float aspect,daylight,radius;
      void main(){
        // Estimate the exposed part of the solar disc once per screen corner.
        float exposed=0.;
        for(int i=0;i<20;i++){
          float a=float(i)*2.39996;
          vec2 offset=vec2(cos(a)/aspect,sin(a))*radius*sqrt((float(i)+.5)*.05);
          vec4 disc=texture2D(frame,sun+offset);
          exposed+=step(.55,disc.a)*clamp((1.-disc.a)/.44,0.,1.);
        }
        vec2 clip=abs(sun-.5);
        visibility=daylight*smoothstep(.03,.93,exposed/20.)*(1.-smoothstep(.467,.512,max(clip.x,clip.y)));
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
      uniform vec4 focus,film;
      uniform vec3 meter;
      ${filmGLSL}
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
        // Keep the original paint response under the cooler hemisphere.
        // The small gap between water and sky encodes only the Passat's
        // enamel, without an extra render target or screen-space cutout.
        if(abs(pixel.a-.52)<.012){
          col*=vec3(1.105,1.02,1.);
          float luma=dot(col,vec3(.2126,.7152,.0722));
          col=max(vec3(0.),mix(vec3(luma),col,1.095)*1.07-vec3(.010,.008,.004));
        }else col=grade(col);
        if(visibility>.001)col+=optics(st)*visibility;
        vec2 edge=st-.5;
        float vignette=smoothstep(.055,.54,dot(edge,edge));
        col*=1.-(.31-.06*film.w)*vignette;
        // Project the station's lens instead of pinning a flash to the HUD.
        // One pulse over the whole scene, with a much hotter lamp core.
        if(meter.z>.001){
          vec2 offset=(st-meter.xy)*vec2(aspect,1.);
          float d=length(offset);
          // A narrow xenon peak inside a wider red exposure. The lens
          // streak and diffraction rays fade first, with no second flash.
          float peak=meter.z*meter.z;
          float spill=.32+.76*exp(-4.3*d);
          float streak=exp(-135.*abs(offset.y)-5.2*abs(offset.x));
          float rays=exp(-180.*abs(abs(offset.y)-abs(offset.x)*.78)-22.*d);
          float halo=2.1*exp(-d*18.)+1.36*streak+.82*rays;
          float core=1.-smoothstep(.006,.023,d);
          col*=1.-meter.z*vec3(.02,.35,.42);
          col+=meter.z*vec3(1.,.018,.006)*spill;
          col+=peak*(vec3(1.,.115,.044)*halo+vec3(1.,1.,.95)*core);
          col+=peak*vec3(.5,.32,.21)*(streak+.47*rays);
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  })
  stage.add(new T.Mesh(new T.PlaneGeometry(2,2),lens))
  function render(scene,view,alignment,speed,player,sunStrength,emitter=null,pulse=0){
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
    projectSun(uniforms.sun.value,alignment,view)
    uniforms.radius.value=.0058/fov
    filmSettings(uniforms.film.value,coast,weather,profile)
    uniforms.aspect.value=view.aspect
    const strength=profile.compact ? .59 : mobile ? .83 : 1
    const exposure=T.MathUtils.clamp((speed-105)/(MAX_SPEED-105),0,1)
    uniforms.velocity.value=profile.motion.matches||speed<=0 ? 0 :
      strength*(.004+.089*Math.pow(exposure,1.24))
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
    const meter=uniforms.meter.value
    // At 550 km/h we pass the post in 0.12 s. Keep the red afterglow
    // but never project the lamp back into view from behind the camera.
    meter.set(-8,-8,pulse)
    if(emitter){
      point.setFromMatrixPosition(emitter.matrixWorld).applyMatrix4(view.matrixWorldInverse)
      if(point.z<-.12){
        point.applyMatrix4(view.projectionMatrix)
        meter.set(.5+.5*point.x,.5+.5*point.y,pulse)
      }
    }
    renderer.setRenderTarget(null)
    renderer.render(stage,camera)
  }

  return render
}
