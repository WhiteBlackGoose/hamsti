// Run separately from the game process. Refreshes public data, never reads traffic.
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {feeds,ipKey,asnPage,asnReader} from './networks.js'

async function download(url,limit=20*1024*1024){
  const res=await fetch(url,{signal:AbortSignal.timeout(60000),redirect:'error'})
  if(!res.ok)throw Error('HTTP '+res.status)
  const chunks=[]
  let length=0
  for await(const part of res.body){
    length+=part.length
    if(length>limit)throw Error('Download too large')
    chunks.push(part)
  }
  return Buffer.concat(chunks)
}

function entries(format,text){
  if(format==='lines')return text.trim().split(/\s+/)
  if(format==='csv')return text.trim().split('\n').map(line=>line.slice(0,line.indexOf(',')))
  if(format==='scanner')return text.split(/\r?\n/).map(s=>s.trim()).filter(s=>/^[\da-f:.]+\/\d+$/i.test(s))
  const data=JSON.parse(text)
  if(format==='cloudflare')return [...data.result.ipv4_cidrs,...data.result.ipv6_cidrs]
  if(format==='aws')return [...data.prefixes.map(p=>p.ip_prefix),...data.ipv6_prefixes.map(p=>p.ipv6_prefix)]
  return data.prefixes.map(p=>p.ipv4Prefix??p.ipv6Prefix)
}

// Sort and coalesce intersecting or adjacent CIDRs within each feed. Never
// merge across providers, since a crawler can also occupy a hosting range.
export function compile(format,text,min=1){
  const lines=entries(format,text)
  if(lines.length<min||lines.length>600000)throw Error('Unexpected feed size')
  const intervals=lines.map(line=>{
    const [ip,prefix,extra]=line.split('/')
    const key=ipKey(ip)
    if(!key||extra!==undefined)throw Error('Invalid address')
    const bits=(key.length-1)*4
    const n=prefix===undefined?bits:Number(prefix)
    if(!Number.isInteger(n)||n<8||n>bits)throw Error('Unexpected network prefix')
    const shift=BigInt(bits-n)
    const start=BigInt('0x'+key)>>shift<<shift
    return [start,start+(1n<<shift)-1n]
  }).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)
  const merged=[]
  for(const entry of intervals){
    const prev=merged.at(-1)
    if(!prev||entry[0]>prev[1]+1n)merged.push(entry)
    else if(entry[1]>prev[1])prev[1]=entry[1]
  }
  return {count:lines.length,ranges:merged.map(([lo,hi])=>[lo.toString(16),hi.toString(16)])}
}

function save(path,content){
  const tmp=path+'.'+process.pid+'.tmp'
  writeFileSync(tmp,content,{mode:0o600,flag:'wx'})
  renameSync(tmp,path)
}

async function updateASN(dir){
  const path=join(dir,'asn.mmdb')
  const html=(await download(asnPage)).toString()
  const url=html.match(/https:\/\/download\.db-ip\.com\/free\/dbip-asn-lite-\d{4}-\d{2}\.mmdb\.gz/)?.[0]
  const sha=html.slice(0,html.indexOf(url)).match(/\b[a-f0-9]{40}\b/g)?.at(-1)
  if(!url||!sha)throw Error('Missing DB-IP metadata')
  const valid=buffer=>createHash('sha1').update(buffer).digest('hex')===sha
  try{if(valid(readFileSync(path)))return}catch(e){if(e.code!=='ENOENT')throw e}
  const buffer=gunzipSync(await download(url),{maxOutputLength:64*1024*1024})
  if(!valid(buffer))throw Error('ASN checksum mismatch')
  asnReader(buffer)
  save(path,buffer)
}

async function update(dir){
  const path=join(dir,'networks.json')
  let lists={}
  try{lists=JSON.parse(readFileSync(path))}catch(e){if(e.code!=='ENOENT')throw e}
  let failed=0
  try{await updateASN(dir);console.log('ASN database verified')}
  catch(e){console.error('ASN:',e.message);failed++}
  // Keep the upstream license and data credits beside the compiled lists.
  try{
    const notice=await download('https://raw.githubusercontent.com/X4BNet/lists_vpn/main/README.md',1024*1024)
    save(join(dir,'x4b-notice.md'),notice)
  }catch(e){console.error('X4B notice:',e.message);failed++}
  for(const {id,url,format,min} of feeds){
    try{
      const data=compile(format,(await download(url)).toString(),min)
      lists[id]={...data,updated:Date.now()}
      console.log(id,data.count,'entries,',data.ranges.length,'ranges')
    }catch(e){console.error(id,e.message);failed++}
  }
  save(path,JSON.stringify(lists))
  if(failed)process.exitCode=1
}

if(import.meta.main)await update(process.argv[2]||'/state')
