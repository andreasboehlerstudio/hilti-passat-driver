import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector2,Vector4} from 'three'
import {alignment} from '../src/road.js'
import {sampleRegion} from '../src/regions.js'
import {weatherAt} from '../src/weather.js'
import {projectSun,filmSettings} from '../src/optics.js'
import {stagesForMenu} from '../src/route.js'

test('flare projects back onto the angular sky disc in driving and tracking cameras',()=>{
  const uv=new Vector2()
  for(const leg of stagesForMenu){
    const distance=leg.start+221
    const light=sampleRegion(distance)
    const frame=alignment(distance)
    for(const [w,h,fov,pitch,yaw] of [[1280,720,43,.151,.02],[390,844,65,.21,0],[1500,844,38,.061,.55]]){
      const camera=new PerspectiveCamera(fov,w/h,.12,1060)
      camera.rotation.set(-pitch,yaw,0,'YXZ')
      frame.sunX=light.bearing*Math.min(1,camera.aspect*1.25)
      frame.sunY=light.height
      assert.equal(projectSun(uv,frame,camera),uv)
      const tan=Math.tan(fov*Math.PI/360)
      const x=(uv.x*2-1)*tan*camera.aspect,y=(uv.y*2-1)*tan
      const a=pitch-frame.elevation
      const forward=Math.cos(a)+y*Math.sin(a)
      const azimuth=Math.atan2(x,forward)+frame.heading-yaw
      const elevation=(y*Math.cos(a)-Math.sin(a))/forward
      assert.ok(Math.abs(azimuth-frame.sunX)<1e-6,leg.city)
      assert.ok(Math.abs(elevation-frame.sunY)<1e-6,leg.city)
    }
  }
})

test('the grade follows weather and region, respects reduced motion and retains no shot history',()=>{
  const profile={compact:false,motion:{matches:false}}
  const settings=new Vector4(),area=sampleRegion(270)
  const clear=weatherAt(270,'clear')
  const sunny=filmSettings(settings,area,clear,profile).clone()
  assert.ok(sunny.x>.5)
  for(const leg of stagesForMenu){
    for(const mode of ['clear','rain','snow','auto']){
      const environment=weatherAt(leg.start,mode)
      const out=filmSettings(settings,sampleRegion(leg.start),environment,profile)
      assert.equal(out,settings)
      assert.ok(out.toArray().every(Number.isFinite))
      if(mode==='rain')assert.equal(out.x,0)
      assert.ok(out.y>.8&&out.y<1.2)
    }
  }
  assert.ok(sunny.equals(filmSettings(settings,area,clear,profile)))
  profile.compact=true
  const eco=filmSettings(settings,area,clear,profile).z
  profile.motion.matches=true
  assert.ok(filmSettings(settings,area,clear,profile).z<eco&&eco<sunny.z)
})
