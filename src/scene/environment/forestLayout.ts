export type ForestKind = 'nearPine' | 'nearSpruce' | 'pine' | 'spruce' | 'young' | 'bare' | 'far' | 'shrub'
export type Seed = (seed: number) => () => number
type Plant = {
  kind: ForestKind
  x: number
  z: number
  height: number
  width: number
  yaw: number
  lean: number
  tint: number
}

export function forestLayout(compact: boolean, seed: Seed, avoidTrail: (x: number, z: number) => number) {
  const plants: Plant[] = []
  const occupied: {x: number; z: number}[] = []
  const style = seed(3294)
  function place(kind: ForestKind, x: number, z: number, height: number, optional = false) {
    const width = height * (.87 + style() * .29)
    const yaw = style() * Math.PI * 2
    const lean = (style() - .5) * .095
    const tint = style()
    occupied.push({x,z})
    if (!compact || !optional) plants.push({ kind, x, z, height, width, yaw, lean, tint })
  }

  // Frame the clearing from several azimuths, leaving the clock and lit windows in view.
  place('nearPine', -10.6, -2.1, 6.7)
  place('nearSpruce', 4.6, -4.4, 6.4)
  place('nearSpruce', -14.8, -9.8, 7.6)
  place('nearPine', 11, 6, 6.1)
  place('nearSpruce', -6, 12, 7.2)
  place('nearPine', 2, -15, 5.7)
  place('bare', -9.8, -.6, 4.7)
  place('bare', 3.4, -7.8, 3.7)
  place('pine', -12.4, -7, 5.4)
  place('spruce', -18.6, -15, 6.3)
  place('spruce', -3, -17, 4.6)
  place('pine', 6.8, -12, 5.2)

  for (const [x,z,h] of [[-8.7,-2,.97],[-11.8,-5,1.32],[-12.6,-10,1.05],[3.55,-3,1.25],
    [5.6,-8,2.1],[-3.7,-13,1.55],[-15,-12,2.4],[7,7,1.9],[-8,9,2],[1,12,1.5]]) {
    place('young', x, z, h)
  }
  for (const [x,z,h] of [[-6.85,1.8,.55],[-7.55,1.4,.79],[-8.8,-2,.56],[-8,-5.3,.48],
    [-10.7,-8.6,.65],[3.25,-.95,.55],[3.7,-1.4,.7],[3.3,-5.8,.58],[-3.3,-11,.55],
    [-11.6,-18,.53],[6,6,.62],[-7,8,.71],[.5,10,.6]]) place('shrub', x, z, h)

  // Low trees soften the two ends of the village without crossing its facade.
  place('spruce', -21.9, -28.4, 5.3)
  place('young', -21.4, -26.5, 1.85)
  place('pine', -23.7, -31.7, 4.6)
  place('spruce', -3.9, -28, 5.6)
  place('young', -4.65, -26.4, 2.1)
  place('pine', -2.2, -26.6, 4.3)
  place('young', -2.4, -24, 1.6)
  for (let i=0; i<12; i++) {
    place('far', -21+i*1.46, -38.5-Math.sin(i*3.7), 5.1+Math.sin(i*2.4)*1.85, i%3 === 1)
  }

  // Satellite trees share a grove centre. Reserve space even for culled satellites
  // so spacing decisions are identical across viewport changes.

  for (const distant of [false,true]) {
    const random = seed(distant ? 9804 : 2407)
    const groups = distant ? 46 : 24
    for (let i = 0; i < groups; i++) {
      const angle = (i + random() * .83) * Math.PI * 2 / groups
      const radius = distant ? 32 + random()*12 : 19 + random()*7
      const count = 3 + Math.floor(random() * (distant ? 7 : 5))
      for (let j = 0; j < count; j++) {
        const a = random() * Math.PI * 2
        const r = j ? 1.2 + random()*4.5 : 0
        const z = Math.cos(angle)*radius + Math.cos(a)*r
        const x = avoidTrail(Math.sin(angle)*radius + Math.sin(a)*r, z)
        const slope = (2-x)/(14-z)
        if (z < -4 && z > -26 && slope > .16 && slope < .6) continue
        if (occupied.some(p => Math.hypot(p.x-x,p.z-z) < (distant ? 1.25 : 1.93))) continue

        const choice = random()
        const kind = distant ? 'far' : choice < .1 ? 'bare' : choice < .3 ? 'young' : choice < .61 ? 'pine' : 'spruce'
        const height = kind === 'young' ? 1.4 + random()*1.5 : (3.2 + random()*3.6) * (kind === 'spruce' ? 1.22 : 1)
        place(kind, x, z, height, j % 3 === 2)
      }
    }
  }
  // Append after the seeded groves to keep their layout and tint unchanged.
  place('shrub', -2.48, 10.42, .55)
  return plants
}
