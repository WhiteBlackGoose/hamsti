import {beamY,onBeam,overlap,reach} from './physics.js'
import * as T from 'three'
import {hamster} from './hamster.js'

export function channel(session,self,slot,status){
  let socket,retry,stopped=false,lastSend=0,last='',latest
  const link={slot,players:[],events:[],mill:false,
    say(text){
      if(socket?.readyState!==WebSocket.OPEN)return false
      socket.send(JSON.stringify({chat:text}))
      return true
    },
    update(id){
      if(id===self)return
      self=id
      connect()
    },
    close(){
      stopped=true
      clearTimeout(retry)
      socket?.close()
      link.players=[]
    },
    event(action){
      if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(action))
    },
    move(actor,speed,state,paused=false){
      link.yaw=actor.rotation.y
      const now=performance.now()
      if(!paused&&now-lastSend<66)return
      lastSend=now
      const {x,y,z}=actor.position,yaw=actor.rotation.y
      latest=JSON.stringify([x,y,z,Math.atan2(Math.sin(yaw),Math.cos(yaw)),actor.rotation.x,
        paused?0:Math.min(6,speed),state.snack||0,Number(paused),paused?0:state.rolling,state.tube||0,state.travel||0].map(n=>Math.round(n*1000)/1000))
      if(socket?.readyState===WebSocket.OPEN&&socket.bufferedAmount<4096&&latest!==last){
        socket.send(latest)
        last=latest
      }
    }
  }
  function connect(){
    clearTimeout(retry)
    if(stopped)return
    socket?.close()
    const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/live')
    ws.onopen=()=>{
      if(socket!==ws)return
      socket.send(JSON.stringify(session))
      if(latest)socket.send(latest)
      last=latest
    }
    ws.onmessage=e=>{
      if(socket!==ws)return
      status('')
      const {players,mill,events,toys,chat=[]}=JSON.parse(e.data)
      const me=players.find(p=>p.id===self)
      if(me?.correct)link.correction=me.pose
      link.toys=toys
      for(const [id,text] of chat)link.onChat?.(id===self?'self':id,text)
      link.players=players.filter(p=>p.id!==self)
      link.mill=mill
      link.events.push(...events.filter(([id])=>id!==self).map(([,action])=>action))
      if(link.events.length>8)link.events.splice(0,link.events.length-8)
    }
    ws.onclose=()=>{
      if(stopped||socket!==ws)return
      link.players=[]
      status('Reconnecting…')
      retry=setTimeout(connect,1800)
    }
  }
  connect()
  return link
}

function nameTag(scene,name,paused){
  const c=document.createElement('canvas'),ctx=c.getContext('2d')
  const font='600 35px system-ui, sans-serif'
  ctx.font=font
  const title=name+(paused?'  Ⅱ':'')
  c.width=Math.ceil(ctx.measureText(title).width)+55
  c.height=68
  ctx.fillStyle='rgba(40,20,13,.88)'
  ctx.strokeStyle='#ffda91'
  ctx.lineWidth=2.5
  ctx.beginPath();ctx.roundRect(2,2,c.width-4,64,32);ctx.fill();ctx.stroke()
  ctx.font=font;ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillStyle='#fff4d8';ctx.fillText(title,c.width/2,33)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  const tag=new T.Sprite(new T.SpriteMaterial({map,alphaTest:.32,transparent:true,fog:false}))
  scene.add(tag)
  return tag
}

function removeTag(tag){
  tag.removeFromParent()
  tag.material.map.dispose()
  tag.material.dispose()
}

export function companions(scene,camera,link,mobile){
  const others=new Map()
  const temp=new T.Vector3()
  return (time,dt,player,shared,follow,bubbles)=>{
    camera.updateMatrixWorld()
    const nearby=new Set()
    for(const {id,variant,name,pose} of link.players){
      const [x,y,z,yaw,pitch,speed,snack,paused]=pose
      if(temp.set(x,y,z).distanceToSquared(player)>30*30)continue
      nearby.add(id)
      let other=others.get(id)
      if(!other){
        other=hamster(scene,false,mobile,variant,true)
        other.actor.position.set(x,y,z)
        other.actor.rotation.y=yaw
        other.speed=0
        others.set(id,other)
      }
      other.changeVariant(variant)
      const {actor}=other
      if(paused!==other.paused){
        if(other.tag)removeTag(other.tag)
        other.tag=nameTag(scene,name,paused)
        other.paused=paused
      }
      const {tag}=other
      const factor=1-Math.exp(-dt*13)
      actor.position.lerp(temp,actor.position.distanceToSquared(temp)>5?1:factor)
      // Align feet with the same interpolated board and ball that we draw.
      const at=actor.position
      if(onBeam(at.x,at.z)&&at.y<1)at.y=beamY(at.z,shared.tilt)
      if(at.y<.8){
        const dx=at.x-shared.x,dz=at.z-shared.z,d=Math.hypot(dx,dz)
        if(d>0&&d<1.38){
          const push=Math.max(0,.505+reach(yaw,dx/d,dz/d)-d)
          at.x+=dx/d*push;at.z+=dz/d*push
        }
      }
      const delta=yaw-actor.rotation.y
      actor.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*factor
      other.speed=T.MathUtils.lerp(other.speed,speed,factor)
      const depth=-temp.copy(actor.position).applyMatrix4(camera.matrixWorldInverse).z
      actor.visible=depth>.62&&actor.position.distanceToSquared(camera.position)>.84
      if(actor.visible){
        const contact=overlap(player.x,player.y,player.z,link.yaw,pose,.038)
        const slope=onBeam(at.x,at.z)?shared.tilt*Math.cos(yaw):pitch
        other.pose(time,other.speed,dt,slope,snack,Boolean(contact))
      }
      bubbles?.place(id,actor,camera,follow)
      tag.position.copy(actor.position);tag.position.y+=1.38
      const height=Math.min(.59,depth*2*Math.tan(camera.fov*Math.PI/360)*29/innerHeight)
      tag.scale.set(height*tag.material.map.image.width/68,height,1)
      tag.visible=actor.visible&&depth<19
    }
    for(const [id,other] of others){
      if(nearby.has(id))continue
      removeTag(other.tag)
      other.dispose()
      others.delete(id)
    }
  }
}
