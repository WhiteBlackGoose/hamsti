// The server and solo mode step the same toys. All distances are in game units.
export const tray={x:-11.48,z:-14.689,w:2.1,d:1.95}
export const beam={x:-11.28,z:-19.49,w:1.168,d:2.41}
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))

export function onBeam(x,z){
  return Math.abs(x-beam.x)<=beam.w&&Math.abs(z-beam.z)<=beam.d
}
export function beamY(z,angle){return .406-(z-beam.z)*Math.tan(angle)}

// Approximate the rounded body along a contact normal. Allow a little give
// in the fur, with more clearance between noses than between shoulders.
export function reach(yaw,nx,nz){
  const along=nx*Math.sin(yaw)+nz*Math.cos(yaw)
  return .49+.305*along*along
}
export function overlap(x,y,z,yaw,other,padding=0){
  const dx=x-other[0],dz=z-other[2]
  if(Math.abs(y-other[1])>.87||Math.abs(dx)>1.65||Math.abs(dz)>1.65)return
  const d=Math.hypot(dx,dz),nx=d?dx/d:1,nz=d?dz/d:0
  const depth=reach(yaw,nx,nz)+reach(other[3],nx,nz)+padding-d
  if(depth>0)return {nx,nz,depth}
}

export function newToys(){
  return {x:tray.x,z:tray.z,vx:0,vz:0,tilt:0,rate:0,wheel:0,rollX:0,rollZ:0}
}

function stepBall(b,poses,h){
  const {x,z}=b
  b.vx*=Math.exp(-1.72*h)
  b.vz*=Math.exp(-1.72*h)
  b.x+=b.vx*h
  b.z+=b.vz*h
  for(const [px,py,pz,yaw] of poses){
    if(py>.8)continue
    const dx=b.x-px,dz=b.z-pz,d=Math.hypot(dx,dz)
    if(d>1.55)continue
    const nx=d?dx/d:1,nz=d?dz/d:0
    const gap=d-.515-reach(yaw,nx,nz)
    if(gap>=.15)continue
    const impulse=Math.max(0,-1.62*(nx*b.vx+nz*b.vz))+(.15-gap)*155*h
    b.vx+=nx*impulse
    b.vz+=nz*impulse
    if(gap<0){b.x-=nx*gap;b.z-=nz*gap}
  }
  const speed=Math.hypot(b.vx,b.vz)
  if(speed>4.8){b.vx*=4.8/speed;b.vz*=4.8/speed}
  if(speed<.008)b.vx=b.vz=0
  for(const [axis,r] of [['x',tray.w],['z',tray.d]]){
    const offset=b[axis]-tray[axis]
    if(Math.abs(offset)>r){
      b[axis]=tray[axis]+Math.sign(offset)*r
      if(b['v'+axis]*offset>0)b['v'+axis]*=-.69
    }
  }
  b.rollX+=(b.z-z)/.51
  b.rollZ-=(b.x-x)/.51
}

export function stepToys(b,poses,dt){
  let torque=0,load=0,approach=0,spin=0
  for(const pose of poses){
    const [x,y,z]=pose,paused=pose[7],rolling=pose[8]
    if(y<1&&onBeam(x,z)){
      torque+=(z-beam.z)*.116
      load++
    }else if(y<.3&&Math.abs(x-beam.x)<beam.w&&Math.abs(z-beam.z)<3.42&&!load){
      // Lower a free board for a hamster approaching either end.
      approach+=Math.sign(z-beam.z)*.14
    }
    if(!paused&&Math.abs(rolling)>.003)spin+=rolling
  }
  const target=clamp(load?torque/load:approach,-.145,.145)
  const {x,z,tilt,wheel}=b
  for(let left=dt;left>0;left-=.01){
    const h=Math.min(.01,left)
    b.rate+=((target-b.tilt)*80-b.rate*9)*h
    b.tilt=clamp(b.tilt+b.rate*h,-.15,.15)
    stepBall(b,poses,h)
  }
  if(Math.abs(target-b.tilt)+Math.abs(b.rate)<.00015){b.tilt=target;b.rate=0}
  b.wheel=(wheel-dt*clamp(spin,-7,7)/3.048)%(2*Math.PI)
  return x!==b.x||z!==b.z||tilt!==b.tilt||wheel!==b.wheel
}
