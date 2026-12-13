import * as T from 'three'
import {v,bake,group,cos,sin} from './art.js'
import {solid,roundSolid} from './motion.js'
const {damp,clamp}=T.MathUtils
export const wheelAxis={x:-8.66,z:-3.41,a:.51,r:3.12}
const entrances=[]
const yawOf=dir=>Math.atan2(-dir.x,-dir.z)
const horizontal=p=>v(p.x,0,p.z).normalize()
const turn=(a,b)=>Math.atan2(sin(b-a),cos(b-a))
export function registerTube(curve,r,destinations){
  const length=curve.getLength()
  for(const sign of [1,-1]){
    const t=sign===1?0:1,center=curve.getPointAt(t)
    const forward=horizontal(curve.getTangentAt(t)).multiplyScalar(sign)
    const across=v(-forward.z,0,forward.x)
    entrances.push({curve,r,length,sign,center,forward,across,to:destinations?.[sign===1?0:1]})
    // Leave the opening clear but prevent entering through the plastic sides.
    for(const s of [-1,1]){
      const cheek=center.clone().addScaledVector(across,s*r).addScaledVector(forward,1.04)
      solid(cheek.x,cheek.z,.073,2.1,0,1.94,yawOf(forward))
    }
    for(let d=1.91;d<length*.5;d+=.32){
      const p=curve.getPointAt(t+sign*d/length)
      if(p.y>2.32)break
      roundSolid(p.x,p.z,r,p.y+r,p.y-r)
    }
  }
}

export function playground(scene,rotor){
  const {x,z,a,r}=wheelAxis,c=cos(a),s=sin(a)
  rotor.removeFromParent()
  const drum=group(scene,x,r+.076,z,a),spin=group(drum)
  bake(spin,rotor)
  const state={area:'floor',hint:'',rolling:0}
  const moveAxis=v(c,0,-s)
  function run(p,vel,view,dt){
    const lateral=(p.x-x)*c-(p.z-z)*s
    const front=(p.x-x)*s+(p.z-z)*c
    const onWheel=front<1.08&&front>-.95&&Math.abs(lateral)<1.43
    state.area=onWheel?'wheel':'floor'
    state.hint=''
    let push=0
    if(onWheel){
      view.yaw+=turn(view.yaw,a)*(1-Math.exp(-dt*5))
      const speed=vel.dot(moveAxis)
      push=speed*.91+lateral*2.35
      state.hint='Run sideways to spin the wheel · Walk back to step off'
    }else if(front>=1.08&&front<3.51&&Math.abs(lateral)<2.06){
      state.hint='Walk into the middle of the wheel'
    }
    state.rolling=damp(state.rolling,push,onWheel?7.2:1.55,dt)
    spin.rotation.z-=dt*state.rolling/(r-.072)
    return onWheel?vel.clone().addScaledVector(moveAxis,-state.rolling):vel
  }
  function wheelFloor(p){
    const lateral=(p.x-x)*c-(p.z-z)*s,front=(p.x-x)*s+(p.z-z)*c
    if(front>1.085||front<-.94||Math.abs(lateral)>1.43)return 0
    const inner=r-.064
    p.y=r+.076-Math.sqrt(inner*inner-lateral*lateral)
    return Math.asin(lateral/inner)
  }

  let route=null,travel=0,speed=0,reverse=false
  function enter(p,vel){
    if(p.y>.27||state.area==='wheel')return false
    for(const e of entrances){
      const delta=p.clone().sub(e.center)
      const depth=delta.dot(e.forward),side=Math.abs(delta.dot(e.across))
      if(side>1.2||depth< -3.1||depth>.57)continue
      state.hint=e.to?'Clear tube to '+e.to:'Walk into the clear tube to explore the rooftops'
      if(depth<-.16||side>.47||vel.dot(e.forward)<.18)continue
      route=e;travel=0;speed=vel.dot(e.forward);reverse=false
      state.area='tube'
      return true
    }
    return false
  }
  function sample(distance){
    const {length,curve,sign}=route
    const d=clamp(distance,0,length)
    const t=sign===1?d/length:1-d/length
    const tangent=curve.getTangentAt(t).multiplyScalar(sign)
    const point=curve.getPointAt(t).addScaledVector(tangent,distance-d)
    const up=v(0,1,0).addScaledVector(tangent,-tangent.y).normalize()
    return {point,tangent,up}
  }
  function ride(actor,p,view,camera,right,forward,dt){
    const input=clamp(Math.abs(forward)>.08?forward:right,-1,1)
    speed=damp(speed,input*3.71,14,dt)
    travel+=speed*dt
    if(Math.abs(speed)>.17)reverse=speed<0
    const {point,tangent,up}=sample(travel)
    p.copy(point).addScaledVector(up,-route.r+.006)
    actor.position.copy(p)
    const dir=reverse?tangent.clone().negate():tangent
    const facing=yawOf(dir)
    actor.rotation.order='YXZ'
    actor.rotation.y+=turn(actor.rotation.y,facing)*(1-Math.exp(-dt*17))
    actor.rotation.x=Math.asin(dir.y)
    actor.visible=true
    const follow=sample(travel-2.37)
    camera.position.copy(follow.point).addScaledVector(follow.up,.253)
    camera.up.copy(follow.up)
    const look=point.clone().addScaledVector(up,-.106)
    camera.lookAt(look)
    camera.near=.034
    camera.fov=65+Math.max(0,1-camera.aspect)*24
    camera.updateProjectionMatrix()
    state.hint='Forward to follow the tube · Back to reverse'
    if(travel<-.22||travel>route.length+.2){
      view.yaw=yawOf(tangent);view.tilt=.33
      camera.up.set(0,1,0)
      state.area='floor';state.hint=''
      route=null
    }
    return {speed:Math.abs(speed),distance:camera.position.distanceTo(look),facing}
  }
  function remoteWheel(rolling,dt){
    if(rolling)spin.rotation.z-=dt*rolling/(r-.072)
  }
  return {state,run,wheelFloor,enter,ride,remoteWheel}
}
