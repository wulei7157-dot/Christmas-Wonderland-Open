import { CanvasTexture } from 'three'
import { seededRandom } from '../layout'
import { festivalBenches, festivalDrift, festivalEdge, festivalLights, snowman, trailFences, trailLamps, trailSection, waymark } from './snowTerrain'
import { railSpacing, sleigh } from './sleigh'
import { village } from './village'
import type { forestLayout } from './forestLayout'

// One static, mipmapped mask over x [-21,6], z [-37,12].
// R = compacted snow and hollows, G = snow ridges, B = lamp spill.
export function makeTrailMap(compact: boolean, trees: ReturnType<typeof forestLayout>) {
  const canvas = document.createElement('canvas')
  const scale = compact ? 24 : 40
  canvas.width = 27 * scale
  canvas.height = 49 * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.translate(21,37)
  ctx.fillStyle = 'black'
  ctx.fillRect(-21,-37,27,49)
  const random = seededRandom(132)
  ctx.globalCompositeOperation = 'lighter'
  for (let row = 0; row < 32*scale; row++) {
    const z = row/scale - 28
    const {x,width} = trailSection(z)
    const fade = Math.min(1,(z+26)/3,(2.7-z)/1.6)
    if (fade <= 0) continue
    ctx.globalAlpha = fade
    const left = x-width + .057*Math.sin(z*9) + .022*Math.cos(z*21) + random()*.025
    const right = x+width + .045*Math.sin(z*13) + .09*Math.sin(z*4) - random()*.025
    const ramp = ctx.createLinearGradient(left-.42,0,right+.42,0)
    for (const [stop,color] of [[0,'black'],[.085,'#008800'],[.14,'#302200'],[.22,'#850000'],
      [.5,'#690000'],[.79,'#820000'],[.88,'#252500'],[.93,'#007700'],[1,'black']] as const) {
      ramp.addColorStop(stop,color)
    }
    ctx.fillStyle = ramp
    ctx.fillRect(left-.42,z,right-left+.84,1/scale)
  }
  function oval(x: number,z: number,w: number,h: number,color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x,z,w,h,0,0,Math.PI*2)
    ctx.fill()
  }
  for (let i=0,z=1.85; z > -13; i++,z-=.36+random()*.15) {
    const slope = (trailSection(z+.1).x-trailSection(z-.1).x)*5
    ctx.save()
    ctx.translate(trailSection(z).x + .22*Math.cos(z*1.7) + (i%2 ? .1 : -.1),z)
    ctx.rotate(-Math.atan(slope) + (random()-.5)*.36)
    ctx.globalAlpha = .45+random()*.5
    oval(0,.01,.069,.144,'#005500')
    oval(0,-.052,.064,.083,'#bb0000')
    oval(0,.07,.05,.047,'#a00000')
    ctx.restore()
  }
  // A short return trail meets the original claw marks by the gifts.
  for (const [x,z] of [[-3.43,2.47],[-3.57,2.19],[-3.91,2.13],[-4.04,1.87],[-4.31,1.74]]) {
    ctx.save()
    ctx.translate(x,z)
    ctx.rotate(-.74+random()*.3)
    ctx.globalAlpha = .8
    oval(0,.033,.069,.058,'#b00000')
    for (const toe of [-1,0,1]) oval(.061*toe,-.069+.024*Math.abs(toe),.022,.044,'#b00000')
    ctx.restore()
  }
  // Soft contact below posts, baked once rather than using a shadow map.
  ctx.globalAlpha = 1
  for (const {x,z} of [...trailFences.flat(),waymark,...trailLamps]) {
    const shade = ctx.createRadialGradient(x,z,0,x,z,.42)
    shade.addColorStop(0,'#ff0000')
    shade.addColorStop(.41,'#870000')
    shade.addColorStop(1,'black')
    ctx.fillStyle = shade
    ctx.fillRect(x-.42,z-.42,.84,.84)
  }
  for (const {x,z} of trailLamps) {
    const cx = x + .24*Math.sign(trailSection(z).x-x)
    const glow = ctx.createRadialGradient(cx,z,0,cx,z,1.55)
    glow.addColorStop(0,'#0000ff')
    glow.addColorStop(.32,'#000097')
    glow.addColorStop(.64,'#00002b')
    glow.addColorStop(1,'black')
    ctx.fillStyle = glow
    ctx.fillRect(cx-1.55,z-1.55,3.1,3.1)
  }
  // The original trail fades into a fork at the first two porches.
  ctx.lineCap = 'round'
  for (const [x,z] of [[-18,-27],[-11.5,-28],[-8.7,-25.1],[-9,-32]]) {
    ctx.beginPath()
    ctx.moveTo(-11.52,-24.5)
    ctx.quadraticCurveTo(-11.7,z+.75,x,z)
    for (const width of [1.13,.95,.8,.63]) {
      ctx.lineWidth = width
      ctx.strokeStyle = '#180000'
      ctx.stroke()
    }
  }
  for (const {x,z,yaw} of village) {
    const px = x+1.75*Math.sin(yaw), pz = z+1.75*Math.cos(yaw)
    const light = ctx.createRadialGradient(px,pz,0,px,pz,1.52)
    light.addColorStop(0,'#0000ce')
    light.addColorStop(.53,'#000037')
    light.addColorStop(1,'black')
    ctx.fillStyle = light
    ctx.fillRect(px-1.52,pz-1.52,3.04,3.04)
  }
  // Blend packed snow into the trail's fading end without darkening it twice.
  const field = ctx.getImageData(11*scale,37*scale,16*scale,12*scale)
  for (let row=0; row<field.height; row++) for (let col=0; col<field.width; col++) {
    const x = col/scale-10, z = row/scale
    const edge = festivalEdge(x,z)
    const fade = Math.max(0, Math.min(1,(Math.hypot(x,z)-2.35)*1.6,z-.38))
    const packed = Math.max(0, Math.min(1,(.12-edge)*2))
    const k = (row*field.width+col)*4
    field.data[k] = Math.max(field.data[k], fade*packed*(104+9*Math.sin(x*2-z)*Math.cos(z*3)))
    field.data[k+1] += 330*festivalDrift(x,z)
  }
  ctx.putImageData(field,11*scale,37*scale)
  // Broad, low-opacity ambient shade around a tighter base contact.
  // Local transforms also let the furniture footprints follow their yaw.
  function shade(x: number,z: number,rx: number,rz: number,strength: number) {
    ctx.save()
    ctx.translate(x,z)
    ctx.scale(rx,rz)
    const shadow = ctx.createRadialGradient(0,0,0,0,0,1)
    shadow.addColorStop(0,'red')
    shadow.addColorStop(.46,'#890000')
    shadow.addColorStop(1,'black')
    ctx.globalAlpha = strength
    ctx.fillStyle = shadow
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  shade(snowman.x,snowman.z,.56,.52,.92)
  shade(snowman.x+.15,snowman.z-.06,1.08,.78,.43)
  for (const {kind,x,z,width,yaw} of trees) {
    if (kind !== 'shrub') continue
    ctx.save()
    ctx.translate(x,z)
    ctx.rotate(-yaw)
    shade(0,0,width*1.38,width*1.16,.72)
    ctx.restore()
  }
  for (const {x,z} of festivalLights) {
    const glow = ctx.createRadialGradient(x,z,0,x,z,.94)
    glow.addColorStop(0,'#0000ba')
    glow.addColorStop(.45,'#000035')
    glow.addColorStop(1,'black')
    ctx.fillStyle = glow
    ctx.fillRect(x-1,z-1,2,2)
    shade(x,z,.23,.22,.95)
  }
  for (const {x,z,yaw} of festivalBenches) {
    ctx.save()
    ctx.translate(x,z)
    ctx.rotate(-yaw)
    for (const u of [-.7,.7]) for (const v of [-.18,.18]) {
      shade(u,v,.25,.21,.85)
    }
    shade(0,-.055,1.34,.66,.56)
    ctx.restore()
  }

  // Two short trails meet just inside the entrance. Alternate left and right boots.
  function steps(count: number, point: (t: number) => number[]) {
    for (let i=0; i<count; i++) {
      const t = i/(count-1)
      const [x,z] = point(t)
      const [nextX,nextZ] = point(t+.02)
      const side = i%2 ? 1 : -1
      ctx.save()
      ctx.translate(x,z)
      ctx.rotate(Math.atan2(nextX-x,z-nextZ))
      ctx.translate(side*.096,0)
      ctx.rotate(side*.14)
      oval(0,0,.075,.14,'#003600')
      oval(0,-.04,.066,.078,'#770000')
      oval(0,.075,.052,.043,'#660000')
      ctx.restore()
    }
  }
  steps(10,t => [-3.23+3.8*t,2.24+.32*t+1.08*Math.sin(Math.PI*t)])
  steps(9,t => [-3.26-2.69*t+.24*Math.sin(Math.PI*t),2.77+3.87*t])
  steps(5,t => [1.05+1.58*t,2.85-.94*t*t])
  // Static contact and parallel runner impressions in the existing ground mask.
  ctx.save()
  ctx.translate(sleigh.x,sleigh.z)
  ctx.rotate(-sleigh.yaw)
  ctx.scale(sleigh.scale,sleigh.scale)
  for (const side of [-1,1]) {
    const z = side*railSpacing
    shade(.1,z,1.56,.19,.52)
    const track = ctx.createLinearGradient(-1.32,0,3.13,0)
    track.addColorStop(0,'black')
    track.addColorStop(.06,'#980000')
    track.addColorStop(.56,'#660000')
    track.addColorStop(1,'black')
    ctx.fillStyle = track
    ctx.fillRect(-1.32,z-.05,4.45,.1)
    ctx.fillStyle = '#002300'
    ctx.fillRect(-1.15,z+.049,3.85,.032)
    const glow = ctx.createRadialGradient(-.95,z,0,-.95,z,.88)
    glow.addColorStop(0,'#00004c')
    glow.addColorStop(1,'black')
    ctx.fillStyle = glow
    ctx.fillRect(-1.83,z-.88,1.76,1.76)
  }
  shade(.18,0,1.93,1.16,.66)
  ctx.restore()
  const map = new CanvasTexture(canvas)
  map.flipY = false
  return map
}
