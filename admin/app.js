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
  if(value!==undefined)n.textContent=value
  if(cls)n.className=cls
  return n
}
function svg(tag,attrs){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [key,val] of Object.entries(attrs))n.setAttribute(key,val)
  return n
}
let data,tab='live',request=0
const offsets={history:0,security:0}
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
function renderList(){
  const {active,time,past,events}=data
  const records=el('records')
  const scroll=records.scrollLeft
  const list=document.createDocumentFragment()
  el('pager').hidden=tab==='live'
  if(tab==='live'){
    text('note','Select a lobby to see its players. Offline seats expire after 90 seconds without a check-in.')
    if(!active.length)list.append(node('div','No active lobbies right now.','empty'))
    for(const room of active){
      const box=node('details'),label=node('summary')
      box.open=!folded.has(room.code)
      box.ontoggle=()=>{
        if(box.isConnected)box.open?folded.delete(room.code):folded.add(room.code)
      }
      const n=room.players.length
      label.append(node('code',room.code),node('span',n+(n===1?' player':' players'),'badge'),
        node('small',duration(time-room.start)+'  ·  '+room.joins+' joins  ·  peak '+room.peak))
      box.append(label,table(['Player','Hamster','Room','Status','In lobby','Last check-in'],room.players.map(p=>[
        node('bdi',p.name),p.coat,p.room||'—',node('span',p.status,p.status==='Playing'?'good':''),
        duration(time-p.joined),duration(time-p.seen)+' ago'
      ])))
      list.append(box)
    }
  }else{
    const history=tab==='history',rows=history?past:events
    const offset=offsets[tab]
    text('note',history?'Sessions end when the last player leaves or times out. Joins count arrivals, including returns. Up to 90 days of history.':
      'Requests grouped by minute and source IP. Rejections and unknown paths can be benign. Sign-ins are excluded from warning totals. Up to 14 days of events.')
    el('prev').disabled=!offset
    el('next').disabled=rows.length<=25
    text('page','Page '+(offset/25+1))
    if(!rows.length)list.append(node('div',history?'No completed sessions yet.':'No recent events.','empty'))
    else if(history)list.append(table(['Lobby','Started','Ended','Duration','Joins','Peak players','Ended by'],
      past.slice(0,25).map(r=>[node('code',r.code),stamp(r.start),stamp(r.finish),duration(r.finish-r.start),r.joins,r.peak,r.reason])))
    else list.append(table(['Time','Event','Source IP','Count'],events.slice(0,25).map(e=>[
      stamp(e.t),node('span',e.kind,e.kind==='Admin signed in'?'good':'warn'),node('code',e.source),fmt(e.count)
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
  text('rooms',fmt(active.length))
  text('roomNote',fmt(sum('visits'))+' sessions in period')
  text('players',fmt(players.length))
  text('playerNote',players.filter(p=>p.status==='Paused').length+' paused · '+players.filter(p=>p.status==='Offline').length+' offline')
  text('joins',fmt(sum('joins')))
  text('joinNote','In selected period')
  text('warnings',fmt(sum('warnings')))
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
    const response=await fetch('/admin/data?'+query,{cache:'no-store',signal:AbortSignal.timeout(9000)})
    if(response.status===401){location.replace('/admin');return}
    if(!response.ok)throw Error()
    const result=await response.json()
    if(id!==request)return
    data=result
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
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b===button))
  if(data)renderList()
}
for(const [id,delta] of [['next',25],['prev',-25]])el(id).onclick=()=>{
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
