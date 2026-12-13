const key='hamsti-update'

export function takeSeat(){
  try {
    const saved=JSON.parse(sessionStorage.getItem(key))
    sessionStorage.removeItem(key)
    if(saved&&Date.now()-saved.time<120000)return saved
  } catch {}
}

// Also watch the main menu, solo games, and paused or backgrounded tabs.
export function watchVersion(beforeReload){
  if(location.protocol==='file:')return
  const version=document.querySelector('meta[name=hamsti-version]').content
  const dialog=document.getElementById('update')
  let pending=false,deadline=0,reloading=false
  function proceed(){
    if(reloading)return
    reloading=true
    const seat=beforeReload()
    if(seat){
      try {sessionStorage.setItem(key,JSON.stringify({...seat,time:Date.now()}))} catch {}
    }
    location.reload()
  }
  function countdown(){
    const left=Math.max(0,Math.ceil((deadline-Date.now())/1000))
    document.getElementById('seconds').textContent=left
    if(!left)proceed()
  }
  async function check(){
    if(deadline){countdown();return}
    if(pending)return
    pending=true
    try {
      const res=await fetch('/api/version',{cache:'no-store',signal:AbortSignal.timeout(6000)})
      if(!res.ok)return
      const next=(await res.json()).version
      if(!next||version===next)return
      deadline=Date.now()+15000
      document.dispatchEvent(new Event('hamsti-update'))
      dialog.oncancel=e=>e.preventDefault()
      document.getElementById('proceed').onclick=proceed
      dialog.showModal()
      setInterval(countdown,250)
    } catch {} finally {pending=false}
  }
  setInterval(check,15000)
  addEventListener('online',check)
  addEventListener('pageshow',check)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()})
}
