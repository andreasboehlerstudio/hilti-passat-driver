import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Metres, +Z at the tail. Each horizontal section describes height, half-width,
// tailgate depth and nose depth. Close section pairs form the bumper creases.
const sections = [
  [.205, .825, 2.227, -2.245], [.23, .876, 2.30, -2.32],
  [.268, .893, 2.35, -2.383], [.327, .906, 2.397, -2.42],
  [.352, .91, 2.415, -2.43], [.368, .914, 2.428, -2.438],
  [.418, .922, 2.444, -2.448], [.438, .924, 2.443, -2.447],
  [.454, .925, 2.434, -2.441], [.48, .927, 2.387, -2.431],
  [.493, .928, 2.377, -2.427], [.525, .929, 2.374, -2.425],
  [.608, .93, 2.385, -2.419], [.633, .931, 2.398, -2.414],
  [.649, .931, 2.402, -2.408], [.656, .93, 2.399, -2.404],
  [.682, .927, 2.384, -2.393], [.746, .923, 2.369, -2.372],
  [.817, .922, 2.368, -2.333], [.865, .923, 2.372, -2.29],
  [.91, .926, 2.371, -2.254], [.925, .923, 2.368, -2.23],
  [.939, .916, 2.36, -2.19], [.955, .896, 2.337, -2.126],
  [.976, .868, 2.308, -1.73], [.99, .846, 2.287, -1.31],
]
const wheels = [-1.365, 1.52]
const { cos, sin, PI, abs } = Math
const { lerp, smoothstep } = THREE.MathUtils

function sectionAt(y) {
  const i = sections.findIndex(row => row[0] >= y)
  if (i < 0) return sections.at(-1)
  if (i === 0) return sections[0]
  const a = sections[i - 1], b = sections[i]
  const t = (y - a[0]) / (b[0] - a[0])
  return a.map((v, j) => lerp(v, b[j], t))
}

function crown(u) {
  const x = abs(u)
  return .039 * x ** 2 + .068 * x ** 8 + .218 * x ** 38
}

function tail(x, y, offset = 0) {
  const [, width, z] = sectionAt(y)
  // Pressed-in license plate pocket, broad shoulders and a shallow crease
  // under the lamps. All the decals share this surface.
  const recess = smoothstep(y, .48, .522) * (1 - smoothstep(y, .604, .65))
  const slope = .37 + (y - .56) * .22
  const shoulder = smoothstep(abs(x), .44, .75) * (1 - smoothstep(abs(x), .75, .91))
  const sculpt = .012 * shoulder * smoothstep(y, .45, .74) * (1 - smoothstep(y, .85, .97))
  return [x, y, z - crown(x / width) + sculpt + offset -
    .036 * recess * (1 - smoothstep(abs(x), slope - .1, slope + .16))]
}

// Generate indexed, smooth surfaces with shared UVs for both solid panels
// and decals. Use the same parametrisation on the lens, lamps and LED cores.
function surface(cols, rows, point) {
  const positions = [], uv = [], indices = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows
      positions.push(...point(u, v, i, j))
      uv.push(u, v)
      if (i === cols || j === rows) continue
      const a = i + j * (cols + 1), b = a + cols + 1
      indices.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function wire(points, radius, curved = true, sides = 5) {
  const vectors = points.map(p => new THREE.Vector3(...p))
  const path = curved ? new THREE.CatmullRomCurve3(vectors) : new THREE.LineCurve3(...vectors)
  return new THREE.TubeGeometry(path, curved ? Math.ceil(points.length * 1.65) : 1, radius, sides)
}

function oval(x, y, z, w, h, d) {
  return new THREE.SphereGeometry(1, 12, 6).scale(w, h, d).translate(x, y, z)
}

function texture(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function plateArtwork() {
  return texture(1024, 224, ctx => {
    ctx.fillStyle = '#16161b'
    ctx.fillRect(0, 0, 1024, 224)
    const white = ctx.createLinearGradient(0, 0, 0, 210)
    for (const [t, c] of [[0, '#979ba2'], [.19, '#ecece9'], [.7, '#fff'], [1, '#e6e5e4']]) white.addColorStop(t, c)
    ctx.fillStyle = white
    ctx.beginPath()
    ctx.roundRect(11, 10, 1002, 200, 15)
    ctx.fill()
    ctx.fillStyle = '#003b98'
    ctx.fillRect(13, 12, 88, 195)
    ctx.fillStyle = '#ffdb50'
    for (let i = 0; i < 12; i++) {
      ctx.beginPath()
      for (let point = 0; point < 10; point++) {
        const a = PI * (.2 * point - .5), r = point % 2 ? 2 : 5
        ctx.lineTo(56 + cos(i * PI / 6) * 29 + r * cos(a), 64 + sin(i * PI / 6) * 29 + r * sin(a))
      }
      ctx.fill()
    }
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 68px Arial'
    ctx.fillText('D', 32, 184)
    // Condensed plate glyphs use vectors to stay identical across devices.
    const glyphs = {
      L: 'M0 0H25V128H86V151H0Z',
      H: 'M0 0H25V63H69V0H94V151H69V87H25V151H0Z',
      I: 'M0 0H25V151H0Z',
      3: 'M0 0H93V22L57 62H72L95 84V128L72 151H23L0 128V108H24V119L34 128H61L71 118V93L61 83H34V64L67 23H0Z',
      0: 'M22 0H73L95 22V129L73 151H22L0 129V22ZM32 23L24 31V119L32 128H62L71 119V32L62 23Z',
    }
    ctx.fillStyle = '#101216'
    for (const [letter, x] of [['L', 122], ['L', 229], ['H', 421], ['I', 552], ['3', 631], ['0', 752], ['0', 873]]) {
      ctx.save()
      ctx.translate(x, 34)
      ctx.fill(new Path2D(glyphs[letter]), 'evenodd')
      ctx.restore()
    }
    for (const y of [64, 154]) {
      ctx.beginPath()
      ctx.arc(361, y, 34, 0, 2 * PI)
      ctx.fillStyle = y === 64 ? '#dac250' : '#bbbcbc'
      ctx.strokeStyle = '#464037'
      ctx.lineWidth = 5
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(361, y, 16, 0, 2 * PI)
      ctx.stroke()
      ctx.fillStyle = y === 64 ? '#171a1c' : '#3a638b'
      for (let i = 0; i < 12; i++) ctx.fillRect(359 + 26 * cos(i * PI / 6), y - 2 + 26 * sin(i * PI / 6), 4, 4)
      ctx.fillRect(354, y - 9, 14, 18)
    }
  })
}

function badgeArtwork() {
  return texture(512, 512, ctx => {
    ctx.translate(256, 256)
    const metal = ctx.createLinearGradient(0, -235, 0, 235)
    for (const [stop, value] of [[0, '#fff'], [.41, '#cad5ee'], [.51, '#8090a1'], [.82, '#fff'], [1, '#a8acb1']]) {
      metal.addColorStop(stop, value)
    }
    ctx.beginPath()
    ctx.arc(0, 0, 243, 0, 2 * PI)
    ctx.fillStyle = '#090e18'
    ctx.fill()
    ctx.strokeStyle = metal
    ctx.lineWidth = 29
    ctx.stroke()
    ctx.clip()
    ctx.lineWidth = 39
    ctx.beginPath()
    ctx.moveTo(-110, -230)
    ctx.lineTo(-11, -32)
    ctx.lineTo(11, -32)
    ctx.lineTo(110, -230)
    ctx.moveTo(-228, -71)
    ctx.lineTo(-104, 189)
    ctx.lineTo(-9, 21)
    ctx.lineTo(9, 21)
    ctx.lineTo(104, 189)
    ctx.lineTo(228, -71)
    ctx.stroke()
  })
}

function glassArtwork() {
  return texture(768, 256, (ctx, width, height) => {
    const tint = ctx.createLinearGradient(0, 0, 0, height)
    tint.addColorStop(0, '#080d16')
    tint.addColorStop(.42, '#121e28')
    tint.addColorStop(1, '#0f1521')
    ctx.fillStyle = tint
    ctx.fillRect(0, 0, width, height)
    // Head restraints and the cargo cover sit behind the heater grid.
    ctx.fillStyle = '#060b11'
    for (const x of [126, 330, 536]) {
      ctx.beginPath()
      ctx.roundRect(x, x === 330 ? 168 : 146, 106, 180, 20)
      ctx.fill()
    }
    ctx.fillRect(0, 208, width, 48)
    ctx.fillStyle = '#ad7a55'
    ctx.globalAlpha = .45
    for (let y = 50; y < 228; y += 15) ctx.fillRect(0, y, width, 1.4)
    for (const x of [24, width - 25]) ctx.fillRect(x, 50, 2, 166)
    ctx.globalAlpha = 1
    ctx.fillStyle = '#06080d'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(width, 0)
    ctx.lineTo(width, 36)
    ctx.quadraticCurveTo(width / 2, 60, 0, 36)
    ctx.fill()
    ctx.strokeStyle = '#070810'
    ctx.lineWidth = 22
    ctx.beginPath()
    ctx.roundRect(0, 0, width, height, 48)
    ctx.stroke()
  })
}

function bodywork(add, mat, compact) {
  const { paint, trim, chrome, black } = mat
  // Compose both parts of the fleet livery with the original wordmark.
  const doorInfo = new THREE.MeshBasicMaterial({
    map: texture(512, 132, ctx => {
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 64px Arial'
      ctx.textAlign = 'center'
      ctx.fillText('0800 - 888 55 22', 256, 57, 498)
      ctx.fillText('www.hilti.de', 256, 124, 445)
    }),
    color: 0xe7e7e7, alphaTest: .35, toneMapped: false,
  })
  // Keep the sharp creases on the tailgate. Less detail is visible on the
  // nose and flanks through the fixed chase camera.
  const flanks = [0, 3, 5, 7, 9, 12, 14, 17, 20, 22, 23, 24, 25].map(i => sections[i])
  for (const rear of [true, false]) {
    const profile = rear ? sections : flanks
    const columns = rear ? (compact ? 30 : 48) : 12
    add(paint, surface(columns, profile.length - 1, (u, v, i, j) => {
      const [y, w, z, nose] = profile[j]
      const ratio = sin((u - .5) * PI)
      return rear ? tail(ratio * w, y) : [-ratio * w, y, nose + crown(ratio)]
    }))
  }
  for (const side of [-1, 1]) {
    add(paint, surface(compact ? 28 : 54, flanks.length - 1, (u, v, i, j) => {
      const [y, , z, nose] = flanks[j]
      const depth = lerp(z - crown(1), nose + crown(1), side > 0 ? u : 1 - u)
      const dz = Math.min(abs(depth - wheels[0]), abs(depth - wheels[1]))
      const arch = .348 + Math.sqrt(Math.max(0, .373 ** 2 - dz ** 2))
      const raised = Math.max(y, lerp(.205, arch, 1 - smoothstep(dz, .357, .391)))
      return [side * sectionAt(raised)[1], raised, depth]
    }))
    for (const axle of wheels) {
      add(trim, surface(18, 1, (u, v) => {
        const a = lerp(-.36, PI + .36, u)
        const r = .361 + .017 * v
        return [side * .932, .348 + r * sin(a), axle + r * cos(a)]
      }))
    }
    add(chrome, wire([[side * .92, .309, -.975], [side * .92, .309, 1.125]], .012, false))
    for (const z of [-.985, .069, 1.052]) {
      add(black, wire([.313, .552, .759, .909, .939, .956, .985].map(y =>
        [side * (sectionAt(y)[1] + .001), y, z + .04 * y]), .0024))
    }
    for (const z of [-.08, .891]) {
      if (!compact) add(trim, oval(side * .915, .853, z, .015, .032, .077))
      add(paint, oval(side * .93, .859, z, .022, .017, .085))
    }
    const livery = (material, z, width, height) => add(material, surface(2, 8, (u, v) => {
      const y = .64 + (v - .5) * height
      return [side * (sectionAt(y)[1] + .004), y, z + side * (.5 - u) * width]
    }))
    livery(mat.logo, -.428, .914, .131)
    livery(doorInfo, .472, .52, .134)
  }
  add(trim, new THREE.BoxGeometry(1.63, .13, 4.25).translate(0, .264, 0))
  // Close the shoulders, including the bonnet's curved outer edges.
  add(paint, surface(18, 2, (u, v) => {
    const t = 2 * u - 1
    return [t * .846, .99 + .013 * sin(v * PI), lerp(2.287 - crown(t), -1.31 + crown(t), v)]
  }))
  add(paint, surface(18, 3, (u, v) => {
    const t = 2 * u - 1
    return [t * lerp(.846, .923, v), lerp(.99, .925, v) + .019 * sin(v * PI), lerp(-1.31, -2.23, v) + crown(t)]
  }))
}

function cabin(add, mat, compact) {
  const { paint, black, chrome, glass, stop } = mat
  // A single continuous greenhouse loft, with inset window borders and
  // narrowing pillars. t runs from the belt line to the roof.
  function rearGlass(u, t) {
    const x = 2 * u - 1
    const width = lerp(.846, .681, t) + .013 * sin(PI * t)
    return [x * width, .99 + .462 * t + .017 * t * (1 - x * x),
      2.287 - .404 * t + .033 * sin(t * PI) - crown(x) * lerp(1, .77, t)]
  }
  function sideWindow(side, u, t) {
    const [x, y, z] = rearGlass(1, t)
    return [side * x, y, lerp(z, -.985 + .654 * t, u)]
  }
  const windowCols = compact ? 20 : 32
  add(paint, surface(windowCols, 7, rearGlass))
  add(mat.backlight, surface(windowCols, 7, (u, v) => {
    const p = rearGlass(.04 + u * .92, .061 + v * .905)
    p[2] += .005
    return p
  }))
  add(glass, surface(12, 4, (u, v) => {
    const ratio = 1 - 2 * u
    const [w, y] = rearGlass(1, v)
    return [ratio * w, y + .017 * v * (1 - ratio * ratio), -.985 + .654 * v - .325 * (1 - ratio ** 2)]
  }))
  for (const side of [-1, 1]) {
    add(paint, surface(2, 6, (u, t) => sideWindow(side, side > 0 ? u : 1 - u, t)))
    add(black, surface(1, 6, (u, v) => {
      const p = sideWindow(side, lerp(.018, .987, side > 0 ? u : 1 - u), .016 + .934 * v)
      p[0] += .003 * side
      return p
    }))
    for (const [start, end] of [[.031, .256], [.282, .611], [.652, .98]]) {
      add(glass, surface(1, 6, (u, v) => {
        const p = sideWindow(side, lerp(start, end, side > 0 ? u : 1 - u), .027 + .914 * v)
        p[0] += .006 * side
        return p
      }))
    }
    for (const t of [.027, .94]) {
      add(chrome, wire([sideWindow(side, 0, t), sideWindow(side, 1, t)], .011, false))
    }
    const pillar = Array.from({ length: 6 }, (_, i) => rearGlass(side === 1 ? .961 : .039, i / 5))
    add(black, wire(pillar, .009))
    add(black, wire(pillar.map(([x, y, z]) => [x + side * .013, y, z - .012]), .015))
    add(chrome, wire([sideWindow(side, 0, .027), sideWindow(side, .005, .55), sideWindow(side, 0, .94)], .009))
    add(black, wire([[side * .82, 1, -.76], [side * .99, 1.061, -.721]], .029, false))
    add(paint, oval(side * 1.015, 1.056, -.723, .129, .067, .082))
    add(black, oval(side * 1.019, 1.044, -.684, .124, .063, .048))
    add(glass, oval(side * 1.023, 1.048, -.66, .101, .049, .029))
  }
  const roof = (u, v) => {
    const x = 2 * u - 1
    const [px, y, z] = rearGlass(u, 1)
    const curvature = (.03 + .041 * sin(v * PI)) * (1 - x ** 12)
    const channels = .008 * Math.exp(-((abs(x) - .78) ** 2) * 460)
    return [px, y + curvature - channels, lerp(z, -.331 - .325 * (1 - x ** 2), v)]
  }
  add(paint, surface(compact ? 18 : 34, 10, roof))
  add(glass, surface(16, 6, (u, v) => {
    const point = roof(.133 + .734 * u, .378 + .562 * v)
    point[1] += .006
    return point
  }))
  for (const v of [.378, .655]) {
    const joint = Array.from({ length: 9 }, (_, i) => {
      const p = roof(.133 + .734 * i / 8, v)
      p[1] += .007
      return p
    })
    add(black, wire(joint, .004))
  }
  for (const side of [-1, 1]) {
    const rail = [[-.37, 1.472], [-.231, 1.524], [.24, 1.557], [.97, 1.555], [1.53, 1.519], [1.66, 1.47]]
      .map(([z, y]) => [side * .586, y, z])
    add(black, wire(rail, .023))
    add(chrome, wire(rail.map(([x, y, z]) => [x, y + .009, z]), .022))
  }
  add(black, oval(0, 1.527, 1.387, .043, .025, .098))
  add(black, new THREE.ConeGeometry(.049, .103, 10).scale(.57, 1, 1.31).rotateX(.35).translate(0, 1.57, 1.395))
  // Spoiler lip, shadow below it, high brake light and rear wiper.
  for (const [material, delta] of [[black, -.021], [paint, .007]]) {
    add(material, surface(compact ? 16 : 26, 3, (u, v) => {
      const t = 2 * u - 1
      return [t * .676, 1.481 + delta - .054 * t ** 4 + .011 * sin(v * PI),
        2.089 - .332 * v - .227 * t ** 8]
    }))
  }
  add(paint, wire(Array.from({ length: 13 }, (_, i) => {
    const t = (i - 6) / 6
    return [t * .671, 1.475 - .054 * t ** 4, 2.087 - .227 * t ** 8]
  }), .017))
  add(black, wire([[-.294, 1.453, 2.09], [.294, 1.453, 2.09]], .017, false))
  add(stop, wire([[-.268, 1.453, 2.101], [.268, 1.453, 2.101]], .011, false))
  add(black, oval(.01, 1.058, 2.263, .035, .031, .026))
  add(black, wire([[.012, 1.057, 2.275], [.194, 1.076, 2.26], [.34, 1.079, 2.25]], .014))
  add(black, wire([[.05, 1.062, 2.266], [.355, 1.068, 2.25], [.51, 1.057, 2.24]], .01))
  const seal = Array.from({ length: 17 }, (_, i) => {
    const p = rearGlass(.04 + i * .92 / 16, .061)
    p[2] += .005
    return p
  })
  add(black, wire(seal, .005))
}

function hatch(add, mat, compact) {
  const { black, trim, chrome, lens, led, rear, front } = mat
  const decal = (map, brightness = 1) => new THREE.MeshBasicMaterial({
    map, alphaTest: .33, color: new THREE.Color().setScalar(brightness), toneMapped: false,
  })
  const panel = (width, bottom, top, offset) =>
    surface(10, 4, (u, v) => tail((u - .5) * width, lerp(bottom, top, v), offset))
  add(mat.logo, panel(.723, .663, .766, .005))
  add(black, new THREE.BoxGeometry(.544, .125, .024).translate(0, .565, 2.364))
  add(decal(plateArtwork(), .82), new THREE.PlaneGeometry(.526, .114).translate(0, .568, 2.377))
  add(black, new THREE.BoxGeometry(.224, .014, .02).translate(0, .645, 2.396))
  add(black, oval(0, .64, 2.393, .016, .006, .008))
  for (const x of [-.156, .156]) {
    add(trim, new THREE.BoxGeometry(.068, .013, .018).translate(x, .639, 2.388))
    add(chrome, new THREE.BoxGeometry(.051, .007, .01).translate(x, .637, 2.394))
  }
  const model = texture(768, 80, ctx => {
    ctx.font = 'bold 82px Arial'
    ctx.textAlign = 'center'
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#231913'
      ctx.fillText('PASSAT'[i], i * 128 + 64, 75)
      ctx.fillStyle = '#e2e3e7'
      ctx.fillText('PASSAT'[i], i * 128 + 64, 69)
    }
  })
  add(decal(model), panel(.462, .772, .81, .005))
  const lamp = (x, y, offset) => tail(x, y + .021 * (x / .91) ** 6, offset)
  const segments = compact ? 50 : 72
  // Build the amber optics from the centre out, so one draw range animates the sweep.
  for (let i = 0; i < 10; i++) {
    add(mat.indicator, surface(1, 1, (u, v) => lamp(-.484 - i * .045 + .042 * u, .823 + v * .043, .048)))
  }
  add(black, surface(segments, 3, (u, v) => {
    const x = (u - .5) * 1.837
    const low = .829 - .06 * smoothstep(abs(x), .39, .557)
    return lamp(x, lerp(low, .931, v), .009)
  }))
  add(lens, surface(segments, 3, (u, v) => {
    const x = (u - .5) * 1.82
    const low = .841 - .061 * smoothstep(abs(x), .39, .557)
    return lamp(x, lerp(low, .918, v), .017 + .005 * sin(v * PI))
  }))
  for (const [material, y, h, depth] of [[rear, .888, .023, .026], [led, .89, .008, .029]]) {
    add(material, surface(segments, 1, (u, v) => lamp((u - .5) * 1.793, y + (v - .5) * h, depth)))
  }
  add(mat.halo, surface(segments, 1, (u, v) => lamp((u - .5) * 1.79, .889 + (v - .5) * .128, .036)))
  add(black, surface(segments, 1, (u, v) => lamp((u - .5) * 1.79, .865 + .008 * v, .025)))
  add(black, oval(0, .896, 2.396, .068, .068, .016))
  add(chrome, new THREE.TorusGeometry(.057, .004, 4, 24).translate(0, .896, 2.418))
  add(decal(badgeArtwork()), new THREE.CircleGeometry(.056, 28).translate(0, .896, 2.421))
  const seam = [[.002, .483], [.528, .483], [.623, .483], [.686, .49], [.722, .521],
    [.735, .59], [.739, .656], [.742, .76], [.746, .855], [.746, .943], [.74, .989]]
  for (const side of [-1, 1]) {
    for (const x of [.475, .847]) {
      const [px, y, z] = tail(x * side, .427, .002)
      add(black, new THREE.TorusGeometry(.012, .0025, 3, 10).translate(px, y, z))
    }
    // IQ.LIGHT. Separate stepped optics and brake elements under the
    // continuous light pipe, with a second layer of lit facets inside.
    for (const start of [.492, .626, .76]) {
      const strip = (material, depth, width, cap, low) => {
        const path = [[0, cap], [.032, low], [.093, low], [.118, cap]]
        add(material, surface(3, 1, (u, v, i) => {
          const [dx, y] = path[i]
          return lamp((start + dx + (.5 - v) * (i < 2 ? width : -width)) * side, y + (v - .5) * width, depth)
        }))
      }
      strip(black, .024, .023, .855, .803)
      strip(rear, .03, .014, .855, .807)
      strip(led, .034, .0055, .854, .808)
      add(mat.stop, surface(3, 1, (u, v) =>
        lamp((start + lerp(.041 - .014 * v, .085 + .017 * v, u)) * side, .821 + .03 * v, .028)))
      add(rear, surface(2, 1, (u, v) =>
        lamp((start + .033 + u * .063) * side, .849 + .008 * v, .033)))
      add(mat.halo, surface(4, 1, (u, v) =>
        lamp((start - .004 + u * .126) * side, .822 + (v - .5) * .136, .043)))
    }
    // Taper the cluster into the side panel instead of cutting it off at
    // the corner. UVs follow the wrap from the hatch to the rear wheel.
    const wrap = (u, v, height, thickness, outset) => {
      const y = height + u * .014 + thickness * (v - .5) * (1 - .84 * u)
      const [x, , z] = tail(.896, y, .02)
      const width = sectionAt(y)[1]
      return [side * (lerp(x, width, Math.min(1, u * 3)) + outset), y, lerp(z, 1.805, u)]
    }
    add(black, surface(9, 3, (u, v) => wrap(u, v, .868, .152, .003)))
    add(lens, surface(9, 3, (u, v) => wrap(u, v, .868, .128, .006)))
    add(rear, surface(9, 1, (u, v) => wrap(u, v, .906, .021, .009)))
    add(led, surface(9, 1, (u, v) => wrap(u, v, .907, .007, .011)))
    add(black, wire(seam.map(([x, y]) => tail(side * x, y, .004)), .0032))
    add(black, wire([.544, .67, .762, .853].map(x => tail(side * x, .399, .005)), .018))
    add(lens, wire([.549, .67, .762, .85].map(x => tail(side * x, .399, .012)), .014))
    add(mat.reflector, wire([.553, .67, .762, .847].map(x => tail(side * x, .401, .022)), .008))
    add(front, wire([[side * .379, .797, -2.37], [side * .642, .804, -2.352], [side * .882, .806, -2.281]], .02))
  }
  // Lower valance and continuous brightwork around the two dark apertures.
  add(trim, surface(segments, 5, (u, v) => {
    const x = (u - .5) * 1.745
    return tail(x, lerp(.218, .354 - .078 * smoothstep(abs(x), .782, .872), v), .012)
  }))
  add(chrome, wire([-.77, -.6, -.35, 0, .35, .6, .77].map(x => tail(x, .353, .013)), .005))
  for (const x of [-.39, -.205, 0, .205, .39]) {
    add(black, new THREE.BoxGeometry(.018, .046, .105).translate(x, .236, 2.295))
  }
  for (const side of [-1, 1]) {
    const surround = [[0, .302], [.44, .302], [.724, .302], [.781, .296], [.804, .275], [.807, .25],
      [.788, .242], [.654, .241], [.584, .242], [.53, .261], [.48, .292]]
    add(chrome, wire(surround.map(([x, y]) => tail(x * side, y, .02)), .006))
    add(black, surface(8, 2, (u, v) => {
      const x = lerp(.582 - v * .06, .792 - .012 * v, u)
      return tail(side * x, .245 + v * .05, .016)
    }))
  }
}

function rollingGear(group, compact) {
  // Both axles share a single indexed mesh. Vertex colours keep tread, rim
  // and spokes on the same rotating part without increasing draw calls.
  const wheelParts = []
  function part(geometry, shade) {
    const color = new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3)
    for (let i = 0; i < color.count; i++) {
      const value = typeof shade === 'number' ? shade : shade(i)
      color.setXYZ(i, value, value, value)
    }
    geometry.setAttribute('color', color)
    wheelParts.push(geometry)
  }
  const steps = compact ? 20 : 32
  const tyre = [[-.116, .233], [-.112, .317], [-.084, .343], [-.009, .343],
    [0, .336], [.009, .343], [.084, .343], [.113, .32], [.116, .233]]
  for (const side of [-1, 1]) {
    part(surface(steps, tyre.length - 1, (u, v, i, j) => {
      const [x, r] = tyre[j]
      const angle = u * 2 * PI * side
      return [side * (.8 + x), r * cos(angle), r * sin(angle)]
    }), i => {
      const row = Math.floor(i / (steps + 1))
      if (row === 4) return .003
      return row >= 2 && row <= 6 && i % 2 ? .022 : .014
    })
    // The recessed barrel and machined faces are part of the same mesh.
    // Two offset spokes grow out of each of the five lug positions.
    const disc = (x, radius, depth, shade, stepsPerTurn = steps) =>
      part(new THREE.CylinderGeometry(radius, radius, depth, stepsPerTurn)
        .rotateZ(PI / 2).translate(side * x, 0, 0), shade)
    disc(.784, .236, .189, .009)
    disc(.881, .17, .006, .067)
    part(new THREE.TorusGeometry(.225, .009, 4, steps)
      .rotateY(PI / 2).translate(side * .908, 0, 0), .49)
    if (!compact) {
      part(new THREE.TorusGeometry(.276, .0032, 3, steps)
        .rotateY(PI / 2).translate(side * .916, 0, 0), .022)
    }
    for (let i = 0; i < 5; i++) {
      const angle = i * 2 * PI / 5
      for (const branch of [-1, 1]) {
        part(surface(3, 3, (u, t, j) => {
          const r = .049 + .18 * t
          const a = angle + branch * (.127 + .092 * t) + .088 * sin(t * PI)
          const b = (u - .5) * (.034 + t * .009)
          const x = .903 + .012 * sin(t * PI) + (j === 1 || j === 2 ? .007 : -.008)
          return [side * x, r * cos(a) + b * sin(a), r * sin(a) - b * cos(a)]
        }), n => n % 4 === 1 ? .57 : n % 4 === 2 ? .45 : .075)
      }
      if (!compact) {
        part(new THREE.CircleGeometry(.007, 6).rotateY(side * PI / 2)
          .translate(side * .921, .045 * cos(angle), .045 * sin(angle)), .022)
      }
    }
    disc(.908, .061, .023, .34, 16)
    disc(.921, .034, .005, .012, 16)
    part(new THREE.TorusGeometry(.028, .003, 3, 16)
      .rotateY(PI / 2).translate(side * .924, 0, 0), .53)
  }
  const geometry = mergeGeometries(wheelParts)
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: .44, roughness: .42, envMapIntensity: .47, side: THREE.DoubleSide,
  })
  return wheels.map(z => {
    const axle = new THREE.Mesh(geometry, material)
    axle.position.set(0, .343, z)
    group.add(axle)
    return axle
  })
}

// A close row of trees moves relative to the distant environment map. Both
// reflections use the existing scenery textures, with no second scene render.
function reflectRoadside(material, trees, valley, travel, glazing) {
  material.onBeforeCompile = shader => {
    shader.uniforms.treeRow = { value: trees }
    shader.uniforms.horizon = { value: valley }
    shader.uniforms.travel = travel
    shader.uniforms.glazing = { value: glazing }
    shader.vertexShader = 'varying vec3 carPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ncarPoint = position;')
    shader.fragmentShader = `
      varying vec3 carPoint;
      uniform sampler2D treeRow, horizon;
      uniform float travel;
      uniform bool glazing;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float roof = smoothstep(1.40, 1.47, carPoint.y);
      float sill = smoothstep(.921, .975, carPoint.y) * (1. - smoothstep(1.03, 1.09, carPoint.y));
      float shoulder = smoothstep(.47, .83, abs(carPoint.x)) * smoothstep(1.88, 2.2, carPoint.z);
      bool rearWindow = glazing && carPoint.z > 1.75;
      if (glazing || roof > 0.0 || sill > 0.0 || shoulder > 0.) {
        vec3 ray = reflect(-normalize(vViewPosition), normal);
        float side = abs(carPoint.x);
        float lateral = side + abs(ray.x) * .22;
        float sunlight = 1.;
        #if NUM_DIR_LIGHTS > 0
          sunlight = clamp(directionalLights[0].color.r * .3, .12, 1.);
        #endif
        float longitudinal = rearWindow ? (carPoint.y - 1.) * 2.2 : (2.1 - carPoint.z) * .36;
        float treeU = fract(travel + lateral * .37 + longitudinal * .016 + ray.z * .071
          + (carPoint.x > 0. ? .465 : .135));
        float height = clamp(.79 - lateral * .56 + longitudinal * .375, .03, .965);
        vec3 foliage = texture2D(treeRow, vec2(treeU, height), .55).rgb;
        float leaves = (1. - smoothstep(.08, .68, foliage.b)) * smoothstep(.19, .81, lateral);
        vec2 skyUV = vec2(.44 + ray.x * .33 + carPoint.x * .2, .4 + .24 * longitudinal + .18 * ray.y);
        vec3 sky = texture2D(horizon, skyUV, 1.).rgb;
        float sunward = smoothstep(.06, .69, -carPoint.x);
        vec3 reflection = mix(sky, foliage * .35 + vec3(.015,.021,.029), leaves) * (.2 + .8 * sunlight);
        if (glazing) {
          float shade = 1. - smoothstep(.58, .95, longitudinal);
          vec3 tint = mix(vec3(.053, .069, .086), vec3(.37, .255, .16), sunward);
          if (rearWindow) {
            outgoingLight = outgoingLight * .72 + shade * reflection * tint;
            // Keep copper heater lines readable inside the moving reflection.
            outgoingLight += max(diffuseColor.rgb - vec3(.018), vec3(.0)) * .34;
          } else {
            float band = smoothstep(.12, .94, longitudinal + ray.x * .38);
            float flank = smoothstep(.62, .7, abs(carPoint.x));
            outgoingLight = outgoingLight * mix(.16, .43, flank) +
              reflection * vec3(.13,.16,.22) * mix(band, .61, flank);
          }
        } else {
          float facing = smoothstep(.28, .9, ray.y + .24 * longitudinal);
          vec3 varnish = outgoingLight * vec3(.69,.17,.18) + reflection * vec3(.31,.22,.29) * (.3 + facing);
          float rim = .35 + .65 * smoothstep(.2, .75, side);
          float panel = max(max(roof, sill * rim), shoulder * .7);
          outgoingLight = mix(outgoingLight, varnish * (1. - .57 * leaves), panel);
          // Warm sunset glint along the clear coat where the panel curves.
          vec2 offset = (ray.xy - vec2(-.55, .23)) * vec2(5., 2.);
          float glint = 1. - smoothstep(.0, 1.65, dot(offset, offset));
          outgoingLight += vec3(.44,.27,.12) * sunlight * sunward * glint * (1. - leaves);
        }
      }
      #include <opaque_fragment>
    `)
  }
}

export function createPassat(logoTexture, trees, valley, compact = Math.min(globalThis.innerWidth, globalThis.innerHeight) < 560) {
  const group = new THREE.Group()
  group.name = 'HILTI Passat Variant'
  const standard = (color, roughness, metalness, envMapIntensity = 1) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity, side: THREE.DoubleSide })
  const unlit = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false })
  const mat = {
    paint: compact ? standard(0xa40f20, .235, .35, .63) : new THREE.MeshPhysicalMaterial({
      color: 0xab0c1c, metalness: .39, roughness: .23, clearcoat: .71,
      clearcoatRoughness: .125, envMapIntensity: .58, side: THREE.DoubleSide,
    }),
    black: standard(0x080a0e, .46, .22, .45),
    trim: standard(0x17181a, .82, .05, .31),
    lens: standard(0x4a0510, .23, .42, .45),
    chrome: standard(0xd0d5da, .22, .87),
    glass: standard(0x101c27, .115, .34, .47),
    backlight: new THREE.MeshStandardMaterial({
      map: glassArtwork(), roughness: .12, metalness: .24, envMapIntensity: .22,
    }),
    logo: new THREE.MeshBasicMaterial({ map: logoTexture, alphaTest: .35, color: 0xe7e7e7, toneMapped: false }),
    indicator: new THREE.MeshBasicMaterial({ color: 0xffae0a, toneMapped: false, side: THREE.DoubleSide }),
    reflector: unlit(0x9b1321), rear: unlit(0xff1025), led: unlit(0xffada6), stop: unlit(0x630912), front: unlit(0xddefff),
    halo: new THREE.MeshBasicMaterial({
      color: 0xff0818, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      toneMapped: false, map: texture(8, 128, ctx => {
        const bloom = ctx.createLinearGradient(0, 0, 0, 128)
        for (const [stop, a] of [[0, 0], [.32, .12], [.5, 1], [.68, .12], [1, 0]]) {
          bloom.addColorStop(stop, 'rgba(255,255,255,' + a + ')')
        }
        ctx.fillStyle = bloom
        ctx.fillRect(0, 0, 8, 128)
      }),
    }),
  }
  const batches = new Map()
  const travel = { value: 0 }
  if (trees && valley) {
    reflectRoadside(mat.paint, trees, valley, travel, false)
    reflectRoadside(mat.backlight, trees, valley, travel, true)
    reflectRoadside(mat.glass, trees, valley, travel, true)
  }
  function add(material, geometry) {
    if (!batches.has(material)) batches.set(material, [])
    batches.get(material).push(geometry)
  }
  bodywork(add, mat, compact)
  cabin(add, mat, compact)
  hatch(add, mat, compact)
  // Lift the rear sill and tuck its lower valance under the car. Apply once
  // to the body and its trim so the wheel tread stays on the road.
  for (const panels of batches.values()) {
    for (const geometry of panels) {
      const vertices = geometry.getAttribute('position')
      for (let i = 0; i < vertices.count; i++) {
        const z = vertices.getZ(i), y = vertices.getY(i)
        const rear = smoothstep(z, 1.88, 2.24)
        vertices.setY(i, y + rear * .083 * (1 - smoothstep(y, .23, 1.15)))
        vertices.setZ(i, z + rear * .082 * (1 - smoothstep(y, .218, .362)))
      }
    }
  }
  const hubs = rollingGear(group, compact)
  for (const [material, geometries] of batches) {
    const mesh = new THREE.Mesh(geometries.length === 1 ? geometries[0] : mergeGeometries(geometries), material)
    mesh.name = Object.keys(mat).find(key => mat[key] === material) || 'decal'
    mesh.receiveShadow = !material.isMeshBasicMaterial
    group.add(mesh)
  }
  group.userData.passat = { mat, hubs, travel, indicator: group.getObjectByName('indicator') }
  updatePassat(group, false, 0, 0)
  return group
}

export function updatePassat(group, braking, distanceMeters, flashStrength, phase = -1) {
  const { mat, hubs, travel, indicator } = group.userData.passat
  indicator.visible = phase >= 0 && phase < 20
  if (indicator.visible) indicator.geometry.setDrawRange(0, Math.min(10, phase + 1) * 6)
  travel.value = (distanceMeters % 116) / 116
  const rotation = -(distanceMeters / .343) % (2 * PI)
  for (const hub of hubs) hub.rotation.x = rotation
  mat.stop.color.setHex(braking ? 0xff1e12 : 0x640813)
  mat.led.color.setHex(braking ? 0xffefe1 : 0xff8375)
  mat.rear.color.setHex(braking ? 0xff1025 : 0xd71023)
  mat.halo.opacity = braking ? .72 : .23
  mat.lens.emissive.setHex(braking ? 0x820009 : 0x150104)
  mat.front.color.setScalar(.68 + flashStrength * 2)
}
