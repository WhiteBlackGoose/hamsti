import {Vector3} from 'three'

const get=id=>document.getElementById(id)
export function chat(link,stop){
  const form=get('composer'),input=get('message'),toggle=get('chat'),error=get('chatError')
  const bubbles=new Map(),point=new Vector3()
  let last=-Infinity
  function show(id,text){
    const previous=bubbles.get(id)
    if(previous){clearTimeout(previous.timer);previous.node.remove()}
    const node=document.createElement('div')
    node.className='speech'
    node.dir='auto'
    node.textContent=text
    node.hidden=true
    get('speechLayer').append(node)
    const timer=setTimeout(()=>{node.remove();bubbles.delete(id)},5500+text.length*49)
    bubbles.set(id,{node,timer})
  }
  // Project once per rendered frame. Never show a name's speech through a wall.
  const layout={
    finish(){
      for(const item of bubbles.values()){
        if(!item.seen)item.node.hidden=true
        item.seen=false
      }
    },
    place(id,actor,camera,follow){
      const item=bubbles.get(id)
      if(!item||!actor.visible)return
      const {node}=item
      point.copy(actor.position)
      point.y+=1.09
      if(id!=='self'&&(point.distanceToSquared(camera.position)>19**2||follow.blocked(point)))return
      point.project(camera)
      if(Math.abs(point.x)>1.08||Math.abs(point.y)>1.1||point.z>1||point.z<0)return
      const x=(point.x+1)*innerWidth/2
      const y=(1-point.y)*innerHeight/2
      item.seen=true
      node.hidden=false
      const half=node.offsetWidth*.5
      const left=Math.max(half+8,Math.min(innerWidth-half-8,x))
      const top=Math.max(node.offsetHeight+12,y-(id==='self'?15:55))
      node.style.left=left+'px'
      node.style.top=top+'px'
      node.style.setProperty('--tail',Math.min(half-17,Math.max(17-half,x-left))+'px')
    }
  }
  if(link)link.onChat=show
  function fit(){
    if(!window.visualViewport)return
    const {height,offsetTop}=visualViewport
    form.style.bottom='max(var(--bottom), '+Math.max(8,innerHeight-height-offsetTop+8)+'px)'
  }
  function open(){
    stop()
    error.textContent=''
    document.body.classList.add('typing')
    form.hidden=false
    toggle.setAttribute('aria-expanded','true')
    fit()
    input.focus({preventScroll:true})
  }
  function close(){
    input.blur()
    form.hidden=true
    document.body.classList.remove('typing')
    toggle.setAttribute('aria-expanded','false')
  }
  toggle.onclick=()=>form.hidden?open():close()
  get('dismissChat').onclick=close
  form.onsubmit=e=>{
    e.preventDefault()
    const text=input.value.trim()
    if(!text){close();return}
    if(performance.now()-last<1100){error.textContent='Give it a second…';return}
    if(link&&!link.say(text)){
      error.textContent='Reconnecting. Try sending again in a moment.'
      return
    }
    if(!link)show('self',text)
    last=performance.now()
    input.value=''
    close()
  }
  window.visualViewport?.addEventListener('resize',fit)
  window.visualViewport?.addEventListener('scroll',fit)
  return {layout,close,active:()=>!form.hidden,key(e){
    if(!form.hidden){
      if(e.key==='Escape'&&!e.isComposing){e.preventDefault();close()}
      return true
    }
    if(e.key==='/'||e.code==='Slash'&&!e.shiftKey){
      e.preventDefault()
      if(!e.repeat)open()
      return true
    }
    return false
  }}
}
