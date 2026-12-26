import {isIP} from 'node:net'

export function guard(origin,monitor){
  const limits=new Map()
  function source(req){
    const ip=req.headers['x-real-ip']
    return origin&&typeof ip==='string'&&isIP(ip)?ip:req.socket.remoteAddress||'Unknown'
  }
  function report(kind,ip,agent){monitor?.event(kind,ip,agent)}
  function allow(ip,action,max){
    const key=action+':'+ip
    let stats=limits.get(key)
    const time=Date.now()
    if(!stats||stats.until<=time){
      if(!stats&&limits.size>=30000)return false
      stats={count:0,until:time+60000}
      limits.set(key,stats)
    }
    return ++stats.count<=max
  }
  function clean(){
    const time=Date.now()
    for(const [key,val] of limits)if(val.until<=time)limits.delete(key)
  }
  function audit(req,ip,res){return monitor?.requests.begin(req,ip,res)}
  return {source,report,allow,clean,audit}
}
