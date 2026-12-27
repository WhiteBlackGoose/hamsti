// Country outlines are local Natural Earth vectors. Source coordinates come
// exclusively from the authenticated dashboard response.
const trafficMap=(()=>{
  const world=el('world'),canvas=world.querySelector('canvas'),ctx=canvas.getContext('2d')
  const markers=el('markers'),list=el('sourceList')
  const preview=el('mapPreview'),expand=el('expandMap'),panel=el('securityMap')
  const toggle=el('toggleSources'),sidebar=el('mapSources')
  const networkType=el('networkType')
  const categories={
    Tor:['Tor exits','#7850aa','M9 2l3 4 3-4M12 6C10 9 4 10 4 15a8 7 0 0 0 16 0c0-5-6-6-8-9Zm0 1c-5 7-5 10 0 15m0-15c5 7 5 10 0 15'],
    Bot:['Bots','#08796c','M12 7V3m-2 0h4M6 7h12q2 0 2 2v9q0 2-2 2H6q-2 0-2-2V9q0-2 2-2ZM2 12v4m20-4v4M9 12v2m6-2v2m-5 3h4'],
    Fetcher:['AI fetchers','#276788','M10 3c0 6 3 9 8 9-5 0-8 3-8 9 0-6-3-9-8-9 5 0 8-3 8-9Zm9-1v6m-3-3h6m-3 11v5m-2.5-2.5h5'],
    Scanner:['Scanners','#b85b19','M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4m-1-4h20M7 8v1m5-1v1m5-1v1M7 15v1m5-1v1m5-1v1'],
    Reported:['Reported IPs','#b43c33','M10 4q2-3 4 0l8 14q1 2-2 2H4q-3 0-2-2ZM12 9v4m0 3v.4'],
    Relay:['Private relays','#4857ac','M12 12a2 2 0 1 1 0-.1ZM8 7a7 7 0 0 0 0 10M16 7a7 7 0 0 1 0 10M5 4a11 11 0 0 0 0 16M19 4a11 11 0 0 1 0 16'],
    VPN:['Possible VPNs','#5464ae','M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6ZM12 12a2 2 0 1 1 .01 0v3'],
    Proxy:['Proxies','#96632a','M3 7h18l-4-4m4 14H3l4 4M10 12h4'],
    Hosting:['Hosting','#347496','M5 3h14q2 0 2 2v4q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm0 10h14q2 0 2 2v4q0 2-2 2H5q-2 0-2-2v-4q0-2 2-2ZM7 7h1m-1 10h1m4-10h5m-5 10h5'],
    none:['No list match','#79766f','M22 12a10 10 0 1 1 0-.1ZM2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20Z']
  }
  function icon(type){
    const root=svg('svg',{viewBox:'0 0 24 24','aria-hidden':true})
    root.append(svg('path',{d:categories[type][2]}))
    return root
  }
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max))
  const total=rows=>rows.reduce((n,r)=>n+r.count,0)
  const failures=rows=>rows.reduce((n,r)=>n+r.bad,0)
  const tone=(count,bad)=>bad===0?'good':bad===count?'warn':'mixed'
  const amount=(n,unit)=>fmt(n)+' '+unit+(n===1?'':'s')
  const located=r=>r.lat!=null&&r.lon!=null
  const compact=new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1})
  let countries,loading=false,allSources=[],sources=[],selection=null,signature,limit=25,requestsMode
  let width,height,scale,cx=0,cy=-5,zoom=1,frame,drag
  const px=x=>(x-cx)*scale+width/2
  const py=y=>(y-cy)*scale+height/2

  const chartToggle=el('toggleChart'),chartBars=el('networkBars'),keyArea=el('networkKey')
  const groupBy=el('groupBy'),more=el('moreNetworks'),named=el('namedNetworks')
  // Add entries to a strip along the shorter edge until the worst tile
  // would become less square. Each strip consumes its exact share of area.
  function treemap(weights,w,h){
    const scale=w*h/weights.reduce((a,b)=>a+b,0)
    const areas=weights.map(n=>n*scale),boxes=[]
    let x=0,y=0
    while(boxes.length<areas.length){
      const start=boxes.length,side=Math.min(w,h)
      let end=start,sum=0,worst=Infinity
      while(end<areas.length){
        const next=sum+areas[end],square=(next/side)**2
        const score=Math.max(areas[start]/square,square/areas[end])
        if(score>worst)break
        worst=score
        sum=next
        end++
      }
      const thickness=sum/side,vertical=w>=h
      let offset=0
      for(let i=start;i<end;i++){
        const span=areas[i]/thickness
        boxes.push(vertical?[x,y+offset,thickness,span]:[x+offset,y,span,thickness])
        offset+=span
      }
      if(vertical){x+=thickness;w-=thickness}
      else{y+=thickness;h-=thickness}
    }
    return boxes
  }

  // Pack largest first, trying tangent positions around existing circles.
  // Using sqrt for the radius keeps area proportional to traffic.
  function pack(weights,w,h){
    const placed=[],angles=Array.from({length:36},(_,i)=>[Math.cos(i*Math.PI/18),Math.sin(i*Math.PI/18)])
    let left=0,right=0,top=0,bottom=0
    for(const n of weights){
      const r=Math.sqrt(n)
      let best=Infinity,x=0,y=0
      for(const anchor of placed){
        for(const [dx,dy] of angles){
          const a=anchor.x+dx*(anchor.r+r),b=anchor.y+dy*(anchor.r+r)
          const score=Math.hypot(a/w,b/h)
          if(score>=best||placed.some(p=>(a-p.x)**2+(b-p.y)**2<(r+p.r)**2-1e-7))continue
          best=score
          x=a
          y=b
        }
      }
      placed.push({x,y,r})
      left=Math.min(left,x-r)
      right=Math.max(right,x+r)
      top=Math.min(top,y-r)
      bottom=Math.max(bottom,y+r)
    }
    for(const circle of placed){
      circle.x-=(left+right)/2
      circle.y-=(top+bottom)/2
    }
    return {placed,width:right-left,height:bottom-top}
  }
  function bubbleCloud(weights,w,h){
    const cloud=pack(weights,w,h)
    const scale=Math.min(w/cloud.width,h/cloud.height)
    return cloud.placed.map(({x,y,r})=>[w/2+(x-r)*scale,h/2+(y-r)*scale,2*r*scale,2*r*scale])
  }

  // Pack children first in common radius units. Enclose each cloud in a
  // parent circle, then pack the parents without rescaling individual clouds.
  function enclose(weights){
    let circles
    if(weights.length<=pageSize){
      circles=pack(weights,1,1).placed
    }else{
      // Bound the tangent search even for large provider lists.
      const chunks=[],step=Math.ceil(weights.length/pageSize)
      for(let i=0;i<weights.length;i+=step)chunks.push(enclose(weights.slice(i,i+step)))
      const centers=pack(chunks.map(c=>c.radius**2),1,1).placed
      circles=chunks.flatMap(({circles},i)=>circles.map(({x,y,r})=>({x:x+centers[i].x,y:y+centers[i].y,r})))
    }
    const radius=circles.reduce((max,c)=>Math.max(max,Math.hypot(c.x,c.y)+c.r),0)
    return {circles,radius}
  }

  const styles=el('networkView').querySelectorAll('button')
  const pageSize=48
  let view='tree',plotPage=0
  try{
    const saved=localStorage.getItem('hamsti.admin.chart')
    if([...styles].some(btn=>btn.dataset.view===saved))view=saved
  }catch{}
  for(const btn of styles)btn.onclick=()=>{
    view=btn.dataset.view
    try{localStorage.setItem('hamsti.admin.chart',view)}catch{}
    plotPage=0
    chart()
  }
  el('plotPrev').onclick=()=>{plotPage--;chart()}
  el('plotNext').onclick=()=>{plotPage++;chart()}
  const weight=button=>Number(button.dataset.weight)
  function position(button,[x,y,width,height],padding=4){
    const short=Math.min(width,height)
    const gap=Math.min(padding,short*.08)
    Object.assign(button.style,{left:(x+gap/2)+'px',top:(y+gap/2)+'px',width:(width-gap)+'px',height:(height-gap)+'px'})
    return [width-gap,height-gap]
  }
  function layoutLeaf(button,box){
    const [width,height]=position(button,box)
    const space=Math.min(height,width*1.25),short=Math.min(width,height)
    if(space>=58)button.dataset.size=space>=149?'large':space>=116?'medium':'small'
    else if(short>=16&&Math.max(width,height)>=70)button.dataset.size=width>height?'wide':'tall'
    else button.dataset.size=short>=30?'mark':short>=15?'tiny':'dot'
    button.querySelector('strong').textContent=width<100&&weight(button)>=1000?compact.format(weight(button)):fmt(weight(button))
  }
  function layoutPlot(){
    if(view==='bars')return
    const items=[...keyArea.children],w=keyArea.clientWidth,h=keyArea.clientHeight
    if(!items.length||!w||!h)return
    const cloud=view==='cloud'
    const layout=cloud?bubbleCloud:treemap
    if(groupBy.value!=='nested'){
      const boxes=layout(items.map(weight),w,h)
      items.forEach((button,i)=>layoutLeaf(button,boxes[i]))
      return
    }
    const leaves=items.map(group=>[...group.querySelectorAll('.leaf')])
    const packs=cloud?leaves.map(buttons=>enclose(buttons.map(weight))):[]
    const outer=layout(cloud?packs.map(p=>p.radius**2):items.map(weight),w,h)
    items.forEach((group,i)=>{
      const [width,height]=position(group,outer[i],7)
      const title=group.firstElementChild
      const head=cloud?width*.14:Math.min(30,height*.28)
      title.hidden=head<15||width<55
      title.classList.toggle('compact',width<(cloud?225:128))
      title.style.height=head+'px'
      const buttons=leaves[i]
      if(cloud){
        const {circles,radius}=packs[i]
        const scale=width*.412/radius
        circles.forEach(({x,y,r},j)=>layoutLeaf(buttons[j],[
          width*.5+(x-r)*scale,height*.56+(y-r)*scale,2*r*scale,2*r*scale]))
      }else{
        const pad=Math.min(4,width*.04,height*.04)
        const top=title.hidden?pad:head
        const boxes=treemap(buttons.map(weight),width-pad*2,height-top-pad)
        boxes.forEach(([x,y,w,h],j)=>layoutLeaf(buttons[j],[x+pad,y+top,w,h]))
      }
    })
  }
  new ResizeObserver(layoutPlot).observe(keyArea)

  let byVolume=false,inlineOpen=true,expanded=false
  function showChart(open){
    chartToggle.setAttribute('aria-expanded',String(open))
    chartBars.hidden=el('networkMetric').hidden=el('networkView').hidden=groupBy.hidden=!open
  }
  chartToggle.onclick=()=>showChart(chartBars.hidden)
  more.onclick=()=>{expanded=!expanded;chart()}
  groupBy.onchange=()=>{
    plotPage=0
    expanded=false
    networkType.value=''
    networkType.onchange()
  }
  for(const id of ['byIP','byVolume'])el(id).onclick=()=>{
    plotPage=0
    byVolume=id==='byVolume'
    el('byVolume').setAttribute('aria-pressed',String(byVolume))
    el('byIP').setAttribute('aria-pressed',String(!byVolume))
    chart()
  }

  // A named service is stronger evidence than an ASN or a broad range list.
  // Keep one primary provider per IP. The list view retains every match.
  function groupsFor(n,mode){
    if(mode==='nested'){
      const [provider]=groupsFor(n,'provider')
      return groupsFor(n,'type').map(type=>type+'|'+provider)
    }
    if(mode==='type')return n.matches.length?n.matches.map(m=>m.type):['none']
    if(mode==='list')return n.matches.length?n.matches.map(m=>m.label):['No list match']
    const asn=n.asn?'AS'+n.asn:''
    if(mode==='asn')return [[asn,n.org].filter(Boolean).join(' · ')||'Unknown operator']
    const service=n.matches.find(m=>['Bot','Fetcher','Scanner','Relay','Proxy'].includes(m.type))
      ??n.matches.find(m=>m.id==='aws'||m.id==='cloud')
    return [service?.label||n.org||asn||'Unknown provider']
  }
  const palette=['#347496','#08796c','#7850aa','#b85b19','#5464ae','#96632a','#276788']
  function groupIcon(label,type){
    if(type)return [icon(type),categories[type][1]]
    const brand=label.replace(/^AS[0-9]+ · /,'')
    const initials=brand.match(/[\p{L}\p{N}]/gu)?.slice(0,2).join('')||'?'
    const mark=node('b',initials.toUpperCase(),'providerMark')
    let hash=0
    for(const c of brand)hash=(hash*31+c.charCodeAt(0))>>>0
    let color=palette[hash%palette.length]
    if(brand==='AWS'){
      mark.textContent='aws'
      mark.classList.add('aws')
      color='#cb7613'
    }else if(brand.startsWith('Google')){
      mark.textContent='G'
      mark.classList.add('google')
      color=brand==='Google Cloud'?'#3274cc':brand.includes('crawler')?'#128365':'#5666b4'
    }else if(brand.startsWith('Cloudflare')){
      mark.textContent='CF'
      color='#c56016'
    }else if(brand.startsWith('Unknown ')||brand==='No list match')return [icon('none'),categories.none[1]]
    return [mark,color]
  }

  let focusedFamily=''
  const typeKey=el('typeKey')
  function chooseNetwork(value){
    networkType.value=value
    networkType.onchange()
  }
  function familyButton(type,count,unit,heading=false){
    const [label,color]=categories[type]
    const button=node('button',icon(type),heading?'familyTitle':'')
    button.append(node('span',label),node('b',fmt(count)))
    button.style.setProperty('--family',color)
    button.dataset.family=type
    button.setAttribute('aria-pressed',String(focusedFamily===type))
    button.setAttribute('aria-label',label+', '+amount(count,unit))
    button.title=label+', '+amount(count,unit)+' · '+(focusedFamily===type?'Show all types':'Focus on this type')
    button.onclick=()=>chooseNetwork(focusedFamily===type?'':type)
    return button
  }

  // Keep the denominator stable when a chart selection filters the map.
  function chart(){
    const area=view!=='bars'
    keyArea.dataset.view=view
    for(const btn of styles)btn.setAttribute('aria-pressed',String(btn.dataset.view===view))
    const mode=groupBy.value,counts=new Map(),types=new Map()
    const nested=mode==='nested'
    keyArea.classList.toggle('nested',nested)
    let sum=0
    for(const row of allSources){
      if(!row.network)continue
      const weight=byVolume?row.count:1
      sum+=weight
      if(mode==='list'||mode==='provider'||nested){
        for(const m of row.network.matches){
          if(m.id!=='aws'&&m.id!=='cloud')types.set(m.label,m.type)
        }
      }
      for(const name of new Set(groupsFor(row.network,mode)))counts.set(name,(counts.get(name)||0)+weight)
    }
    const unit=byVolume?(requestsMode?'request':'event'):'IP'
    text('byVolume',requestsMode?'Requests':'Events')
    const basis=byVolume?amount(sum,unit)+' with a recorded IP':fmt(sum)+' unique '+(sum===1?'IP':'IPs')
    const notes={nested:'An IP can appear in several types. Select a type to enlarge it.',provider:'Named service when available, otherwise the network operator.',type:'Types can overlap.',list:'One IP can match multiple lists.',asn:'Grouped by network number and operator.'}
    text('networkNote',sum?basis+' · '+notes[mode]+' Select a '+({bars:'bar',tree:'tile',cloud:'bubble'})[view]+' to filter the map.':'No IPs for these filters.')
    const selected=networkType.value
    const entries=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([name,count])=>{
      const split=nested?name.indexOf('|'):-1
      const family=nested?name.slice(0,split):''
      const label=mode==='type'?categories[name][0]:name.slice(split+1)
      return {value:mode==='type'?name:'group:'+name,label,count,family}
    })
    let families=[]
    typeKey.hidden=!nested||!entries.length
    typeKey.replaceChildren()
    if(nested){
      const byType=new Map()
      for(const entry of entries){
        if(!byType.has(entry.family))byType.set(entry.family,{type:entry.family,count:0,items:[]})
        const group=byType.get(entry.family)
        group.items.push(entry)
        group.count+=entry.count
      }
      families=[...byType.values()].sort((a,b)=>b.count-a.count)
      const all=node('button','All types')
      all.setAttribute('aria-pressed',String(!focusedFamily&&!selected))
      all.onclick=()=>chooseNetwork('')
      typeKey.append(all)
      for(const {type,count} of families){
        typeKey.append(familyButton(type,count,unit))
      }
    }
    named.label=groupBy.selectedOptions[0].text
    named.hidden=mode==='type'||!entries.length
    named.replaceChildren()
    if(!named.hidden){
      for(const {label,value,family} of entries){
        named.append(new Option(family?categories[family][0]+' · '+label:label,value))
      }
      networkType.value=selected
    }
    const focus=document.activeElement?.dataset.category
    const fragment=document.createDocumentFragment()
    let focused
    const cutoff=10
    more.hidden=area||nested||entries.length<=cutoff
    more.textContent=expanded?'Show top '+cutoff:'Show all '+fmt(entries.length)
    more.setAttribute('aria-expanded',String(expanded))
    const lastPage=nested?0:Math.max(0,Math.ceil(entries.length/pageSize)-1)
    plotPage=clamp(plotPage,0,lastPage)
    const start=plotPage*pageSize,end=Math.min(entries.length,start+pageSize)
    el('plotFoot').hidden=!area||!entries.length
    el('plotPages').hidden=!lastPage
    el('plotPrev').disabled=!plotPage
    el('plotNext').disabled=plotPage===lastPage
    text('plotRange',(start+1)+'–'+end+' of '+fmt(entries.length))
    let active
    const readout=button=>text('plotReadout',button?.title||'')
    function leaf({value,label,count,family},index){
      const path=family?categories[family][0]+' · '+label:label
      const type=mode==='type'?value:types.get(label)
      const [glyph,color]=groupIcon(label,type)
      const percent=count/sum*100
      const share=percent<.1?'<0.1%':fmt(Math.round(percent*10)/10)+'%'
      const button=node('button',glyph,'leaf')
      button.dataset.category=value
      button.dataset.weight=count
      const shade=family?'color-mix(in srgb,'+categories[family][1]+' '+(85-index%4*10)+'%,'+color+')':color
      button.style.setProperty('--tone',shade)
      const fill=node('span')
      fill.style.width=percent+'%'
      button.append(node('span',label,'networkLabel'),node('span',fill,'track'),node('strong',fmt(count)),node('small',share))
      button.setAttribute('aria-pressed',String(selected===value))
      button.title=path+', '+amount(count,unit)+', '+share
      button.setAttribute('aria-label',button.title)
      if(area){
        if(value===selected)active=button
        button.onpointerenter=button.onfocus=()=>readout(button)
        button.onpointerleave=button.onblur=()=>readout(active||keyArea.querySelector('.leaf'))
      }
      button.onclick=()=>chooseNetwork(networkType.value===value?focusedFamily:value)
      if(value===focus)focused=button
      return button
    }
    if(nested){
      for(const {type,count,items} of families){
        if(focusedFamily&&focusedFamily!==type)continue
        const group=node('div',familyButton(type,count,unit,true),'networkFamily')
        group.style.setProperty('--family',categories[type][1])
        group.dataset.weight=count
        group.setAttribute('role','group')
        group.setAttribute('aria-label',categories[type][0])
        items.forEach((entry,index)=>group.append(leaf(entry,index)))
        fragment.append(group)
      }
    }else{
      const visible=area?entries.slice(start,end):entries
      for(const [index,entry] of visible.entries()){
        if(!area&&!expanded&&index>=cutoff&&entry.value!==selected)continue
        fragment.append(leaf(entry,index))
      }
    }
    keyArea.replaceChildren(fragment)
    if(area){
      layoutPlot()
      readout(active||keyArea.querySelector('.leaf'))
    }
    focused?.focus({preventScroll:true})
  }

  // Keep the live map, filters and camera intact across both layouts.
  function showSources(show){
    sidebar.hidden=!show
    toggle.textContent=show?'Hide IPs':'Show IPs'
    toggle.setAttribute('aria-expanded',String(show))
  }
  toggle.onclick=()=>showSources(sidebar.hidden)
  expand.onclick=()=>{
    if(preview.open)return preview.close()
    inlineOpen=!chartBars.hidden
    showChart(false)
    preview.append(panel)
    toggle.hidden=false
    showSources(!!selection)
    expand.textContent='Close map'
    preview.showModal()
    expand.focus({preventScroll:true})
  }
  preview.onclose=()=>{
    preview.before(panel)
    showChart(inlineOpen)
    toggle.hidden=true
    showSources(true)
    expand.textContent='Expand map'
    if(!panel.hidden)expand.focus({preventScroll:true})
  }

  async function load(requests){
    if(requestsMode!==requests){
      plotPage=0
      requestsMode=requests
      signature=undefined
      sources=allSources=[]
      networkType.value=focusedFamily=''
      chart()
      cx=0;cy=-5;zoom=1
      el('mapTitle').replaceChildren(requests?'Requests':'Security',node('span',requests?' by IP':' events by IP'))
      el('requestOptions').hidden=el('requestLegend').hidden=!requests
      el('mapHint').hidden=requests
      el('unmapped').hidden=true
      text('mapTotals','Loading sources…')
      select(null)
    }
    redraw()
    if(countries||loading)return
    loading=true
    try{
      const response=await fetch('/admin/world.json')
      if(!response.ok)throw Error()
      countries=(await response.json()).map(c=>({...c,path:new Path2D(c.path)}))
      el('mapState').hidden=true
      redraw()
    }catch{
      text('mapState','Could not load map. Reopen this tab to retry.')
    }finally{loading=false}
  }

  networkType.onchange=()=>{
    const value=networkType.value
    if(!value)focusedFamily=''
    else if(!value.startsWith('group:')){
      if(groupBy.value==='nested')focusedFamily=value
      else groupBy.value='type'
    }else if(!value.startsWith('group:'+focusedFamily+'|'))focusedFamily=''
    selection=null
    limit=25
    list.scrollTop=0
    update(allSources)
  }
  function update(input){
    allSources=input
    let type=networkType.value
    const group=type.startsWith('group:')?type.slice(6):type
    const mode=type.startsWith('group:')?groupBy.value:'type'
    let rows=!type?input:input.filter(r=>r.network&&groupsFor(r.network,mode).includes(group))
    if(type.startsWith('group:')&&!rows.length){
      type=networkType.value=focusedFamily=''
      rows=input
    }
    const period=el('range').selectedOptions[0]
    const key=JSON.stringify([groupBy.value,focusedFamily,type,period.value,filters.get('minute'),input])
    const unknown=total(rows.filter(r=>!located(r)))
    const count=rows.filter(r=>r.source!=='Multiple').length
    const summary=[]
    if(requestsMode){
      if(filters.has('minute'))summary.push(stamp(Number(filters.get('minute'))))
      const count=total(rows),bad=failures(rows)
      summary.push(amount(count,'request'),fmt(count-bad)+' good',fmt(bad)+' bad')
    }else{
      const range=Number(period.value)>data.retentionDays?'Last '+data.retentionDays+' days':period.text
      summary.push(range,amount(total(rows),'event'))
    }
    text('mapTotals',[...summary,amount(count,'IP')].join(' · '))
    if(key===signature)return
    signature=key
    sources=rows
    chart()
    el('unmapped').hidden=!unknown
    text('unmapped',fmt(unknown)+' unmapped')
    if(selection&&!rows.some(matches))selection=null
    renderSources()
    redraw()
  }

  const matches=r=>!selection||(selection==='unmapped'?!located(r):selection.has(r.source))
  function select(group){
    selection=group
    if(group)showSources(true)
    limit=25
    list.scrollTop=0
    renderSources()
    redraw()
  }
  function renderSources(){
    const rows=sources.filter(matches)
    const title=selection==='unmapped'?'Unmapped':selection?amount(rows.length,'IP')+' selected':'All sources'
    text('sourceTitle',title)
    el('showAll').hidden=!selection
    const scroll=list.scrollTop
    list.replaceChildren()
    if(!rows.length)list.append(node('div',requestsMode?'No matching requests.':'No security events in this period.','empty'))
    for(const row of rows.slice(0,limit)){
      const item=node('article'),head=node('div',undefined,'bar')
      head.append(ipButton(row),node('span',fmt(row.count),'badge'))
      const kinds=node('div',undefined,'kinds')
      if(requestsMode){
        head.lastChild.classList.add(tone(row.count,row.bad))
        kinds.append(node('span',fmt(row.count-row.bad)+' good','good'),' · ',node('span',fmt(row.bad)+' bad','warn'))
      }else kinds.textContent=row.kinds.map(k=>k.kind+' × '+fmt(k.count)).join(' · ')
      const times=stamp(row.first)+(row.last!==row.first?' – '+stamp(row.last):'')
      item.append(head,node('small',row.location||'No individual IP recorded'),networkInfo(row),kinds,node('small',times))
      const actions=node('div',undefined,'bar')
      if(located(row)){
        const locate=node('button','Locate')
        locate.onclick=()=>{
          cx=row.lon
          cy=-row.lat
          zoom=Math.max(zoom,8)
          select(new Set([row.source]))
          world.scrollIntoView({block:'nearest'})
        }
        actions.append(locate)
      }
      if(row.source!=='Multiple'){
        const requests=node('button',requestsMode?'Filter by IP':'All requests')
        requests.onclick=()=>{
          if(preview.open)preview.close()
          const query=new URLSearchParams(requestsMode?filters:{all:'1'})
          query.set('ip',row.source)
          queryRequests(query,!requestsMode)
          form.scrollIntoView({block:'start'})
        }
        actions.append(requests)
      }
      if(actions.childElementCount)item.append(actions)
      list.append(item)
    }
    if(rows.length>limit){
      const more=node('button','Show more')
      more.onclick=()=>{limit+=25;renderSources()}
      list.append(more)
    }
    list.scrollTop=scroll
  }

  // Keep nearby cities separate by nudging colliding bubbles a short distance.
  // A leader line points back to the original projected coordinates.
  function place(groups,ax,ay){
    let nearest,distance=Infinity
    for(const g of groups){
      const d=(ax-g.ax)**2+(ay-g.ay)**2
      if(d<distance){nearest=g;distance=d}
    }
    if(distance<6**2)return nearest
    const angle=nearest?Math.atan2(ay-nearest.y,ax-nearest.x):0
    for(let offset=0;offset<=36;offset+=6){
      const steps=offset?16:1
      for(let i=0;i<steps;i++){
        const a=angle+Math.PI*2*i/steps
        const x=clamp(ax+Math.cos(a)*offset,18,width-18)
        const y=clamp(ay+Math.sin(a)*offset,18,height-18)
        if(groups.some(g=>(x-g.x)**2+(y-g.y)**2<32**2))continue
        const group={x,y,ax,ay,rows:[],count:0}
        groups.push(group)
        return group
      }
    }
    // At high density, keep every number legible until the next zoom.
    return nearest
  }
  function clusters(){
    const groups=[]
    for(const row of sources){
      if(!located(row))continue
      const x=px(row.lon),y=py(-row.lat)
      if(x<0||y<0||x>width||y>height)continue
      const g=place(groups,x,y)
      g.rows.push(row)
      g.count+=row.count
    }
    return groups
  }
  function drawMarkers(groups){
    const fragment=document.createDocumentFragment()
    for(const {x,y,ax,ay,count,rows} of groups){
      const button=node('button',count>=1000?compact.format(count):fmt(count),'pin')
      const size=count>=100?31:count>=10?27:23
      if(Math.hypot(x-ax,y-ay)>size/2){
        ctx.strokeStyle=ctx.fillStyle='#83432b'
        ctx.lineWidth=1.2
        ctx.beginPath()
        ctx.moveTo(ax,ay)
        ctx.lineTo(x,y)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(ax,ay,2,0,Math.PI*2)
        ctx.fill()
      }
      button.style.width=size+'px'
      button.style.left=x+'px'
      button.style.top=y+'px'
      const summary=[amount(count,requestsMode?'request':'event'),amount(rows.length,'IP')]
      if(requestsMode){
        const bad=failures(rows)
        button.classList.add(tone(count,bad))
        summary.push(fmt(count-bad)+' good',fmt(bad)+' bad')
      }
      const types=new Set(rows.flatMap(r=>r.network?.matches.map(m=>m.type)??[]))
      const nestedType=groupBy.value==='nested'&&networkType.value.startsWith('group:')&&networkType.value.slice(6).split('|')[0]
      const type=focusedFamily||nestedType||(groupBy.value==='type'&&networkType.value)||Object.keys(categories).find(t=>types.has(t))
      if(type&&type!=='none'){
        const badge=icon(type)
        badge.style.backgroundColor=categories[type][1]
        button.append(badge)
      }
      const labels=new Set(rows.flatMap(networkLabels))
      button.title=[...summary,...labels,...new Set(rows.slice(0,3).map(r=>r.location)),networkName(rows[0])].filter(Boolean).join(' · ')
      button.setAttribute('aria-label',button.title)
      button.setAttribute('aria-pressed',String(!!selection&&rows.some(matches)))
      button.onclick=()=>{
        select(new Set(rows.map(r=>r.source)))
        if(!preview.open&&innerWidth<801)el('sourceTitle').scrollIntoView({block:'nearest'})
      }
      fragment.append(button)
    }
    markers.replaceChildren(fragment)
  }
  function drawLand(groups){
    ctx.save()
    ctx.translate(px(0),py(0))
    ctx.scale(scale,scale)
    ctx.lineWidth=.8/scale
    ctx.strokeStyle='#aec3bc'
    ctx.fillStyle='#fffcf1'
    for(const c of countries){
      ctx.fill(c.path,'evenodd')
      ctx.stroke(c.path)
    }
    ctx.restore()
    // Reserve room around markers before fitting country labels.
    const taken=groups.map(g=>({x:g.x,y:g.y,r:17,h:17}))
    ctx.font='500 11px system-ui'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    function label(name,x,y){
      const r=ctx.measureText(name).width/2+4
      if(x<r||x>width-r||y<9||y>height-9)return
      if(taken.some(b=>Math.abs(x-b.x)<b.r+r&&Math.abs(y-b.y)<b.h+10))return
      taken.push({x,y,r,h:10})
      ctx.strokeText(name,x,y)
      ctx.fillText(name,x,y)
    }
    ctx.strokeStyle='#fffcf1'
    ctx.lineWidth=3
    ctx.lineJoin='round'
    ctx.fillStyle='#344a43'
    if(zoom>=2){
      for(const {rows,x,y} of groups){
        const places=new Set(rows.map(r=>r.location))
        if(places.size===1)label(rows[0].location.split(',')[0],x,y+29)
      }
    }
    ctx.fillStyle='#566b61'
    for(const c of countries){
      if(c.rank>2+Math.log2(zoom))continue
      const x=px(c.x),y=py(c.y)
      const name=c.name==='United States of America'?'United States':c.name
      label(name,x,y)
    }
  }
  function redraw(){
    if(!frame)frame=requestAnimationFrame(draw)
  }
  function draw(){
    frame=0
    width=world.clientWidth
    height=world.clientHeight
    if(!width||!height)return
    scale=Math.min((width-46)/360,(height-38)/170)*zoom
    const dx=Math.max(0,180-(width/2-24)/scale),dy=Math.max(0,90-(height/2-24)/scale)
    cx=clamp(cx,-dx,dx)
    cy=clamp(cy,-dy,dy)
    const ratio=Math.min(devicePixelRatio,2)
    if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){
      canvas.width=Math.round(width*ratio)
      canvas.height=Math.round(height*ratio)
    }
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.clearRect(0,0,width,height)
    const groups=clusters()
    if(countries)drawLand(groups)
    drawMarkers(groups)
    el('zoomIn').disabled=zoom>=32
    el('zoomOut').disabled=zoom<=1
  }
  function magnify(factor,x=width/2,y=height/2){
    const next=clamp(zoom*factor,1,32)
    const shift=(1-zoom/next)/scale
    cx+=(x-width/2)*shift
    cy+=(y-height/2)*shift
    zoom=next
    redraw()
  }
  el('zoomIn').onclick=()=>{
    const anchor=selection&&sources.find(r=>matches(r)&&located(r))
    if(anchor){cx=anchor.lon;cy=-anchor.lat}
    magnify(2)
  }
  el('zoomOut').onclick=()=>magnify(.5)
  el('resetMap').onclick=()=>{cx=0;cy=-5;zoom=1;select(null)}
  el('unmapped').onclick=()=>select('unmapped')
  el('showAll').onclick=()=>select(null)
  world.onwheel=e=>{
    if(!preview.open&&!e.ctrlKey&&!e.metaKey)return
    e.preventDefault()
    const box=world.getBoundingClientRect()
    magnify(e.deltaY<0?1.25:.8,e.clientX-box.left,e.clientY-box.top)
  }
  const pointers=new Map()
  function gesture(){
    const [a,b=a]=pointers.values()
    if(!a)return null
    const box=world.getBoundingClientRect()
    return {x:(a.clientX+b.clientX)/2-box.left,y:(a.clientY+b.clientY)/2-box.top,
      distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))}
  }
  world.onpointerdown=e=>{
    if(e.button!==0||e.target.closest('button')||pointers.size>=2)return
    world.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,e)
    drag=gesture()
  }
  world.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return
    pointers.set(e.pointerId,e)
    const next=gesture()
    cx-=(next.x-drag.x)/scale
    cy-=(next.y-drag.y)/scale
    magnify(next.distance/drag.distance,next.x,next.y)
    drag=next
  }
  world.onlostpointercapture=e=>{
    pointers.delete(e.pointerId)
    drag=gesture()
  }
  world.onkeydown=e=>{
    const pan={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(pan){cx+=pan[0]*80/scale;cy+=pan[1]*80/scale;redraw()}
    else if(e.key==='+'||e.key==='=')magnify(2)
    else if(e.key==='-')magnify(.5)
    else if(e.key==='Home')el('resetMap').click()
    else return
    e.preventDefault()
  }
  new ResizeObserver(redraw).observe(world)
  return {load,update,clearSelection:()=>{networkType.value=focusedFamily='';select(null)}}
})()
