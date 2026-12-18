import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'
import type { ForestKind, Seed } from './forestLayout'

const tau = 2 * Math.PI

// Unit-height models. Baked gradients keep the snow, wood and needles in a
// single opaque indexed draw per species without adding lights or shadows.
export function forestGeometry(kind: ForestKind, seed: Seed) {
  const near = kind === 'nearSpruce' || kind === 'nearPine'
  const spruce = kind === 'nearSpruce' || kind === 'spruce'
  const young = kind === 'young'
  const random = seed(spruce ? 183 : young ? 452 : 726)
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const bark = new Color('#433741'), green = new Color(spruce ? '#254758' : '#21454b')
  const shade = new Color('#344968'), light = new Color(near ? '#b6d3ef' : '#93b4d9')
  const tint = new Color()

  function vertex(x: number, y: number, z: number, color: Color, value = 1) {
    positions.push(x,y,z)
    colors.push(color.r*value,color.g*value,color.b*value)
  }

  function connect(start: number, sides: number, fromPoint = false, toPoint = false) {
    for (let i = 0; i < sides; i++) {
      const a = start+i, b = start+(i+1)%sides
      if (!fromPoint) indices.push(a,b,a+sides)
      if (!toPoint) indices.push(b,b+sides,a+sides)
    }
  }

  function wood(from: Vector3, to: Vector3, base: number, end: number) {
    const axis = to.clone().sub(from).normalize()
    const u = new Vector3(1,0,0).cross(axis).normalize()
    const v = axis.clone().cross(u)
    const start = positions.length/3
    for (const center of [from,to]) {
      for (let i=0; i<5; i++) {
        const a = tau*i/5
        const radius = center === from ? base : end
        const p = center.clone().addScaledVector(u,Math.cos(a)*radius).addScaledVector(v,Math.sin(a)*radius)
        vertex(p.x,p.y,p.z,bark,.65+.37*Math.sin(a))
      }
    }
    connect(start,5)
  }

  // Sweep elliptical sections along a sagging bough. Snow follows its upper
  // surface, curling past the sides and thinning out before the green tips.
  function bough(origin: Vector3, angle: number, reach: number, drop: number, width: number,
    depth: number, snow: boolean, fine: boolean, brightness: number, bend = 0) {
    const sides = fine ? 8 : snow ? 5 : 4
    const stations = fine ? [0,.18,.43,.67,.84,.95,1] : [0,.42,.8,1]
    const dx = Math.cos(angle), dz = Math.sin(angle)
    for (const t of stations) {
      const start = positions.length/3
      const bulge = Math.sin(Math.PI*t) ** (snow ? .44 : .68)
      const radius = t === 1 ? 0 : bulge + (snow ? 0 : .36*(1-t))
      const y = origin.y - drop*(.32*t+.68*t*t)
      for (let i=0; i<sides; i++) {
        const a = tau*i/sides
        const up = Math.cos(a)
        const lateral = Math.sin(a)*width*radius + bend*t*t
        const lip = snow ? .19*Math.sin(9*t+2*a)*radius : .1*Math.cos(10*t+a)
        const surface = y + depth*radius*(up + lip)
        const color = snow ? tint.copy(shade).lerp(light, Math.max(0,.24+.74*up)*(.65+.35*bulge)) : green
        vertex(origin.x+dx*reach*t-dz*lateral, surface, origin.z+dz*reach*t+dx*lateral,
          color, brightness*(snow ? 1 : .64+.34*up))
      }
      if (t) connect(start-sides,sides,snow && t === stations[1],t === 1)
    }
  }

  function mound(x: number,y: number,z: number,r: number,h: number,berry = false) {
    const sides = berry ? 5 : 12
    for (const level of [-1,0,.52,.87,1]) {
      const start = positions.length/3
      const radius = r*Math.sqrt(1-level*level)
      for (let i=0; i<sides; i++) {
        const a = tau*i/sides
        const c = berry ? tint.set('#9c434e') : tint.copy(shade).lerp(light,Math.max(0,.32+.44*level))
        vertex(x+radius*Math.cos(a),y+h*level,z+radius*Math.sin(a)*.84,c,.83+.17*level)
      }
      if (level > -1) connect(start-sides,sides,level === 0, level === 1)
    }
  }

  // Each profile runs from the underside of the foliage up over a rolled
  // snow lip. Both surfaces follow the same lobes so no separate caps float.
  function canopy(y: number, radius: number, height: number, phase: number, shrub: boolean) {
    const sides = shrub ? 32 : 16
    // Radius, elevation and snow highlight (negative for exposed foliage).
    const profile = shrub
      ? [[0,-.22,-1],[.8,-.23,-1],[1,.12,-1],[.89,.23,-1],[.97,.26,.18],
        [1,.39,.44],[.91,.63,.74],[.69,.83,.89],[.37,.94,.97],[0,.93,.93]]
      : [[0,.05,-1],[.79,0,-1],[1,.13,-1],[.82,.25,-1],[.88,.31,.22],
        [.88,.53,.68],[.53,.83,.97],[0,1,1]]
    for (const [ring, [reach, up, frost]] of profile.entries()) {
      const start = positions.length/3
      for (let i = 0; i < sides; i++) {
        const a = tau*i/sides + phase
        const lobe = .65*Math.cos(4*a + phase) + .35*Math.sin(3*a - phase)
        const ripple = Math.sin(7*a + phase)
        const r = radius*reach*(1 + (shrub ? .19 : .23)*lobe + .064*ripple)
        const sag = shrub ? .21*lobe + .068*ripple : -.16*lobe + .045*ripple
        const lift = up + (shrub ? Math.sin(reach*2.4) : reach)*sag + (frost >= 0 ? .065*reach*Math.sin(5*a) : 0)
        const color = frost < 0 ? green : tint.copy(shade).lerp(light, frost)
        const value = (frost < 0 ? .72 + .28*up : .93) + reach*(.14*lobe + .07*Math.cos(a))
        vertex(r*Math.cos(a) + (shrub ? 0 : .035*Math.sin(phase)*up), y + height*lift, r*Math.sin(a)*(shrub ? .86 : 1), color, value)
      }
      if (ring) connect(start-sides, sides, ring === 1, ring === profile.length-1)
    }
  }

  function shrubCluster() {
    canopy(.07, .79, .55, .45, true)
    for (const a of [.37, 2.34, 4.63]) {
      const point = (r: number, h: number, turn: number) =>
        new Vector3(r*Math.cos(a+turn), h, .86*r*Math.sin(a+turn))
      const base = point(.44,.12,0)
      const bend = point(.78,.26,.07)
      const fork = point(.84,.36,.13)
      const tip = point(.855,.425,.23)
      wood(base,bend,.029,.022)
      wood(bend,fork,.022,.016)
      wood(fork,tip,.016,.009)
      wood(tip,point(.85,.43,.245),.009,0)
      for (const side of [-1,1]) {
        const leaf = point(.72,.18,.09)
        bough(leaf,a+side*.84,.25,.025,.078,.041,false,false,1.25)
      }
      for (const offset of [-.055,.046]) {
        const p = point(.856,.35+offset*.35,.13+offset)
        mound(p.x,p.y,p.z,.056,.053,true)
      }
    }
  }

  function sapling() {
    wood(new Vector3(0,-.06,0), new Vector3(0,.8,0), .035, .012)
    mound(0,-.009,0,.19,.047)
    canopy(.16,.371,.46,.3,false)
    canopy(.38,.316,.418,2.1,false)
    canopy(.602,.236,.428,4.7,false)
  }

  function conifer() {
    const count = near ? 44 : 32
    const root = spruce ? .18 : .29
    wood(new Vector3(0,-.06,0),new Vector3(0,1,0),.021,.002)
    mound(0,-.009,0,.116,.047)
    if (near) mound(.074,-.006,.042,.085,.032)
    for (let i=0; i<count; i++) {
      const t = i/count
      const angle = i*2.4 + random()*.58
      const y = root + t*(1-root) + (random()-.5)*.035
      const envelope = spruce ? (1-t)**.77 : (1-t)**.64*(.81+.24*Math.sin(5*t))
      const length = (spruce ? .167 : .264)*envelope*(.79+random()*.4)
      const width = length*(near ? .245 : .41)
      const depth = (near ? .033 : .047)*(1-.64*t)
      const drop = (spruce ? .099 : .14)*(1-t)*(.72+random()*.57) - .042*t
      const origin = new Vector3(0,y,0)
      const brightness = (.84+.16*t)*(.8+.39*random())
      const curve = (random()-.5)*length*.36
      bough(origin,angle,length,drop,width,depth,false,near,brightness,curve)
      if (near) {
        // Feather the outline with short, opaque sprays emerging from the branch.
        for (let j=0; j<9; j++) {
          const u = .19 + j*.082
          const side = j%2 ? 1 : -1
          const a = angle + side*(.42+.36*Math.sin(i*7+j))
          const x = Math.cos(angle)*length*u - Math.sin(angle)*curve*u*u
          const z = Math.sin(angle)*length*u + Math.cos(angle)*curve*u*u
          const base = y-drop*(.32*u+.68*u*u)
          const start = positions.length/3
          const span = width*(1.68+.57*Math.cos(j*3+i))
          for (const s of [-1,0,1]) {
            vertex(x-Math.sin(a)*s*width*.32,base+(1-Math.abs(s))*depth*.5,z+Math.cos(a)*s*width*.32,green,brightness)
          }
          for (const s of [-1,1]) {
            const tip = a+side*.78+s*.22
            vertex(x+Math.cos(tip)*span,base-depth*(1.36+.44*s),z+Math.sin(tip)*span,green,.42)
          }
          indices.push(start,start+1,start+3,start+1,start+2,start+4)
        }
        for (const side of [-1,1]) for (const u of [.33,.63]) {
          const branch = new Vector3(length*u,-drop*(.32*u+.68*u*u),curve*u*u)
            .applyAxisAngle(new Vector3(0,1,0),-angle).add(origin)
          bough(branch,angle+side*(.57+random()*.44),length*(.69-.32*u),drop*.66+depth*.55,
            width*.47,depth*.69,false,false,brightness)
        }
      }
      if (random() < (near ? .94 : .57)) {
        const cover = .81 + random()*.16
        origin.y += depth*1.21
        bough(origin,angle,length*cover,drop*cover*cover+depth*.21,width*1.18,
          depth*(.87+.45*random()),true,near,brightness,curve*cover*cover)
      }
    }
  }

  function winterBranches() {
    const foot = new Vector3(0,-.06,0)
    const trunk = (y: number) => new Vector3(.052*y*Math.sin(9*y),y,.028*y*Math.cos(13*y))
    let last = foot
    for (let i=1; i<=14; i++) {
      const next = trunk(i/14)
      wood(last,next,.025*(15-i)/14,.025*(14-i)/14)
      last = next
    }
    mound(0,0,0,.105,.054)
    for (let i=0; i<(15); i++) {
      const angle = i*2.4 + random()*.54
      const y = .24+i*.045
      const start = trunk(y)
      const r = .37*(1-y)*(.71+random()*.51)
      const elbow = start.clone().add(new Vector3(r*Math.cos(angle),.084,r*Math.sin(angle)))
      wood(start,elbow,.012,.006)
      for (const side of [-1,1]) {
        const a = angle+side*(.42+random())
        const tip = elbow.clone().add(new Vector3(.56*r*Math.cos(a),(.11+random()*.13)*(1),.56*r*Math.sin(a)))

        const fork = elbow.clone().lerp(tip,.55)
        fork.x += .05*r*Math.sin(i*12+a)
        fork.y -= .12*r
        wood(elbow,fork,.007,.004)
        wood(fork,tip,.004,.0004)
        const twig = fork.clone().add(new Vector3(-Math.sin(a)*r*.33,.09,Math.cos(a)*r*.33))
        wood(fork,twig,.003,0)
        wood(fork.clone().lerp(tip,.58),tip.clone().add(new Vector3(.053*Math.cos(a),-.023,.068*Math.sin(a))),.0025,0)
      }
      if (i%3 !== 1) {
        const snow = start.clone()
        snow.y += .014
        bough(snow,angle,r,-.084,.015,.012,true,false,.85)
      }
    }
  }

  function silhouette() {
    for (let layer=0; layer<5; layer++) {
      const y = layer*.166
      const start = positions.length/3
      for (let i=0; i<10; i++) {
        const a = tau*i/10+layer
        const r = (.21-.036*layer)*(i%2 ? .36 : 1.14)
        vertex(Math.cos(a)*r,y+.115*random(),Math.sin(a)*r,shade,.74)
      }
      vertex(.017*layer/5,y+.31,0,shade,1.08)
      for (let i=0; i<10; i++) {
        indices.push(start+i,start+(i+1)%10,start+10)
      }
    }
  }

  if (kind === 'far') silhouette()
  else if (kind === 'bare') winterBranches()
  else if (kind === 'shrub') shrubCluster()
  else if (young) sapling()
  else conifer()

  return new BufferGeometry()
    .setAttribute('position',new Float32BufferAttribute(positions,3))
    .setAttribute('color',new Float32BufferAttribute(colors,3))
    .setIndex(indices)
}
