import * as T from 'three'

// Both sides are packed into a single indexed mesh shared by both axles.
// The otherwise unused UV pair carries a separate finish for each surface.
export function rollingGear(group, compact, wheels) {
  const pos = [], color = [], finish = [], index = []
  const { cos, sin, PI } = Math
  const steps = compact ? 28 : 44
  const rubber = [.83, .025], alloy = [.24, .81], black = [.34, .58], brake = [.53, .58]
  const vertex = (x, y, z, value, surface) => {
    pos.push(x, y, z)
    color.push(value, value, value * 1.035)
    finish.push(...surface)
  }

  for (const side of [-1, 1]) {
    function grid(cols, rows, point, wrap = false) {
      const first = pos.length / 3
      const stride = wrap ? cols : cols + 1
      for (let j = 0; j <= rows; ++j) {
        for (let i = 0; i < stride; ++i) {
          point(i, j)
          if (i === cols || j === rows) continue
          const a = first + i + j * stride
          const b = a + (i + 1 === stride ? 1 - stride : 1)
          const c = a + stride, d = b + stride
          if (side > 0) index.push(a,b,c,c,b,d)
          else index.push(a,c,b,c,d,b)
        }
      }
    }
    function ring(profile, surface, count = steps, y = 0, z = 0) {
      grid(count, profile.length - 1, (i, j) => {
        const [x, r, value] = profile[j]
        const angle = 2 * PI * i / count
        vertex(x * side, y + r * cos(angle), z + r * sin(angle), value, surface)
      }, true)
    }

    // A round shoulder and dished sidewall, running grooves around the
    // contact patch, a bead and a raised sidewall band at the rim.
    ring([
      [.693,.24,.006], [.685,.307,.014], [.71,.339,.017],
      ...(compact ? [] : [
        [.747,.343,.013], [.752,.337,.003], [.757,.343,.013],
        [.795,.343,.014], [.80,.337,.004], [.805,.343,.014],
        [.843,.343,.013], [.848,.337,.003], [.853,.343,.013],
      ]),
      [.879,.343,.014], [.9,.337,.019], [.913,.32,.021],
      [.918,.294,.014], [.916,.273,.018], [.91,.254,.006], [.902,.241,.006],
    ], rubber)
    if (!compact) {
      ring([[.916,.282,.008],[.919,.28,.022],[.917,.278,.008]], rubber)
    }
    // Deep barrel, machined lip and muted steel rotor behind the spokes.
    ring([
      [.692,.245,.01], [.902,.253,.023], [.912,.253,.09],
      [.913,.249,.70], [.913,.246,.64], [.91,.242,.02],
      [.897,.234,.011], [.735,.228,.007], [.735,0,.005],
    ], black)
    ring([[.822,.189,.018],[.859,.186,.033],[.86,.18,.108],
      [.86,.114,.091],[.86,.105,.02],[.86,0,.021]], brake, compact ? 16 : 32)

    // Twenty tapered turbine blades. The machined edges sit proud of the
    // graphite recesses. Alternate blades fade down into the hub casting.
    const sections = compact
      ? [[.245,.91,.134], [.106,.914,.096], [.054,.897,.115]]
      : [[.245,.91,.134], [.2,.917,.13], [.126,.917,.104], [.078,.907,.089], [.055,.901,.105]]
    const edges = compact
      ? [[-1,0,.67],[-.65,-.001,.56],[-.62,-.006,.015],[.69,-.005,.014],[.72,-.001,.58],[1,0,.49]]
      : [[-1,-.027,.009],[-1,-.001,.17],[-.94,0,.65],[-.72,0,.52],[-.62,-.005,.009],
          [.62,-.005,.008],[.73,-.001,.011],[.79,0,.56],[1,0,.46],[1,-.027,.009]]
    for (let blade = 0; blade < 20; blade++) {
      const base = blade * PI / 10
      const inset = blade % 2
      grid(edges.length-1, sections.length-1, (i,j) => {
        const [radius, x, half] = sections[j]
        const [edge, depth, shade] = edges[i]
        const t = (.245-radius)/.19
        const root = Math.min(1, Math.max(0, (.185-radius)/.08)) * inset
        const a = base + (inset ? .05 : -.05) * t * t + edge * half * (1 - .18*t)
        const value = shade * (1 - root * .985)
        vertex((x+depth-root*.012)*side, radius*cos(a), radius*sin(a), value, shade>.2 ? alloy : black)
      })
    }
    ring([[.867,.067,.018],[.899,.066,.028],[.905,.06,.04],[.906,.034,.025],
      [.914,.032,.011],[.916,0,.014]], black, compact ? 16 : 28)
    for (let j = 0; j < 5; j++) {
      const a = j * 2 * PI / 5
      ring([[.906,.011,.1],[.908,.009,.006],[.909,0,.005]], black, 6, .048*cos(a), .048*sin(a))
    }

    // Fine polished monogram and ring on the centre cap.
    ring([[.916,.032,.21],[.918,.03,.87],[.919,.028,.72],[.917,.027,.02]], alloy, compact ? 16 : 28)
    function stroke(z0,y0,z1,y1) {
      const k = .00235 / Math.hypot(z1-z0,y1-y0)
      grid(1,1,(i,j) => {
        const z = i ? z1 : z0, y = i ? y1 : y0
        vertex(side*.919, y+(z1-z0)*k*(j*2-1), z-(y1-y0)*k*(j*2-1), .91, alloy)
      })
    }
    for (const mirror of [-1,1]) {
      stroke(.011*mirror,.025,0,.002)
      stroke(.024*mirror,.012,.01*mirror,-.023)
      stroke(.01*mirror,-.023,0,-.002)
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(finish, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({vertexColors:true, envMapIntensity:.85, side:T.DoubleSide})
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 finish;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nfinish=uv;')
    shader.fragmentShader = 'varying vec2 finish;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=finish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=finish.y;')
  }
  return wheels.map(z => {
    const axle = new T.Mesh(geo, mat)
    axle.position.set(0, .343, z)
    group.add(axle)
    return axle
  })
}
