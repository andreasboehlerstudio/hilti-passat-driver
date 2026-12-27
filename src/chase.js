import { MathUtils } from 'three'
import { LANE_WIDTH, MAX_SPEED } from './sim.js'

// The simulation already eases each lane change. Tracking its exact position
// keeps the horizon level and avoids overshoot when steering back immediately.
export function chaseCamera(camera,run,frame,profile){
  const narrow=Math.max(0,1.37-camera.aspect)
  const reduced=profile.motion.matches
  const boost=MathUtils.clamp((run.speed-204)/(MAX_SPEED-204),0,1)
  const amount=reduced?0:boost*boost*(profile.compact?.6:1)
  const ripple=.003*amount*(.74*Math.sin(run.distance*.24)+.26*Math.sin(run.distance*.37))
  camera.fov=43+(reduced?0:boost*7.4)+narrow*23
  camera.updateProjectionMatrix()
  camera.position.set(run.x,2.20+.18*boost+narrow*.86+ripple,6.61+1.51*narrow)
  camera.rotation.set(-(.151+narrow*.064),-frame.yaw(38)*.36,0,'YXZ')
}

// Turn only the car into the bend. The derivative of the steering curve
// is continuous at both ends, including when a render skips a physics tick.
export function steeringAngle(run){
  const t=MathUtils.clamp((run.tick-run.steerStart)/run.steerTicks,0,1)
  const travel=run.lane*LANE_WIDTH-run.steerFrom
  return -.038*4*t*(1-t)*MathUtils.clamp(travel/LANE_WIDTH,-1,1)
}
