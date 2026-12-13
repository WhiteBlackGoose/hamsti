import {overlap,onBeam} from './physics.js'
import * as T from 'three'
import {v,sin,cos,green,ground} from './art.js'

const {clamp,damp,smoothstep}=T.MathUtils
export const obstacles=[],walks=[]
export function solid(x,z,w,d,bottom=0,top=8,angle=0){
  obstacles.push({x,z,w:w*.5,d:d*.5,bottom,top,c:cos(angle),s:sin(angle)})
}
export function roundSolid(x,z,r,top,bottom=0){
  const shape={x,z,r,top,bottom,w:0,d:0,c:1,s:0}
  obstacles.push(shape)
  return shape
}
export function surface(x,z,y){
  let h=.052
  if(z<5.64&&z>-6.7&&Math.abs(x-.55*sin((5.1-z)*.563))<.82)h=.133
  for(const o of walks){
    if(Math.abs(x-o.x)>o.w||Math.abs(z-o.z)>o.d)continue
    const level=o.y(x,z)
    if(o.ride||level<y+.202)h=Math.max(h,level)
  }
  return h
}

// The separate nose, middle and rump contacts let Pip turn in narrow doorways.
const contacts=[[0,.535],[.427,.492],[-.335,.503]]
function resolve(p,facing){
  const fx=-sin(facing),fz=-cos(facing)
  for(let pass=0;pass<4;pass++){
    let hit=false
    for(const o of obstacles){
      if(p.y+1.09<o.bottom||p.y>=o.top-.085)continue
      const {x,z,w,d,c,s,r=0}=o
      if(Math.abs(p.x-x)>w+d+r+1||Math.abs(p.z-z)>w+d+r+1)continue
      for(const [along,radius] of contacts){
        const ax=p.x+along*fx-x,az=p.z+along*fz-z
        const X=ax*c-az*s,Z=az*c+ax*s
        let a=X-clamp(X,-w,w),b=Z-clamp(Z,-d,d)
        const dist=a*a+b*b,clearance=radius+r
        if(dist>=clearance*clearance)continue
        if(dist<1e-10){
          if(w-Math.abs(X)<d-Math.abs(Z))a=(X<0?-1:1)*(w+clearance)-X
          else b=(Z<0?-1:1)*(d+clearance)-Z
        }else{
          const f=clearance/Math.sqrt(dist)-1
          a*=f;b*=f
        }
        p.x+=a*c+b*s;p.z+=b*c-a*s
        hit=true
      }
    }
    if(!hit)break
  }
}
export function move(p,vel,facing,next,dt,players){
  let touched=false
  const delta=Math.atan2(sin(next-facing),cos(next-facing))
  const n=Math.max(1,Math.ceil(dt*100),Math.ceil(Math.abs(delta)*8))
  for(let i=0;i<n;i++){
    const x=p.x,z=p.z,y=p.y
    p.x+=vel.x*dt/n;p.z+=vel.z*dt/n
    const yaw=facing+delta*(i+1)/n
    if(players)for(const {pose} of players){
      const hit=overlap(p.x,p.y,p.z,yaw,pose)
      if(!hit)continue
      touched=true
      p.x+=hit.nx*hit.depth
      p.z+=hit.nz*hit.depth
    }
    // Static geometry gets the last word so a nudge cannot pass through a wall.
    resolve(p,yaw)
    const h=surface(p.x,p.z,y)
    if(h<y-.22&&!onBeam(x,z)){
      // Stay on the deck even if turning at the edge would push the body off.
      if(surface(x,p.z,y)>=y-.22)p.x=x
      else if(surface(p.x,z,y)>=y-.22)p.z=z
      else p.set(x,y,z)
    }
    p.y=surface(p.x,p.z,y)
  }
  return touched
}

// Cache the solid mesh bounds before instancing. Each camera ray is transformed
// into the part's local axes, so a sloping roof and an arch keep their openings.
export function followCamera(root,camera){
  const parts=[]
  root.updateMatrixWorld()
  root.traverse(m=>{
    if(!m.isMesh||m.userData.open||m.material===green||m.material===ground||m.material.transparent)return
    for(let ancestor=m.parent;ancestor;ancestor=ancestor.parent)if(ancestor.userData.foliage)return
    const geo=m.geometry
    if(geo.type==='TorusGeometry'||geo.type==='TubeGeometry'||geo.type==='PlaneGeometry')return
    if(!geo.boundingBox)geo.computeBoundingBox()
    const size=m.getWorldScale(v()),box=geo.boundingBox.clone()
    const dims=box.getSize(v()).multiply(size)
    if(Math.max(...dims)<.24)return
    const pad=.115
    box.expandByVector(v(pad/size.x,pad/size.y,pad/size.z))
    const world=box.clone().applyMatrix4(m.matrixWorld)
    parts.push({world,box,inv:m.matrixWorld.clone().invert()})
  })
  // Broad phase per metre of movement, shared by every candidate angle.
  let cellX,cellZ,nearby
  function selectParts(){
    const x=Math.floor(base.x),z=Math.floor(base.z)
    if(cellX===x&&cellZ===z)return
    cellX=x;cellZ=z
    const region=new T.Box3(v(x-7,-1,z-7),v(x+8,10,z+8))
    nearby=parts.filter(p=>region.intersectsBox(p.world))
  }
  const ray=new T.Ray(),local=new T.Ray(),point=v(),base=v()
  let arm=4.39,angle=.329,side=1
  function limit(tilt,yaw,zoom){
    ray.origin.copy(base)
    ray.direction.set(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt))
    let max=zoom
    for(const {world,box,inv} of nearby){
      if(!ray.intersectBox(world,point))continue
      if(!world.containsPoint(base)&&point.distanceToSquared(base)>max*max)continue
      local.origin.copy(base).applyMatrix4(inv)
      // Preserve the parameter in world units despite anisotropic part scales.
      local.direction.copy(ray.direction).add(base).applyMatrix4(inv).sub(local.origin)
      if(box.containsPoint(local.origin))continue
      if(local.intersectBox(box,point)){
        const len=point.distanceTo(local.origin)/local.direction.length()
        max=Math.min(max,len)
      }
    }
    return max
  }
  function follow(actor,view,dt){
    const {zoom,tilt,yaw}=view
    base.copy(actor.position);base.y+=.567
    selectParts()
    let best=tilt,free=limit(tilt,yaw,zoom)
    if(free<2.8){
      // Lift over low railings, or flatten out under a low ceiling.
      let score=free
      for(const trial of [.125,.49,.79,1.08,1.31,1.46]){
        const space=limit(trial,yaw,Math.min(zoom,2.88))
        const value=space-.64*Math.abs(trial-tilt)
        if(value>score+.09){score=value;best=trial}
      }
    }
    angle=damp(angle,best,10,dt)
    let available=limit(angle,yaw,zoom)
    if(available<1.24&&best!==tilt){
      const backup=limit(best,yaw,zoom)
      if(backup>available+.48){available=backup;angle=best}
    }
    // A crosswise view in a hollow log has less space than the hamster's
    // own length. Slide toward the nearest opening before entering the coat.
    let orbit=yaw
    if(available<1.38){
      let score=available
      for(const offset of [.36,.72,1.08,1.46,1.82,2.25,2.79]){
        for(const sign of [side,-side]){
          const trial=yaw+offset*sign
          const space=limit(.19,trial,Math.min(zoom,2.78))
          const value=space-offset*.43-(sign!==side?.12:0)
          if(space>1.49&&value>score){
            orbit=trial;available=space;angle=.19;score=value;side=sign
          }
        }
        if(score>1.88)break
      }
    }
    arm=Math.min(available,damp(arm,available,6.5,dt))
    const wide=1-smoothstep(arm,1.05,3.54)
    camera.fov=53+clamp(1.38-camera.aspect,0,1)*18+wide*34
    camera.position.copy(base).addScaledVector(ray.direction.set(sin(orbit)*cos(angle),sin(angle),cos(orbit)*cos(angle)),arm)
    camera.rotation.order='YXZ'
    camera.rotation.set(-angle+.154*(1-wide),orbit,0)
    camera.near=.038
    camera.updateProjectionMatrix()
    actor.visible=arm>.84
    return arm
  }
  follow.blocked=end=>{
    ray.origin.copy(camera.position)
    ray.direction.subVectors(end,camera.position)
    const length=ray.direction.length()
    ray.direction.normalize()
    for(const {world,box,inv} of parts){
      if(!ray.intersectBox(world,point)||point.distanceTo(camera.position)>length)continue
      local.origin.copy(ray.origin).applyMatrix4(inv)
      local.direction.copy(end).applyMatrix4(inv).sub(local.origin)
      const distance=local.direction.length()
      local.direction.normalize()
      if(local.intersectBox(box,point)&&point.distanceTo(local.origin)<distance)return true
    }
    return false
  }
  return follow
}
