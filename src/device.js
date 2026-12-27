import { LEFT, RIGHT, FLASH } from './sim.js'

const coarse = matchMedia('(any-pointer: coarse)')
const fine = matchMedia('(pointer: fine)')
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)')

export function touchDevice() {
  return coarse.matches || (navigator.maxTouchPoints>0 && !fine.matches)
}

// Cap the drawing buffer independently from CSS pixels and the DOM HUD.
// Browser hints only pick the starting point. Frame times then drive resolution.
export function graphicsProfile(mode = 'auto') {
  const handheld = touchDevice() && Math.min(innerWidth, innerHeight) <= 1024
  const modest = navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4
  const ultra = mode === 'ultra'
  const compact = mode === 'eco' || (mode === 'auto' && modest)
  const maxPixels = ultra ? (handheld ? 3300000 : 8300000)
    : compact ? 1150000 : handheld ? 2400000 : 5200000
  return {
    mode, handheld, compact, maxPixels,
    pixelRatio: Math.min(ultra ? Math.max(devicePixelRatio,1.25) : devicePixelRatio,
      compact ? 1.5 : handheld ? 3 : 2),
    samples: ultra ? 4 : compact ? 0 : 2,
    motion: systemMotion,
  }
}

export function attachTouch(canvas, press, controls, isPlaying) {
  const buttons = Array.from(document.querySelectorAll('#touch button'))
  const active = new Map()
  const gestures = new Map()
  function detect() {
    document.body.classList.toggle('touch', touchDevice())
  }
  detect()
  coarse.addEventListener('change', detect)
  fine.addEventListener('change', detect)
  document.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' || event.pointerType === 'pen') {
      document.body.classList.add('touch')
    } else if (event.pointerType==='mouse' && fine.matches && !coarse.matches) {
      document.body.classList.remove('touch')
    }
  }, true)

  function release({pointerId}) {
    const button = active.get(pointerId)
    active.delete(pointerId)
    controls.delete(pointerId)
    gestures.delete(pointerId)
    if (button && !Array.from(active.values()).includes(button)) {
      button.classList.remove('held')
    }
  }
  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      if (!isPlaying()) return
      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      active.set(event.pointerId, button)
      button.classList.add('held')
      press(event.pointerId, Number(button.dataset.key))
    })
    button.addEventListener('lostpointercapture', release)
    button.addEventListener('contextmenu', event => event.preventDefault())
  }

  canvas.addEventListener('pointerdown', event => {
    if (!isPlaying() || event.button !== 0) return
    canvas.setPointerCapture(event.pointerId)
    gestures.set(event.pointerId, {x: event.clientX, y: event.clientY, start: event.timeStamp})
  })
  function steer(event) {
    const start = gestures.get(event.pointerId)
    if (!start || !isPlaying()) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    const threshold = Math.min(54, Math.max(26, innerWidth * .065))
    if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.2) {
      press(event.pointerId, dx > 0 ? RIGHT : LEFT)
      gestures.delete(event.pointerId)
    } else if (event.type === 'pointerup' && Math.hypot(dx, dy) < 17 && event.timeStamp - start.start < 430) {
      press(event.pointerId, FLASH)
    }
  }
  canvas.addEventListener('pointermove', steer)
  canvas.addEventListener('pointerup', steer)
  canvas.addEventListener('lostpointercapture', release)
  canvas.addEventListener('contextmenu', event => event.preventDefault())
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
  return () => {
    gestures.clear()
    active.clear()
    for (const button of buttons) button.classList.remove('held')
  }
}
