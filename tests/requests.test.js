import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import WebSocket from 'ws'
import {dashboard} from '../admin/server.js'
import {generate} from '../admin/password.js'
import {clientInfo} from '../admin/client.js'
import {requestLog,target} from '../admin/requests.js'
import {makeServer,lobbies,readBody} from '../server.js'

test('request targets keep routing details but redact credentials and arbitrary query values',()=>{
  assert.equal(target('/foo//bar%2Fx?id=Secret&limit=5&token=hidden'),'/foo//bar%2Fx?id=[hidden]&limit=5&token=[hidden]')
  assert.equal(target('/user/token/secret?v=secret'),'/user/token/[hidden]?v=[hidden]')
  assert.ok(!target('https://person:pass@example.org/test').includes('pass'))
  assert.ok(!target('/?lobby=ABCDEF123456').includes('ABCDEF123456'))
  assert.ok(target('/'+'x/'.repeat(5000)).length<2050)
})

test('request details have stable pagination, separate header storage, filters and expiry',()=>{
  let t=1750000000000
  const log=requestLog(':memory:',()=>t,100)
  const list=params=>log.list(new URLSearchParams(params)).rows
  const addr='192.0.2.1'
  const req={method:'GET',headers:{host:'example.com'},httpVersion:'1.1'}
  for(let i=0;i<30;i++){
    log.begin({...req,url:'/path/'+i},addr)(404,'Unknown path')
    t+=10
  }
  log.begin({...req,url:'/api/version'},addr)(200)
  const rows=list()
  assert.equal(rows.length,26)
  assert.equal(rows[0].target,'/path/29')
  assert.equal(list({before:rows[24].id}).length,5)
  assert.equal(list({ip:addr,all:1,status:200}).length,1)
  assert.equal(list({ip:addr,path:'/path/29',status:404}).length,1)
  assert.equal(list({ip:'bad',kind:'Unknown path'}).length,0)
  t+=99*86400000
  assert.equal(list({path:'/path/19'})[0].headers.host,'example.com')
  t+=2*86400000
  assert.equal(list({all:1}).length,0)
  log.close()
})

test('request map counts all matching rows across pages, updates and exclusions',t=>{
  let time=1750000020000
  const log=requestLog(':memory:',()=>time,100)
  t.after(()=>log.close())
  const a='192.0.2.1',b='2001:db8::1'
  const write=(source,status,url='/',kind='')=>log.begin({url,method:'GET',headers:{}},source)(status,kind)
  const read=(query={},ip)=>log.list(new URLSearchParams({map:1,...query}),ip)
  const counts=report=>report.sources.map(({source,count,bad})=>[source,count,bad])
  write(b,302)
  time+=2*86400000
  for(let i=0;i<30;i++)write(a,200)
  write(a,404,'/missing','Unknown path')
  write(a,200,'/api/version')
  write(b,101,'/live')
  write(b,101,'/live','Socket auth rejected')
  write(b,0,'/live','Connection limit')
  write(b,499)
  const first=read()
  assert.equal(first.rows.length,26)
  assert.deepEqual(counts(first),[[a,31,1],[b,5,3]])
  const next=read({before:first.rows[24].id})
  assert.equal(next.rows.length,11)
  assert.deepEqual(next.sources,first.sources)
  write(a,500)
  assert.deepEqual(counts(read()),[[a,32,2],[b,5,3]])
  assert.deepEqual(counts(read({outcome:'bad'})),[[b,3,3],[a,2,2]])
  assert.deepEqual(counts(read({outcome:'good',days:1})),[[a,30,0],[b,1,0]])
  assert.deepEqual(counts(read({outcome:'both',all:1},b)),[[a,33,2]])
  assert.deepEqual(counts(read({outcome:'bad',path:'/live',status:101,ip:b})),[[b,1,1]])
  assert.deepEqual(counts(read({minute:time,kind:'Unknown path'})),[[a,1,1]])
  assert.deepEqual(counts(read({status:404,outcome:'good'})),[])
  time+=101*86400000
  assert.deepEqual(read().sources,[])
})

test('owner can trace an event to HTTP and socket details without storing credentials or bodies',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'hamsti-requests-'))
  const config=join(dir,'admin.json')
  const {password,verifier}=await generate()
  writeFileSync(config,JSON.stringify(verifier))
  const origin='https://hamsti.wbg.gg'
  const admin=dashboard(config,origin,readBody)
  const store=lobbies(Date.now,admin.monitor)
  store.restore('[]')
  const server=makeServer({html:Buffer.from('game'),store,admin,origin})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    admin.monitor.close()
    rmSync(dir,{recursive:true})
  })
  const base='http://127.0.0.1:'+server.address().port
  const login=await fetch(base+'/admin/login',{method:'POST',redirect:'manual',headers:{origin},body:new URLSearchParams({password})})
  const cookie=login.headers.get('set-cookie').split(';')[0]
  assert.equal((await fetch(base+'/admin/requests')).status,401)
  const report=async query=>(await fetch(base+'/admin/requests?'+query,{headers:{cookie}})).json()
  const source='192.0.2.17'
  const headers={cookie,authorization:'Bearer private-data','x-real-ip':source,'x-hamsti-protocol':'HTTP/2.0',
    'x-hamsti-port':'12345','x-hamsti-tls':'tls1.3','x-api-key':'hidden-key',
    'user-agent':'Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0',
    referer:'https://test.invalid/page?private=hidden-value'}
  const result=await fetch(base+'/does-not-exist?token=hidden-value',{headers,method:'POST',body:'private-body'})
  assert.equal(result.status,404)
  const responseSize=Buffer.byteLength(await result.text())
  const security=admin.monitor.report().events.find(e=>e.kind==='Unknown path')
  const {rows}=await report(new URLSearchParams({ip:source,minute:security.t,kind:security.kind}))
  assert.equal(rows.length,1)
  const [detail]=rows
  assert.equal(detail.method,'POST')
  assert.equal(detail.port,12345)
  assert.equal(detail.status,404)
  assert.equal(detail.headers['x-hamsti-protocol'],'HTTP/2.0')
  assert.equal(detail.headers.referer,'https://test.invalid/page')
  assert.equal(detail.target,'/does-not-exist?token=[hidden]')
  assert.equal(detail.browser,'Firefox 136')
  assert.equal(detail.received,12)
  assert.equal(detail.sent,responseSize)
  const ws=new WebSocket(base.replace('http:','ws:')+'/live',{origin})
  await once(ws,'open')
  ws.send(JSON.stringify({token:'ws-secret'}))
  await once(ws,'close')
  const all=await report('all=1')
  assert.ok(all.rows.some(r=>r.target==='/live'&&r.status===101&&r.kind==='Socket auth rejected'))
  for(const secret of ['private-body','hidden-key','hidden-value','private-data','ws-secret',password,cookie]){
    assert.ok(!JSON.stringify(all).includes(secret))
  }
})

test('scanner identifier takes precedence over Chrome compatibility text',()=>{
  const agent='visionheight.com/scan Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/126.0.0.0 Safari/537.36'
  assert.deepEqual(clientInfo(agent),{browser:'VisionHeight',os:'Unknown',device:'Scanner'})
  assert.equal(clientInfo(agent.slice(agent.indexOf('Mozilla'))).browser,'Chrome 126')
})
