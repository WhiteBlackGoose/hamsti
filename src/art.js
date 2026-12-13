import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const pi=Math.PI, tau=2*pi, {cos,sin}=Math, v=(...p)=>new T.Vector3(...p)
let seed=714
export const rand=(a=0,b=1)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
export const pick=a=>a[Math.floor(rand(0,a.length))]
export const wood=()=>pick([0xd99450,0xe4a769,0xeeb876,0xe9aa61,0xd79857])
export const dark=()=>pick([0x965324,0xae663a,0x844323,0xbc7337])
export const leafGreen=()=>pick([0x75a22a,0x87ae32,0x51842d,0x638d20,0xa0be38,0x365e23])
export function texture(n,fn,srgb=true){
  const data=new Uint8ClampedArray(n*n*4)
  for(let i=0;i<n*n;i++){
    const c=fn((i%n)/n,Math.floor(i/n)/n)
    data.set(c,i*4)
    if(c.length<4)data[i*4+3]=255
  }
  const t=new T.DataTexture(new Uint8Array(data.buffer),n,n)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter
  t.generateMipmaps=true;t.anisotropy=4
  if(srgb)t.colorSpace=T.SRGBColorSpace
  t.needsUpdate=true
  return t
}
const vals=Float32Array.from({length:65536},()=>rand(-1,1))
export function noise(x,y,w=256,h=256){
  x*=w;y*=h
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  const k=i&w-1,l=(j&h-1)*256,m=i+1&w-1,n=(j+1&h-1)*256
  return (vals[l+k]*(1-a)+vals[l+m]*a)*(1-b)+(vals[n+k]*(1-a)+vals[n+m]*a)*b
}
function grain(x,y,rings=false){
  const t=x+noise(x,y,4,2)*.034+noise(x,y,16,4)*.009+noise(x,y,32,8)*.003
  const r=rings?Math.hypot(t-.47,y-.52):t
  const tone=223+16*noise(x,y,4,2)+10*noise(r,y,32,4)+19*noise(r,y,128,4)+rand(-9,9)
    -36*Math.pow(.5+.5*sin(r*tau*(rings?17:11)+noise(x,y,8,2)),7)
  return [tone+9,tone+3,tone-4]
}
const grainMap=texture(512,grain)
const ringMap=texture(256,(x,y)=>grain(x,y,true))
const barkMap=texture(256,(x,y)=>{
  const t=x+noise(x,y,16,4)*.019
  const a=185+55*noise(t,y,32,4)+38*noise(t,y,64,16)+30*noise(t,y,128,32)+rand(-18,18)
  return [a+10,a,a-6]
})
const mossMap=texture(256,(x,y)=>{
  const a=181+noise(x,y,16,16)*37+noise(x,y,64,64)*38+noise(x,y,128,128)*39+rand(-24,24)
  return [a,a,a]
})
const groundMap=texture(512,(x,y)=>{
  const a=197+noise(x,y,8,8)*19+noise(x,y,32,32)*31+noise(x,y,64,64)*24+noise(x,y,128,128)*24+rand(-23,23)
  return [a+14,a,a-10]
})
groundMap.repeat.set(8,6)
export const haloMap=texture(128,(x,y)=>{
  const d=Math.hypot(x-.5,y-.5)*2
  return [255,255,255,255*Math.max(0,1-d*d)**3]
},false)
export const glowMap=texture(128,(x,y)=>{
  const d=Math.hypot(x-.5,y-.5)*2
  return [255,255,255,255*(Math.exp(-5*d)*.8+Math.exp(-24*d)*.2)*Math.max(0,1-d)]
},false)
export function material(p={}){
  return new T.MeshPhongMaterial({specular:0x100c08,shininess:12,...p})
}
export const plain=material(), timber=material({map:grainMap}), cut=material({map:ringMap}),
  bark=material({map:barkMap}), moss=material({map:mossMap}), ground=material({map:groundMap}),
  brass=material({specular:0x986039,shininess:24}),
  light=new T.MeshBasicMaterial({side:T.DoubleSide}),
  green=material({side:T.DoubleSide,vertexColors:true,specular:0x1e2608}),
  shade=new T.MeshBasicMaterial({transparent:true,opacity:.66,map:haloMap,depthWrite:false,color:0x35180b})
const unit=new T.BoxGeometry(), round=new RoundedBoxGeometry(1,1,1,1,.063)
const sphere=new T.SphereGeometry(1,12,9), pebble=new T.SphereGeometry(1,7,5)
const rod=new T.CylinderGeometry(1,1,1,12),disk=new T.CylinderGeometry(1,1,1,48)
const plane=new T.PlaneGeometry()
export const set=new T.Group()
export function group(p,x=0,y=0,z=0,turn=0){
  const g=new T.Group()
  p.add(g);g.position.set(x,y,z);g.rotation.y=turn
  return g
}
export function shape(p,geo,x,y,z,c,mat=plain,sx=1,sy=1,sz=1){
  const m=new T.Mesh(geo,mat)
  p.add(m);m.position.set(x,y,z);m.scale.set(sx,sy,sz)
  m.userData.tint=new T.Color(c)
  return m
}
export const box=(p,x,y,z,w,h,d,c,mat=timber,soft=false)=>shape(p,soft?round:unit,x,y,z,c,mat,w,h,d)
export const ball=(p,x,y,z,w,h,d,c,mat=plain,low=false)=>shape(p,low?pebble:sphere,x,y,z,c,mat,w,h,d)
export const cyl=(p,x,y,z,r,h,c,mat=timber,hi=false)=>shape(p,hi?disk:rod,x,y,z,c,mat,r,h,r)
export function stick(p,a,b,r,c,mat=timber){
  const mid=a.clone().lerp(b,.5),m=cyl(p,...mid,r,a.distanceTo(b),c,mat)
  m.quaternion.setFromUnitVectors(v(0,1,0),b.clone().sub(a).normalize())
  return m
}
export function line(p,pts,r,c,mat=plain,n=20,sides=6){
  const path=new T.CatmullRomCurve3(pts)
  shape(p,new T.TubeGeometry(path,n,r,sides),0,0,0,c,mat)
  return path
}
export function ring(p,x,y,z,r,b,c,mat=timber){
  return shape(p,new T.TorusGeometry(r,b,8,48),x,y,z,c,mat)
}
export function shadow(p,x,y,z,w,d){
  const m=shape(p,plane,x,y+.012,z,0xffffff,shade,w,d,1)
  m.rotation.x=-pi/2
  return m
}
export function glow(p,x,y,z,size,color=0xff952b,opacity=.65){
  const sp=new T.Sprite(new T.SpriteMaterial({map:glowMap,color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  p.add(sp);sp.position.set(x,y,z);sp.scale.setScalar(size)
  return sp
}
// Fold repeated static parts into GPU instances, and merge one-off curves.
export function bake(scene,root=set){
  root.updateMatrixWorld()
  const batches=new Map(), singles=new Map(),sprites=[]
  root.traverse(o=>{
    if(o.isSprite){sprites.push(o);return}
    if(!o.isMesh)return
    let key=o.geometry.id+'/'+o.material.id
    if(o.material===green){
      // Frustum culling for the dense bedding and leaves.
      const e=o.matrixWorld.elements
      key+='/'+Math.floor(e[12]/6)+'/'+Math.floor(e[14]/6)
    }
    if(!batches.has(key))batches.set(key,[])
    batches.get(key).push(o)
  })
  for(const s of sprites)scene.attach(s)
  for(const all of batches.values()){
    const {geometry,material}=all[0]
    if(all.length===1 && !geometry.attributes.color){
      if(!singles.has(material))singles.set(material,[])
      const g=geometry.index?geometry.toNonIndexed():geometry.clone()
      g.applyMatrix4(all[0].matrixWorld)
      const colors=new Float32Array(g.attributes.position.count*3)
      for(let i=0;i<colors.length;i+=3)all[0].userData.tint.toArray(colors,i)
      g.setAttribute('color',new T.BufferAttribute(colors,3))
      singles.get(material).push(g)
      continue
    }
    const batch=new T.InstancedMesh(geometry,material,all.length)
    all.forEach((m,i)=>{batch.setMatrixAt(i,m.matrixWorld);batch.setColorAt(i,m.userData.tint)})
    batch.castShadow=batch.receiveShadow=!material.transparent&&material!==light&&material!==ground
    if(material===ground)batch.receiveShadow=true
    scene.add(batch)
  }
  for(const [mat,geos] of singles){
    const material=mat.clone();material.vertexColors=true
    const mesh=new T.Mesh(mergeGeometries(geos),material)
    mesh.receiveShadow=true;mesh.castShadow=!mat.isMeshBasicMaterial&&mat!==ground&&!mat.transparent
    scene.add(mesh)
  }
  root.clear()
}
