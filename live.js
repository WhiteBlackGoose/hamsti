import {newToys,stepToys,overlap} from './src/physics.js'
import {WebSocketServer, WebSocket} from 'ws'

// A socket owns one existing lobby seat. Tokens stay in the initial message.
// Pose is [x, y, z, yaw, pitch, speed, snack time, paused, wheel speed, tube id, path distance].
const limits=[[-16,16],[-1,9],[-51,13],[-3.15,3.15],[-1.58,1.58],[0,6],[0,2],[0,1],[-10,10]]
function valid(pose){
  return Array.isArray(pose)&&(pose.length===limits.length||
    pose.length===11&&Number.isInteger(pose[9])&&pose[9]>=0&&pose[9]<=8&&
    Number.isFinite(pose[10])&&Math.abs(pose[10])<100)&&
    limits.every(([min,max],i)=>Number.isFinite(pose[i])&&pose[i]>=min&&pose[i]<=max)
}

// Clients predict soft contact every frame. Keep an extra margin here for
// two fast players who move toward each other between network updates.
function acceptPose(room,member,pose){
  const previous=member.pose
  if(!previous)return pose
  for(const other of room.members.values()){
    const p=other.pose
    if(!p||other===member)continue
    if(pose[9]&&pose[9]===p[9]&&previous[9]===pose[9]){
      const old=previous[10]-p[10],next=pose[10]-p[10]
      if(old*next<0||Math.abs(next)<1.32&&Math.abs(next)<Math.abs(old))return previous
    }
    if(pose[9]||previous[9])continue
    const contact=overlap(pose[0],pose[1],pose[2],pose[3],p)
    if(contact&&contact.depth>.105){
      const old=overlap(previous[0],previous[1],previous[2],previous[3],p)
      if(!old||old.depth<contact.depth)return previous
    }
  }
  return pose
}

function cleanChat(raw){
  if(typeof raw!=='string'||raw.length>100)return ''
  return raw.normalize('NFC').replace(/[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069]/gu,' ')
    .replace(/\s+/gu,' ').trim()
}

export function live(server,store,origin,security){
  const counts=new Map()
  const sockets=new WebSocketServer({noServer:true,maxPayload:512,perMessageDeflate:false})
  server.on('upgrade',(req,socket,head)=>{
    const ip=security.source(req),agent=req.headers['user-agent']?.slice(0,512)
    const audit=security.audit(req,ip)
    if(!security.allow(ip,'upgrade',240)||(counts.get(ip)||0)>=96||sockets.clients.size>=3000){
      audit?.(0,'Connection limit')
      security.report('Connection limit',ip,agent)
      socket.destroy()
      return
    }
    if(req.url!=='/live'||!req.headers.origin||
      (origin?req.headers.origin!==origin:req.headers.origin!=='http://'+req.headers.host)){
      audit?.(0,'Socket origin rejected')
      security.report('Socket origin rejected',ip,agent)
      socket.destroy()
      return
    }
    const failed=()=>audit?.(0,'Upgrade failed')
    socket.once('close',failed)
    sockets.handleUpgrade(req,socket,head,ws=>{
      socket.off('close',failed)
      audit?.(101)
      sockets.emit('connection',ws,ip,agent,audit)
    })
  })
  const active=new Set()
  sockets.on('connection',(ws,ip,agent,audit)=>{
    function event(kind){
      audit?.(101,kind)
      security.report(kind,ip,agent)
    }
    counts.set(ip,(counts.get(ip)||0)+1)
    function reject(reason,code=1008){
      if(ws.readyState!==WebSocket.OPEN)return
      event(reason)
      ws.close(code)
    }
    const timeout=setTimeout(()=>{event('Socket auth timeout');ws.terminate()},6000)
    let room,member,budget=40,reset=Date.now(),lastEvent=0
    ws.alive=true
    ws.on('pong',()=>ws.alive=true)
    ws.on('error',()=>{event('Socket protocol error');ws.terminate()})
    ws.on('close',()=>{
      clearTimeout(timeout)
      if(counts.get(ip)===1)counts.delete(ip)
      else counts.set(ip,counts.get(ip)-1)
      if(member?.socket!==ws)return
      delete member.socket
      delete member.pose
      room.dirty=true
    })
    ws.on('message',(data,binary)=>{
      const now=Date.now()
      if(now-reset>=1000){reset=now;budget=40}
      if(ws.readyState!==WebSocket.OPEN)return
      if(binary||--budget<0)return reject(binary?'Invalid socket message':'Message limit')
      let msg
      try {msg=JSON.parse(data)} catch {return reject('Malformed socket data',1007)}
      if(!member){
        const seat=store.seat(msg)
        if(!seat)return reject('Socket auth rejected',4001)
        clearTimeout(timeout)
        ;({room,member}=seat)
        member.socket?.close(4002)
        member.socket=ws
        room.toys??=newToys()
        room.chat??=[]
        active.add(room)
        room.dirty=true
        return
      }
      if(member.socket!==ws)return
      if(valid(msg)){
        if(!member.pose||msg.some((n,i)=>n!==member.pose[i])){
          member.pose=acceptPose(room,member,msg)
          if(member.pose!==msg)member.correct=true
          room.dirty=true
        }
      }else if(typeof msg?.chat==='string'){
        const text=cleanChat(msg.chat)
        if(!member.pose||!text||now-(member.lastChat||0)<1000)return
        member.lastChat=now
        room.chat.push([member.id,text])
        room.dirty=true
      }else if(['mill','bell','cake','bubbles'].includes(msg)){
        if(now-lastEvent<350)return
        lastEvent=now
        if(msg==='mill')room.mill=!room.mill
        room.events.push([member.id,msg])
        room.dirty=true
      }else reject('Invalid socket message')
    })
  })
  let then=performance.now()
  const tick=setInterval(()=>{
    const now=performance.now(),dt=Math.min(.15,(now-then)/1000)
    then=now
    for(const room of active){
      const connected=[...room.members.values()].filter(m=>m.socket?.readyState===WebSocket.OPEN)
      if(!connected.length){
        room.chat.length=room.events.length=0
        active.delete(room)
        continue
      }
      const playing=connected.filter(m=>m.pose)
      const changed=stepToys(room.toys,playing.map(m=>m.pose),dt)
      if(!room.dirty&&!changed)continue
      room.dirty=false
      const players=playing.map(({id,name,variant,pose,correct})=>({id,name,variant,pose,correct}))
      for(const m of playing)delete m.correct
      const packet=JSON.stringify({players,mill:room.mill,toys:room.toys,
        events:room.events.splice(0),chat:room.chat.splice(0)})
      for(const {socket} of connected){
        if(socket.bufferedAmount>65536){socket.terminate();continue}
        socket.send(packet)
      }
    }
  },50)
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
