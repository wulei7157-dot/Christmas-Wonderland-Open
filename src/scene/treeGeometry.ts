import { BufferGeometry, Color, Float32BufferAttribute, Object3D, Vector3 } from 'three'
import { orientAlong } from './instances'
import type { Instance } from './instances'
import { branchRadius, CROWN_Y, seededRandom, TAU } from './layout'

export function needleSpray() {
  const random = seededRandom(242)
  const positions: number[] = []
  const colors: number[] = []
  const color = new Color()

  for (let index = 0; index < 20; index++) {
    const t = (index + random()) / 20
    const angle = index * 2.39996 + random() * 0.36
    const spread = (0.17 + random() * 0.15) * (1 - 0.62 * t)
    const end = new Vector3(Math.cos(angle) * spread, t + 0.16 + random() * 0.16, Math.sin(angle) * spread)
    const base = new Vector3(0, t, 0)
    const side = new Vector3(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(0.024 * (1 - 0.48 * t))
    const middle = base.clone().lerp(end, 0.39)
    const bright = 0.62 + random() * 0.38
    for (const point of [base, middle.clone().add(side), end, base, end, middle.clone().sub(side)]) {
      positions.push(point.x, point.y, point.z)
      color.setScalar(point === end ? bright : bright * 0.75)
      colors.push(color.r, color.g, color.b)
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

const foliageColors = ['#1e4b38', '#2b5941', '#305d48', '#214836', '#17372d', '#38674d', '#4c7158', '#1e4436']

export function growPine() {
  const random = seededRandom(944)
  const needles: Instance[] = []
  const wood: Instance[] = []
  const object = new Object3D()
  const layers = 16

  function twig(start: Vector3, direction: Vector3, length: number, width: number) {
    const center = start.clone().addScaledVector(direction, length * 0.5)
    wood.push({ matrix: orientAlong(object, center, direction, width, length) })
  }

  function spray(start: Vector3, direction: Vector3, length: number, width: number) {
    needles.push({
      matrix: orientAlong(object, start, direction, width, length),
      color: foliageColors[Math.floor(random() * foliageColors.length)],
    })
  }

  for (let layer = 0; layer < layers; layer++) {
    const level = layer / (layers - 1)
    const height = 0.99 + level * 4.39
    const branches = Math.round(16 - level * 9)

    for (let index = 0; index < branches; index++) {
      const angle = index * TAU / branches + layer * 2.39996 + (random() - 0.5) * 0.33
      const outward = new Vector3(Math.cos(angle), 0, Math.sin(angle))
      const sideways = new Vector3(-outward.z, 0, outward.x)
      const startHeight = height + (random() - 0.5) * (0.22 - 0.11 * level)
      const length = branchRadius(height) * (0.82 + random() * 0.25)
      const bow = (random() - 0.5) * 0.42
      const droop = 0.2 + random() * 0.43
      const base = new Vector3(0, startHeight, 0)
      const tip = base.clone().addScaledVector(outward, length * 0.91)
      tip.y += (0.14 - droop * 0.44) * length
      const backbone = tip.clone().sub(base)
      twig(base, backbone.clone().normalize(), backbone.length(), 0.008 + length * 0.009)

      const joints = Math.round(5 + length * 5)
      for (let joint = 1; joint <= joints; joint++) {
        const t = joint / (joints + 1)
        const station = base.clone().addScaledVector(outward, t * length)
        station.addScaledVector(sideways, Math.sin(t * Math.PI) * bow * length)
        station.y += length * (0.15 * t - droop * t * (1.18 - t))
        const taper = (0.48 + length * 0.39) * (0.76 + 0.41 * Math.sin(t * Math.PI))

        for (const side of [-1, 1]) {
          const fan = outward.clone().multiplyScalar(0.61 + random() * 0.31)
            .addScaledVector(sideways, side * (0.42 + random() * 0.64))
          fan.y = (random() - 0.37) * 0.68
          fan.normalize()
          const fanLength = taper * (0.18 + random() * 0.19) * (1 - 0.47 * t)
          spray(station, fan, fanLength + 0.1, taper * (0.24 + random() * 0.24))
          const outer = station.clone().addScaledVector(fan, fanLength * 0.63)
          fan.y += 0.28 + random() * 0.34
          spray(outer, fan.normalize(), fanLength * 0.67 + 0.09, taper * 0.32)
        }

        const upright = outward.clone().addScaledVector(sideways, (random() - 0.5) * 0.41)
        upright.y = 0.25 + random() * 0.94
        spray(station, upright.normalize(), taper * (0.23 + random() * 0.25), taper * 0.44)
        if (t < 0.7) {
          upright.y += 0.45
          spray(station, upright.normalize(), taper * (0.34 + random() * 0.24), taper * 0.55)
        }
      }
    }
  }

  for (let index = 0; index < 48; index++) {
    const angle = index * 2.39996
    const y = CROWN_Y - (index / 48) * 0.69
    const direction = new Vector3(Math.cos(angle) * 0.64, 0.44 + random() * 0.5, Math.sin(angle) * 0.64)
    spray(new Vector3(0, y, 0), direction.normalize(), 0.14 + random() * 0.23, 0.17)
  }

  return { needles, wood }
}
