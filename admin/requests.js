import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {clientInfo} from './client.js'

const day=86400000
// Socket violations are logged after the successful HTTP 101 upgrade.
const bad="(status=0 OR status>=400 OR (status=101 AND kind<>''))"
const headers=['host','user-agent','referer','origin','accept','accept-language','accept-encoding',
  'content-type','content-encoding','cache-control','range','upgrade','sec-websocket-version',
  'sec-fetch-site','sec-fetch-mode','sec-fetch-dest','sec-fetch-user','sec-ch-ua','sec-ch-ua-mobile',
  'sec-ch-ua-platform','dnt','sec-gpc','x-forwarded-proto','x-hamsti-protocol','x-hamsti-tls','x-hamsti-cipher']
const clip=(s,n)=>s.length>n?s.slice(0,n)+'…':s
const clean=s=>s.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/gi,' ')
  .replace(/\b(bearer|basic)\s+[^\s]+/gi,'$1 [hidden]')
  .replace(/(password|passwd|secret|session|api[-_]?key|token|authorization)([=:/]+)[^&/;\s]+/gi,'$1$2[hidden]')
  .replace(/[\w-]{32,}/g,'[hidden]')

// Keep the path as received (including repeated slashes and encoded characters).
// Do not normalize unknown routes, or persist arbitrary query values.
export function target(raw){
  const [path,query]=raw.split('?',2)
  const safePath=clean(path.replace(/^[a-z]+:\/\/[^/]+/i,'').replace(/;[^/]*/g,';[hidden]'))
  const fields=[]
  for(const [name,value] of new URLSearchParams(query)){
    if(fields.length===24){fields.push('…');break}
    const key=/^[a-z][a-z0-9._-]{0,30}$/i.test(name)?name:'[field]'
    const numeric=/^(?:days|page|limit|offset|history|connections|security)$/.test(key)&&/^\d{1,8}$/.test(value)
    fields.push(key+(value?'='+(numeric?value:'[hidden]'):''))
  }
  return clip(safePath+(fields.length?'?'+fields.join('&'):''),2048)
}

function context(req){
  const info={backend:'HTTP/'+req.httpVersion}
  for(const name of headers){
    let value=req.headers[name]
    if(typeof value!=='string')continue
    if(name==='origin'||name==='referer'){
      try{
        const url=new URL(value)
        if(!['http:','https:'].includes(url.protocol))continue
        value=url.origin+(name==='referer'?target(url.pathname):'')
      }catch{value='[invalid]'}
    }
    info[name]=clip(clean(value),name==='user-agent'?768:256)
  }
  return JSON.stringify(info)
}

// Isolate detailed traffic from the owner/session database. Repeated request
// headers (especially game heartbeats) share a single context row per UTC day.
export function requestLog(path,now,retentionDays){
  const db=new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    PRAGMA max_page_count=4194304;
    CREATE TABLE IF NOT EXISTS contexts(
      id INTEGER PRIMARY KEY, day INTEGER, digest BLOB, info TEXT, UNIQUE(day,digest)
    );
    CREATE TABLE IF NOT EXISTS requests(
      id INTEGER PRIMARY KEY,t INTEGER,source TEXT,method TEXT,target TEXT,status INTEGER,
      elapsed INTEGER,received INTEGER,sent INTEGER,kind TEXT,context INTEGER,port INTEGER
    );
    CREATE INDEX IF NOT EXISTS by_time ON requests(t);
    CREATE INDEX IF NOT EXISTS by_source ON requests(source,t);
    CREATE INDEX IF NOT EXISTS by_status ON requests(status,t);
  `)
  const find=db.prepare('SELECT id FROM contexts WHERE day=? AND digest=?')
  const addContext=db.prepare('INSERT INTO contexts(day,digest,info) VALUES(?,?,?)')
  const add=db.prepare('INSERT INTO requests VALUES(NULL,?,?,?,?,?,?,?,?,?,?,?)')
  const pending=[]
  let bytes=0,skipped=0,lastClean=-Infinity,mapCache
  function save(row){
    if(pending.length>=5000||bytes>8*1024*1024){skipped++;return}
    pending.push(row)
    bytes+=row.info.length+row.target.length+128
  }
  function begin(req,source,res){
    const start=performance.now()
    const base={source,method:req.method,target:target(req.url),info:context(req),
      port:Number(req.headers['x-hamsti-port'])||null}
    const log=(status,kind='',received=0,sent=0)=>save({...base,t:now(),status,kind,
      elapsed:Math.round((performance.now()-start)*1000),received,sent})
    if(res){
      const onEnd=()=>{
        res.off('finish',onEnd)
        res.off('close',onEnd)
        log(res.writableFinished?res.statusCode:499,req.auditEvent,
          req.received??Number(req.headers['content-length']||0),
          req.method==='HEAD'?0:Number(res.getHeader('content-length')||0))
      }
      res.once('finish',onEnd)
      res.once('close',onEnd)
    }
    return log
  }
  function flush(){
    const t=now()
    try{
      if(t-lastClean>=60000){
        // Delete in batches to keep the game loop responsive.
        const cutoff=t-day*retentionDays
        const n=db.prepare('DELETE FROM requests WHERE id IN (SELECT id FROM requests WHERE t<? LIMIT 5000)').run(cutoff).changes
        if(n)mapCache=undefined
        if(n<5000)db.prepare('DELETE FROM contexts WHERE day<?').run(Math.floor(cutoff/day))
        lastClean=t
      }
      if(!pending.length)return
      db.exec('BEGIN')
      const cache=new Map()
      for(const row of pending){
        const date=Math.floor(row.t/day)
        const key=date+row.info
        let context=cache.get(key)
        if(!context){
          const digest=createHash('sha256').update(row.info).digest()
          context=find.get(date,digest)?.id??addContext.run(date,digest,row.info).lastInsertRowid
          cache.set(key,context)
        }
        add.run(row.t,row.source,row.method,row.target,row.status,row.elapsed,row.received,row.sent,row.kind,context,row.port)
      }
      db.exec('COMMIT')
    }catch{
      if(db.isTransaction)db.exec('ROLLBACK')
      if(!skipped)console.warn('Could not write request details')
      skipped+=pending.length
    }finally{pending.length=bytes=0}
  }
  // Keep one filtered snapshot. During dashboard polling only group new rows.
  // The page cursor never limits the map.
  const latest=db.prepare('SELECT coalesce(max(id),0) id FROM requests')
  function sources(condition,bindings){
    const key=JSON.stringify([condition,bindings])
    if(mapCache?.key!==key)mapCache={key,id:0,ips:new Map()}
    const {id,ips}=mapCache
    const end=latest.get().id
    if(end>id){
      const groups=db.prepare(`SELECT source,count(*) count,sum(${bad}) bad,min(t) first,max(t) last
        FROM requests r WHERE r.id>? ${condition} GROUP BY source`)
      for(const row of groups.iterate(id,...bindings)){
        const old=ips.get(row.source)
        if(!old)ips.set(row.source,row)
        else{
          old.count+=row.count
          old.bad+=row.bad
          old.first=Math.min(old.first,row.first)
          old.last=Math.max(old.last,row.last)
        }
      }
      mapCache.id=end
    }
    return Array.from(ips.values(),row=>({...row})).sort((a,b)=>b.count-a.count||b.last-a.last)
  }
  function list(params,exclude=null){
    flush()
    const terms=[],bindings=[]
    function where(sql,...args){terms.push(sql);bindings.push(...args)}
    const ip=params.get('ip'),status=Number(params.get('status')),minute=Number(params.get('minute'))
    const before=Number(params.get('before')),route=params.get('path'),kind=params.get('kind')
    const outcome=params.get('outcome'),days=Number(params.get('days'))
    if(outcome==='good')where('NOT '+bad)
    if(outcome==='bad')where(bad)
    if(ip)where('source=?',ip)
    if(exclude)where('source<>?',exclude)
    if(status)where('status=?',status)
    if(minute)where('t>=? AND t<?',minute,minute+60000)
    else if([1,7,30,90].includes(days)){
      const span=days===1?day/24:day
      where('t>=?',Math.floor(now()/span)*span+span-days*day)
    }
    if(kind)where('kind=?',kind)
    if(route)where('instr(target,?)>0',route.slice(0,256))
    if(!params.has('all'))where("target NOT GLOB '/admin*' AND target NOT IN ('/api/lobby/pulse','/api/version') AND NOT (method='HEAD' AND target='/') OR kind<>'' OR "+bad)
    const condition=terms.map(term=>' AND ('+term+')').join('')
    const map=params.get('map')==='1'?sources(condition,bindings):undefined
    if(before)bindings.push(before)
    const sql=`SELECT r.*,c.info,${bad} AS bad FROM requests r JOIN contexts c ON c.id=r.context
      WHERE 1 ${condition} ${before?'AND r.id<?':''} ORDER BY r.id DESC LIMIT 26`
    const rows=db.prepare(sql).all(...bindings).map(({info,context,...row})=>{
      const headers=JSON.parse(info)
      return {...row,headers,...clientInfo(headers['user-agent'])}
    })
    return {rows,skipped,sources:map}
  }
  return {begin,flush,list,close(){flush();db.close()}}
}
