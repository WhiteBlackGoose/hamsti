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
  assert.equal((await report('')).status,401)
  assert.equal((await post('/login',password,'','https://other.invalid')).status,403)
  assert.equal((await post('/login','wrong')).status,401)
  const login=await post('/login',password)
  assert.equal(login.status,303)
  const set=login.headers.get('set-cookie')
  assert.match(set,/Secure; HttpOnly; SameSite=Strict; Path=\//)
  const cookie=set.split(';')[0]
  const seat=store.handle('create',{name:'Plum',variant:4})
  const saved=store.snapshot()
  await close()
  await boot(saved)
  const data=await (await report(cookie)).json()
  assert.equal(data.active[0].players[0].name,'Plum')
  assert.equal(data.total.joins,1)
  assert.equal(data.series.at(-1).warnings,3)
  for(const secret of [password,cookie,seat.token,verifier.digest])assert.ok(!JSON.stringify(data).includes(secret))
  assert.equal((await post('/logout','',cookie)).status,303)
  assert.equal((await report(cookie)).status,401)
})
