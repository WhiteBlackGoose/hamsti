import {chat} from './chat.js'
import {lobby} from './lobby.js'
import * as T from 'three'
import {story} from './story.js'
import {game} from './game.js'
import {pointerControls} from './pointer.js'
import {soundscape} from './sound.js'

const get=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'),hint=get('hint'),loading=get('loading')
function start(variant,name,link){
  const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
  const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0
  document.body.classList.toggle('touch',touch)
  const {frame,resize,changeVariant,view,position,activity,interact,rest}=game(renderer,touch,variant,link)
  const narrate=story(get('caption'),name),audio=soundscape()
  audio.start()
  const mute=get('sound'),pause=get('pause'),resume=get('resume'),status=get('activity')
  const button=get('use'),verb=get('verb'),room=get('roomName')
  const hide=()=>hint.style.opacity=0
  const begin=()=>{audio.start();hide()}
  const pointer=pointerControls(canvas,view,activity,begin,()=>paused||speech.active())
  const speech=chat(link,()=>{keys.clear();pointer.stop();begin()})
  activity.bubbles=speech.layout
  function use(){
    if(paused||!activity.action)return
    begin();interact()
  }
  button.onclick=use
  get('center').onclick=()=>{
    if(!paused&&activity.area!=='tube'){begin();view.yaw=activity.heading;view.tilt=.329;view.zoom=4.39}
  }
  const keys=new Set()
  let quality=1,frames=0,windowStart=0,last=0,paused=false,ready=false,request
  function fit(){
    const scale=Math.min(devicePixelRatio,touch?1.65:1.4,Math.sqrt((touch?890000:2350000)/(innerWidth*innerHeight)))*quality
    resize(Math.round(innerWidth*scale),Math.round(innerHeight*scale))
  }
  fit()
  addEventListener('resize',()=>{pointer.stop();fit();if(paused)frame(0,0,0)})
  function label(button,text,shortcut){
    button.setAttribute('aria-label',text)
    button.title=text+' ('+shortcut+')'
  }
  function toggleMute(){
    const muted=audio.toggle()
    mute.classList.toggle('muted',muted)
    label(mute,muted?'Enable sound':'Mute sound','M')
  }
  function setPause(value){
    if(paused===value)return
    if(value)speech.close()
    paused=value
    keys.clear();pointer.stop()
    audio.pause(paused)
    get('pauseLayer').hidden=!paused
    document.body.classList.toggle('paused',paused)
    label(pause,paused?'Resume':'Pause','Esc')
    if(paused){
      rest()
      cancelAnimationFrame(request)
      resume.focus({preventScroll:true})
    }else{
      resume.blur()
      pause.blur()
      last=performance.now();windowStart=0;frames=0
      request=requestAnimationFrame(update)
    }
  }
  document.addEventListener('hamsti-update',()=>setPause(true))
  mute.onclick=toggleMute
  pause.onclick=()=>setPause(!paused)
  resume.onclick=()=>setPause(false)
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||get('update').open||get('qrDialog').open||get('picker').open)return
    if(!paused&&speech.key(e))return
    if(e.code==='Escape'||e.code==='KeyP'){
      if(!e.repeat)setPause(!paused)
      return
    }
    if(e.code==='KeyM'){if(!e.repeat)toggleMute();return}
    if(e.code==='Space'&&!paused&&activity.action){e.preventDefault();if(!e.repeat)use();return}
    if(paused||!['KeyW','KeyS','KeyA','KeyD','KeyE','KeyQ','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.code))return
    e.preventDefault()
    if(!e.repeat){audio.start();keys.add(e.code);hide()}
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  addEventListener('blur',()=>{keys.clear();pointer.stop()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&ready)setPause(true)})
  const key=(a,b)=>Number(keys.has(a)||keys.has(b))
  function update(now){
    if(paused)return
    if(!windowStart)windowStart=now
    frames++
    if(now-windowStart>2300){
      const fps=1000*frames/(now-windowStart)
      if(!document.hidden&&fps<32&&quality>.64&&frames>5){
        quality=Math.max(.64,quality*.84)
        fit()
      }
      windowStart=now;frames=0
    }
    const dt=last?Math.max(0,Math.min(.09,(now-last)/1000)):.016
    last=now
    view.yaw+=(Number(keys.has('KeyQ'))-Number(keys.has('KeyE')))*dt*2.15
    let x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')
    let y=key('KeyW','ArrowUp')-key('KeyS','ArrowDown')
    x+=pointer.axis.x;y+=pointer.axis.y
    const speed=frame(dt,x,y)
    narrate(dt,speed,position)
    audio.update(dt,speed,position,activity)
    if(status.textContent!==activity.hint)status.textContent=activity.hint
    if(room.textContent!==activity.room)room.textContent=activity.room
    button.hidden=!activity.action
    if(verb.textContent!==activity.action)verb.textContent=activity.action
    get('center').hidden=activity.area==='tube'
    loading.hidden=true;ready=true
    request=requestAnimationFrame(update)
  }
  request=requestAnimationFrame(update)
  return changeVariant
}
lobby((variant,name,link)=>{
  get('welcome').hidden=true
  get('gameUI').hidden=false
  try { return start(variant,name,link) }
  catch(e) {
    get('gameUI').hidden=true
    get('welcome').hidden=false
    get('welcome').textContent='Unable to start. Please enable WebGL 2 and reload.'
    throw e
  }
})
