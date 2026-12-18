import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { GroundHeight } from './snowTerrain'

// Local -X is the prow. Keep tracks, contact and geometry in the same frame.
export const sleigh = { x: -3.9, z: 8.53, yaw: -.92, scale: .87 }
export const railSpacing = .562
// Compress a narrow patch beneath the runners on the fresh, non-uniform snow
// grid. Feather the shoulders; the terrain sampler reads these same vertices.
export function prepareSleighBed({axis,heights,height}: {axis:number[]; heights:number[]; height:GroundHeight}) {
  const level = height(sleigh.x,sleigh.z)
  const c = Math.cos(sleigh.yaw), s = Math.sin(sleigh.yaw)
  for (let j=0;j<axis.length;j++) {
    const dz = axis[j]-sleigh.z
    if (Math.abs(dz)>2.7) continue
    for (let i=0;i<axis.length;i++) {
      const dx = axis[i]-sleigh.x
      const along = Math.max(0, Math.abs(dx*c-dz*s)-1.15)
      const across = Math.max(0, Math.abs(dx*s+dz*c)-.5)
      const t = Math.min(1,Math.max(0,(Math.hypot(along,across)-.69)/.62))
      if (t===1) continue
      const k = j*axis.length+i
      heights[k] = level + (heights[k]-level)*t*t*(3-2*t)
    }
  }
}

export const sleighLamps = [-.62,.62].map(z => {
  const [x,w] = toField(-.946,z)
  return {x,z:w}
})
export function toField(x: number, z: number) {
  const c = Math.cos(sleigh.yaw)*sleigh.scale, s = Math.sin(sleigh.yaw)*sleigh.scale
  return [sleigh.x+c*x+s*z, sleigh.z-s*x+c*z]
}

const red = '#b73a3a', gold = '#e1b363', cream = '#f5e9d6', pine = '#2f5d4c'
const snow = '#f3f8ff', cherry = '#a62a2e', ribbon = '#e4b469'
const layers = [
  {x:.424,z:.268,w:.51,d:.489,h:.46,paper:pine,wrap:cream},
  {x:.424,z:-.268,w:.514,d:.49,h:.49,paper:red,wrap:gold},
  {x:.978,z:.268,w:.513,d:.496,h:.493,paper:cream,wrap:red},
  {x:.978,z:-.268,w:.513,d:.494,h:.5,paper:pine,wrap:gold},
]
export const parcels = [
  ...layers.map(box=>({...box,y:.52,bow:false})),
  {x:.415,z:.276,y:.98,w:.473,d:.454,h:.369,paper:'#c8b5e6',wrap:cream,bow:true},
  {x:.417,z:-.269,y:1.01,w:.484,d:.478,h:.413,paper:red,wrap:ribbon,bow:true},
  {x:.988,z:.263,y:1.013,w:.482,d:.47,h:.414,paper:pine,wrap:red,bow:true},
  {x:.966,z:-.261,y:1.02,w:.512,d:.49,h:.576,paper:cream,wrap:ribbon,bow:true},
]

type P = [number, number, number]
type XY = [number, number]

// One indexed batch. The finish channel distinguishes satin paint, metal,
// packed snow and lantern glass without extra material groups.
export function buildSleigh(height: GroundHeight) {
  const positions: number[] = [], normals: number[] = [], colors: number[] = []
  const indices: number[] = [], finish: number[] = []
  const base = height(sleigh.x,sleigh.z)/sleigh.scale
  const tint = new Color()
  const unit = new BoxGeometry()
  const soft = new RoundedBoxGeometry(1,1,1,1,.065)
  const bead = new SphereGeometry(1,8,5)
  function add(g: BufferGeometry, paint: string, kind = 0) {
    const offset = positions.length/3
    const {position:p,normal:n} = g.attributes
    tint.set(paint)
    for (let i=0; i<p.count; i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
      positions.push(x,y,z)
      normals.push(n.getX(i),n.getY(i),n.getZ(i))
      colors.push(tint.r,tint.g,tint.b)
      finish.push(kind)
    }
    for (let i=0; i<(g.index?.count ?? p.count); i++) indices.push(offset+(g.index?.getX(i) ?? i))
    g.dispose()
  }
  function box(at: P, size: P, paint: string, rounded=false, angle=0, kind=0) {
    add((rounded ? soft : unit).clone().scale(...size).rotateZ(angle).translate(...at),paint,kind)
  }
  function oval(at: P, size: P, paint=snow, kind=2) {
    add(bead.clone().scale(...size).translate(...at),paint,kind)
  }
  function tube(points: P[], r: number, paint: string, kind: number, count=points.length*2, sides=7) {
    const path = new CatmullRomCurve3(points.map(p=>new Vector3(...p)))
    add(new TubeGeometry(path,count,r,sides),paint,kind)
  }
  function panel(profile: Shape, depth: number, z: number, paint: string, bevel: number) {
    add(new ExtrudeGeometry(profile,{depth,curveSegments:3,bevelSegments:2,
      bevelSize:bevel,bevelThickness:bevel}).translate(0,0,z-depth/2),paint)
  }

  const top: XY[] = [[-.94,1.12],[-.875,1.21],[-.735,1.21],[-.63,1.08],[-.54,.958],
    [-.27,.907],[-.046,.94],[.247,1.135],[.58,1.289],[.93,1.365],[1.246,1.363],[1.43,1.304],[1.48,1.228]]
  const bottom: XY[] = [[1.48,1.228],[1.39,1.18],[1.32,.967],[1.236,.55],[1.18,.401],
    [1.06,.347],[.18,.347],[-.477,.347],[-.633,.394],[-.695,.506],[-.683,.78],[-.69,.993],
    [-.743,1.092],[-.826,1.126],[-.875,1.082],[-.85,1.04],[-.817,1.053]]
  const side = new Shape()
  side.moveTo(...top[0])
  side.splineThru(top.slice(1).map(([x,y])=>new Vector2(x,y)))
  side.splineThru(bottom.slice(1).map(([x,y])=>new Vector2(x,y)))
  side.bezierCurveTo(-.78,1.016,-.948,1.005,-.94,1.12)
  side.closePath()

  // A short curl flows into a straight bearing surface then turns up at the heel.
  const scroll: XY[] = [[-1.047,.304],[-.977,.322],[-.964,.407],[-1.073,.503],[-1.243,.523],
    [-1.388,.44],[-1.451,.273],[-1.403,.134],[-1.22,.049]]
  for (let i=1;i<=14;i++) scroll.push([-1.22+i*.18,.049])
  scroll.push([1.405,.064],[1.47,.106])

  function flake(x: number,y: number,z: number,rear=false) {
    for (let i=0; i<6; i++) {
      const a = i*Math.PI/3
      function stroke(u: number,v: number,len: number,tilt: number) {
        const piece = unit.clone().scale(.019,len,.014).rotateZ(tilt).translate(u,v,0).rotateZ(a)
        if (rear) piece.rotateY(Math.PI/2).rotateZ(-.163)
        add(piece.translate(x,y,z), '#f3d990',1)
      }
      stroke(0,.107,.216,0)
      for (const s of [-1,1]) {
        stroke(s*.024,.118,.072,-s*.745)
        stroke(s*.019,.17,.056,-s*.745)
      }
    }
  }

  function lamp(z: number) {
    // Same four-sided tapered panes and roof profile as the trail lights.
    const x = -.946
    function ring(y: number, h: number, a: number,b: number,paint: string,kind=1) {
      add(new CylinderGeometry(a,b,h,4).rotateY(Math.PI/4).translate(x,y,z),paint,kind)
    }
    ring(.769,.033,.128,.11,gold)
    ring(.89,.213,.133,.098,'#ffd48a',3)
    ring(1.008,.031,.139,.139,gold)
    ring(1.055,.071,.03,.139,gold)
    for (const i of [-1,1]) for (const j of [-1,1])
      box([x+i*.083,.89,z+j*.083],[.014,.222,.014],gold,false,-i*.107,1)
    add(new TorusGeometry(.035,.011,5,10).translate(x,1.113,z),gold,1)
  }

  for (const sign of [-1,1]) {
    const z = sign*.62, rail = sign*railSpacing
    panel(side,.069,z,red,.009)
    const line = (points: XY[], offset: number): P[] => points.map(([x,y])=>[x,y,offset])
    tube(line(top,z),.056,gold,1,43,9)
    tube(line(bottom,z),.05,gold,1,53,9)
    tube(top.map(([x,y],i)=>[x,y+.041+.007*Math.sin(i*2),z]),.049,snow,2,39)
    flake(.74,.822,sign*.669)
    tube(line(scroll,rail),.061,gold,1,66,9)
    oval([-1.047,.304,rail],[.06,.06,.06],gold,1)
    tube([[-1.407,.49,rail],[-1.3,.566,rail],[-1.147,.583,rail],[-1.019,.541,rail]],.032,snow,2,12)
    tube([[-1.235,.101,rail],[-.94,.116,rail],[-.68,.109,rail],[.24,.101,rail],[.58,.114,rail],
      [1.19,.11,rail],[1.386,.129,rail]],.028,snow,2,22)
    for (const end of [-1,1]) box([.29+end*.758,.214,rail],[.143,.373,.101],gold,false,end*.55,1)
    oval([1.48,1.228,z],[.055,.054,.055],gold,1)
    oval([-.94,1.12,z],[.055,.056,.055],gold,1)
    oval([-.817,1.053,z],[.05,.05,.05],gold,1)
    lamp(z)
  }

  box([.285,.389,0],[1.845,.101,1.197],cherry,true)
  box([.684,.475,0],[1.16,.09,1.186],cherry)
  box([-.624,.585,0],[.117,.39,1.198],red,true)
  box([-.628,.777,0],[.106,.04,1.21],gold,false,0,1)
  tube([[-.628,.808,-.6],[-.625,.814,-.4],[-.628,.799,.2],[-.625,.811,.6]],.043,snow,2,16)
  // Red seat, backrest and high, slightly flared tailboard.
  box([-.242,.553,0],[.635,.214,1.16],'#b32d32',true)
  box([-.218,.68,0],[.624,.083,1.152],'#d24440',true)
  box([.039,.841,0],[.15,.647,1.164],red,true,-.09)
  box([1.298,.865,0],[.086,.867,1.19],cherry,true,-.163)
  box([1.185,.371,0],[.081,.103,1.214],gold,false,0,1)
  tube([[1.38,1.266,-.61],[1.389,1.308,0],[1.38,1.266,.61]],.049,gold,1,16)
  tube([[1.38,1.313,-.62],[1.389,1.357,-.13],[1.381,1.344,.39],[1.38,1.316,.62]],.056,snow,2,18)
  flake(1.347,.88,0,true)

  for (const {x,y,z,w,h,d,paper,wrap,bow} of parcels) {
    const lid = .084, band = .072
    box([x,y+(h-lid)/2,z],[w,h-lid,d],paper,bow)
    box([x,y+h-lid/2,z],[w+.014,lid,d+.014],paper,bow)
    box([x,y+h/2,z],[band,h+.005,d+.019],wrap,false,0,1)
    box([x,y+h/2,z],[w+.019,h+.003,band],wrap,false,0,1)
    if (!bow) continue
    // Two curved satin loops and a central knot; keep covered lids flat.
    for (const sign of [-1,1]) {
      const loop = new TorusGeometry(1,.19,5,12).scale(.082,.046,.219)
        .rotateZ(sign*.45).rotateY(-.64)
        .translate(x+sign*.067,y+h+.058,z+sign*.05)
      add(loop,wrap,1)
    }
    oval([x,y+h+.036,z],[.049,.042,.047],wrap,1)
  }
  unit.dispose()
  soft.dispose()
  bead.dispose()

  for (let i=1; i<positions.length; i+=3) positions[i] += base
  return new BufferGeometry()
    .setAttribute('position',new Float32BufferAttribute(positions,3))
    .setAttribute('normal',new Float32BufferAttribute(normals,3))
    .setAttribute('color',new Float32BufferAttribute(colors,3))
    .setAttribute('finish',new Float32BufferAttribute(finish,1))
    .setIndex(indices)
}
