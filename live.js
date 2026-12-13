import {WebSocketServer, WebSocket} from 'ws'

// A socket owns one existing lobby seat. Tokens stay in the initial message.
// Pose is [x, y, z, yaw, pitch, speed, snack time, paused, wheel speed].
const limits=[[-16,16],[-1,9],[-51,13],[-3.15,3.15],[-1.58,1.58],[0,6],[0,2],[0,1],[-10,10]]
function valid(pose){
  return Array.isArray(pose)&&pose.length===limits.length&&
    limits.every(([min,max],i)=>Number.isFinite(pose[i])&&pose[i]>=min&&pose[i]<=max)
}

export function live(server,store,origin){
  const sockets=new WebSocketServer({noServer:true,maxPayload:512,perMessageDeflate:false})
  server.on('upgrade',(req,socket,head)=>{
    if(req.url!=='/live'||!req.headers.origin||
      (origin?req.headers.origin!==origin:req.headers.origin!=='http://'+req.headers.host)){
      socket.destroy()
      return
    }
    sockets.handleUpgrade(req,socket,head,ws=>sockets.emit('connection',ws))
  })
  const active=new Set()
  sockets.on('connection',ws=>{
    const timeout=setTimeout(()=>ws.terminate(),6000)
    let room,member,budget=40,reset=Date.now(),lastEvent=0
    ws.alive=true
    ws.on('pong',()=>ws.alive=true)
    ws.on('error',()=>ws.terminate())
    ws.on('close',()=>{
      clearTimeout(timeout)
      if(member?.socket!==ws)return
      delete member.socket
      delete member.pose
      room.dirty=true
    })
    ws.on('message',(data,binary)=>{
      const now=Date.now()
      if(now-reset>=1000){reset=now;budget=40}
      if(binary||--budget<0)return ws.close(1008)
      let msg
      try {msg=JSON.parse(data)} catch {return ws.close(1007)}
      if(!member){
        const seat=store.seat(msg)
        if(!seat)return ws.close(4001)
        clearTimeout(timeout)
        ;({room,member}=seat)
        member.socket?.close(4002)
        member.socket=ws
        active.add(room)
        room.dirty=true
        return
      }
      if(member.socket!==ws)return
      if(valid(msg)){
        if(!member.pose||msg.some((n,i)=>n!==member.pose[i])){
          member.pose=msg
          room.dirty=true
        }
      }else if(['mill','bell','cake','bubbles'].includes(msg)){
        if(now-lastEvent<350)return
        lastEvent=now
        if(msg==='mill')room.mill=!room.mill
        room.events.push([member.id,msg])
        room.dirty=true
      }else ws.close(1008)
    })
  })
  const tick=setInterval(()=>{
    for(const room of active){
      if(!room.dirty)continue
      room.dirty=false
      const connected=[...room.members.values()].filter(m=>m.socket?.readyState===WebSocket.OPEN)
      if(!connected.length){active.delete(room);continue}
      const players=connected.filter(m=>m.pose).map(({id,name,variant,pose})=>({id,name,variant,pose}))
      const packet=JSON.stringify({players,mill:room.mill,events:room.events.splice(0)})
      for(const {socket} of connected){
        if(socket.bufferedAmount>65536){socket.terminate();continue}
        socket.send(packet)
      }
    }
  },75)
  const heartbeat=setInterval(()=>{
    for(const ws of sockets.clients){
      if(!ws.alive){ws.terminate();continue}
      ws.alive=false
      ws.ping()
    }
  },15000)
  tick.unref();heartbeat.unref()
  server.on('close',()=>{
    clearInterval(tick);clearInterval(heartbeat)
    for(const ws of sockets.clients)ws.terminate()
    sockets.close()
  })
}
