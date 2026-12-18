import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute,
  IcosahedronGeometry, Matrix4, PlaneGeometry, Quaternion, Vector3,
} from 'three'

export const village = [
  { kind: 'loft', x: -14.0, z: -26.2, yaw: .69, wall: '#94433c', scale: 1.03 },
  { kind: 'cottage', x: -8.25, z: -25.7, yaw: -.32, wall: '#507186', scale: .94 },
  { kind: 'clock', x: -11.48, z: -29.45, yaw: .26, wall: '#d3b995', scale: 1 },
  { kind: 'lodge', x: -15.65, z: -30.7, yaw: .38, wall: '#936143', scale: 1.02 },
  { kind: 'loft', x: -7.64, z: -30.35, yaw: .16, wall: '#8b3934', scale: .99 },
  { kind: 'cottage', x: -18.92, z: -28.05, yaw: 1.03, wall: '#c8ad8e', scale: .87 },
  { kind: 'loft', x: -14.83, z: -34.65, yaw: .58, wall: '#486779', scale: .95 },
  { kind: 'lodge', x: -10.1, z: -34.4, yaw: -.05, wall: '#9d694a', scale: .92 },
] as const

const wood = '#583634', trim = '#efdbb3', snow = '#d1e4ff', slate = '#354059'
const gold = '#ffbd60'
const halfPi = Math.PI / 2
type XYZ = [number, number, number]

// Sweep a soft lip along the eave. A narrow return underneath hides the
// timber edge without thickening the entire slope or adding separate clumps.
function roofDrift(length: number, depth: number, pad: number, phase: number, compact: boolean) {
  const points: number[] = [], faces: number[] = []
  const run = length/2 + pad*1.1
  const sections = compact ? 3 : depth > 2 ? 7 : 4
  const stride = 8
  for (let j=0; j<=sections; j++) {
    const t = j/sections
    const z = (t-.5)*(depth+.41)
    const curl = .5 + .28*Math.sin(phase+z*5) + .22*Math.cos(phase-z*8)
    const roll = Math.abs(t-.5)**6 * 64
    const lip = run + pad*(.18+.47*curl)
    const load = pad*(.93+.23*curl-.28*roll)
    const sag = pad*(.52+.84*curl)
    points.push(
      -run, pad*.61, z,
      -run*.71, load*.9, z,
      run*.42, load+pad*.32*curl, z,
      lip-pad*.46, load*.94, z,
      lip+pad*.12, load*.28, z,
      lip, -sag*.69, z,
      lip-pad*.58, -sag, z,
      -run, -pad*.55, z)
    const start = j*stride
    if (j) for (let i=0; i<stride; i++) {
      const a = start+i, b = start+(i+1)%stride
      faces.push(a-stride,a,b,b,b-stride,a-stride)
    }
    if (j===0 || j===sections) for (let i=1; i<stride-1; i++) {
      if (j===0) faces.push(0,i,i+1)
      else faces.push(start,start+i+1,start+i)
    }
  }
  const sheet = new BufferGeometry()
  sheet.setAttribute('position',new Float32BufferAttribute(points,3))
  sheet.setIndex(faces)
  sheet.computeVertexNormals()
  const flat = sheet.toNonIndexed()
  sheet.dispose()
  return flat
}

// Expand shared primitives into one immutable vertex buffer, fine details last.
export function buildVillage(height: (x: number, z: number) => number, compact = false) {
  const box = new BoxGeometry().toNonIndexed()
  const facePanel = new PlaneGeometry().toNonIndexed()
  const mound = new IcosahedronGeometry(1)
  const log = new CylinderGeometry(1,1,1,6).toNonIndexed()
  const disk = new CylinderGeometry(1,1,1,20).toNonIndexed()
  const spire = new CylinderGeometry(.035,1,1,4).rotateY(Math.PI/4).toNonIndexed()
  const gable = new BufferGeometry()
  gable.setAttribute('position',new Float32BufferAttribute([-.5,0,0, .5,0,0, 0,1,0],3))
  gable.computeVertexNormals()
  const base: number[] = [], detail: number[] = []
  const lights: number[] = [], effects: number[] = []
  const origin = new Matrix4(), local = new Matrix4(), world = new Matrix4()
  const point = new Vector3(), normal = new Vector3(), tint = new Color()
  const moon = new Vector3(-.5,.82,.27).normalize()

  function part(shape: BufferGeometry, at: XYZ, scale: XYZ, color: string, rotation: XYZ = [0,0,0], fine = false) {
    local.compose(new Vector3(...at),new Quaternion().setFromEuler(new Euler(...rotation,'YXZ')),new Vector3(...scale))
    world.multiplyMatrices(origin,local)
    const { position, normal: normals } = shape.attributes
    const target = fine ? detail : base
    tint.set(color)
    for (let i=0; i<position.count; i++) {
      point.fromBufferAttribute(position,i).applyMatrix4(world)
      normal.fromBufferAttribute(normals,i).transformDirection(world)
      const shade = .48 + .42*Math.max(0,normal.dot(moon)) + .1*normal.y
      target.push(point.x,point.y,point.z,tint.r*shade,tint.g*shade,tint.b*shade,color===gold?1:0)
    }
  }
  function timber(at: XYZ, size: XYZ, color: string, fine=false) {
    part(box, at, size, color, [0,0,0], fine)
  }
  function effect(at: XYZ, size: number, phase=0) {
    point.set(...at).applyMatrix4(origin)
    lights.push(point.x,point.y,point.z)
    effects.push(size,phase)
  }
  function roof(x: number,y: number,z: number,w: number,d: number,rise: number,wall: string) {
    const angle = Math.atan2(rise,w/2)
    const length = Math.hypot(rise,w/2)
    const pad = w>.95 ? .145 : .077
    timber([x,y+rise+pad*1.03,z],[pad*1.56,pad*1.34,d+.34],snow)
    for (const side of [-1,1]) {
      part(gable,[x,y,z+side*d/2],[w,rise,1],wall,[0,side<0?Math.PI:0,0])
      const rotation: XYZ = [0,0,-side*angle]
      const center: XYZ = [x+side*w/4,y+rise/2,z]
      part(box,center,[length+pad*2,pad,d+.32],wood,rotation)
      const top: XYZ = [center[0]+side*pad*Math.sin(angle),center[1]+pad*Math.cos(angle),z]
      if (w<1) {
        part(box,top,[length+pad*2.2,pad*1.43,d+.36],snow,rotation)
        continue
      }
      const drift = roofDrift(length,d,pad,origin.elements[12]+side*1.8,compact)
      part(drift,top,[1,1,1],snow,[0,side<0?Math.PI:0,-angle])
      drift.dispose()
    }
  }
  function windowAt(x:number,y:number,z:number,w:number,h:number,face=0) {
    const s = Math.sin(face), c = Math.cos(face)
    function pane(dx:number,dy:number,out:number,width:number,tall:number,color:string,fine=false) {
      const flat = out > .018 && !fine
      const depth = out + (flat ? .017 : 0)
      part(flat ? facePanel : box,[x+dx*c+s*depth,y+dy,z-dx*s+c*depth],[width,tall,.034],color,[0,face,0],fine)
    }
    pane(0,0,.018,w+.105,h+.105,wood)
    pane(0,0,.041,w+.055,h+.055,trim)
    pane(0,0,.064,w,h,gold)
    pane(0,0,.087,.032,h,wood)
    pane(0,.04,.087,w,.035,wood)
    pane(0,-h/2-.052,.094,w+.18,.055,snow,true)
    if (face===0) effect([x,y,z+.14],1.15)
  }
  function porch(z:number) {
    timber([0,.58,z+.05],[.56,1.14,.12],wood)
    timber([0,.81,z+.118],[.275,.36,.024],gold)
    timber([0,.81,z+.14],[.027,.38,.022],wood,true)
    for (let i=0;i<3;i++) timber([0,.062-i*.071,z+.19+i*.16],[1.02,.19,.29],slate)
    for (const side of [-1,1]) timber([side*.43,.71,z+.48],[.073,1.23,.073],wood)
    roof(0,1.31,z+.29,.94,.64,.34,wood)
    timber([.51,1.11,z+.56],[.108,.195,.122],gold)
    timber([.51,1.23,z+.56],[.17,.05,.17],wood)
    effect([.51,1.11,z+.65],.83)
  }
  for (const [index,house] of village.entries()) {
    const {x,z,scale,yaw,wall,kind} = house
    origin.makeRotationY(yaw).scale(new Vector3().setScalar(scale)).setPosition(x,height(x,z),z)
    if (kind==='clock') {
      timber([0,1.91,0],[1.48,4.48,1.48],wall)
      for (const side of [-1,1]) for (const end of [-1,1])
        timber([side*.72,2.04,end*.72],[.122,4.23,.122],wood)
      for (const h of [2.21,3.69,4.14]) timber([0,h,0],[1.76,.14,1.76],wood)
      for (let i=0;i<4;i++) {
        const a=i*halfPi
        const face = (out:number,y:number):XYZ => [out*Math.sin(a),y,out*Math.cos(a)]
        part(disk,face(.761,3),[.476,.092,.476],wood,[halfPi,a,0])
        part(disk,face(.813,3),[.392,.035,.392],gold,[halfPi,a,0])
        for (let tick=0;tick<12;tick++) {
          const angle = tick*Math.PI/6
          const offset = .337*Math.sin(angle)
          part(facePanel,[.84*Math.sin(a)+offset*Math.cos(a),3+.337*Math.cos(angle),.84*Math.cos(a)-offset*Math.sin(a)],
            [.018,tick%3===0 ? .072 : .036,1],wood,[0,a,-angle],true)
        }
        for (const angle of [-1.0,.55]) part(box,
          [Math.sin(a)*.85+.132*Math.sin(angle)*Math.cos(a),3+.132*Math.cos(angle),Math.cos(a)*.85-.132*Math.sin(angle)*Math.sin(a)],
          [.046,.32,.04],wood,[0,a,-angle])
        windowAt(...face(.744,1.78),.29,.53,a)
      }
      effect([0,3,.93],1.7)
      part(spire,[0,5.13,0],[1.58,2,1.58],slate)
      part(spire,[0,5.29,0],[1.54,1.94,1.54],snow)
      timber([0,6.35,0],[.038,.39,.038],wood)
      part(mound,[0,6.56,0],[.083,.083,.083],gold)
      porch(.74)
      continue
    }
    const loft = kind==='loft', lodge = kind==='lodge'
    const w = lodge ? 3.31 : loft ? 2.44 : 2.24
    const h = loft ? 2.42 : 1.77
    const d = lodge ? 2.05 : 2.47
    const rise = lodge ? 1.83 : 1.57
    timber([0,h/2-.14,0],[w,h+.28,d],wall)
    timber([0,.01,0],[w+.06,.36,d+.06],slate)
    roof(0,h,0,w,d,rise,wall)
    const frame = wall==='#c8ad8e' ? wood : trim
    for (const side of [-1,1]) {
      for (const end of [-1,1]) timber([side*w/2,h/2,end*d/2],[.085,h,.085],frame)
      windowAt(side*(w/2-.37),.83,d/2,.39,.54)
      windowAt(side*.57,.89,-d/2,.42,.55,Math.PI)
      for (const offset of [-.51,.51]) windowAt(side*w/2,.88,offset,.37,.54,side*halfPi)
      if (loft) windowAt(side*.59,1.97,d/2,.36,.47)
    }
    windowAt(0,h+.43,d/2,.36,.43)
    porch(d/2)
    if (loft) {
      timber([0,1.63,d/2+.12],[w+.04,.092,.28],wood)
      timber([0,1.68,d/2+.12],[w+.06,.043,.3],snow)
    }
    if (lodge) {
      // Cross wing with a lower ridge projecting into the square.
      timber([-.98,.72,1.25],[1.15,1.8,1.19],wall)
      roof(-.98,1.62,1.25,1.15,1.19,.87,wall)
      windowAt(-.98,.9,1.845,.53,.52)
    }
    const chimney = h+rise-.02
    timber([.57,chimney-.59,-.56],[.31,1.32,.36],wood)
    timber([.57,chimney+.09,-.56],[.41,.12,.46],snow)
    if (index===0 || index===1 || index===3)
      for (let puff=0;puff<6;puff++) effect([.57,chimney+.17,-.56],-1,puff/6+index*.31)
    for (let i=0;i<5;i++) part(log,[-w/2-.51+(i%3)*.18+(i>=3 ? .09 : 0),.08+Math.floor(i/3)*.15,.44],
      [.083,.69,.083],'#885d40',[halfPi,0,0],true)
    for (const side of [-1,1]) {
      const dx = side*(w*.51)
      part(mound,[dx,.1,d/2+.24],[.43,.36,.35],'#244149')
      part(mound,[dx,.25,d/2+.25],[.41,.24,.36],snow)
    }
    for (let i=0;i<Math.floor(w/.18);i++)
      timber([i*.18-w/2+.08,h/2,d/2+.004],[.014,h,.01],wood,true)
  }
  origin.identity()
  for (const [x,z] of [[-15.8,-23.6],[-7.9,-23.8],[-14.25,-28.2]]) {
    for (let i=0;i<4;i++) {
      const px=x+i*.59, y=height(px,z)
      timber([px,y+.21,z],[.093,.66,.09],wood)
      part(mound,[px,y+.55,z],[.11,.075,.105],snow)
      if (i<3) {
        timber([px+.295,y+.32,z],[.61,.085,.06],wood)
        timber([px+.295,y+.38,z],[.61,.043,.07],snow)
      }
    }
  }
  const geometry = new BufferGeometry()
  const values = base.concat(detail)
  const positions: number[] = [], colors: number[] = []
  for (let i=0;i<values.length;i+=7) {
    positions.push(values[i],values[i+1],values[i+2])
    colors.push(values[i+3],values[i+4],values[i+5],values[i+6])
  }
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('paint',new Float32BufferAttribute(colors,4))
  for (const shape of [box,facePanel,mound,log,disk,spire,gable]) shape.dispose()
  const motes = new BufferGeometry()
  motes.setAttribute('position',new Float32BufferAttribute(lights,3))
  motes.setAttribute('effect',new Float32BufferAttribute(effects,2))
  return { geometry, farCount: base.length/7, motes }
}
