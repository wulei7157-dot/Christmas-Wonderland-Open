import { syncStaticMatrix } from './staticMatrix'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending, BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute,
  IcosahedronGeometry, Object3D, Vector3,
} from 'three'
import type { BufferGeometry, InstancedMesh, ShaderMaterial, WebGLProgramParametersWithUniforms } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { writeInstances } from '../instances'
import { seededRandom, TAU } from '../layout'
import { sleigh, sleighLamps } from './sleigh'
import { buildBench, buildSnowman } from './festival'
import { type GroundHeight, festivalBenches, festivalLights, snowman, trailFences, trailLamps, waymark } from './snowTerrain'
import type { AwakeningFrame } from '../../openingTimeline'

const lights = [...trailLamps, ...festivalLights]
const wood = '#62473b', iron = '#403947', snow = '#bfcde0'
const up = new Vector3(0,1,0)

// Bake the small static parts together. Only the lantern assembly is repeated.
function assembly() {
  const parts: BufferGeometry[] = []
  function add(shape: BufferGeometry, tint: string) {
    const part = shape.index ? shape.toNonIndexed() : shape
    const rgb = new Color(tint)
    const values = new Float32Array(part.attributes.position.count*3)
    for (let i=0; i<values.length; i+=3) rgb.toArray(values,i)
    part.setAttribute('color',new Float32BufferAttribute(values,3))
    parts.push(part)
    if (part !== shape) shape.dispose()
  }
  function beam(a: Vector3,b: Vector3,r: number,tint: string) {
    const axis = b.clone().sub(a)
    const rod = new CylinderGeometry(r,r,axis.length(),5)
    const pose = new Object3D()
    pose.quaternion.setFromUnitVectors(up,axis.normalize())
    pose.position.lerpVectors(a,b,.5)
    pose.updateMatrix()
    add(rod.applyMatrix4(pose.matrix),tint)
  }
  function cap(p: Vector3,r: number) {
    add(new IcosahedronGeometry(1).scale(r,r*.62,r).translate(p.x,p.y,p.z),snow)
  }
  function finish() {
    const geometry = mergeGeometries(parts)
    parts.forEach(part=>part.dispose())
    return geometry
  }
  return { add, beam, cap, finish }
}

function lantern() {
  const {add,cap,finish} = assembly()
  function ring(y: number,h: number,top: number,bottom: number,tint: string,sides=4) {
    add(new CylinderGeometry(top,bottom,h,sides).rotateY(Math.PI/4).translate(0,y,0),tint)
  }
  ring(.28,.91,.065,.09,wood,7)
  ring(.075,.16,.098,.128,iron,7)
  ring(.64,.074,.09,.085,iron,7)
  ring(.605,.017,.092,.093,'#ae7850',7)
  ring(.72,.09,.206,.107,iron)
  ring(.9,.285,.162,.139,'#ffcc74')
  for (const x of [-1,1]) for (const z of [-1,1]) {
    add(new BoxGeometry(.022,.31,.022).rotateZ(-x*.06).rotateX(z*.06).translate(x*.109,.90,z*.109),iron)
  }
  ring(1.06,.047,.228,.224,iron)
  ring(1.155,.15,.047,.234,iron)
  ring(1.19,.137,.046,.214,snow)
  cap(new Vector3(.019,1.216,0),.089)
  ring(1.265,.072,.012,.044,iron,6)
  return finish()
}

function vergeDetails(snowHeight: GroundHeight) {
  const {add,beam,cap,finish} = assembly()
  for (const bench of festivalBenches) buildBench(bench,snowHeight,add)
  buildSnowman(snowman,snowHeight,add)
  const random = seededRandom(713)
  for (const fence of trailFences) {
    let last: Vector3 | undefined
    for (const {x,z} of fence) {
      const head = new Vector3(x,snowHeight(x,z)+.46+random()*.1,z)
      beam(head.clone().addScaledVector(up,-.72),head,.066,wood)
      cap(head,.094)
      if (last) {
        const a = last.clone().addScaledVector(up,-.12)
        const b = head.clone().addScaledVector(up,-.12)
        beam(a,b,.043,wood)
        beam(a.addScaledVector(up,.039),b.addScaledVector(up,.039),.025,snow)
      }
      last = head
    }
  }
  for (const [x,z] of [[-5.75,1.87],[-7.48,-1.25],[-3.01,-4.65],[-6.48,-5.5],[-10.6,-12.3],[-6.15,-17]]) {
    const root = new Vector3(x,snowHeight(x,z)-.12,z)
    add(new IcosahedronGeometry(1,1).scale(.47,.195,.38).translate(x,root.y+.07,z), '#97afcd')
    for (let i=0;i<8;i++) {
      const tip = root.clone().add(new Vector3(Math.cos(i*2.4)*.29,.22+random()*.34,Math.sin(i*2.4)*.23))
      beam(root,tip,.014,wood)
      cap(tip,.067+random()*.067)
      const fork = root.clone().lerp(tip,.76)
      const bud = fork.clone().add(new Vector3(.11*Math.sin(i),.086,.085*Math.cos(i)))
      beam(fork,bud,.009,wood)
      cap(bud,.043)
    }
  }
  const {x,z} = waymark
  const y = snowHeight(x,z)
  beam(new Vector3(x,y-.13,z),new Vector3(x,y+.92,z),.078,wood)
  for (const h of [.59,.786]) add(new BoxGeometry(.87,.19,.095).translate(x,y+h,z),wood)
  for (let i=0;i<8;i++) cap(new Vector3(x-.37+i*.106,y+.88,z),.088+random()*.044)
  const center = new Vector3(x,y+.688,z+.092)
  for (let i=0;i<6;i++) {
    const axis = (offset: number) => new Vector3(Math.sin(i*TAU/6+offset),Math.cos(i*TAU/6+offset),0)
    beam(center,center.clone().addScaledVector(axis(0),.16),.014,'#ffcc74')
    const base = center.clone().addScaledVector(axis(0),.078)
    for (const a of [-.81,.81]) beam(base,base.clone().addScaledVector(axis(a),.065),.009,'#ffcc74')
  }
  return finish()
}

export function TrailDetails({ snowHeight, awakening }: { snowHeight: GroundHeight; awakening: AwakeningFrame }) {
  const posts = useRef<InstancedMesh>(null)
  const halo = useRef<ShaderMaterial>(null)
  const lamp = useMemo(lantern,[])
  const details = useMemo(() => vergeDetails(snowHeight),[snowHeight])
  const uniforms = useMemo(()=>({ lightLevel: { value: 1 } }),[])
  const positions = useMemo(()=>{
    const y = snowHeight(sleigh.x,sleigh.z) + .89*sleigh.scale
    return new Float32Array([
      ...lights.flatMap(({x,z,scale})=>[x,snowHeight(x,z)+.9*scale,z]),
      ...sleighLamps.flatMap(({x,z})=>[x,y,z]),
    ])
  },[snowHeight])
  useLayoutEffect(()=>{
    const pose = new Object3D()
    writeInstances(posts.current!,lights.map(({x,z,scale},i)=>{
      pose.position.set(x,snowHeight(x,z),z)
      pose.scale.setScalar(scale)
      pose.rotation.y = .3*Math.sin(i*3.7)
      pose.updateMatrix()
      return { matrix: pose.matrix.clone() }
    }))
  },[snowHeight])
  useEffect(()=>()=>lamp.dispose(),[lamp])
  useEffect(()=>()=>details.dispose(),[details])
  useFrame(()=>{
    uniforms.lightLevel.value = awakening.lantern
    halo.current!.uniforms.lightLevel.value = awakening.lantern
  })
  const lightGlass = useMemo(()=> (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.lightLevel = uniforms.lightLevel
    shader.fragmentShader = 'uniform float lightLevel;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      'if (vColor.r > .99) totalEmissiveRadiance = vec3(4.,1.45,.24)*lightLevel;')
  },[uniforms])
  return <>
    <instancedMesh onUpdate={syncStaticMatrix} name="Trail lights" ref={posts} args={[lamp,undefined,lights.length]}>
      <meshLambertMaterial vertexColors onBeforeCompile={lightGlass} />
    </instancedMesh>
    <mesh onUpdate={syncStaticMatrix} geometry={details} name="Snow fence and waymark">
      <meshLambertMaterial vertexColors onBeforeCompile={lightGlass} />
    </mesh>
    <points onUpdate={syncStaticMatrix}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions,3]} /></bufferGeometry>
      <shaderMaterial ref={halo} transparent depthWrite={false} blending={AdditiveBlending} uniforms={uniforms}
        vertexShader={`
          void main(){
            vec4 p = modelViewMatrix*vec4(position,1.);
            p.z += .24;
            gl_Position = projectionMatrix*p;
            float size = gl_VertexID < ${trailLamps.length} ? 1. : (gl_VertexID < ${lights.length} ? .43 : .57);
            gl_PointSize = clamp(2100./max(1.,-p.z),3.,168.) * size;
          }`}
        fragmentShader={`
          uniform float lightLevel;
          void main(){
            float r = length(gl_PointCoord-.5);
            gl_FragColor = vec4(1.,.53,.16,.89*lightLevel*exp(-7.*r)*(1.-smoothstep(.32,.5,r)));
          }`} />
    </points>
  </>
}
