import {beam,beamY,newToys,overlap,stepToys,tray} from '../src/physics.js'
import {once} from 'node:events'
import WebSocket from 'ws'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {lobbies,makeServer} from '../server.js'
import {variants} from '../src/variants.js'

test('all five coats, private tokens, isolated rooms and leaving',()=>{
  const {handle}=lobbies()
  const owner=handle('create',{name:'  Pip  ',variant:0})
  const other=handle('create',{name:'Pip',variant:0})
  assert.match(owner.code,/^[0-9A-F]{12}$/)
  assert.notEqual(owner.code,other.code)
  assert.equal(variants.length,5)
  for(let variant=1;variant<5;variant++){
    const guest=handle('join',{name:'Guest '+variant,variant,code:owner.code})
    assert.equal(guest.players.length,variant+1)
    assert.equal(guest.players.at(-1).id,guest.self)
    assert.equal(guest.players[0].name,'Pip')
    assert.ok(!JSON.stringify(guest).includes(owner.token))
  }
  const roster=handle('pulse',owner)
  assert.deepEqual(roster.players.map(p=>p.variant),[0,1,2,3,4])
  assert.equal(roster.token,undefined)
  assert.equal(handle('pulse',other).players.length,1)
  assert.throws(()=>handle('leave',{...owner,token:other.token}),{status:401})
  handle('leave',owner)
  assert.throws(()=>handle('pulse',owner),{status:401})
  assert.equal(handle('join',{name:'J',variant:1,code:owner.code}).players.length,5)
})

test('stale players disappear before their lobby expires',()=>{
  let t=0
  const {handle,sweep}=lobbies(()=>t)
  const me={name:'Nibbles',variant:4}
  const owner=handle('create',me)
  t=50_000
  const friend=handle('join',{...me,code:owner.code})
  t=90_000
  assert.deepEqual(handle('pulse',friend).players.map(p=>p.id),[friend.self])
  assert.throws(()=>handle('pulse',owner),{status:401})
  handle('leave',friend)
  t+=30*60_000
  sweep()
  assert.throws(()=>handle('join',{...me,code:owner.code}),{status:404})
})

test('invalid player data and missing lobbies are rejected',()=>{
  const {handle}=lobbies()
  for (const name of ['',null,'    ','a'.repeat(25),'\u200b','\u202eabc'])
    assert.throws(()=>handle('create',{name,variant:0}),{status:400})
  for (const variant of [undefined,5,-1,'1',1.2])
    assert.throws(()=>handle('create',{name:'Pip',variant}),{status:400})
  assert.throws(()=>handle('join',{code:'1234567890AB'}),{status:404})
})

// Exercise the HTTP handler without requiring a free TCP port.
test('HTTP invite page, create/join/pulse/leave and origin checks',async t=>{
  const origin='https://hamsti.wbg.gg'
  const server=makeServer({html:Buffer.from('game'),origin})
  t.after(()=>server.close())
  async function send(url,body,from=origin) {
    const req=Object.assign(Readable.from(body?[Buffer.from(body)]:[]),{
      url,method:body?'POST':'GET',headers:{'content-type':'application/json',origin:from},socket:{remoteAddress:'127.0.0.1'}
    })
    let status,data
    await server.listeners('request')[0](req,{
      setHeader(){},writeHead(s){status=s},end(raw){data=Buffer.isBuffer(raw)?raw.toString():JSON.parse(raw)}
    })
    return {status,data}
  }
  const player={name:'Moon 🌙',variant:2}
  const post=(path,input)=>send('/api/lobby/'+path,JSON.stringify(input))
  const {data:host,status}=await post('create',player)
  assert.equal(status,200)
  assert.equal((await send('/?lobby='+host.code)).data,'game')
  assert.equal((await send('/server.js')).status,404)
  const {data:guest}=await post('join',{...player,code:host.code})
  assert.deepEqual((await post('pulse',host)).data.players,guest.players)
  assert.equal((await post('variant',{...guest,variant:5})).status,400)
  assert.equal((await post('variant',{...guest,variant:0,token:'invalid'})).status,401)
  const changed=await post('variant',{...guest,variant:0})
  assert.equal(changed.status,200)
  assert.equal(changed.data.token,undefined)
  assert.equal(changed.data.self,guest.self)
  assert.deepEqual((await post('pulse',host)).data.players.map(p=>p.variant),[2,0])
  assert.equal((await post('leave',guest)).data.left,true)
  assert.equal((await post('pulse',host)).data.players.length,1)
  assert.equal((await send('/api/lobby/create','{}','https://example.org')).status,403)
  assert.equal((await send('/api/lobby/create','?')).status,400)
  assert.equal((await send('/api/lobby/create','x'.repeat(2049))).status,413)
})

test('graceful update retains seats, coats and lobbies but discards live transforms',()=>{
  let t=1000
  const lobby=lobbies(()=>t)
  const me=lobby.handle('create',{name:'Berry',variant:1})
  const other=lobby.handle('join',{name:'Flower',code:me.code,variant:4})
  lobby.seat(me).member.pose=[-8,0,-42,0,0,0,0,0,0]
  assert.equal(lobby.handle('pulse',other).players[0].room,'Berry Bakery')
  const next=lobbies(()=>t)
  next.restore(lobby.snapshot())
  const roster=next.handle('pulse',me)
  assert.equal(roster.players.length,2)
  assert.equal(roster.players[0].room,null)
  assert.equal(roster.self,me.self)
  assert.equal(next.handle('pulse',other).slot,other.slot)
  t+=100000
  assert.throws(()=>next.handle('pulse',me),{status:401})
})


test('live movement, shared effects, isolation and removal',{timeout:5000},async t=>{
  const origin='https://hamsti.wbg.gg',store=lobbies()
  const server=makeServer({html:Buffer.from('test'),origin,store})
  const sockets=[]
  t.after(()=>{
    sockets.forEach(s=>s.terminate())
    server.close()
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const host=store.handle('create',{name:'Honey',variant:1})
  const friend=store.handle('join',{name:'Pepper',variant:4,code:host.code})
  const stranger=store.handle('create',{name:'Pearl',variant:2})
  assert.notEqual(host.slot,friend.slot)
  async function connect({code,token}){
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/live',{origin})
    sockets.push(ws)
    await once(ws,'open')
    ws.send(JSON.stringify({code,token}))
    return ws
  }
  async function packet(ws,match){
    while(true){
      const [data]=await once(ws,'message')
      const msg=JSON.parse(data)
      if(match(msg))return msg
    }
  }
  const invalid=await connect({...friend,token:stranger.token})
  assert.equal((await once(invalid,'close'))[0],4001)
  const a=await connect(host),b=await connect(friend),c=await connect(stranger)
  const pose=[-.75,.052,6.42,-.8,0,0,0,0,0]
  a.send(JSON.stringify(pose))
  b.send(JSON.stringify([1,...pose.slice(1)]))
  c.send(JSON.stringify(pose))
  const first=await packet(a,data=>data.players.length>=2)
  assert.deepEqual(first.players.map(p=>p.name),['Honey','Pepper'])
  assert.ok(!JSON.stringify(first).includes(friend.token))
  const newCoat=packet(a,d=>d.players.some(p=>p.id===friend.self&&p.variant===3))
  store.handle('variant',{...friend,variant:3})
  const changed=(await newCoat).players[1]
  assert.deepEqual(changed.pose,first.players[1].pose)
  assert.equal(changed.name,'Pepper')
  const moved=[10,.052,-42,0,0,2,0,0,0]
  b.send(JSON.stringify(moved))
  b.send(JSON.stringify('bubbles'))
  const update=await packet(a,data=>data.events.length>0)
  assert.deepEqual(update.players[1].pose,moved)
  assert.deepEqual(update.events,[[friend.self,'bubbles']])
  assert.equal(store.handle('pulse',host).players[1].room,'Bubble Bay')
  const sent=packet(a,d=>d.chat.length)
  const echoed=packet(b,d=>d.chat.length)
  b.send(JSON.stringify({chat:'  Hey  🐾!  ',id:host.self}))
  const chat=(await sent).chat
  assert.deepEqual(chat,[[friend.self,'Hey 🐾!']])
  assert.deepEqual((await echoed).chat,chat)
  assert.ok(!store.snapshot().includes('Hey'))
  const fromHost=packet(a,d=>d.toys.x>tray.x)
  const fromGuest=packet(b,d=>d.toys.x>tray.x)
  b.send(JSON.stringify([tray.x-1.08,.052,tray.z,0,0,2,0,0,0]))
  assert.deepEqual((await fromHost).toys,(await fromGuest).toys)
  b.send(JSON.stringify([-.7,.052,6.42,0,0,2,0,0,0]))
  const blocked=await packet(b,d=>d.players[1]?.correct)
  assert.equal(blocked.players[1].pose[2],tray.z)
  b.send(JSON.stringify([999,...pose.slice(1)]))
  assert.equal((await once(b,'close'))[0],1008)
  const left=await packet(a,data=>data.players.length===1)
  assert.equal(left.players[0].id,host.self)
})

test('ball reacts to a player on either side and stays inside its tray',()=>{
  for(const side of [-1,1]){
    const b=newToys()
    stepToys(b,[[tray.x+side*1.03,.052,tray.z,0,0,2,0,0,0]],.05)
    assert.ok((b.x-tray.x)*side<0)
    for(let i=0;i<80;i++){
      stepToys(b,[],.05)
      assert.ok(Math.abs(b.x-tray.x)<=tray.w+.0001)
    }
  }
})

test('the board tips, balances with another hamster, then tips the other way',()=>{
  const b=newToys()
  const north=[beam.x,.1,beam.z-1.8,0,0,0,0,0,0]
  const south=[beam.x,.1,beam.z+1.8,0,0,0,0,0,0]
  stepToys(b,[north],1)
  assert.ok(beamY(north[2],b.tilt)<.2)
  stepToys(b,[north,south],1.5)
  assert.ok(Math.abs(b.tilt)<.001)
  stepToys(b,[south],1)
  assert.ok(beamY(south[2],b.tilt)<.2)
})

test('bodies meet nose to nose but have clearance on a bridge above',()=>{
  assert.ok(overlap(0,.05,1.52,0,[0,.05,0,Math.PI]))
  assert.equal(overlap(0,2.62,0,0,[0,.05,0,Math.PI]),undefined)
  assert.equal(overlap(1.09,.05,0,0,[0,.05,0,0]),undefined)
})
