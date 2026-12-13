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
  assert.equal((await post('leave',guest)).data.left,true)
  assert.equal((await post('pulse',host)).data.players.length,1)
  assert.equal((await send('/api/lobby/create','{}','https://example.org')).status,403)
  assert.equal((await send('/api/lobby/create','?')).status,400)
  assert.equal((await send('/api/lobby/create','x'.repeat(2049))).status,413)
})
