import {readFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {randomBytes,createHash} from 'node:crypto'
import {verify} from './password.js'
import {locations} from './client.js'
import {networkLookup} from './networks.js'
import {monitor} from './monitor.js'

const cookie='__Host-hamsti_owner'
const fingerprint=token=>createHash('sha256').update(token).digest('hex')
const lifetime=90*24*3600
export function dashboard(config,origin,readBody){
  if(!origin?.startsWith('https://')||new URL(origin).origin!==origin)throw Error('Set PUBLIC_ORIGIN to the HTTPS site origin')
  const verifier=JSON.parse(readFileSync(config,'utf8'))
  if(!/^[a-f0-9]{64}$/.test(verifier.digest)||!/^[a-f0-9]{48}$/.test(verifier.salt))throw Error('Invalid admin verifier')
  const stats=monitor(join(dirname(config),'dashboard.sqlite'))
  const enrich=locations(join(dirname(config),'city.mmdb'))
  const networks=networkLookup(dirname(config))
  const db=stats.db
  db.prepare('DELETE FROM sessions WHERE generation<>?').run(verifier.salt)
  const files=new Map(['login.html','index.html','style.css','app.js','map.js','world.json'].map(name=>[name,readFileSync(new URL(name,import.meta.url))]))
  let checking=0
  async function route(req,res,path,security,store){
    const ip=security.source(req)
    const event=(kind,code)=>{
      req.auditEvent=kind
      stats.event(kind,ip,req.headers['user-agent'],code)
    }
    res.setHeader('X-Robots-Tag','noindex, nofollow')
    res.setHeader('Referrer-Policy','same-origin')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    const send=(status,body,type='text/plain')=>{
      res.setHeader('Content-Length',Buffer.byteLength(body))
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
      res.end(body)
    }
    function redirect(token=''){
      res.setHeader('Set-Cookie',cookie+'='+token+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(token?lifetime:0))
      res.writeHead(303,{Location:'/admin'})
      res.end()
    }
    function block(){
      event('Admin rate limit')
      res.setHeader('Retry-After','60')
      send(429,'Please wait one minute and try again.')
    }
    const token=req.headers.cookie?.split(/;\s*/).find(part=>part.startsWith(cookie+'='))?.slice(cookie.length+1)
    const key=token&&fingerprint(token)
    const auth=key&&db.prepare('SELECT 1 FROM sessions WHERE hash=? AND expires>?').get(key,Date.now())
    if(req.method==='POST'){
      if(req.headers.origin!==origin||req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded'){
        event('Admin origin rejected')
        return send(403,'Forbidden')
      }
      if(path==='/admin/close'){
        if(!auth){
          event('Admin access denied')
          return send(401,'Sign in required')
        }
        if(!security.allow(ip,'close',30))return block()
        const params=new URLSearchParams(await readBody(req))
        const code=params.get('code')
        if(!store.closeLobby(code,params.get('id')))return send(409,'This lobby session has already ended.')
        event('Owner closed lobby',code)
        return send(200,'Closed')
      }
      if(path==='/admin/logout'){
        if(key)db.prepare('DELETE FROM sessions WHERE hash=?').run(key)
        return redirect()
      }
      if(path!=='/admin/login')return send(404,'Not found')
      if(!security.allow(ip,'login',5)||!security.allow('all','login',40))return block()
      const password=new URLSearchParams(await readBody(req)).get('password')
      if(checking>=2)return block()
      checking++
      let ok=false
      try {ok=!!password&&await verify(password,verifier)}
      finally {checking--}
      if(!ok){
        event('Admin login rejected')
        return send(401,files.get('login.html').toString().replace('<!-- error -->','<p role="alert">Incorrect password.</p>'),'text/html')
      }
      event('Admin signed in')
      const id=randomBytes(32).toString('base64url')
      if(key)db.prepare('DELETE FROM sessions WHERE hash=?').run(key)
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(fingerprint(id),Date.now()+lifetime*1000,verifier.salt)
      db.exec('DELETE FROM sessions WHERE hash IN (SELECT hash FROM sessions ORDER BY expires DESC LIMIT -1 OFFSET 10)')
      return redirect(id)
    }
    if(req.method!=='GET')return send(405,'Use GET')
    if(path==='/admin/style.css')return send(200,files.get('style.css'),'text/css')
    if(path==='/admin'||path==='/admin/')return send(200,files.get(auth?'index.html':'login.html'),'text/html')
    if(!auth){
      event('Admin access denied')
      return send(401,'Sign in required')
    }
    if(path==='/admin/app.js')return send(200,files.get('app.js'),'text/javascript')
    if(path==='/admin/map.js')return send(200,files.get('map.js'),'text/javascript')
    if(path==='/admin/world.json')return send(200,files.get('world.json'),'application/json')
    if(path!=='/admin/data'&&path!=='/admin/requests')return send(404,'Not found')
    if(!security.allow(ip,'dashboard',120))return block()
    const params=new URLSearchParams(req.url.split('?')[1])
    const exclude=params.get('excludeMe')==='1'?ip:null
    if(path==='/admin/requests'){
      const log=stats.requests.list(params,exclude)
      enrich(log.rows)
      if(log.sources)enrich(log.sources,true)
      networks([...log.rows,...(log.sources??[])])
      return send(200,JSON.stringify(log),'application/json')
    }
    const offset=name=>Math.max(0,Math.min(50000000,parseInt(params.get(name),10)||0))
    const days=Number(params.get('days'))
    const active=store.overview()
    const data=stats.report([1,7,30,90,365].includes(days)?days:1,offset('history'),offset('security'),offset('connections'),exclude)
    const rows=[...data.connections,...data.events,...active.flatMap(room=>room.players)]
    data.geoDate=enrich(rows)
    if(params.get('map')==='1')data.sources=stats.securityMap(data.start,data.geoDate,enrich).filter(row=>row.source!==exclude)
    data.networks=networks([...rows,...(data.sources??[])])
    return send(200,JSON.stringify({...data,active}),'application/json')
  }
  return {route,monitor:stats}
}
