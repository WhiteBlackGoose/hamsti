import {createServer} from 'node:http'
import {networkInterfaces} from 'node:os'
import {randomBytes} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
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

export function lobbies(now = Date.now) {
  const rooms = new Map()
  function remove(room,token){
    room.members.get(token).socket?.close(4001)
    room.members.delete(token)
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
      if (time - member.seen >= presenceMs) remove(room,token)
    }
    if (!room.members.size && time - room.active >= emptyMs) rooms.delete(code)
  }
  function sweep() {
    const time = now()
    for (const [code, room] of rooms) prune(code, room, time)
  }

  function handle(action, input) {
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
      room.members.set(token, {slot,id:randomBytes(8).toString('hex'), name, variant, seen:time})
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
      remove(room,token)
      room.active = time
      return {left:true}
    }
    room.active = self.seen = time
    const players = Array.from(room.members.values(), ({id,name,variant,pose}) => ({id,name,variant,room:pose?roomAt(pose[0],pose[2]):null}))
    return {code, self:self.id, slot:self.slot, players, ...(action === 'create' || action === 'join' ? {token} : {})}
  }
  // Carry seats across a graceful container replacement without persisting
  // sockets or trusting stale positions in the next version of the map.
  function snapshot(){
    sweep()
    return JSON.stringify([...rooms].map(([code,{active,mill,members}])=>[
      code,active,mill,Array.from(members,([token,{id,name,variant,seen,slot}])=>[token,{id,name,variant,seen,slot}])
    ]))
  }
  function restore(json){
    for(const [code,active,mill,entries] of JSON.parse(json)){
      rooms.set(code,{active,mill,events:[],members:new Map(entries)})
    }
    sweep()
  }
  return {handle,sweep,seat,snapshot,restore}
}

// Run the same service for local play, phones on the LAN and production.

export function makeServer({html = readFileSync(new URL('./dist/index.html',import.meta.url)), origin, store=lobbies()} = {}) {
  const version=html.toString('utf8',0,512).match(/name="hamsti-version" content="([a-f0-9]+)"/)?.[1]
  const attempts = new Map()
  const cleanup = setInterval(()=>{
    store.sweep()
    for (const [key, val] of attempts) if (val.until <= Date.now()) attempts.delete(key)
  }, 30_000)
  cleanup.unref()
  const server = createServer({requestTimeout:12_000, headersTimeout:8_000}, async (req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Frame-Options','DENY')
    const reply = (status, data)=>{
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(data))
    }
    try {
      const path = req.url.split('?')[0]
      if ((req.method === 'GET' || req.method === 'HEAD') && (path === '/' || path === '/index.html')) {
        res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Content-Length':html.length})
        return res.end(req.method === 'HEAD' ? undefined : html)
      }
      if(path==='/api/version'&&req.method==='GET')return reply(200,{version})
      const match = /^\/api\/lobby\/(create|join|pulse|variant|leave)$/.exec(path)
      if (!match) problem(404,'Unknown path.')
      if (req.method !== 'POST') problem(405,'Use POST.')
      if (req.headers['sec-fetch-site']==='cross-site' || (origin && req.headers.origin && req.headers.origin!==origin))
        problem(403,'Invalid origin.')
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') problem(415,'Expected JSON.')
      const action = match[1]
      if (action==='create' || action==='join') {
        const address = origin && req.headers['x-real-ip'] || req.socket.remoteAddress
        const key = action + ':' + address
        let stats = attempts.get(key)
        if (!stats || stats.until <= Date.now()) {
          stats = {count:0,until:Date.now()+60_000}
          attempts.set(key,stats)
        }
        if (++stats.count > (action==='create'?30:180)) problem(429,'Too many requests. Please wait a minute.')
      }
      const chunks=[]
      let size=0
      for await (const chunk of req) {
        size+=chunk.length
        if (size>2048) problem(413,'Request too large.')
        chunks.push(chunk)
      }
      let input
      try {input=JSON.parse(Buffer.concat(chunks).toString())} catch {problem(400,'Invalid JSON.')}
      reply(200,store.handle(action,input))
    } catch (e) {
      reply(e.status||500,{error:e.status?e.message:'Lobby service unavailable.'})
    }
  })
  live(server,store,origin)
  server.on('close',()=>clearInterval(cleanup))
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port=Number(process.env.PORT||5174)
  const lan=process.argv.includes('--lan')
  const host=lan?'0.0.0.0':'127.0.0.1'
  const store=lobbies(),path=process.env.HAMSTI_SNAPSHOT
  if(path){
    if(existsSync(path)){
      store.restore(readFileSync(path,'utf8'))
      unlinkSync(path)
    }
    process.once('SIGTERM',()=>{
      writeFileSync(path+'.new',store.snapshot(),{mode:0o600})
      renameSync(path+'.new',path)
      process.exit(0)
    })
  }
  makeServer({origin:process.env.PUBLIC_ORIGIN,store}).listen(port,host,()=>{
    if (!lan) console.log('Hamsti at http://127.0.0.1:'+port+'/')
    else {
      console.log('Open the same address on all devices on your Wi-Fi to share invites.')
      for (const nic of Object.values(networkInterfaces())) {
        for (const addr of nic||[]) if (addr.family==='IPv4'&&!addr.internal) console.log('http://'+addr.address+':'+port+'/')
      }
    }
  })
}
