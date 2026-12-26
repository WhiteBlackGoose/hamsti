import {createServer} from 'node:http'
import {networkInterfaces} from 'node:os'
import {randomBytes} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {guard} from './guard.js'
import {live} from './live.js'
import {roomAt} from './src/geography.js'
import {variants} from './src/variants.js'

const presenceMs = 90_000
const emptyMs = 30 * 60_000
const maxRooms = 1500
const maxPlayers = 64
const codePattern = /^[A-F0-9]{12}$/

function problem(status, message) {
  throw Object.assign(new Error(message), {status})
}

export async function readBody(req){
  const chunks=[]
  let size=0
  for await (const chunk of req){
    size+=chunk.length
    req.received=size
    if(size>2048)problem(413,'Request too large.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString()
}

export function lobbies(now = Date.now, monitor) {
  const rooms = new Map()
  function remove(room,token,reason,at){
    room.members.get(token).socket?.close(reason==='Owner closed'?4003:4001)
    room.members.delete(token)
    monitor?.leave(room.run,room.members.size,at,reason)
    if(!room.members.size)room.run=null
    room.dirty=true
  }
  function seat(input){
    const room=rooms.get(input?.code)
    if(!room)return
    prune(input.code,room,now())
    const member=room.members.get(input.token)
    if(member)return {room,member}
  }
  function prune(code, room, time) {
    for (const [token, member] of room.members) {
      if (time - member.seen >= presenceMs) remove(room,token,'Timed out',room.active)
    }
    if (!room.members.size && time - room.active >= emptyMs) rooms.delete(code)
  }
  function sweep() {
    const time = now()
    for (const [code, room] of rooms) prune(code, room, time)
  }

  function handle(action, input, request) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) problem(400, 'Invalid request.')
    const time = now()
    let {code, token, name, variant} = input
    let room
    if (action !== 'create') {
      if (typeof code !== 'string' || !codePattern.test(code)) problem(400, 'Enter a lobby code or invite link.')
      room = rooms.get(code)
      if (room) prune(code, room, time)
      if (!rooms.has(code)) problem(404, 'Lobby not found. Check your invite or ask for a new link.')
    }
    if (action === 'create' || action === 'join') {
      if (typeof name !== 'string') problem(400, 'Enter a name.')
      name = name.normalize('NFC').trim().replace(/\s+/gu, ' ')
      if (!name || name.length > 24 || /[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069]/u.test(name) || !/[^\p{Cf}\s]/u.test(name))
        problem(400, 'Use a name between 1 and 24 characters.')
      if (!Number.isInteger(variant) || !variants[variant]) problem(400, 'Choose a hamsti.')
      if (action === 'create') {
        if (rooms.size >= maxRooms) sweep()
        if (rooms.size >= maxRooms) problem(503, 'All lobbies are busy. Please try again later.')
        do { code = randomBytes(6).toString('hex').toUpperCase() } while (rooms.has(code))
        room = {members:new Map(), active:time, events:[],mill:false}
        rooms.set(code, room)
      }
      if (room.members.size >= maxPlayers) problem(409, 'This lobby is full.')
      token = randomBytes(24).toString('hex')
      const occupied=new Set(Array.from(room.members.values(),m=>m.slot))
      let slot=0
      while(occupied.has(slot))slot++
      room.members.set(token, {slot,id:randomBytes(8).toString('hex'), name, variant, seen:time, joined:time})
      room.run??={id:randomBytes(12).toString('hex'),code,start:time,joins:0,peak:0}
      room.run.joins++
      room.run.peak=Math.max(room.run.peak,room.members.size)
      monitor?.join(room.run,room.members.size)
    }
    const self = room.members.get(token)
    if (!self) problem(401, 'Your place in this lobby expired.')
    if (action === 'variant') {
      if (!Number.isInteger(variant) || !variants[variant]) problem(400, 'Choose a hamsti.')
      if (variant !== self.variant) {
        if (self.changedAt !== undefined && time - self.changedAt < 1000) problem(429, 'Wait a moment before changing again.')
        self.changedAt = time
        self.variant = variant
        room.dirty = true
      }
    }
    if (action === 'leave') {
      remove(room,token,'Left',time)
      room.active = time
      return {left:true}
    }
    if(monitor&&request&&self.client?.source!==request.address){
      const kind=action==='create'?'Created lobby':action==='join'?'Joined lobby':'Reconnected'
      self.client=monitor.connection(kind,request.address,request.agent,code)
    }
    room.active = self.seen = time
    const players = Array.from(room.members.values(), ({id,name,variant,pose}) => ({id,name,variant,room:pose?roomAt(pose[0],pose[2]):null}))
    return {code, self:self.id, slot:self.slot, players, ...(action === 'create' || action === 'join' ? {token} : {})}
  }
  // Carry seats across a graceful container replacement without persisting
  // sockets or trusting stale positions in the next version of the map.
  function snapshot(){
    sweep()
    return JSON.stringify([...rooms].map(([code,{active,mill,members,run}])=>[
      code,active,mill,Array.from(members,([token,{id,name,variant,seen,slot,joined,client}])=>[token,{id,name,variant,seen,slot,joined,client}]),run
    ]))
  }
  function restore(json){
    const activeRuns=[]
    for(const [code,active,mill,entries,saved] of JSON.parse(json)){
      const members=new Map(entries)
      const run=members.size?(saved||{id:randomBytes(12).toString('hex'),code,start:active,joins:members.size,peak:members.size}):null
      rooms.set(code,{active,mill,events:[],members,run})
      if(run)activeRuns.push({run,count:members.size})
    }
    monitor?.resume(activeRuns)
    sweep()
  }
  function closeLobby(code,id){
    const time=now()
    const room=rooms.get(code)
    if(room)prune(code,room,time)
    // A code can be reused after a lobby empties. Never end a later session
    // from a dashboard that was displaying an earlier one.
    if(!room?.run||room.run.id!==id)return false
    for(const token of room.members.keys())remove(room,token,'Owner closed',time)
    rooms.delete(code)
    return true
  }
  function overview(){
    sweep()
    const active=[]
    for(const {run,members} of rooms.values()){
      if(!run)continue
      const players=Array.from(members.values(),({name,variant,pose,joined,seen,socket,client})=>({
        ...client,
        name,coat:variants[variant].name,joined:joined??run.start,seen,
        room:pose?roomAt(pose[0],pose[2]):null,
        status:socket?.readyState!==1?'Offline':!pose?'Loading':pose[7]?'Paused':'Playing'
      }))
      active.push({id:run.id,code:run.code,start:run.start,peak:run.peak,joins:run.joins,players})
    }
    return active.sort((a,b)=>b.start-a.start)
  }
  return {handle,sweep,seat,snapshot,restore,overview,closeLobby}
}

// Run the same service for local play, phones on the LAN and production.

export function makeServer({html = readFileSync(new URL('./dist/index.html',import.meta.url)), origin, store=lobbies(), admin} = {}) {
  const version=html.toString('utf8',0,512).match(/name="hamsti-version" content="([a-f0-9]+)"/)?.[1]
  const security=guard(origin,admin?.monitor)
  const cleanup = setInterval(()=>{
    store.sweep()
    security.clean()
    if(admin)admin.monitor.flush()
  }, 5000)
  cleanup.unref()
  const server = createServer({requestTimeout:12_000, headersTimeout:8_000}, async (req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Frame-Options','DENY')
    const reply = (status, data)=>{
      const body=JSON.stringify(data)
      res.setHeader('Content-Length',Buffer.byteLength(body))
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'})
      res.end(body)
    }
    const address=security.source(req),agent=req.headers['user-agent']
    security.audit(req,address,res)
    const event=kind=>{
      req.auditEvent=kind
      security.report(kind,address,agent)
    }
    const path = req.url.split('?')[0]
    try {
      if(admin&&(path==='/admin'||path.startsWith('/admin/'))){
        return await admin.route(req,res,path,security,store)
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && (path === '/' || path === '/index.html')) {
        if(req.method==='GET')admin?.monitor.connection('Game page',address,agent)
        res.setHeader('Content-Length',html.length)
        res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'})
        return res.end(req.method === 'HEAD' ? undefined : html)
      }
      if(path==='/api/version'&&req.method==='GET')return reply(200,{version})
      const match = /^\/api\/lobby\/(create|join|pulse|variant|leave)$/.exec(path)
      if (!match) {
        if(!['/favicon.ico','/robots.txt','/apple-touch-icon.png'].includes(path)){
          const kind=/\/(?:\.env|\.git|\.ssh|config\.)/i.test(path)?'Private file request':
            /\.(?:php|aspx|jsp)(?:$|\/)/i.test(path)?'Unexpected script request':'Unknown path'
          event(kind)
        }
        problem(404,'Unknown path.')
      }
      if (req.method !== 'POST') problem(405,'Use POST.')
      if (req.headers['sec-fetch-site']==='cross-site' || (origin && req.headers.origin && req.headers.origin!==origin))
        problem(403,'Invalid origin.')
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') problem(415,'Expected JSON.')
      const action = match[1]
      const max={create:30,join:180,pulse:3600,leave:240,variant:120}[action]
      if(!security.allow(address,action,max))problem(429,'Too many requests. Please wait a minute.')
      const body=await readBody(req)
      let input
      try {input=JSON.parse(body)} catch {problem(400,'Invalid JSON.')}
      reply(200,store.handle(action,input,{address,agent}))
    } catch (e) {
      const kind={400:'Invalid request',401:'Invalid seat',403:'Origin rejected',405:'Wrong method',
        413:'Oversized request',415:'Wrong content type',429:'Request limit'}[e.status]
      if(kind)event(kind)
      if(e.status===404&&path==='/api/lobby/join')event('Unknown lobby code')
      if(!e.status)event('Service error')
      if(!res.headersSent)reply(e.status||500,{error:e.status?e.message:'Lobby service unavailable.'})
    }
  })
  live(server,store,origin,security)
  server.on('close',()=>clearInterval(cleanup))
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port=Number(process.env.PORT||5174)
  const lan=process.argv.includes('--lan')
  const host=lan?'0.0.0.0':'127.0.0.1'
  const path=process.env.HAMSTI_SNAPSHOT,origin=process.env.PUBLIC_ORIGIN
  const config=process.env.HAMSTI_ADMIN
  let admin
  if(config&&existsSync(config)){
    process.umask(0o077)
    const {dashboard}=await import('./admin/server.js')
    admin=dashboard(config,origin,readBody)
  }
  const store=lobbies(Date.now,admin?.monitor)
  if(path){
    if(existsSync(path)){
      store.restore(readFileSync(path,'utf8'))
      unlinkSync(path)
    }else store.restore('[]')
    process.once('SIGTERM',()=>{
      admin?.monitor.flush()
      writeFileSync(path+'.new',store.snapshot(),{mode:0o600})
      renameSync(path+'.new',path)
      process.exit(0)
    })
  }
  else store.restore('[]')
  makeServer({origin,store,admin}).listen(port,host,()=>{
    if (!lan) console.log('Hamsti at http://127.0.0.1:'+port+'/')
    else {
      console.log('Open the same address on all devices on your Wi-Fi to share invites.')
      for (const nic of Object.values(networkInterfaces())) {
        for (const addr of nic||[]) if (addr.family==='IPv4'&&!addr.internal) console.log('http://'+addr.address+':'+port+'/')
      }
    }
  })
}
