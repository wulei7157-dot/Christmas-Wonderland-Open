import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import type { GroundHeight } from './snowTerrain'

type Point = [number, number, number]
type Pose = { x: number; z: number; yaw: number }
const snow = '#e3edfa', red = '#be2933', coal = '#1a1723', twig = '#604034'

// Local +Z faces the visitor. Submit all parts to the existing matte trail batch.
export function buildSnowman({x,z,yaw}: Pose, height: GroundHeight, add: (shape: BufferGeometry, tint: string) => void) {
  const base = height(x,z)
  function part(shape: BufferGeometry, color: string) {
    add(shape.rotateY(yaw).translate(x,base,z),color)
  }
  function ball(at: Point, size: Point, color = snow, roll = 0, segments = 8) {
    part(new SphereGeometry(1,segments,Math.ceil(segments*.65)).scale(...size).rotateZ(roll).translate(...at),color)
  }
  function bead(at: Point, radius: number, color = coal) {
    ball(at,[radius,radius,radius],color,0,6)
  }
  function curve(points: Point[], radius: number, color: string) {
    const line = new CatmullRomCurve3(points.map(p => new Vector3(...p)))
    part(new TubeGeometry(line,points.length*2,radius,6),color)
  }
  function scarf(y: number, width: number, color: string) {
    part(new TorusGeometry(width,.064,7,18).rotateX(Math.PI/2).scale(1,1,.91).rotateZ(-.07).translate(0,y,0),color)
    ball([-.14,y-.134,width+.027],[.071,.171,.044],color,-.23)
    ball([-.038,y-.092,width+.064],[.059,.116,.041],color,.19)
  }
  ball([0,.015,0],[.51,.103,.425],'#c6d7eb',0,12)
  ball([0,.341,0],[.391,.377,.36],snow,0,16)
  ball([0,.905,0],[.306,.283,.294],snow,0,16)
  scarf(.669,.25,'#287065')
  for (const side of [-1,1]) {
    bead([side*.107,.942,.276],.032)
    curve([[side*.29,.48,0],[side*.475,.58,0],[side*.587,.76,.029]],.018,twig)
    curve([[side*.48,.6,.01],[side*.59,.65,.02],[side*.649,.64,.04]],.013,twig)
  }
  for (let i=-2;i<=2;i++) bead([i*.045,.808+.011*i*i,.275],.012)
  for (const y of [.24,.416,.56]) bead([0,y,.36*Math.sqrt(1-((y-.341)/.377)**2)],.031)
  part(new CylinderGeometry(.009,.047,.176,9).rotateX(1.65).translate(0,.886,.368),'#ec742a')
  part(new CylinderGeometry(.108,.293,.252,16).rotateZ(.21).translate(-.028,1.214,0),red)
  ball([-.146,1.304,0],[.185,.094,.117],red,.33,12)
  ball([-.32,1.228,0],[.091,.094,.091],snow,0,10)
  part(new TorusGeometry(.258,.058,7,20).rotateX(Math.PI/2).rotateZ(.08).translate(0,1.095,0),snow)
}

// Local +Z is the front of the seat. Keep the slats level across the slope.
export function buildBench({x,z,yaw}: Pose, height: GroundHeight, add: (shape: BufferGeometry, tint: string) => void) {
  const foot = (u: number, v: number) =>
    height(x+u*Math.cos(yaw)+v*Math.sin(yaw), z-u*Math.sin(yaw)+v*Math.cos(yaw))
  const seat = height(x,z)+.455
  function part(shape: BufferGeometry, tint: string) {
    add(shape.rotateY(yaw).translate(x,seat,z),tint)
  }
  function plank(at: Point, size: Point, tint: string, tilt=0) {
    part(new BoxGeometry(...size).rotateX(tilt).translate(...at),tint)
  }
  const dark = '#49302a', oak = '#67422f'
  for (const u of [-.7,.7]) {
    for (const v of [-.18,.18]) {
      const bottom = foot(u,v)-seat-.062
      plank([u,(bottom-.075)/2,v],[.096,-bottom-.075,.096],dark)
    }
    plank([u,-.074,0],[.106,.094,.58],dark)
    plank([u,.184,-.286],[.078,.6,.074],dark,-.16)
    plank([u,.1,.158],[.055,.206,.066],dark)
    plank([u,.215,0],[.096,.051,.55],oak)
  }
  plank([0,-.194,-.165],[1.4,.085,.065],dark)
  for (const v of [-.19,0,.19]) plank([0,0,v],[1.82,.062,.173],v === 0 ? '#593725' : oak)
  for (const h of [.255,.433]) {
    plank([0,h,-.207-.16*h],[1.82,.149,.05],oak,-.16)
    for (const u of [-.7,.7]) {
      part(new CylinderGeometry(.016,.016,.02,6).rotateX(Math.PI/2).translate(u,h,-.177-.16*h),'#392f2d')
    }
  }
  function dust(at: Point, size: Point) {
    part(new SphereGeometry(1,10,6).scale(...size).translate(...at),'#c9d9ec')
  }
  dust([-.24,.501,-.29],[.69,.052,.061])
  dust([.57,.5,-.29],[.35,.04,.053])
  dust([-.59,.031,-.087],[.32,.043,.166])
  dust([.72,.031,.14],[.173,.03,.12])
  dust([-.7,.24,-.043],[.064,.027,.218])
}
