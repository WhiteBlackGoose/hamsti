import {readFileSync,statSync} from 'node:fs'
import {isIP} from 'node:net'
import {Reader} from 'mmdb-lib'
import Bowser from 'bowser'

const browsers=new Set(Object.values(Bowser.BROWSER_MAP))
const systems=new Set(Object.values(Bowser.OS_MAP))
const devices={mobile:'Phone',tablet:'Tablet',desktop:'Desktop',tv:'TV',bot:'Bot'}
const unknown='Unknown'

// Traffic summaries use broad labels. User-Agent is untrusted and may contain arbitrary text.
export function clientInfo(agent){
  if(!agent)return {}
  // This scanner also advertises Chrome and macOS in its compatibility string.
  if(/^visionheight\.com\/scan(?:\s|$)/i.test(agent)){
    return {browser:'VisionHeight',os:unknown,device:'Scanner'}
  }
  try{
    const {browser,os,platform}=Bowser.parse(agent.slice(0,512))
    const major=/^\d{1,4}\b/.exec(browser.version)?.[0]
    const tool=/^(curl|Wget|python-requests|PostmanRuntime|Go-http-client)\//i.exec(agent)?.[1]
    return {
      browser:browsers.has(browser.name)?browser.name+(major?' '+major:''):tool||unknown,
      os:systems.has(os.name)?os.name:unknown,
      device:devices[platform.type]||(tool?'Client':unknown)
    }
  }catch{return {}}
}

// A local lookup at report time also covers addresses logged before this feature.
export function locations(path){
  let reader,mtime,checked=0
  function load(){
    if(Date.now()-checked<60000)return
    checked=Date.now()
    try{
      const info=statSync(path,{throwIfNoEntry:false})
      if(!info||mtime===info.mtimeMs)return
      const next=new Reader(readFileSync(path))
      if(next.metadata.databaseType!=='DBIP-City-Lite')throw Error('Unexpected database')
      reader=next
      mtime=info.mtimeMs
    }catch{console.warn('Unable to load the local IP location database')}
  }
  load()
  return function enrich(rows,coordinates=false){
    load()
    const cache=new Map()
    for(const row of rows){
      const ip=row.source
      if(!ip||!isIP(ip))continue
      if(!cache.has(ip)){
        let match
        try{match=reader?.get(ip)}catch{}
        const city=match?.city?.names?.en
        const region=match?.subdivisions?.[0]?.names?.en
        const country=match?.country?.names?.en
        const info={location:[...new Set([city,region,country].filter(Boolean))].join(', ')||unknown}
        const {latitude:lat,longitude:lon}=match?.location??{}
        if(coordinates&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180){
          Object.assign(info,{lat,lon})
        }
        cache.set(ip,info)
      }
      Object.assign(row,cache.get(ip))
    }
    return reader?.metadata.buildEpoch?.toISOString().slice(0,10)??null
  }
}
