import qrcode from 'qrcode-generator'
import {watchVersion,takeSeat} from './update.js'
import {channel} from './multiplayer.js'
import {variants} from './variants.js'
import scene from '../assets/home.webp'
import pebble from '../assets/hamsti-0.webp'
import honey from '../assets/hamsti-1.webp'
import pearl from '../assets/hamsti-2.webp'
import mocha from '../assets/hamsti-3.webp'
import pepper from '../assets/hamsti-4.webp'

const portraits=[pebble,honey,pearl,mocha,pepper]
const names=['Pip','Mochi','Pudding','Button','Waffles','Biscuit','Sprout','Maple','Nibbles',
  'Peanut','Churro','Marshmallow','Dumpling','Miso','Hazel','Boba','Poppy','Toffee','Pumpkin',
  'Muffin','Pickle','Tater Tot','Cinnamon','Bean','Acorn','Crumble','Jellybean','Pancake','Kiwi','Puff']
const randomIndex=list=>Math.floor(Math.random()*list.length)
const get=id=>document.getElementById(id)
function portrait(index){
  const img=document.createElement('img')
  img.src=portraits[index]
  img.alt=''
  img.draggable=false
  return img
}

function readCode(value){
  let code=value.trim()
  try {code=new URL(code).searchParams.get('lobby')||''} catch {}
  return code.toUpperCase().replace(/[-\s]/g,'')
}

async function request(action,data){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),9000)
  try {
    const response=await fetch('/api/lobby/'+action,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data),signal:controller.signal,keepalive:action==='leave'
    })
    const result=await response.json()
    if(!response.ok)throw Object.assign(new Error(result.error),{status:response.status})
    return result
  } catch(e) {
    if(e.status)throw e
    throw new Error('Can’t reach the lobby server. Check your connection or play solo.')
  } finally {clearTimeout(timer)}
}

export function lobby(start){
  const form=get('profile'),code=get('code'),nickname=get('nickname'),error=get('formError')
  const invite=get('invite'),copy=get('copy'),network=get('network'),submit=get('confirm')
  const qrDialog=get('qrDialog'),showQR=get('showQR')
  const picker=get('picker'),changeForm=get('changeForm'),change=get('change')
  const url=new URL(location.href)
  let link,myId,slot,liveStatus='',mode,profile,session,timer,busy=false,leaving=false,roster=''
  let changeVariant,suggestion='',revision=0
  showQR.onclick=()=>qrDialog.showModal()
  qrDialog.onclick=event=>{if(event.target===qrDialog)qrDialog.close()}
  function setInvite(){
    const link=new URL('/',url)
    link.searchParams.set('lobby',session.code)
    invite.value=link.href
    get('roomCode').textContent=session.code
    const qr=qrcode(0,'M')
    qr.addData(link.href)
    qr.make()
    get('inviteQR').src=get('largeQR').src=qr.createDataURL(10)
  }
  document.addEventListener('hamsti-update',()=>{qrDialog.close();picker.close()})
  get('homeScene').style.backgroundImage='url("'+scene+'")'
  variants.forEach(({name},i)=>{
    get('lineup').append(portrait(i))
    const label=document.createElement('label')
    const radio=document.createElement('input')
    radio.type='radio'
    radio.name='variant'
    radio.value=String(i)
    radio.checked=i===0
    const tile=document.createElement('span')
    tile.append(portrait(i),name)
    label.append(radio,tile)
    get('coats').append(label)
  })

  function select(action,invited=false){
    mode=action
    get('opening').hidden=true
    form.hidden=false
    const join=mode==='join',solo=mode==='solo'
    get('codeLabel').hidden=!join||invited
    code.required=join&&!invited
    get('nameLabel').hidden=solo
    const defaults=invited||mode==='create'
    suggestion=defaults?names[randomIndex(names)]:''
    nickname.placeholder=suggestion||'Enter your name'
    nickname.required=!solo&&!defaults
    if(defaults)form.elements.variant.value=String(randomIndex(variants))
    get('formTitle').textContent=solo?'Play solo':join?'Join lobby':'Create lobby'
    submit.textContent=solo?'Explore home':get('formTitle').textContent
    error.textContent=''
    submit.disabled=false
    if(!solo && url.protocol==='file:'){
      error.textContent='Lobbies need the game server. Open the hosted game or go back to play solo.'
      submit.disabled=true
    }
  }
  for(const action of ['create','join','solo'])get(action).onclick=()=>select(action)
  get('back').onclick=()=>{
    form.hidden=true
    get('opening').hidden=false
    if(url.searchParams.has('lobby') && url.protocol!=='file:')history.replaceState(null,'',url.pathname)
  }

  function display({players,self,slot:seat}){
    myId=self;slot=seat
    link?.update(self)
    const player=players.find(p=>p.id===self)
    profile.name=player.name
    if(profile.variant!==player.variant)applyCoat(player.variant)
    network.textContent=liveStatus
    const key=JSON.stringify([self,players])
    if(key===roster)return
    roster=key
    get('count').textContent=players.length+(players.length===1?' player':' players')
    get('members').replaceChildren(...players.map(({id,name,variant,room})=>{
      const li=document.createElement('li'),text=document.createElement('bdi'),tag=document.createElement('small')
      text.textContent=name
      tag.textContent=variants[variant].name+' · '+(room||'Lobby')
      if(id===self)text.append(' (you)')
      li.append(portrait(variant),text,tag)
      return li
    }))
  }
  function schedule(delay){
    clearTimeout(timer)
    if(!leaving)timer=setTimeout(pulse,delay)
  }
  async function pulse(){
    if(!session||busy||leaving)return
    busy=true
    const before=revision
    try {
      let result
      try {result=await request('pulse',session)}
      catch(e){
        // Phones may suspend a background tab long enough to lose its seat.
        if(e.status!==401||leaving)throw e
        result=await request('join',{...profile,code:session.code})
        session.token=result.token
        if(leaving){request('leave',session).catch(()=>{});return}
      }
      if(before===revision)display(result)
      schedule(document.hidden?20_000:2200)
    } catch(e) {
      if(e.status===404||e.status===409){
        get('count').textContent=''
        network.textContent=e.status===404?'Lobby closed':'Lobby full'
        get('members').replaceChildren()
        get('pauseDetails').hidden=get('roster').hidden=showQR.hidden=true
        qrDialog.close()
        link?.close()
        session=null
      } else {
        network.textContent='Reconnecting…'
        schedule(5000)
      }
    } finally {busy=false}
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&session&&!busy)schedule(0)
  })

  function applyCoat(variant){
    changeVariant?.(variant)
    profile.variant=variant
    change.querySelector('img')?.remove()
    change.prepend(portrait(variant))
    change.title='Change character ('+variants[variant].name+')'
  }
  change.onclick=()=>{
    changeForm.elements.variant.value=String(profile.variant)
    get('changeError').textContent=''
    picker.showModal()
  }
  get('cancelCoat').onclick=()=>picker.close()
  changeForm.onsubmit=async event=>{
    event.preventDefault()
    const variant=Number(changeForm.elements.variant.value)
    const save=get('saveCoat')
    if(save.disabled)return
    if(variant===profile.variant){picker.close();return}
    save.disabled=true
    try {
      if(session){
        const result=await request('variant',{...session,variant})
        revision++
        display(result)
      }else applyCoat(variant)
      picker.close()
    } catch(e) {get('changeError').textContent=e.message}
    finally {save.disabled=false}
  }

  function enter(result){
    if(session){
      setInvite()
      display(result)
      schedule(2200)
      history.replaceState(null,'',invite.value)
      link=channel(session,myId,slot,text=>{network.textContent=liveStatus=text})
      get('pauseDetails').hidden=get('roster').hidden=showQR.hidden=false
    }else{
      get('quit').title='Leave game'
      get('quit').setAttribute('aria-label','Leave game')
    }
    changeForm.prepend(form.querySelector('fieldset'))
    applyCoat(profile.variant)
    changeVariant=start(profile.variant,session?profile.name:'Pip',link)
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    if(submit.disabled)return
    error.textContent=''
    profile={name:nickname.value.trim()||suggestion,variant:Number(form.elements.variant.value)}
    if(mode==='solo'){enter();return}
    if(!profile.name){error.textContent='Enter your name.';return}
    const room=readCode(code.value)
    if(mode==='join'&&!/^[A-F0-9]{12}$/.test(room)){
      error.textContent='Paste your invite or enter the 12-character lobby code.'
      return
    }
    submit.disabled=get('back').disabled=true
    const title=submit.textContent
    submit.textContent='Connecting…'
    try {
      const result=await request(mode,{...profile,code:room})
      session={code:result.code,token:result.token}
      enter(result)
    } catch(e) {error.textContent=e.message}
    finally {submit.disabled=get('back').disabled=false;submit.textContent=title}
  }

  let reset
  invite.onclick=()=>invite.select()
  copy.onclick=async()=>{
    let copied=false
    try {await navigator.clipboard.writeText(invite.value);copied=true}
    catch {
      invite.hidden=false
      invite.focus()
      invite.select()
      try {copied=document.execCommand('copy')} catch {}
      if(copied){invite.hidden=true;copy.focus()}
    }
    get('copyStatus').textContent=copied?'Link copied!':'Select & copy'
    clearTimeout(reset)
    reset=setTimeout(()=>get('copyStatus').textContent='Scan to join',2200)
  }
  function disconnect(){
    if(leaving)return
    leaving=true
    link?.close()
    clearTimeout(timer)
    if(session)request('leave',session).catch(()=>{})
  }
  get('quit').onclick=()=>{
    disconnect()
    location.replace(new URL(url.pathname,url).href)
  }
  addEventListener('pagehide',e=>{if(!e.persisted)disconnect()})
  watchVersion(()=>{
    if(!session&&mode!=='solo')return
    const playing=!get('gameUI').hidden
    if(!session&&!playing)return
    leaving=true
    clearTimeout(timer)
    link?.close()
    return {session,profile,playing}
  })
  const saved=takeSeat()
  if(saved?.playing&&!saved.session){
    mode='solo';profile=saved.profile
    enter()
    return
  }
  if(url.searchParams.has('lobby')){
    code.value=readCode(url.searchParams.get('lobby'))
    select('join',/^[A-F0-9]{12}$/.test(code.value))
    if(saved?.session?.code===code.value){
      const previous=saved.session
      nickname.value=saved.profile.name
      form.elements.variant.value=String(saved.profile.variant)
      submit.disabled=get('back').disabled=true
      submit.textContent='Returning to lobby…'
      request('pulse',previous).then(result=>{
        session=previous;profile=saved.profile
        enter(result)
      }).catch(e=>{
        error.textContent=e.message
        submit.textContent='Join lobby'
        submit.disabled=get('back').disabled=false
      })
    }
  }
}
