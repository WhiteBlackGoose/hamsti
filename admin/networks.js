import {readFileSync,statSync} from 'node:fs'
import {isIP} from 'node:net'
import {join} from 'node:path'
import {Reader} from 'mmdb-lib'

// Fixed public sources only. No dashboard request or visitor IP enters a feed URL.
const google='https://developers.google.com/static/crawling/ipranges/'
const x4b='https://raw.githubusercontent.com/X4BNet/lists_vpn/main/output/'
const definitions=[
  ['tor','Tor exit','Tor','https://check.torproject.org/torbulkexitlist','lines',100],
  ['google','Google crawler','Bot',google+'common-crawlers.json','json',20],
  ['special','Google special crawler','Bot',google+'special-crawlers.json','json'],
  ['bing','Bingbot','Bot','https://www.bing.com/toolbox/bingbot.json','json'],
  ['applebot','Applebot','Bot','https://search.developer.apple.com/applebot.json','json'],
  ['gpt','GPTBot','Bot','https://openai.com/gptbot.json','json'],
  ['oai','OAI-SearchBot','Bot','https://openai.com/searchbot.json','json'],
  ['perplexity','PerplexityBot','Bot','https://www.perplexity.ai/perplexitybot.json','json'],
  ['chat','ChatGPT-User','Fetcher','https://openai.com/chatgpt-user.json','json'],
  ['pplx','Perplexity-User','Fetcher','https://www.perplexity.ai/perplexity-user.json','json'],
  ['censys','Censys','Scanner','https://docs.censys.com/docs/opt-out-of-data-collection.md','scanner',5],
  ['measurement','Internet Measurement','Scanner','https://www.internet-measurement.com/','scanner',5],
  ['reports','Blocklist.de report','Reported','https://lists.blocklist.de/lists/all.txt','lines',100],
  ['relay','iCloud Private Relay','Relay','https://mask-api.icloud.com/egress-ip-ranges.csv','csv',1000],
  ['vpn4','Possible VPN','VPN',x4b+'vpn/ipv4.txt','lines',100],
  ['vpn6','Possible VPN','VPN',x4b+'vpn/ipv6.txt','lines',10],
  ['aws','AWS','Hosting','https://ip-ranges.amazonaws.com/ip-ranges.json','aws',100],
  ['cloud','Google Cloud','Hosting','https://www.gstatic.com/ipranges/cloud.json','json',100],
  ['cf','Cloudflare proxy','Proxy','https://api.cloudflare.com/client/v4/ips','cloudflare',5],
  ['dc4','Hosting / VPN range','Hosting',x4b+'datacenter/ipv4.txt','lines',1000],
  ['dc6','Hosting / VPN range','Hosting',x4b+'datacenter/ipv6.txt','lines',100]
]
export const feeds=definitions.map(([id,label,type,url,format,min=1])=>({id,label,type,url,format,min}))
export const asnPage='https://db-ip.com/db/download/ip-to-asn-lite'

// Fixed-width keys within each address family give the same order as the IPs.
export function ipKey(ip){
  const family=isIP(ip)
  if(!family||ip.includes('%'))return null
  const v4=s=>Buffer.from(s.split('.').map(Number)).toString('hex')
  if(family===4)return '4'+v4(ip)
  const [left,right]=ip.replace(/[\d.]+\.[\d.]+$/,s=>{
    const hex=v4(s)
    return hex.slice(0,4)+':'+hex.slice(4)
  }).split('::')
  const expand=s=>s?s.split(':').map(n=>n.padStart(4,'0')).join('').toLowerCase():''
  const hex=expand(left).padEnd(32-expand(right).length,'0')+expand(right)
  return hex.startsWith('00000000000000000000ffff')?'4'+hex.slice(24):'6'+hex
}

function contains(ranges,key){
  let low=0,high=ranges.length
  while(low<high){
    const mid=(low+high)>>>1
    if(ranges[mid][0]<=key)low=mid+1
    else high=mid
  }
  return low>0&&ranges[low-1][1]>=key
}

export function asnReader(buffer){
  const reader=new Reader(buffer)
  if(!reader.metadata.databaseType.startsWith('DBIP-ASN-Lite'))throw Error('Unexpected ASN data')
  return reader
}

export function networkLookup(dir,now=Date.now){
  const files=[
    {name:'networks.json',parse:buffer=>JSON.parse(buffer)},
    {name:'asn.mmdb',parse:asnReader}
  ]
  let checked=-Infinity,active=[],status={}
  const cache=new Map()
  function refresh(){
    const time=now()
    if(time-checked<60000)return
    checked=time
    for(const file of files){
      try{
        const path=join(dir,file.name)
        const info=statSync(path,{throwIfNoEntry:false})
        if(!info||info.mtimeMs===file.mtime)continue
        file.value=file.parse(readFileSync(path))
        file.mtime=info.mtimeMs
      }catch{console.warn('Unable to reload '+file.name)}
    }
    cache.clear()
    active=[]
    const lists=feeds.map(({id,type,label,url})=>{
      const list=files[0].value?.[id]
      const maxAge=['Tor','Reported'].includes(type)?86400000:7*86400000
      const enabled=!!list&&time-list.updated<maxAge
      if(enabled)active.push({ranges:list.ranges,match:{id,type,label}})
      return {id,type,label,url,enabled,updated:list?.updated,count:list?.count}
    })
    status={lists,asnDate:files[1].value?.metadata.buildEpoch.toISOString().slice(0,10)}
  }
  function enrich(rows){
    refresh()
    for(const row of rows){
      const ip=row.source
      if(!cache.has(ip)){
        const key=ipKey(ip)
        if(!key)continue
        let asn
        try{asn=files[1].value?.get(ip)}catch{}
        const matches=active.filter(f=>contains(f.ranges,key)).map(f=>f.match)
        if(cache.size>=10000)cache.clear()
        cache.set(ip,{asn:asn?.autonomous_system_number,org:asn?.autonomous_system_organization,matches})
      }
      row.network=cache.get(ip)
    }
    return status
  }
  return enrich
}
