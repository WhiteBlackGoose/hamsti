import {requestLog} from './requests.js'
import {clientInfo} from './client.js'
import {DatabaseSync} from 'node:sqlite'

const hour=3600000, day=hour*24
const retentionDays=100
const ownerActions=['Admin signed in','Owner closed lobby']
const bucket=(time,span)=>Math.floor(time/span)*span

// Store population changes and hourly peaks even for visits between dashboard polls.
// Keep per-request details separate from the lobby and traffic summaries.
export function monitor(path,now=Date.now){
  const db=new DatabaseSync(path)
  const requests=requestLog(path===':memory:'?path:path+'.requests',now,retentionDays)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS visits(
      id TEXT PRIMARY KEY, code TEXT, start INTEGER, finish INTEGER,
      joins INTEGER, peak INTEGER, reason TEXT
    );
    CREATE INDEX IF NOT EXISTS ended ON visits(finish DESC);
    CREATE TABLE IF NOT EXISTS hours(
      t INTEGER PRIMARY KEY, visits INTEGER, joins INTEGER, players INTEGER, rooms INTEGER, warnings INTEGER
    );
    CREATE TABLE IF NOT EXISTS traffic(
      stream TEXT, t INTEGER, kind TEXT, source TEXT, client TEXT, code TEXT, count INTEGER,
      PRIMARY KEY(stream,t,kind,source,client,code)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, expires INTEGER, generation TEXT);
    CREATE TABLE IF NOT EXISTS checkpoint(t INTEGER);
  `)
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='events'").get()){
    db.exec(`BEGIN;
      INSERT INTO traffic SELECT 'security',t,kind,source,'{}','',count FROM events;
      DROP TABLE events;
      COMMIT;`)
  }
  const record=db.prepare(`INSERT INTO visits VALUES(?,?,?,NULL,?,?,NULL)
    ON CONFLICT(id) DO UPDATE SET joins=excluded.joins,peak=excluded.peak`)
  const end=db.prepare('UPDATE visits SET finish=max(start,?),reason=? WHERE id=? AND finish IS NULL')
  const log=db.prepare(`INSERT INTO traffic VALUES(?,?,?,?,?,?,?)
    ON CONFLICT DO UPDATE SET count=count+excluded.count`)
  const recent=db.prepare(`SELECT t,kind,source,client,code,count FROM traffic WHERE stream=? AND source IS NOT ?
    ORDER BY t DESC,kind DESC,source DESC,client DESC,code DESC LIMIT 26 OFFSET ?`)
  const rows=(stream,offset,exclude)=>recent.all(stream,exclude,offset).map(({client,...row})=>({...row,...JSON.parse(client)}))
  const rollup=db.prepare(`INSERT INTO hours VALUES(?,?,?,?,?,?)
    ON CONFLICT(t) DO UPDATE SET visits=visits+excluded.visits,joins=joins+excluded.joins,
    players=max(players,excluded.players),rooms=max(rooms,excluded.rooms),warnings=warnings+excluded.warnings`)
  const pending=new Map()
  const warnings="FROM traffic WHERE stream='security' AND t>=? AND kind NOT IN (?,?)"
  const grouped=db.prepare(`SELECT source,kind,sum(count) count,min(t) first,max(t) last ${warnings}
    GROUP BY source,kind ORDER BY count DESC`)
  const filtered=db.prepare(`SELECT t-(t % ?) AS time, sum(count) AS count ${warnings}
    AND source<>? GROUP BY time`)
  // The caller has just flushed the same snapshot used for the trend chart.
  let cached,trend
  function securityMap(start,geoDate,enrich){
    if(cached?.start===start&&cached.geoDate===geoDate)return cached.sources
    const ips=new Map()
    for(const {source,kind,count,first,last} of grouped.iterate(start,...ownerActions)){
      if(!ips.has(source))ips.set(source,{source,count:0,first,last,kinds:[]})
      const ip=ips.get(source)
      ip.count+=count
      ip.first=Math.min(ip.first,first)
      ip.last=Math.max(ip.last,last)
      ip.kinds.push({kind,count})
    }
    const sources=[...ips.values()].sort((a,b)=>b.count-a.count||b.last-a.last)
    enrich(sources,true)
    cached={start,geoDate,sources}
    return sources
  }
  let players=0,rooms=0,lastClean=-1,lastCheckpoint=-1
  function sample(time,visits=0,joins=0,warnings=0){
    rollup.run(bucket(time,hour),visits,joins,players,rooms,warnings)
  }
  function join(run,count){
    players++
    if(count===1)rooms++
    record.run(run.id,run.code,run.start,run.joins,run.peak)
    sample(now(),Number(count===1),1)
  }
  function leave(run,count,at,reason){
    players--
    if(!count){
      rooms--
      end.run(at,reason,run.id)
    }
  }
  function resume(active){
    const open=new Set()
    for(const {run,count} of active){
      players+=count
      rooms++
      open.add(run.id)
      if(!db.prepare('SELECT 1 FROM visits WHERE id=?').get(run.id)){
        record.run(run.id,run.code,run.start,run.joins,run.peak)
        sample(now(),1,count)
      }
    }
    const last=db.prepare('SELECT t FROM checkpoint').get()?.t??now()
    for(const {id} of db.prepare('SELECT id FROM visits WHERE finish IS NULL').all()){
      if(!open.has(id))end.run(last,'Restart',id)
    }
    flush()
  }
  // Limit distinct groups per minute, including across regular flushes. High
  // cardinality traffic beyond the limit is counted without storing more IPs.
  let minute
  const groups={connections:new Set(),security:new Set()}
  function track(stream,kind,source,info,code=''){
    const t=bucket(now(),60000)
    if(t!==minute){
      minute=t
      for(const set of Object.values(groups))set.clear()
    }
    const group=groups[stream]
    let client=JSON.stringify(info)
    let key=JSON.stringify([stream,t,kind,source,client,code])
    if(group.size>=128&&!group.has(key)){
      key=stream+t
      kind='Additional requests'
      source='Multiple'
      client='{}'
      code=''
    }else group.add(key)
    const row=pending.get(key)
    if(row)row.count++
    else pending.set(key,{stream,t,kind,source,client,code,count:1})
  }
  function event(kind,source,agent,code){
    track('security',kind,source,clientInfo(agent),code)
  }
  function connection(kind,source,agent,code){
    const info=clientInfo(agent)
    track('connections',kind,source,info,code)
    return {source,...info}
  }
  function flush(){
    requests.flush()
    const t=now()
    if(pending.size){
      db.exec('BEGIN')
      try{
        for(const row of pending.values()){
          log.run(row.stream,row.t,row.kind,row.source,row.client,row.code,row.count)
          if(row.stream==='security'&&!ownerActions.includes(row.kind)){
            cached=trend=undefined
            sample(row.t,0,0,row.count)
          }
        }
        db.exec('COMMIT')
        pending.clear()
      }catch(e){db.exec('ROLLBACK');throw e}
    }
    if(t-lastCheckpoint>=30000||lastCheckpoint<0){
      sample(t)
      db.prepare('INSERT OR REPLACE INTO checkpoint(rowid,t) VALUES(1,?)').run(t)
      lastCheckpoint=t
    }
    if(t-lastClean>=hour||lastClean<0){
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(t)
      db.prepare('DELETE FROM visits WHERE finish<?').run(t-retentionDays*day)
      const expire=db.prepare('DELETE FROM traffic WHERE stream=? AND t<?')
      for(const stream of Object.keys(groups))expire.run(stream,t-retentionDays*day)
      cached=trend=undefined
      lastClean=t
    }
  }
  function report(days=1,history=0,security=0,connections=0,exclude=null){
    flush()
    const time=now(),span=days===1?hour:day
    const start=bucket(time,span)-(days===1?23:days-1)*span
    const series=db.prepare(`SELECT t- (t % ?) AS time, sum(visits) visits, sum(joins) joins,
      max(players) players, max(rooms) rooms, sum(warnings) warnings
      FROM hours WHERE t>=? GROUP BY time ORDER BY time`).all(span,start)
    if(exclude){
      // Older hourly totals no longer have IPs. Leave those chart bins unavailable.
      if(trend?.start!==start||trend.span!==span||trend.exclude!==exclude){
        const counts=new Map()
        for(const row of filtered.iterate(span,start,...ownerActions,exclude))counts.set(row.time,row.count)
        trend={start,span,exclude,counts}
      }
      const cutoff=bucket(lastClean-retentionDays*day,span)
      for(const row of series)row.warnings=row.time<cutoff?null:trend.counts.get(row.time)??0
    }
    const past=db.prepare('SELECT code,start,finish,joins,peak,reason FROM visits WHERE finish IS NOT NULL ORDER BY finish DESC,id DESC LIMIT 26 OFFSET ?').all(history)
    return {time,span,start,series,past,retentionDays,
      events:rows('security',security,exclude),connections:rows('connections',connections,exclude),
      since:db.prepare('SELECT min(t) AS t FROM hours').get().t,
      total:db.prepare('SELECT sum(visits) visits,sum(joins) joins,max(players) peak FROM hours').get()}
  }
  return {join,leave,resume,event,connection,report,securityMap,flush,db,requests,close(){flush();requests.close();db.close()}}
}
