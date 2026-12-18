// Centres at four-unit intervals, starting at z = 2. Width is the half-width.
const bends = [-3.39, -5.58, -4.55, -5.20, -7.95, -7.82, -10.8, -12]

export function trailSection(z: number) {
  const u = Math.max(0, Math.min(bends.length - 1, (2 - z) / 4))
  const i = Math.min(bends.length - 2, Math.floor(u))
  const t = u - i
  const a = bends[i], b = bends[i+1]
  const m = (b - (bends[i-1] ?? a)) / 2
  const n = ((bends[i+2] ?? b) - a) / 2
  const x = a + t * (m + t * (3*(b-a) - 2*m - n + t*(2*(a-b) + m + n)))
  const width = 1.06 + .12*Math.sin(z*1.23) + .08*Math.cos(z*2.37) + .25*Math.exp(-z*z/12)
  return { x, width }
}

export function verge(z: number, side: number, offset = .23) {
  const { x, width } = trailSection(z)
  return x + side * (width + offset)
}

export const trailLamps = [
  [1.18,-1,.93], [-2.4,1,.78], [-5.25,-1,.81], [-8.2,1,.84],
  [-10.1,-1,.84], [-13.8,1,.85], [-18.3,-1,.84], [-22.1,1,.88],
].map(([z,side,scale]) => ({ x: verge(z,side), z, scale }))

export const trailFences = [
  [-1,-.42,-1.62,-2.82,-3.84], [1,-4,-5.28,-6.42],
  [-1,-6.4,-7.4,-8.45,-9.36], [1,-11.1,-12.48,-13.1], [1,-15.2,-16.6,-17.8],
].map(([side,...depths]) => depths.map(z => ({ x: verge(z,side,.31), z })))

export const waymark = { x: -6.05, z: 1.38 }

// Move only trunks within the corridor or the 10 x 8 clearing at the end.
export function forestX(x: number, z: number) {
  if (z < -20 && z > -37 && x > -21 && x < -5) {
    return x < -12 ? -21 - (x+21)*.55 : -5 + (-5-x)*.55
  }
  if (z > -9 || z < -30) return x
  const center = z <= -22 ? -12 : trailSection(z).x
  const gap = z <= -22 ? 5 : 2.55
  const distance = Math.abs(x - center)
  if (distance >= gap) return x
  return center + (x < center ? -1 : 1) * (gap + (gap-distance)*.65)
}


const floor = -0.018

function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

function snowNoise(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z)
  const u = smooth(x - ix), v = smooth(z - iz)
  function hash(a: number, b: number) {
    const key = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ 9131
    const mixed = Math.imul(key ^ (key >>> 13), 1274126177)
    return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967295
  }
  const a = hash(ix, iz) * (1 - u) + hash(ix + 1, iz) * u
  const b = hash(ix, iz + 1) * (1 - u) + hash(ix + 1, iz + 1) * u
  return a * (1 - v) + b * v
}

export function snowHeight(x: number, z: number) {
  const radius = Math.hypot(x, z)
  const clear = smooth((radius - 2.85) / 4.8)
  const base = snowNoise(12.8 + x * 0.12 + z * 0.043, -4.8 + z * 0.18) - 0.52
  const pockets = snowNoise(z * 0.25 - x * 0.08, x * 0.31 + 9.25)
  const drifts = Math.max(0, pockets - 0.36) ** 2 * 0.50
  const shelves = snowNoise(x * 0.41 + z * 0.24, z * 0.39 - 24.8) - 0.5
  const trail = trailSection(z)
  const edge = Math.abs(x-trail.x) - trail.width
  // Let broad wind-shaped hills rise outside the clearing, leaving a shallow
  // channel along the road and a common foundation beneath the entire village.
  const outer = smooth((radius-4.3)/6.5)
  const valley = smooth((4-z)/4) * (1-smooth((edge-.25)/3.8))
  const village = smooth((-z-17)/6) * smooth((41+z)/4) * (1-smooth((Math.abs(x+12)-9)/5))
  const climb = smooth((-z-4.3)/19.7) * (1-smooth((Math.abs(x+12)-10)/6)) * smooth((46+z)/9)
  const rolling = snowNoise(x*.086+4.6, z*.076+12.3)
  const ripple = snowNoise(x*.18-z*.061, z*.153+6.2)
  const hills = (.34 + 1.95*smooth((radius-7)/21)) * (.14 + 1.26*rolling**2)
  const relief = outer * (hills + .52*ripple**2) * (1-valley)
  const crust = clear * (base*.39 + drifts + shelves*.135)
  const approach = smooth((-z-3)/5) * smooth((25+z)/6) * (1-smooth((Math.abs(x+10)-3)/6))
  const ground = floor + .98*climb*(1-.53*approach)
    + (1-village)*(relief*(1-.91*approach) + crust*(1-.72*outer*valley))
  if (z > 3 || z < -27 || radius < 2.85 || edge > 3) return ground
  const fade = smooth((3-z)/2) * smooth((z+27)/4) * smooth((radius-2.85)/.7)
  const bank = (.11 + .24*pockets) * Math.exp(-4*(edge-.42)**2)
  return ground + fade * (1-village) * (bank - .052*smooth(-edge/.55))
}

export const snowLantern = { x: -3.06, z: -1.28, flameHeight: 0.237 } as const

export const snowClaws = [
  { x: -3.15, z: 2.74, heading: 2.50, strength: 0.98 },
  { x: -2.94, z: 2.47, heading: 2.39, strength: 0.94 },
  { x: -2.63, z: 2.22, heading: 2.32, strength: 0.87 },
  { x: -2.45, z: 1.89, heading: 2.41, strength: 0.79 },
  { x: -2.09, z: 1.70, heading: 2.15, strength: 0.65 },
  { x: -1.92, z: 1.45, heading: 1.97, strength: 0.41 },
  { x: -1.65, z: 1.38, heading: 1.82, strength: 0.19 },
] as const

export const snowman = { x: -6.59, z: 2.79, yaw: .73 }
export const festivalBenches = [
  { x: -6.38, z: 7.25, yaw: 2.42 },
  { x: 3.33, z: 1.26, yaw: -1.14 },
]
export const festivalLights = [
  { x: -5.44, z: 8.47, scale: .44 },
  { x: 2.96, z: 1.92, scale: .38 },
]

// Shift the far end of the clearing west while keeping the tree on the north rim.
export function festivalEdge(x: number, z: number) {
  const v = (z-5.02)/5.01
  const u = (x+1.98+.69*v)/5.86
  const a = Math.atan2(v,u)
  const east = .58*Math.exp(-((x-3.38)**2 + (z-1.4)**2)/3.5)
  return 5.01*(Math.hypot(u,v)-1) - east + .16*Math.sin(3*a+.7)
    + .115*Math.cos(5*a) + .054*Math.sin(9*a)
}

export function festivalDrift(x: number, z: number) {
  if (z <= .5 || z > 12 || x < -10 || x > 6) return 0
  const inlet = smooth((Math.abs(x+3.39)-.92)/.65) + smooth((z-2.75)/.7)
  const open = Math.min(1,inlet)*smooth((z-.5)/1.7)*smooth((Math.hypot(x,z)-2.85)/.81)
  const edge = festivalEdge(x,z)
  if (edge < -1.7 || edge > 2.1) return 0
  const pockets = snowNoise(x*.63+6,z*.72)
  const wind = snowNoise(x*.34-z*.13,z*.41)
  const offset = .13 + .29*(wind-.5)
  const width = .52 + .42*pockets
  const bank = Math.exp(-(((edge-offset)/width)**2))
  // Long, wind-loaded shoulders separated by shallow saddles.
  const load = smooth((wind+.36*pockets-.42)/.52)
  return open*bank*(.155+.24*load+.092*pockets)
}

export type GroundHeight = (x: number, z: number) => number
type Root = { x: number; z: number; height: number }

// Sample once per viewport class. Props and the ground share PlaneGeometry's
// actual diagonal, including where the grid spreads out into the forest.
export function snowSurface(compact: boolean, trees: Root[]) {
  const divisions = compact ? 120 : 152
  const n = divisions+1
  const axis = Array.from({length:n}, (_,i) => {
    const t = 2*i/divisions-1
    return Math.fround(74*Math.sign(t)*Math.abs(t)**1.43)
  })
  const heights = axis.flatMap(z => axis.map(x => snowHeight(x,z) + festivalDrift(x,z)))
  const cell = (x: number) => Math.max(0, Math.min(divisions-1,
    Math.floor((1+Math.sign(x)*(Math.abs(x)/74)**(1/1.43))*divisions/2)))

  for (const {x,z,height} of trees) {
    if (height < 2.5 || Math.hypot(x,z) > 31) continue
    const radius = Math.min(2.25, .92+height*.18)
    for (let j=cell(z-radius); j<=cell(z+radius)+1; j++) {
      for (let i=cell(x-radius); i<=cell(x+radius)+1; i++) {
        const d = Math.hypot(axis[i]-x, axis[j]-z)
        const fade = smooth((Math.hypot(axis[i],axis[j])-4.3)/2)
        heights[j*n+i] += .16*fade*smooth(1-d/radius)
      }
    }
  }

  function height(x: number, z: number) {
    const i = cell(x), j = cell(z)
    const u = (x-axis[i])/(axis[i+1]-axis[i])
    const v = (z-axis[j])/(axis[j+1]-axis[j])
    const k = j*n+i
    if (u+v <= 1) return heights[k]*(1-u-v) + heights[k+1]*u + heights[k+n]*v
    return heights[k+n+1]*(u+v-1) + heights[k+n]*(1-u) + heights[k+1]*(1-v)
  }
  return {axis, heights, height}
}
