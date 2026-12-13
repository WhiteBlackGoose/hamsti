import {MathUtils} from 'three'

// One thumb owns movement until it lifts. Additional pointers can orbit or
// pinch without stealing the stick, including when fingers cross the screen.
export function pointerControls(canvas,view,activity,begin,paused){
  const base=document.getElementById('stick'),knob=document.getElementById('knob')
  const fingers=new Map()
  const axis={x:0,y:0}
  let walkId=null
  function stop(){
    fingers.clear()
    walkId=null;axis.x=axis.y=0
    base.classList.remove('moving')
    base.style.left=base.style.top=knob.style.transform=''
  }
  function release(e){
    fingers.delete(e.pointerId)
    if(walkId!==e.pointerId)return
    walkId=null;axis.x=axis.y=0
    base.classList.remove('moving')
    base.style.left=base.style.top=knob.style.transform=''
  }
  function steer(finger,x,y){
    const dx=x-finger.x,dy=y-finger.y,r=Math.hypot(dx,dy)
    const radius=base.offsetWidth*.335
    const force=MathUtils.clamp((r-5)/Math.max(1,radius-5),0,1)/Math.max(r,1)
    axis.x=dx*force;axis.y=-dy*force
    const ratio=Math.min(1,radius/Math.max(r,1))
    knob.style.transform='translate('+dx*ratio+'px,'+dy*ratio+'px)'
  }
  canvas.onpointerdown=e=>{
    if(paused())return
    begin()
    canvas.setPointerCapture(e.pointerId)
    const touch=e.pointerType!=='mouse'
    const x=e.clientX,y=e.clientY
    if(touch)document.body.classList.add('touch')
    const bounds=base.getBoundingClientRect()
    const cx=bounds.left+bounds.width/2,cy=bounds.top+bounds.height/2
    const onStick=Math.hypot(cx-x,cy-y)<bounds.width*.61
    const left=x<innerWidth*.45&&y>innerHeight*.47
    if(touch&&walkId===null&&(onStick||left&&fingers.size===0)){
      walkId=e.pointerId
      const finger={x:onStick?cx:x,y:onStick?cy:y}
      base.style.left=(finger.x-bounds.width/2)+'px'
      base.style.top=(finger.y-bounds.height/2)+'px'
      base.classList.add('moving')
      fingers.set(walkId,finger)
      steer(finger,x,y)
    }else fingers.set(e.pointerId,{x,y})
  }
  canvas.onpointermove=e=>{
    const ptr=fingers.get(e.pointerId)
    if(!ptr||paused())return
    const x=e.clientX,y=e.clientY
    if(e.pointerId===walkId){steer(ptr,x,y);return}
    if(activity.area!=='tube'){
      let other
      for(const [id,p] of fingers)if(id!==walkId&&id!==e.pointerId)other=p
      if(other){
        const distance=(x,y)=>Math.max(24,Math.hypot(x-other.x,y-other.y))
        view.zoom=MathUtils.clamp(view.zoom*distance(ptr.x,ptr.y)/distance(x,y),2.64,6.6)
      }else{
        const sensitivity=e.pointerType==='mouse'?.006:Math.min(.011,5/innerWidth)
        view.yaw-=(x-ptr.x)*sensitivity
        view.tilt=MathUtils.clamp(view.tilt+(y-ptr.y)*sensitivity*.66,.075,1.21)
      }
    }
    ptr.x=x;ptr.y=y
  }
  canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=release
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onwheel=e=>{
    if(paused()||activity.area==='tube')return
    view.zoom=MathUtils.clamp(view.zoom+e.deltaY*.004,2.64,6.6)
  }
  return {axis,stop}
}
