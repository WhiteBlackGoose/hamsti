import {onBeam} from './physics.js'
import {annex,gateways} from './annex.js'
import {companions} from './multiplayer.js'
import * as T from 'three'
import {v,set,bake,sin,cos} from './art.js'
import {forest} from './nature.js'
import {buildings} from './home.js'
import {furnishings} from './furnish.js'
import {clover,nest} from './story.js'
import {playground,wheelAxis} from './play.js'
import {passage,rooms,climbAt} from './rooms.js'
import {hamster} from './hamster.js'
import {lighting,lens,contacts} from './render.js'
import {move,surface,followCamera,obstacles} from './motion.js'
const clamp=T.MathUtils.clamp
export function game(renderer,mobile=false,variant=0,link){
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(51,1,.12,60)
  const illuminate=lighting(scene,renderer,mobile)
  forest(mobile);buildings()
  const rotor=furnishings()
  nest()
  const originalCount=set.children.length
  passage()
  const sharedCount=set.children.length-originalCount
  const effects=annex(scene)
  const wingCount=set.children.length-originalCount-sharedCount
  const toys=rooms(scene,mobile,link,effects)
  gateways()
  const follow=followCamera(set,camera)
  const play=playground(scene,rotor)
  function region(count){
    const root=new T.Group(),target=new T.Group()
    root.children=set.children.splice(0,count)
    for(const child of root.children)child.parent=root
    scene.add(target)
    bake(target,root)
    return target
  }
  const home=region(originalCount),door=region(sharedCount),wing=region(wingCount),addition=region(set.children.length)
  const {actor,pose,changeVariant}=hamster(scene,false,mobile,variant)
  const sleep=clover(scene)
  const updateContact=contacts([home,door,addition,wing],actor,obstacles)
  const render=lens(renderer,scene,camera,mobile)
  const view={yaw:0,tilt:.329,zoom:4.39}
  const p=v(0,.052,6.42),vel=v(),target=v()
  let facing=-.43,t=0,shared
  const friends=link&&companions(scene,camera,link,mobile)
  if(link){
    const side=link.slot%2?1:-1
    p.x=side*.755
    p.z+=Math.floor(link.slot/2)%4*1.65
    view.yaw=side*(mobile?.54:.18)
    if(mobile)view.zoom=5.1
    facing=side*.84
  }
  actor.position.copy(p)
  function draw(dt,speed,distance){
    const bubbles=play.state.bubbles
    if(link){
      link.move(actor,speed,play.state)
      friends(t,dt,p,shared,follow,bubbles)
    }
    if(!link&&bubbles)camera.updateMatrixWorld()
    bubbles?.place('self',actor,camera,follow)
    bubbles?.finish()
    render(distance)
  }
  function resize(w,h){
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.fov=51+clamp(1.38-w/h,0,1)*18
    camera.updateProjectionMatrix()
  }
  function frame(dt,right,forward){
    t+=dt
    play.state.heading=facing
    sleep(t)
    const axial=Math.abs(p.x)<4.8
    home.visible=p.z>-15||axial&&p.z>-30
    addition.visible=p.z<-5||axial
    wing.visible=p.z<-12
    illuminate(p,t)
    shared=toys.prepare(p,facing,play.state,dt)
    play.turnWheel(shared.wheel)
    if(link?.correction&&play.state.area!=='tube'){
      const [x,y,z,yaw]=link.correction
      p.set(x,y,z);facing=yaw
      link.correction=null
    }
    if(play.state.area==='tube'){
      const ride=play.ride(actor,p,view,camera,right,forward,dt,link)
      facing=ride.facing
      vel.set(0,0,0)
      play.state.rolling*=Math.exp(-2*dt)
      toys.step(p,t,dt,play.state)
      pose(t,ride.speed,dt,actor.rotation.x,0,play.state.bump)
      updateContact()
      draw(dt,ride.speed,ride.distance)
      return ride.speed
    }
    const {yaw}=view
    const s=sin(yaw),c=cos(yaw)
    target.set(right*c-forward*s,0,-right*s-forward*c).clampLength(0,1).multiplyScalar(3.12)
    const climb=climbAt(p)
    if(climb)target.multiplyScalar(climb.ladder?.565:.897)
    vel.lerp(target,1-Math.exp(-dt*13))
    const prev=facing
    if(vel.length()>.05){
      const diff=Math.atan2(-vel.x,-vel.z)-facing
      facing+=Math.atan2(sin(diff),cos(diff))*(1-Math.exp(-dt*14))
    }
    const before=p.clone()
    const walk=play.run(p,vel,view,dt)
    play.state.bump=move(p,walk,prev,facing,dt,link?.players)
    const slope=play.wheelFloor(p)
    play.enter(p,vel)
    const speed=play.state.area==='wheel'?vel.length():Math.hypot(p.x-before.x,p.z-before.z)/Math.max(dt,.001)
    toys.step(p,t,dt,play.state)
    actor.rotation.y=facing
    actor.position.x=p.x;actor.position.z=p.z
    actor.position.y=onBeam(p.x,p.z)?p.y:T.MathUtils.damp(actor.position.y,p.y,25,dt)
    const probe=k=>surface(p.x-k*sin(facing),p.z-k*cos(facing),p.y)
    const pitch=climb?Math.atan2(.269*cos(facing),climb.ladder?.291:.623)
      :slope?-slope*sin(facing-wheelAxis.a):clamp(Math.atan2(probe(.29)-probe(-.29),.58),-.4,.4)
    pose(t,speed,dt,pitch,play.state.snack,play.state.bump)
    updateContact()
    const distance=follow(actor,view,dt)
    draw(dt,speed,distance)
    return speed
  }
  return {view,frame,resize,changeVariant,position:p,activity:play.state,interact:toys.use,rest:()=>link?.move(actor,0,play.state,true)}
}
