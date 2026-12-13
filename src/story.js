import * as T from 'three'
import {set,group,v,tau,sin,cos,rand,shape,ball,light,plain,glow,stick} from './art.js'
import {roundSolid} from './motion.js'
import {hamster} from './hamster.js'

function star(g,x,y,z,size){
  const points=[]
  for(let i=0;i<10;i++){
    const r=(i%2?.46:1)*size
    points.push(new T.Vector2(sin(i*tau/10)*r,cos(i*tau/10)*r))
  }
  const geo=new T.ExtrudeGeometry(new T.Shape(points),{depth:.034,bevelSize:.014,bevelThickness:.014,bevelSegments:2})
  shape(g,geo,x,y,z,0xffe596,light)
  glow(g,x,y,z+.089,size*7,0xffb444,.94)
}
export function nest(){
  const g=group(set,9.52,2.63,-8.038)
  roundSolid(9.52,-8.038,.86,3.54,2.61)
  ball(g,0,.063,0,.898,.095,.815,0x793f24)
  for(let i=0;i<68;i++){
    const a=tau*i/68
    ball(g,.808*sin(a),rand(.087,.174),.709*cos(a),.084,.093,.281,i%2?0xdb9954:0xf8c880,plain,true).rotation.y=a+1.436
  }
  for(const [x,y,z,s] of [[-.35,1.336,-.753,.217],[.342,1.64,-.766,.164],[1.81,1.622,-.701,.163],[2.65,1.186,-.729,.201],[3.073,1.722,-.712,.171]]){
    stick(g,v(x,y,z),v(x,2.39,z),.009,0x92602a)
    star(g,x,y,z,s)
  }
  star(set,10.57,5.092,-5.911,.156)
}
export function clover(scene){
  const sister=hamster(scene,true)
  sister.actor.position.set(9.52,2.716,-8.038)
  sister.actor.rotation.y=-2.18
  sister.actor.scale.setScalar(.725)
  return t=>sister.pose(t,0,.016,0)
}

export function story(caption,name='Pip'){
  const lines=[
    name+' promised Clover a sky full of stars for her first night in the loft.',
    'Then the humans drew the curtains.',
    'So '+name+' borrowed a string of lights and made Clover a sky of her own.',
    'Clover fell asleep counting. She made it to twenty-three.'
  ]
  let elapsed=0,started=false,arrived=false,index=-1
  function show(i){
    if(index===i)return
    index=i
    if(i>=0)caption.textContent=lines[i]
    caption.classList.toggle('show',i>=0)
  }
  return (dt,speed,p)=>{
    if(speed>.2)started=true
    if(!started)return
    elapsed+=dt
    if(!arrived&&p.y>2.42&&p.y<3.41&&p.z<-6.26&&p.z>-9.17&&p.x>8.27&&p.x<12.83){
      arrived=true
      elapsed=0
    }
    if(arrived)show(elapsed<6.4?3:-1)
    else show(elapsed<.6?-1:elapsed<6.6?0:elapsed<7.6?-1:elapsed<11.6?1:elapsed<12.6?-1:elapsed<18.6?2:-1)
  }
}
