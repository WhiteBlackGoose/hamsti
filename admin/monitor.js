import {DatabaseSync} from 'node:sqlite'

const hour=3600000, day=hour*24
const bucket=(time,span)=>Math.floor(time/span)*span

// Store population changes and hourly peaks even for visits between dashboard polls.
// Never put names, chat, session tokens or raw request text in the history.
export function monitor(path,now=Date.now){
  const db=new DatabaseSync(path)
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
    CREATE TABLE IF NOT EXISTS events(
      t INTEGER, kind TEXT, source TEXT, count INTEGER, PRIMARY KEY(t,kind,source)
    );
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, expires INTEGER, generation TEXT);
    CREATE TABLE IF NOT EXISTS checkpoint(t INTEGER);
  `)
  const record=db.prepare(`INSERT INTO visits VALUES(?,?,?,NULL,?,?,NULL)
    ON CONFLICT(id) DO UPDATE SET joins=excluded.joins,peak=excluded.peak`)
  const end=db.prepare('UPDATE visits SET finish=max(start,?),reason=? WHERE id=? AND finish IS NULL')
  const log=db.prepare(`INSERT INTO events VALUES(?,?,?,?)
    ON CONFLICT(t,kind,source) DO UPDATE SET count=count+excluded.count`)
  const rollup=db.prepare(`INSERT INTO hours VALUES(?,?,?,?,?,?)
    ON CONFLICT(t) DO UPDATE SET visits=visits+excluded.visits,joins=joins+excluded.joins,
    players=max(players,excluded.players),rooms=max(rooms,excluded.rooms),warnings=warnings+excluded.warnings`)
  const pending=new Map()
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
  function event(kind,source){
    const t=bucket(now(),60000)
    if(pending.size>=256){kind='Additional events';source='Multiple'}
    const key=t+kind+source
    const row=pending.get(key)
    if(row)row.count++
    else pending.set(key,{t,kind,source,count:1})
  }
  function flush(){
    const t=now()
    if(pending.size){
      db.exec('BEGIN')
      try{
        for(const row of pending.values()){
          log.run(row.t,row.kind,row.source,row.count)
          if(row.kind!=='Admin signed in')sample(row.t,0,0,row.count)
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
      db.prepare('DELETE FROM visits WHERE finish<?').run(t-90*day)
      db.prepare('DELETE FROM events WHERE t<?').run(t-14*day)
      for(const [table,column,limit] of [['events','t',30000],['visits','finish',50000]]){
        db.exec('DELETE FROM '+table+' WHERE rowid IN (SELECT rowid FROM '+table+' WHERE '+column+' IS NOT NULL ORDER BY '+column+' DESC LIMIT -1 OFFSET '+limit+')')
      }
      lastClean=t
    }
  }
  function report(days=1,history=0,security=0){
    flush()
    const time=now(),span=days===1?hour:day
    const start=bucket(time,span)-(days===1?23:days-1)*span
    const series=db.prepare(`SELECT t- (t % ?) AS time, sum(visits) visits, sum(joins) joins,
      max(players) players, max(rooms) rooms, sum(warnings) warnings
      FROM hours WHERE t>=? GROUP BY time ORDER BY time`).all(span,start)
    const past=db.prepare('SELECT code,start,finish,joins,peak,reason FROM visits WHERE finish IS NOT NULL ORDER BY finish DESC,id DESC LIMIT 26 OFFSET ?').all(history)
    const events=db.prepare('SELECT * FROM events ORDER BY t DESC,kind,source LIMIT 26 OFFSET ?').all(security)
    return {time,span,start,series,past,events,
      since:db.prepare('SELECT min(t) AS t FROM hours').get().t,
      total:db.prepare('SELECT sum(visits) visits,sum(joins) joins,max(players) peak FROM hours').get()}
  }
  return {join,leave,resume,event,report,flush,db,close(){flush();db.close()}}
}
