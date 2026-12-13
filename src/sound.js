// Short filtered noise bursts provide the bedding, wheel and paw sounds.
// All scheduling uses AudioContext time so suspend() also pauses the melody.
export function soundscape(){
  let ctx,bus,buffer,wind,hum,step=0,note=0,next=0,muted=false,paused=false
  const melody=[62,69,74,76,78,0,76,74,59,66,69,73,74,0,69,0,
    55,62,69,71,74,0,76,78,57,64,69,73,74,0,0,0]
  function init(){
    const Audio=window.AudioContext||window.webkitAudioContext
    if(!Audio)return
    ctx=new Audio()
    bus=ctx.createGain();bus.gain.value=.62;bus.connect(ctx.destination)
    buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
    const data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    wind=noise(710,.024)
    hum=noise(167,0)
    next=ctx.currentTime+.14
  }
  function noise(freq,level,duration=0){
    const src=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),gain=ctx.createGain()
    src.buffer=buffer;src.loop=true
    bp.type='bandpass';bp.frequency.value=freq;bp.Q.value=.67
    src.connect(bp);bp.connect(gain);gain.connect(bus)
    const now=ctx.currentTime
    src.start(now,Math.random()*2.9)
    gain.gain.value=level
    if(duration){
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
      src.stop(now+duration+.01)
    }
    return gain.gain
  }
  function tone(hz,when,amount,life,attack=.016){
    const osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.frequency.value=hz
    gain.gain.setValueAtTime(0,when)
    gain.gain.linearRampToValueAtTime(amount,when+attack)
    gain.gain.exponentialRampToValueAtTime(.00001,when+life)
    osc.connect(gain);gain.connect(bus)
    osc.start(when);osc.stop(when+life+.02)
  }
  function start(){
    if(muted||paused)return
    if(!ctx)init()
    if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{})
  }
  function sync(){
    if(paused||muted)ctx?.suspend().catch(()=>{})
    else start()
  }
  function update(dt,speed,position,activity){
    if(ctx?.state!=='running'||paused||muted)return
    const t=ctx.currentTime
    if(activity.cue){
      const f=440*2**((activity.cue-69)/12)
      tone(f,t,.173,1.26,.005);tone(f*2.013,t,.044,.74)
      if(activity.cue===83)tone(f*1.5,t+.284,.066,2.2)
      activity.cue=0
    }
    if(next<t+.08){
      next=Math.max(next,t)
      const key=melody[note],bass=note%8===0
      if(key){
        const freq=440*2**((key-69)/12)
        tone(freq,next,.046,2.4)
        tone(freq*2.002,next,.011,1.3)
        tone(freq*3.01,next,.003,.43)
        tone(freq,next+.24,.007,1.43)
        if(bass)tone(freq*.5,next,.039,4.7,.12)
      }
      note=(note+1)%melody.length;next+=.58
    }
    const pond=Math.hypot(position.x-6.88,position.z-9.67)
    wind.setTargetAtTime(.016+.009*Math.sin(t*.86)+.05*Math.max(0,1-pond/5),t,.24)
    hum.setTargetAtTime(.052*Math.abs(activity.rolling),t,.12)
    step+=speed*dt
    if(step>.385){
      step%=.385
      const tube=activity.area==='tube',wood=activity.area==='wheel'||position.y>.115
      const hz=(tube?535:wood?280:152)*(.86+.28*Math.random())
      tone(hz,t,tube?.031:.039,.083,.004)
      noise((wood?1520:3100)*(.74+Math.random()*.54),tube?.028:wood?.057:.118,wood?.061:.129)
    }
  }
  return {start,update,pause(value){paused=value;sync()},toggle(){muted=!muted;sync();return muted}}
}
