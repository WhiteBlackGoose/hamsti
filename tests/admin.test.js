import WebSocket from 'ws'
import {DatabaseSync} from 'node:sqlite'
import {once} from 'node:events'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {lobbies,makeServer,readBody} from '../server.js'
import {dashboard} from '../admin/server.js'
import {generate} from '../admin/password.js'
import {monitor} from '../admin/monitor.js'

test('session history counts arrivals, peak, expiry and re-use without the empty window',t=>{
  let time=1750000000000
  const now=()=>time
  const stats=monitor(':memory:',now)
  t.after(()=>stats.close())
  const store=lobbies(now,stats)
  store.restore('[]')
  const host=store.handle('create',{name:'Tiny',variant:0})
  const guest=store.handle('join',{name:'Bun',variant:1,code:host.code})
  time+=7000
  const [room]=store.overview()
  assert.equal(room.players.length,2)
  assert.equal(room.players[1].coat,'Honey')
  assert.ok(!JSON.stringify(room).includes(host.token))
  store.handle('leave',guest)
  time+=8000
  store.handle('leave',host)
  assert.equal(store.overview().length,0)
  const [past]=stats.report().past
  assert.equal(past.finish-past.start,15000)
  assert.equal(past.peak,2)
  assert.equal(past.joins,2)
  const next=store.handle('join',{name:'Tiny',variant:2,code:host.code})
  time+=21000
  store.handle('pulse',next)
  time+=92000
  store.sweep()
  const data=stats.report(30)
  assert.equal(data.past.length,2)
  assert.equal(data.past[0].finish-data.past[0].start,21000)
  assert.equal(data.past[0].reason,'Timed out')
  assert.equal(data.total.joins,3)
  assert.equal(data.total.peak,2)
  assert.equal(data.series[0].visits,2)
  assert.ok(!JSON.stringify(data).includes('Tiny'))
})

test('security map rolls up all matching minutes by IP and follows the chart period',t=>{
  let time=1750000020000
  const stats=monitor(':memory:',()=>time)
  t.after(()=>stats.close())
  const ip='192.0.2.1',other='2001:db8::2'
  const map=days=>stats.securityMap(stats.report(days).start,null,()=>{})
  stats.event('Old warning',ip)
  time+=2*86400000
  const first=time
  for(let i=0;i<30;i++){
    stats.event('Unknown path',ip)
    stats.event('Unknown path',ip,'curl/8.1')
    time+=60000
  }
  stats.event('Request limit',ip)
  stats.event('Request limit',other)
  stats.event('Owner closed lobby',ip)
  stats.event('Admin signed in',ip)
  stats.connection('Game page',ip)
  const rows=map(1)
  assert.equal(rows.length,2)
  assert.deepEqual(rows[0],{source:ip,count:61,first,last:time,kinds:[
    {kind:'Unknown path',count:60},{kind:'Request limit',count:1}
  ]})
  assert.equal(rows[1].source,other)
  assert.equal(rows[1].count,1)
  const excluding=source=>stats.report(1,0,0,0,source)
  assert.deepEqual(excluding(ip).events.map(row=>row.source),[other])
  assert.equal(excluding(ip).series.reduce((n,r)=>n+r.warnings,0),1)
  assert.equal(excluding(other).series.reduce((n,r)=>n+r.warnings,0),61)
  stats.event('Unknown path',ip)
  assert.equal(excluding(other).series.reduce((n,r)=>n+r.warnings,0),62)
  assert.equal(map(1)[0].count,62)
  assert.equal(map(7)[0].count,63)
  time+=101*86400000
  assert.deepEqual(map(365),[])
  assert.equal(stats.report(365,0,0,0,ip).series[0].warnings,null)
  assert.equal(stats.report(365).series[0].warnings,1)
})

test('dashboard requires authentication, persists through restarts and revokes on logout',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'hamsti-test-'))
  const config=join(dir,'admin.json')
  const {password,verifier}=await generate()
  writeFileSync(config,JSON.stringify(verifier))
  const origin='https://hamsti.wbg.gg'
  let server,admin,store,url
  async function boot(saved='[]'){
    admin=dashboard(config,origin,readBody)
    store=lobbies(Date.now,admin.monitor)
    store.restore(saved)
    server=makeServer({html:Buffer.from('game'),store,admin,origin})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    url='http://127.0.0.1:'+server.address().port+'/admin'
  }
  async function close(){
    await new Promise(resolve=>server.close(resolve))
    admin.monitor.close()
  }
  await boot()
  t.after(async()=>{await close();rmSync(dir,{recursive:true})})
  const post=(path,password,cookie='',from=origin)=>fetch(url+path,{method:'POST',redirect:'manual',
    body:new URLSearchParams({password}),headers:{origin:from,cookie}})
  const report=cookie=>fetch(url+'/data',{headers:{cookie}})
  assert.equal((await fetch(url+'/data?map=1')).status,401)
  assert.equal((await post('/login',password,'','https://other.invalid')).status,403)
  assert.equal((await post('/login','wrong')).status,401)
  const login=await post('/login',password)
  assert.equal(login.status,303)
  const set=login.headers.get('set-cookie')
  assert.match(set,/Secure; HttpOnly; SameSite=Strict; Path=\//)
  const cookie=set.split(';')[0]
  const agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1'
  const headers={'content-type':'application/json','user-agent':agent,'x-real-ip':'192.0.2.10',origin}
  const create=await fetch(url.replace('/admin','/api/lobby/create'),{method:'POST',headers,
    body:JSON.stringify({name:'Plum',variant:4,source:'fake',client:{os:'fake'}})})
  const seat=await create.json()
  for(const field of ['192.0.2.10','Safari','iOS','source','client','fake'])assert.ok(!JSON.stringify(seat).includes(field))
  const gamePage=await fetch(url.replace('/admin','/'),{headers})
  await gamePage.text()
  admin.monitor.flush()
  const saved=store.snapshot()
  await close()
  await boot(saved)
  const data=await (await report(cookie)).json()
  assert.equal(data.active[0].players[0].name,'Plum')
  assert.equal(data.total.joins,1)
  assert.equal(data.series.at(-1).warnings,3)
  assert.ok(!('sources' in data))
  const {sources}=await (await fetch(url+'/data?map=1',{headers:{cookie}})).json()
  assert.equal(sources.length,1)
  assert.equal(sources[0].count,3)
  assert.equal(sources[0].location,'Unknown')
  assert.ok(!('lat' in sources[0]))
  const filtered=async (path,ip)=>(
    await fetch(url+path,{headers:{cookie,'x-real-ip':ip}})
  ).json()
  const own=sources[0].source,visitor='192.0.2.10'
  const endpoint='/data?map=1&excludeMe=1'
  const hidden=await filtered(endpoint,own)
  assert.deepEqual(hidden.sources,[])
  assert.deepEqual(hidden.events,[])
  assert.equal(hidden.series.at(-1).warnings,0)
  assert.equal(hidden.connections.length,2)
  const different=await filtered(endpoint,visitor)
  assert.deepEqual(different.sources,sources)
  assert.equal(different.series.at(-1).warnings,3)
  assert.deepEqual(different.connections,[])
  assert.equal(different.active[0].players[0].name,'Plum')
  const logs='/requests?all=1&ip='+visitor
  assert.deepEqual((await filtered(logs+'&excludeMe=1',visitor)).rows,[])
  assert.ok((await filtered(logs,visitor)).rows.length>0)
  assert.deepEqual((await filtered('/data?map=1',own)).sources,sources)
  for(const secret of [password,cookie,seat.token,verifier.digest])assert.ok(!JSON.stringify(data).includes(secret))
  const [room]=data.active
  const [player]=room.players
  assert.equal(player.source,'192.0.2.10')
  assert.equal(player.browser,'Safari 17')
  assert.equal(player.device,'Phone')
  assert.equal(player.os,'iOS')
  assert.equal(data.connections.length,2)
  assert.ok(!JSON.stringify(data).includes('AppleWebKit'))
  const closeLobby=(token,from=origin,id=room.id)=>fetch(url+'/close',{method:'POST',headers:{origin:from,cookie:token},
    body:new URLSearchParams({code:seat.code,id})})
  assert.equal((await closeLobby('')).status,401)
  assert.equal((await closeLobby(cookie,'https://other.invalid')).status,403)
  assert.equal((await closeLobby(cookie,origin,'stale')).status,409)
  const guest=store.handle('join',{code:seat.code,name:'Miso',variant:2})
  const sockets=await Promise.all([seat,guest].map(async member=>{
    const ws=new WebSocket(url.replace('http:','ws:').replace('/admin','/live'),{origin})
    await once(ws,'open')
    ws.send(JSON.stringify({token:member.token,code:member.code}))
    ws.send(JSON.stringify([0,0,0,0,0,0,0,0,0]))
    const [frame]=await once(ws,'message')
    assert.ok(!frame.toString().includes('192.0.2.10'))
    return ws
  }))
  const disconnected=Promise.all(sockets.map(s=>once(s,'close')))
  assert.equal((await closeLobby(cookie)).status,200)
  assert.deepEqual((await disconnected).map(([code])=>code),[4003,4003])
  assert.equal(store.seat(seat),undefined)
  assert.throws(()=>store.handle('join',{code:seat.code,name:'Miso',variant:2}),{status:404})
  const ended=await (await report(cookie)).json()
  assert.equal(ended.active.length,0)
  assert.equal(ended.past[0].reason,'Owner closed')
  assert.equal(ended.past[0].peak,2)
  assert.ok(ended.events.some(e=>e.kind==='Owner closed lobby'&&e.code===seat.code))
  assert.equal((await post('/logout','',cookie)).status,303)
  assert.equal((await report(cookie)).status,401)
})

test('stale lobby control cannot close a new session on the same invite',()=>{
  const store=lobbies()
  const host=store.handle('create',{name:'Bun',variant:0})
  const [first]=store.overview()
  store.handle('leave',host)
  const guest=store.handle('join',{name:'Kit',variant:1,code:host.code})
  assert.equal(store.closeLobby(host.code,first.id),false)
  assert.equal(store.handle('pulse',guest).players.length,1)
})

test('old events migrate and detailed logs last 100 days independently of chart totals',t=>{
  const dir=mkdtempSync(join(tmpdir(),'hamsti-log-test-'))
  const file=join(dir,'dashboard.sqlite')
  const old=new DatabaseSync(file)
  let time=1750000000000
  old.exec('CREATE TABLE events(t INTEGER,kind TEXT,source TEXT,count INTEGER)')
  old.prepare('INSERT INTO events VALUES(?,?,?,?)').run(time,'Invalid seat','192.0.2.10',2)
  old.close()
  const stats=monitor(file,()=>time)
  t.after(()=>{stats.close();rmSync(dir,{recursive:true})})
  const store=lobbies(()=>time,stats)
  store.restore('[]')
  const agent='Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0'
  const a=store.handle('create',{name:'Bean',variant:2},{address:'2001:db8::1',agent})
  store.handle('leave',a)
  stats.event('Request limit','2001:db8::1',agent)
  stats.event('Request limit','2001:db8::1',agent)
  time+=99*86400000
  const data=stats.report(365)
  assert.equal(data.past.length,1)
  assert.equal(data.events.length,2)
  assert.equal(data.events.find(e=>e.browser==='Firefox 136').count,2)
  assert.equal(data.connections[0].device,'Desktop')
  assert.equal(data.connections[0].os,'Linux')
  assert.ok(!JSON.stringify(data).includes('Bean'))
  time+=2*86400000
  const after=stats.report(365)
  assert.equal(after.events.length+after.connections.length+after.past.length,0)
  assert.equal(after.total.joins,1)
})
