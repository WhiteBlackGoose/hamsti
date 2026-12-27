const el=id=>document.getElementById(id)
const text=(id,value)=>el(id).textContent=value
const fmt=value=>value.toLocaleString()
const stamp=time=>new Date(time).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
const day=86400000
function duration(ms){
  const seconds=Math.max(0,Math.floor(ms/1000))
  if(seconds<60)return seconds+'s'
  if(seconds<3600)return Math.floor(seconds/60)+'m '+seconds%60+'s'
  return Math.floor(seconds/3600)+'h '+Math.floor(seconds%3600/60)+'m'
}
function node(tag,value,cls){
  const n=document.createElement(tag)
  if(value!==undefined)n.append(value)
  if(cls)n.className=cls
  return n
}
function svg(tag,attrs){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [key,val] of Object.entries(attrs))n.setAttribute(key,val)
  return n
}
let data,tab='live',request=0
const offsets={history:0,security:0,connections:0}
const folded=new Set()
function chart(id,metric,bins){
  const area=el(id),w=Math.max(260,area.clientWidth),h=170,left=38
  const root=svg('svg',{viewBox:'0 0 '+w+' '+(h+27),role:'img','aria-label':metric+' by '+(data.span===day?'day':'hour')})
  const step=Math.max(1,Math.ceil(Math.max(...bins.map(b=>b[metric]||0))/4))
  const width=(w-left)/bins.length
  const label=(x,y,str,anchor='end')=>{
    const t=svg('text',{x,y,'text-anchor':anchor})
    t.textContent=str
    root.append(t)
  }
  for(let i=0;i<=4;i++){
    const y=h-i*38
    root.append(svg('line',{x1:left,y1:y,x2:w,y2:y}))
    label(left-7,y+4,Intl.NumberFormat(undefined,{notation:'compact'}).format(i*step))
  }
  const hint=node('div','','hint')
  const description=b=>{
    const date=new Date(b.time).toISOString()
    return (data.span===day?date.slice(0,10):date.slice(5,16).replace('T',' '))+' UTC  ·  '+(b[metric]==null?'No data':fmt(b[metric]))
  }
  const recent=()=>hint.textContent=description(bins.at(-1))
  recent()
  bins.forEach((b,i)=>{
    const x=left+i*width,value=b[metric],height=value==null?4:Math.max(1,value*38/step)
    const bar=svg('rect',{x:x+width*.1,y:h-height,width:width*.8,height,rx:Math.min(3,width*.2),class:value==null?'missing':metric==='warnings'?'warn':''})
    const title=svg('title',{})
    title.textContent=description(b)
    bar.append(title)
    root.append(bar)
    if(i===0||i===bins.length-1||i===Math.floor(bins.length/2)){
      const date=new Date(b.time).toISOString()
      const short=data.span===day?date.slice(5,10):date.slice(11,16)
      label(i===0?left:i===bins.length-1?w:x,h+20,short,i===0?'start':i===bins.length-1?'end':'middle')
    }
  })
  root.onpointermove=e=>{
    const x=e.clientX-root.getBoundingClientRect().left
    const bin=bins[Math.floor((x-left)/width)]
    if(bin)hint.textContent=description(bin)
  }
  root.onpointerleave=recent
  area.replaceChildren(root,hint)
}
function table(labels,rows){
  const table=node('table')
  const head=table.createTHead().insertRow()
  for(const value of labels)head.append(node('th',value))
  const body=table.createTBody()
  for(const fields of rows){
    const row=body.insertRow()
    for(const field of fields)row.insertCell().append(field)
  }
  return table
}
function pair(top,bottom){
  const cell=node('div',undefined,'pair')
  cell.append(top,node('small',bottom))
  return cell
}
const networkName=p=>[p.network?.asn?'AS'+p.network.asn:'',p.network?.org].filter(Boolean).join(' · ')
const networkLabels=p=>(p.network?.matches??[]).map(m=>m.label)
function ipButton(p){
  if(!p.network)return node('code',p.source==='Multiple'?'Overflow':p.source||'—')
  const link=node('button',node('code',p.source),'ipLink')
  link.title='View IP network and list matches'
  link.onclick=()=>openNetwork(p)
  return link
}
function networkInfo(p){
  const info=node('div',undefined,'networkInfo')
  if(networkName(p))info.append(node('small',networkName(p)))
  for(const {label,type} of p.network?.matches??[]){
    const tag=node('span',label,'networkTag')
    tag.dataset.type=type
    info.append(tag)
  }
  return info
}
function address(p){
  const cell=pair(ipButton(p),p.location||'Unknown')
  cell.append(networkInfo(p))
  return cell
}
function openNetwork(row){
  const dialog=el('networkDialog'),body=el('networkBody')
  const {lists,asnDate}=data.networks
  text('networkTitle',row?.source||'IP data sources')
  body.replaceChildren()
  if(row){
    body.append(node('p',row.location||'Location unknown'),node('strong',networkName(row)||'Network owner unavailable'))
    if(!row.network.matches.length)body.append(node('p','No match in the active lists.'))
  }
  body.append(node('small',asnDate?'ASN database · '+asnDate:'ASN database unavailable'))
  for(const feed of lists){
    if(row&&!row.network.matches.some(m=>m.id===feed.id))continue
    const line=node('div',undefined,'feed')
    const link=node('a',feed.label)
    link.href=feed.url
    link.rel='noreferrer'
    link.target='_blank'
    const refreshed=feed.updated?'Fetched '+stamp(feed.updated)+' · '+fmt(feed.count)+' entries':'No download'
    line.append(link,node('span',feed.enabled?feed.type:'Inactive','badge'),node('small',refreshed))
    body.append(line)
  }
  dialog.showModal()
}
for(const button of document.querySelectorAll('.networkSources'))button.onclick=()=>openNetwork()
const client=p=>pair(p.browser||'Unknown',[p.device,p.os].filter(Boolean).join(' · ')||'—')
const dialog=el('closeDialog')
let closing
function confirmClose(room){
  closing={code:room.code,id:room.id}
  const n=room.players.length
  text('closeTitle','Close lobby '+room.code+'?')
  text('closeDescription','This disconnects '+n+(n===1?' player':' players')+' and permanently disables this invite. You can’t undo this.')
  dialog.showModal()
}
el('cancelClose').onclick=()=>dialog.close()
el('confirmClose').onclick=async()=>{
  const {code,id}=closing
  dialog.close()
  text('actionStatus','Closing '+code+'…')
  try{
    const response=await fetch('/admin/close',{method:'POST',body:new URLSearchParams({code,id}),signal:AbortSignal.timeout(9000)})
    if(response.status===401){location.replace('/admin');return}
    text('actionStatus',response.ok?'Closed lobby '+code+'.':response.status===409?'That session has already ended.':'Could not close the lobby. Try again.')
  }catch{text('actionStatus','Connection lost. Check the live list before retrying.')}
  refresh()
}
let filters=new URLSearchParams(),pages=[0],logRequest=0
const form=el('requestFilters')
const requestDays=el('requestDays'),outcome=el('outcome')
const excludeMe=el('excludeMe')
const preference='hamsti.admin.excludeMe'
try{excludeMe.checked=localStorage.getItem(preference)==='1'}catch{}
excludeMe.onchange=()=>{
  try{localStorage.setItem(preference,excludeMe.checked?'1':'0')}catch{}
  offsets.security=offsets.connections=0
  pages=[0]
  refresh()
}
requestDays.onchange=outcome.onchange=()=>{
  pages=[0]
  loadRequests(true)
}
const exactTime=t=>new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'medium'})
const statusLabel=row=>row.status===0?'Dropped':row.status===499?'Aborted':String(row.status)
function details(row){
  const dialog=el('requestDialog'),fields=el('requestFields')
  text('requestTitle',row.method+' · '+statusLabel(row))
  fields.replaceChildren()
  function field(key,value){
    if(value!=null&&value!=='')fields.append(node('dt',key),node('dd',value))
  }
  field('Requested path',row.target)
  field('UTC time',new Date(row.t).toISOString())
  field('Event',row.kind)
  field('Source IP',row.source)
  field('Source port',row.port)
  field('Location',row.location)
  field('Network',networkName(row))
  field('Current IP matches',networkLabels(row).join(' · ')||'Other (no matching IP lists)')
  if(row.device==='Bot'||row.device==='Scanner')field('Reported by client',row.browser+' · unverified header')
  field('Reported client',[row.browser,row.device,row.os].filter(Boolean).join(' · '))
  field('Elapsed',row.elapsed/1000+' ms')
  if(row.status!==101){
    field('Request body',fmt(row.received)+' bytes')
    field('Response body',fmt(row.sent)+' bytes')
  }
  const names={'x-hamsti-protocol':'Client protocol','x-hamsti-tls':'TLS','x-hamsti-cipher':'Cipher','backend':'Backend protocol'}
  for(const [name,value] of Object.entries(row.headers))field(names[name]||name,value)
  dialog.showModal()
}
el('requestDialog').onclick=e=>{if(e.target===el('requestDialog'))el('requestDialog').close()}
function queryRequests(params,resetOptions=true){
  filters=params
  pages=[0]
  if(resetOptions){
    outcome.value='both'
    requestDays.value='100'
  }
  form.reset()
  for(const [key,value] of filters)if(form.elements.namedItem(key))form.elements.namedItem(key).value=value
  el('includeAll').checked=filters.has('all')
  const minute=filters.get('minute')
  requestDays.hidden=!!minute
  text('requestScope',minute?[filters.get('kind')||'All requests',stamp(Number(minute)),filters.get('ip')].filter(Boolean).join(' · '):'')
  if(tab!=='requests')document.querySelector('[data-tab="requests"]').click()
  else loadRequests(true)
}
form.onsubmit=e=>{
  e.preventDefault()
  const query=new URLSearchParams(new FormData(form))
  for(const key of ['minute','kind'])if(filters.has(key))query.set(key,filters.get(key))
  queryRequests(query,false)
}
el('resetRequests').onclick=()=>{
  trafficMap.clearSelection()
  queryRequests(new URLSearchParams())
}
function countLink(e,security){
  if(e.source==='Multiple')return fmt(e.count)
  const button=node('button',fmt(e.count),'inspect')
  button.title='View requests from this IP during that minute'
  button.onclick=()=>{
    const params=new URLSearchParams({ip:e.source,minute:e.t,all:'1'})
    if(security)params.set('kind',e.kind)
    queryRequests(params)
  }
  return button
}
async function loadRequests(reset=false){
  const id=++logRequest
  if(reset){
    el('records').replaceChildren(node('div','Loading requests…','empty'))
    el('pager').hidden=true
    text('note','')
  }
  const query=new URLSearchParams(filters)
  query.set('map','1')
  query.set('outcome',outcome.value)
  query.set('days',requestDays.value)
  if(excludeMe.checked)query.set('excludeMe','1')
  if(pages.at(-1))query.set('before',pages.at(-1))
  try{
    const response=await fetch('/admin/requests?'+query,{cache:'no-store',signal:AbortSignal.timeout(9000)})
    if(response.status===401){location.replace('/admin');return}
    if(!response.ok)throw Error()
    const {rows,skipped,sources}=await response.json()
    if(id!==logRequest||tab!=='requests')return
    trafficMap.update(sources)
    const records=el('records')
    const scroll=records.scrollLeft
    const list=rows.slice(0,25).map(row=>{
      const path=node('button',row.target,'path')
      path.onclick=()=>details(row)
      const code=node('span',statusLabel(row),row.bad?'warn':'good')
      return [pair(exactTime(row.t),row.elapsed/1000+' ms'),pair(row.method,code),pair(path,row.kind),address(row),client(row)]
    })
    records.replaceChildren(list.length?table(['Time','Method','Path · select for details','Source','Client'],list):
      node('div',filters.has('minute')?'No matching details. Older events may predate request logging.':'No matching requests.','empty'))
    records.scrollLeft=scroll
    el('pager').hidden=false
    el('prev').disabled=pages.length===1
    el('next').disabled=rows.length<=25
    el('next').dataset.before=rows[24]?.id||''
    text('page','Page '+pages.length)
    text('note','Sensitive query values are masked. Routine checks and admin traffic are hidden by default.'+
      (skipped?' Details skipped since restart: '+fmt(skipped):''))
  }catch{
    if(id===logRequest&&tab==='requests'){
      text('note','Could not load requests. Retrying…')
      text('mapTotals','Could not refresh map. Retrying…')
    }
  }
}
function renderList(){
  if(tab==='security'&&data.sources)trafficMap.update(data.sources)
  if(tab==='requests'){
    loadRequests()
    return
  }
  const {active,time,past,events,connections,retentionDays}=data
  const records=el('records')
  const scroll=records.scrollLeft
  const list=document.createDocumentFragment()
  el('pager').hidden=tab==='live'
  if(tab==='live'){
    text('note','Select a lobby to see its players. Offline seats expire after 90 seconds without a check-in.')
    if(!active.length)list.append(node('div','No active lobbies right now.','empty'))
    for(const room of active){
      const box=node('details'),label=node('summary')
      box.open=!folded.has(room.id)
      box.ontoggle=()=>{
        if(box.isConnected)box.open?folded.delete(room.id):folded.add(room.id)
      }
      const n=room.players.length
      const close=node('button','Close lobby','close')
      close.onclick=e=>{e.preventDefault();confirmClose(room)}
      label.append(node('code',room.code),node('span',n+(n===1?' player':' players'),'badge'),
        node('small',duration(time-room.start)+'  ·  '+room.joins+' joins  ·  peak '+room.peak),close)
      box.append(label,table(['Player','Status','IP / Location','Browser / Device / OS','In lobby'],room.players.map(p=>[
        pair(node('bdi',p.name),p.coat),pair(node('span',p.status,p.status==='Playing'?'good':''),p.room||'—'),
        address(p),client(p),pair(duration(time-p.joined),'Seen '+duration(time-p.seen)+' ago')
      ])))
      list.append(box)
    }
  }else{
    const history=tab==='history',security=tab==='security',rows=history?past:security?events:connections
    const offset=offsets[tab]
    const notes={
      history:'Sessions end when the last player leaves, times out or the owner closes the lobby. Joins include returns.',
      connections:'Game page requests and lobby connections grouped by minute and client. Counts include page reloads.',
      security:'Select a count to inspect paths for that event, IP and minute. Rejections can be benign. Owner actions are excluded from warning totals.'
    }
    text('note',notes[tab]+' Kept for '+retentionDays+' days.')
    el('prev').disabled=!offset
    el('next').disabled=rows.length<=25
    text('page','Page '+(offset/25+1))
    if(!rows.length)list.append(node('div',history?'No completed sessions yet.':'No recent events.','empty'))
    else if(history)list.append(table(['Lobby','Started','Ended','Duration','Joins','Peak players','Ended by'],
      past.slice(0,25).map(r=>[node('code',r.code),stamp(r.start),stamp(r.finish),duration(r.finish-r.start),r.joins,r.peak,r.reason])))
    else list.append(table(['Time','Event','IP / Location','Browser / Device / OS','Count'],rows.slice(0,25).map(e=>[
      stamp(e.t),pair(node('span',e.kind,!security?'':['Admin signed in','Owner closed lobby'].includes(e.kind)?'good':'warn'),e.code),
      address(e),client(e),countLink(e,security)
    ])))
  }
  records.replaceChildren(list)
  records.scrollLeft=scroll
}
function render(){
  if(!data)return
  const {series,time,span,start,active,total}=data
  const indexed=new Map(series.map(b=>[b.time,b]))
  const bins=[]
  for(let t=start;t<=time;t+=span)bins.push(indexed.get(t)||{time:t})
  const sum=key=>series.reduce((n,row)=>n+row[key],0)
  const players=active.flatMap(room=>room.players)
  text('geoDate',data.geoDate?'Database '+data.geoDate:'Database unavailable')
  const feeds=data.networks.lists
  text('networkStatus','IP data sources · '+feeds.filter(f=>f.enabled).length+' of '+feeds.length+' lists active')
  text('rooms',fmt(active.length))
  text('roomNote',fmt(sum('visits'))+' sessions in period')
  text('players',fmt(players.length))
  text('playerNote',players.filter(p=>p.status==='Paused').length+' paused · '+players.filter(p=>p.status==='Offline').length+' offline')
  text('joins',fmt(sum('joins')))
  text('joinNote','In selected period')
  text('warnings',fmt(sum('warnings')))
  text('warningNote',data.excludingMe?
    'Excluding my IP'+(time-start>data.retentionDays*day?' · Last '+data.retentionDays+' days':''):'In selected period')
  el('warnings').className=sum('warnings')?'warn':''
  text('total','Since '+new Date(data.since).toLocaleDateString()+' · '+fmt(total.visits)+' sessions · '+fmt(total.joins)+' joins · '+fmt(total.peak)+' peak players')
  text('period',(span===day?'Daily':'Hourly')+' · UTC · Current interval in progress')
  chart('leftChart',el('activity').value,bins)
  chart('rightChart',el('trend').value,bins)
  renderList()
}
async function refresh(){
  const id=++request
  try{
    const query=new URLSearchParams({days:el('range').value,...offsets})
    if(excludeMe.checked)query.set('excludeMe','1')
    if(tab==='security')query.set('map','1')
    const response=await fetch('/admin/data?'+query,{cache:'no-store',signal:AbortSignal.timeout(9000)})
    if(response.status===401){location.replace('/admin');return}
    if(!response.ok)throw Error()
    const result=await response.json()
    if(id!==request)return
    data=result
    data.excludingMe=query.has('excludeMe')
    render()
    text('status','Live · '+new Date(data.time).toLocaleTimeString())
    el('status').className='ok'
  }catch{
    text('status','Refresh failed · retrying')
    el('status').className='error'
  }
}
for(const button of document.querySelectorAll('[data-tab]'))button.onclick=()=>{
  tab=button.dataset.tab
  text('actionStatus','')
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b===button))
  form.hidden=tab!=='requests'
  const mapped=tab==='security'||tab==='requests'
  el('securityMap').hidden=!mapped
  el('ipFilter').hidden=tab==='live'||tab==='history'
  if(tab==='connections')form.before(el('ipFilter'))
  if(mapped){
    el('unmapped').before(el('ipFilter'))
    trafficMap.load(tab==='requests')
    if(tab==='security')refresh()
  }
  if(tab==='requests')loadRequests(true)
  else if(data)renderList()
}
for(const [id,delta] of [['next',25],['prev',-25]])el(id).onclick=()=>{
  if(tab==='requests'){
    if(delta>0)pages.push(el('next').dataset.before)
    else pages.pop()
    loadRequests(true)
    return
  }
  offsets[tab]+=delta
  el(id).disabled=true
  refresh()
}
el('activity').onchange=el('trend').onchange=render
el('range').onchange=refresh
addEventListener('resize',render)
addEventListener('pageshow',refresh)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
setInterval(()=>{if(!document.hidden)refresh()},5000)
