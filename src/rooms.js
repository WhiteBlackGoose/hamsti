import {roomAt} from './geography.js'
import * as T from 'three'
import {set,group,v,tau,pi,sin,cos,rand,pick,wood,dark,box,cyl,stick,ball,ring,shape,shadow,glow,plain,brass,timber,moss,ground,light,green,bake} from './art.js'
import {solid,roundSolid,walks} from './motion.js'
import {vine,plant,mound} from './nature.js'
import {lantern,twine,windowArch,railing} from './home.js'
import {tunnel} from './furnish.js'

const honey=0xffcb43,blue=0x70efff,teal=0x26767b
const levels=[]
const turn=(x,y,z,angle=0)=>group(set,x,y,z,angle)

function moon(p,x,y,z,r){
  const outline=new T.Shape()
  outline.absarc(0,0,r,.362*pi,1.64*pi,false)
  outline.absarc(r*.6,0,r*.921,-1.76,-4.52,true)
  const crescent=new T.ExtrudeGeometry(outline,{depth:.085,bevelThickness:.028,bevelSize:.02,bevelSegments:2})
  shape(p,crescent,x,y,z,0xffedb5,light).rotation.z=-.38
  glow(p,x,y,z+.13,r*5,0xffde86,.56)
}
function sun(p,x,y,z,r){
  ball(p,x,y,z,r*.72,r*.72,.076,0xffc836,light)
  for(let i=0;i<10;i++){
    const a=i*tau/10
    ball(p,x+sin(a)*r,y+cos(a)*r,z,r*.084,r*.205,.058,honey,light,true).rotation.z=-a
  }
  glow(p,x,y,z+.14,r*4,0xffae33,.63)
}
function emblem(x,y,z,night,size=.56){
  const g=turn(x,y,z)
  cyl(g,0,0,0,size,.137,night?0x144354:0x9d4623,timber,true).rotation.x=pi/2
  ring(g,0,0,.082,size,.052,0xe2a451,brass)
  if(night)moon(g,.042,0,.11,size*.67)
  else sun(g,0,0,.113,size*.65)
}
export function passage(){
  // Keep the doorway and both faces of the common wall visible when the
  // room behind it has been culled.
  box(set,0,5.63,-10.332,2.77,5.91,.191,0x904820)
  for(const s of [-1,1]){
    const trim=s<0?0xc88942:teal
    for(let i=0;i<16;i++){
      const x=s*(1.36+(i+.5)*.922)
      box(set,x,4.23,-10.331,.915,8.53,.174,s<0?0x84472d:0x273953)
      if(i%4===2){
        box(set,x,4.23,-10.481,.29,8.51,.245,trim)
        lantern(set,x,3.8,-10.76)
        const g=turn(x-.35,7.77,-10.664,pi)
        vine(g,0,0,0,3.11,.61)
      }
    }
    for(const y of [.23,7.54])box(set,s*8.679,y,-10.531,14.68,.46,.236,trim)
    box(set,s*8.679,7.246,-10.532,14.68,.069,.156,s<0?honey:blue,light)
    lantern(set,s*1.358,1.695,-12.237)
  }
  for(const s of [-1,1]){
    const x=s*1.35
    box(set,x,1.34,-10.07,.21,2.77,.67,wood())
    box(set,x,.157,-10.07,.33,.31,.89,dark())
    lantern(set,x,1.73,-9.57)
    for(let i=0;i<5;i++)cyl(set,x,1.33,-10.46-i*.39,.091,2.66,dark())
    solid(x,-11.08,.16,2.1)
    vine(set,x*1.29,3.65,-9.616,1.516,.41)
    emblem(s*.54,2.63,-3.04,s>0,.337)
  }
  for(let i=0;i<13;i++){
    const a=pi*(i+.5)/13
    box(set,1.365*cos(a),1.321+1.365*sin(a),-10.881,.242,.338,2.78,wood(),timber,true).rotation.z=a
  }
  box(set,0,2.728,-10.09,3.01,.22,.71,dark())
  // A fork in the path with matching sun and crescent markers.
  cyl(set,0,1.6,-15.86,.112,3.2,dark())
  lantern(set,0,3.37,-15.86,.91)
  for(const s of [-1,1]){
    const y=s===-1?2.45:1.324
    box(set,s*.337,y,-15.69,2.18,.85,.155,s<0?0xaf5c26:teal,timber,true)
    box(set,s*1.413,y,-15.69,.583,.583,.154,s<0?0xaf5c26:teal,timber,true).rotation.z=pi/4
    emblem(s*.255,y,-15.516,s>0,.453)
    for(const j of [-1,1])stick(set,v(s*1.034,y+.212*j,-15.51),v(s*1.315,y,-15.51),.052,0xfff0b5,light)
  }
  solid(0,-15.906,.277,.36)
  for(let i=0;i<7;i++){
    cyl(set,0,.048,-6.84-i*1.022,.572,.148,wood(),timber,true)
  }
  for(const s of [-1,1])for(let i=1;i<=7;i++){
    cyl(set,s*i*1.047,.048,-13+.21*cos(i),.518,.148,wood(),timber,true)
  }
  walks.push({x:0,z:-10,w:.66,d:3.32,y:()=>.122},{x:0,z:-13,w:7.78,d:.618,y:()=>.122})
}

function walls(){
  box(set,0,-.106,-20.56,32,.204,21,0xc4915a,ground)
  for(const s of [-1,1]){
    const night=s>0
    const color=()=>night?pick([0x223555,0x29315b,0x283860]):pick([0x865130,0x744024,0x8b542a])
    solid(s*15.96,-20.51,.381,21)
    {
      const g=turn(s*16,0,-20.52,-s*pi/2)
      const n=24,w=21
      for(let i=0;i<n;i++){
        const X=(i+.5)*w/n-w/2
        box(g,X,4.27,0,w/n-.011,8.71,.19,color())
        if(i%3===0){
          vine(g,X,7.76,.39,rand(1.6,4.7),.67)
          plant(g,X,6.91,.54,rand(.87,1.54),9,2)
        }
        if(i%6===1){
          box(g,X,4.17,.085,.29,8.3,.461,night?teal:dark())
          lantern(g,X,3.5,.543)
        }
      }
      for(const y of [.27,7.58])box(g,0,y,.197,w,.48,.34,night?teal:wood())
      box(g,0,7.29,.21,w,.067,.135,night?blue:honey,light)
    }
    const ceil=new T.MeshBasicMaterial({color:night?0x253258:0x8b552f})
    box(set,s*8,8.57,-20.51,16,.21,21,0xffffff,ceil)
    for(let i=0;i<8;i++)box(set,s*8,8.332,-11.6-i*2.6,16,.21,.23,night?teal:dark())
  }
  // Partition with two openings, for the high tube and the footbridge.
  for(let i=0;i<30;i++){
    const z=-16.25-i*.5
    let low=8.5,high=8.5
    if(Math.abs(z+19.85)<1.36){low=3.63;high=6.38}
    if(Math.abs(z+26.98)<1.75){low=2.47;high=5.96}
    box(set,0,low/2,z,.33,low,.498,dark())
    if(high<8.5)box(set,0,(8.5+high)/2,z,.33,8.5-high,.498,dark())
  }
  solid(0,-23.53,.39,15.1,0,2.55)
  solid(0,-20.74,.39,9.52,2.57)
  solid(0,-29.77,.39,2.57,2.57)
  for(const s of [-1,1]){
    for(const z of [-16.26,-22,-25.34,-28.64,-30.8]){
      box(set,s*.16,4.2,z,.341,8.38,.33,wood())
      vine(set,s*.45,7.82,z,3.4,.4)
    }
  }
}

function climb(x,ladder){
  const end=-25.56,start=ladder?-22.79:-19.66,len=start-end
  const w=ladder?1.87:2.31,n=ladder?11:17,top=2.62
  const height=z=>.062+(start-z)*(top-.062)/len
  const angle=Math.atan((top-.062)/len)
  const z=(start+end)/2
  const level={x,z,w:w*.5,d:len*.5+.053,y:(_,Z)=>Math.min(top,height(Z)),ladder}
  walks.push(level);levels.push(level)
  for(let i=0;i<n;i++){
    const Z=start-(i+.5)*len/n,h=height(Z)
    if(ladder){
      stick(set,v(x-w/2,h-.057,Z),v(x+w/2,h-.057,Z),.093,wood())
    }else{
      box(set,x,h-.115,Z,w,.275,len/n+.019,wood(),timber,true)
      box(set,x,h+.013,Z+len/n*.41,w+.06,.084,.093,0xefbc7c)
    }
  }
  if(!ladder)box(set,x,1.043,z,w-.19,.28,Math.hypot(len,top),dark()).rotation.x=angle
  for(const s of [-1,1]){
    const X=x+s*w/2
    stick(set,v(X,0,start),v(X,top-.074,end),.119,ladder?0x975029:dark())
    for(let i=0;i<16;i++){
      const Z=start-(i+.5)*len/16,h=height(Z)
      solid(X,Z,.154,len/16,h-.29,h+.72)
      if(i%4===0)cyl(set,X,h+.31,Z,.061,.771,wood())
    }
    stick(set,v(X,.595,start),v(X,top+.59,end),.045,0xffc986)
    lantern(set,X,.768,start,.76)
  }
  // Solid risers only where a hamster cannot fit underneath.
  solid(x,start-len*.417,w,ladder?.154:.23*len,-1,.21)
}
function crossing(){
  for(let i=0;i<40;i++){
    const x=(i-19.5)*.39
    box(set,x,2.506,-27,.376,.226,3,wood(),timber,true)
  }
  walks.push({x:0,z:-27,w:7.8,d:1.5,y:()=>2.62})
  railing(-7.73,-28.42,7.73,-28.42)
  for(const s of [-1,1]){
    for(const x of [1.71,5.02,7.58]){
      for(const z of [-25.778,-28.291]){
        cyl(set,x*s,1.256,z,.148,2.49,dark())
        solid(x*s,z,.32,.32,0,2.52)
      }
    }
    railing(s*7.71,-28.44,s*7.71,-25.56)
    railing(.12*s,-25.59,2.27*s,-25.59)
    railing(s*4.74,-25.59,s*5.45,-25.59)
    climb(s*3.514,false)
    climb(s*6.53,true)
    lantern(set,s*7.71,3.546,-25.66)
  }
  tunnel([v(-7.31,.96,-15.59),v(-7.31,.96,-17.05),v(-6.48,1.886,-18.95),
    v(-3.78,4.45,-19.85),v(0,5,-19.85),v(3.78,4.45,-19.85),
    v(6.48,1.886,-18.95),v(7.31,.96,-17.05),v(7.31,.96,-15.59)],.905,['Moonlight Grove','Honey Hollow'])
}
export function climbAt(p){
  return levels.find(o=>Math.abs(p.x-o.x)<o.w&&Math.abs(p.z-o.z)<o.d&&Math.abs(p.y-o.y(p.x,p.z))<.24)
}

function flower(x,z,h){
  const g=turn(x,0,z,rand(-.66,.66))
  stick(g,v(),v(0,h,0),.044,0x59822d)
  plant(g,0,.03,0,h*.45,9,0)
  const head=group(g,0,h,0)
  head.rotation.x=-rand(.04,.39)
  for(let i=0;i<16;i++){
    const a=tau*i/16
    ball(head,sin(a)*.371,cos(a)*.371,0,.11,.264,.063,pick([0xffdb29,0xffac23,0xffc124]),plain,true).rotation.z=-a
  }
  ball(head,0,0,.055,.301,.301,.136,0x70401b,moss)
}
function mushroom(x,z,h){
  const g=turn(x,0,z)
  const color=pick([0x6aede3,0x67b0ff,0xd584ed,0xff95bc])
  cyl(g,0,h*.4,0,h*.116,h*.8,0xe9cadb)
  ball(g,0,h*.724,0,h*.457,h*.122,h*.457,color,light)
  ball(g,0,h*.85,0,h*.503,h*.293,h*.503,color,plain)
  for(let j=0;j<9;j++){
    const a=j*2.4,r=Math.sqrt(j/9)*.425
    ball(g,h*sin(a)*r,h*(.858+.289*Math.sqrt(1-4*r*r)),h*cos(a)*r,.062,.047,.062,0xfffbea,light,true)
  }
  plant(g,0,0,0,.5*h,6,1)
  glow(g,0,h*.606,0,h*2.19,color,.84)
  if(h>.75)roundSolid(x,z,h*.32,h)
}

function bedding(mobile){
  const chip=new T.BufferGeometry()
  chip.setAttribute('position',new T.Float32BufferAttribute([
    -.45,.098,-.48,-.5,.5,.5,.42,0,-.335,.5,.31,.4
  ],3))
  chip.setIndex([0,1,2,2,1,3]);chip.computeVertexNormals()
  chip.setAttribute('color',new T.Float32BufferAttribute([1,1,1,.75,.7,.64,.8,.8,.8,1,1,1],3))
  for(let i=0;i<(mobile?9200:18200);i++){
    const x=rand(-15.9,15.9),z=rand(-30.98,-10.07),s=rand(.145,.434)*(mobile?1.26:1)
    const color=x>0?pick([0xf2dda4,0xd7b5a1,0xf6c385,0xffdabd]):pick([0xfacd88,0xe9a563,0xffe2b8,0xffc689])
    const m=shape(set,chip,x,rand(-.028,.036),z,color,green,s,rand(.062,.16),s*.61)
    m.rotation.set(rand(-.3,.3),rand(0,tau),rand(-.24,.24))
  }
  for(const s of [-1,1]){
    for(const z of [-12.07,-17.1,-21.5,-25.1,-29.4]){
      mound(set,s*14.77,z,.89,.54,s<0)
      for(let j=0;j<4;j++){
        const X=s*rand(13.71,15.08),Z=z+rand(-1.43,1.43)
        if(s<0)flower(X,Z,rand(1.11,2.75))
        else mushroom(X,Z,rand(.66,2.19))
      }
    }
    for(const [x,z,r] of [[2.24,-17.64,.77],[1.28,-23.48,.78],[8.95,-12,.76],[8.98,-23.98,.61],[5.16,-29.9,1.16],[12.52,-11.67,.915]]){
      mound(set,x*s,z,r,.42,s<0)
      if(s>0)mushroom(x*s+.23,z,rand(.94,1.8))
      else flower(x*s+.16,z,rand(1.11,2.32))
    }
    for(let i=0;i<19;i++){
      const x=rand(1,15)
      if(Math.abs(x-3.5)>1.83)plant(set,s*x,.012,rand(-30.55,-29.74),rand(.71,1.74),11,0)
    }
    twine(set,v(s*.44,7.53,-15.99),v(s*15.51,7.71,-11.1),2.46,17)
    twine(set,v(s*.44,7.07,-27.72),v(s*15.53,7.64,-23.67),1.656,17)
    twine(set,v(s*15.53,7.71,-10.52),v(s*15.53,7.54,-23.67),2.77,14)
  }
}
function animatedGroup(parent,source){
  const g=group(parent)
  bake(g,source)
  return g
}
function windmill(parent){
  const x=-11.59,z=-27.52,g=turn(x,0,z)
  const barrel=new T.CylinderGeometry(1.337,2.107,5.08,32)
  shape(g,barrel,0,2.54,0,0xf9cb85,timber)
  roundSolid(x,z,2.069,5.28)
  for(const y of [.22,2.27,4.92]){
    cyl(g,0,y,0,2.25-y*.15,.173,0x97502b,timber,true)
  }
  for(let i=0;i<14;i++){
    const a=tau*i/14
    stick(g,v(2.07*sin(a),.04,2.07*cos(a)),v(1.336*sin(a),5.03,1.336*cos(a)),.067,dark())
  }
  for(let i=0;i<5;i++){
    const radius=2.06-.36*i
    shape(g,new T.CylinderGeometry(radius-.54,radius,.46,24),0,5.23+i*.378,0,i%2?0xa82d19:0xc34c24,timber)
  }
  ball(g,0,7.08,0,.19,.268,.19,honey,brass)
  for(const s of [-1,1])windowArch(g,s*1.142,.69,1.685,.32,.705,s*.62)
  const rotor=new T.Group()
  for(let i=0;i<4;i++){
    const blade=group(rotor);blade.rotation.z=pi*i/2
    box(blade,0,1.5,0,.152,3,.134,dark(),timber,true)
    box(blade,.391,1.904,-.016,.674,2.116,.061,i%2?0xffdda1:0xffe8c4,plain)
    for(let k=0;k<6;k++)box(blade,.389,.874+.417*k,.032,.799,.062,.065,wood())
    box(blade,.717,1.903,.031,.064,2.14,.074,dark())
  }
  cyl(rotor,0,0,0,.378,.451,0xac4c22,brass,true).rotation.x=pi/2
  ball(rotor,0,0,.211,.216,.216,.116,0xffc143,brass)
  const moving=animatedGroup(parent,rotor)
  moving.position.set(x,3.718,z+2.318);moving.rotation.z=.596
  return moving
}
function grove(parent){
  const x=11.39,z=-27.75
  const g=turn(x,0,z)
  const water=cyl(g,0,.156,0,2.692,.256,0x3086ac,plain,true)
  water.scale.z*=.822
  for(let i=0;i<33;i++){
    const a=tau*i/33
    ball(g,2.669*cos(a),.244,2.197*sin(a),.431,rand(.26,.554),.416,pick([0x536689,0x49527c,0x517480]),moss)
  }
  roundSolid(x,z,2.686,.72)
  for(let i=0;i<6;i++){
    const a=tau*i/6
    const lily=group(g,1.9*cos(a),.312,1.364*sin(a))
    cyl(lily,0,0,0,.377,.044,0x42ae86,plain)
    for(let j=0;j<8;j++){
      const b=j*pi/4
      ball(lily,.137*sin(b),.085,.137*cos(b),.068,.091,.156,0xffacd9,light,true).rotation.y=b
    }
    ball(lily,0,.154,0,.091,.083,.086,0xffcd46,light)
  }
  for(let i=0;i<3;i++){
    const a=i*2.1
    const ripple=ring(g,.81*sin(a),.297,.81*cos(a),.467,.013,blue,light)
    ripple.rotation.x=pi/2
  }
  moon(g,0,4.82,.411,1.962)
  stick(g,v(.04,6.17,.423),v(.04,8.35,.423),.023,0xd3a66c,brass)
  for(let i=0;i<49;i++){
    const X=rand(-6.48,4.22),Y=rand(2,7.68)
    ball(g,X,Y,-2.631,.044,.047,.045,0xfff9cd,light,true)
    glow(g,X,Y,-2.6,.822,blue,.83)
  }
  // Fireflies orbit the pond, gathering around the bell when it rings.
  const swarm=group(parent)
  swarm.position.set(x,.39,z)
  const lights=[]
  for(let i=0;i<34;i++){
    const dot=glow(swarm,0,0,0,.71,i%3?0xffdd52:blue,1.7)
    lights.push(dot)
  }
  return (time,pulse)=>{
    for(let i=0;i<lights.length;i++){
      const a=i*2.4+time*(.32+.016*i)+pulse*1.74,r=1.36+.89*sin(time+i*3.47)+pulse*1.6
      lights[i].position.set(sin(a)*r,1.18+.95*cos(time+i)+pulse*2.88,cos(a)*r)
      lights[i].material.opacity=1.136+.627*cos(time*2.773+i)+pulse
    }
  }
}

function chimes(parent){
  const keys=[],notes=[60,62,64,67,69,72,74,76]
  const colors=[0xf26774,0xff8e43,0xffd12d,0x83ce57,0x40ceb1,0x44a9ef,0x9d87ff,0xf67cde]
  for(let i=0;i<8;i++){
    const x=10.82,z=-17.73-i*.774,w=3.123-i*.131
    const part=new T.Group()
    box(part,0,0,0,w,.148,.733,colors[i],timber,true)
    for(const s of [-1,1])cyl(part,s*(w*.5-.183),.089,0,.054,.04,0xffda8c,brass)
    const key=animatedGroup(parent,part)
    key.position.set(x,.097,z)
    const flash=glow(key,0,.27,0,2.1,colors[i],0)
    keys.push({key,flash,w,x,z})
    walks.push({x,z,w:w*.5,d:.392,y:()=>.165})
  }
  let prev=-1
  return (dt,p,note)=>{
    const current=keys.findIndex(k=>Math.abs(k.z-p.z)<.388&&Math.abs(k.x-p.x)<k.w/2&&p.y<.3)
    if(current!==prev&&current>=0)note(notes[current])
    prev=current
    keys.forEach(({key,flash},i)=>{
      if(current===i)flash.material.opacity=1.42
      else flash.material.opacity*=Math.exp(-dt*5.7)
      key.position.y=T.MathUtils.damp(key.position.y,i===current?.049:.097,23,dt)
    })
    return current>=0
  }
}

function seesaw(parent){
  const x=-11.28,z=-19.49
  const beam=new T.Group()
  for(let i=-6;i<=6;i++){
    box(beam,0,-.073,i*.37,2.34,.154,.364,i%2?0xecac65:0xffcd83,timber,true)
  }
  for(const s of [-1,1]){
    box(beam,s*1.083,-.063,0,.128,.213,4.84,0xa44727)
    box(beam,0,.02,s*2.189,2.22,.041,.218,0x42b1a3)
  }
  const toy=animatedGroup(parent,beam)
  toy.position.set(x,.406,z)
  stick(set,v(x-1.246,.21,z),v(x+1.246,.21,z),.221,dark())
  let angle=0,velocity=0
  // The bevel at each end lets Pip step onto the board from either side.
  walks.push({x,z,ride:true,w:1.168,d:2.41,y:(X,Z)=>.406-(Z-z)*Math.tan(angle)})
  return (dt,p)=>{
    const dz=p.z-z,dx=p.x-x
    const on=Math.abs(dx)<1.186&&Math.abs(dz)<2.437
    const near=Math.abs(dx)<1.44&&Math.abs(dz)<3.54
    const attract=near?T.MathUtils.clamp(dz*.116,-.145,.145):0
    for(let left=dt;left>0;left-=.012){
      const h=Math.min(.012,left)
      velocity+=((attract-angle)*80-velocity*9)*h
      angle=T.MathUtils.clamp(angle+velocity*h,-.15,.15)
    }
    toy.rotation.x=angle
    return on
  }
}

function playBall(parent){
  const toy=new T.Group()
  ball(toy,0,0,0,.512,.512,.512,0xd95634,plain)
  for(const z of [-.14,0,.14])ring(toy,0,0,z,Math.sqrt(.51**2-z*z),.024,z?0xffdda6:teal,plain)
  for(const s of [-1,1])ball(toy,0,0,s*.498,.146,.146,.033,honey,plain)
  const spin=animatedGroup(parent,toy),center=v(-11.48,.57,-14.689),velocity=v()
  const barrier=roundSolid(center.x,center.z,.495,1.08)
  barrier.moving=true
  const shade=shadow(set,-11.48,.081,-14.689,1.71,1.71)
  shade.removeFromParent();parent.add(shade)
  // The timber lip keeps the ball within reach, and is low enough to cross.
  for(const s of [-1,1]){
    box(set,-11.48+2.67*s,.05,-14.689,.133,.211,5.044,wood())
    box(set,-11.48,.05,-14.689+s*2.52,5.473,.211,.125,wood())
  }
  return (dt,p,note)=>{
    const delta=center.clone().sub(p);delta.y=0
    const dist=delta.length(),push=dist<1.454&&p.y<.35
    if(push){
      if(velocity.length()<.23&&dist<1.429)note(48)
      velocity.addScaledVector(delta.normalize(),(1.454-dist)*dt*135).clampLength(0,5)
    }
    velocity.multiplyScalar(Math.exp(-dt*1.656))
    center.addScaledVector(velocity,dt)
    for(const [key,mid,span] of [['x',-11.48,2.1],['z',-14.689,1.95]]){
      const offset=center[key]-mid
      if(Math.abs(offset)>span){
        center[key]=mid+Math.sign(offset)*span
        if(velocity[key]*offset>0)velocity[key]*=-.72
      }
    }
    if(velocity.length()>.01)spin.rotateOnWorldAxis(v(velocity.z,0,-velocity.x).normalize(),dt*velocity.length()/.51)
    barrier.x=center.x;barrier.z=center.z
    spin.position.copy(center);shade.position.set(center.x,.092,center.z)
    return dist<2.31
  }
}
function bellStand(x,z){
  for(const s of [-1,1]){
    cyl(set,x+s*.544,.87,z,.09,1.74,wood())
    roundSolid(x+s*.544,z,.111,1.74)
  }
  box(set,x,1.76,z,1.459,.161,.188,wood())
  stick(set,v(x,1.75,z),v(x,1.456,z),.049,0xffd685,brass)
  const bell=new T.Group()
  shape(bell,new T.CylinderGeometry(.129,.335,.384,22),0,-.183,0,0xe99b29,brass)
  ring(bell,0,-.39,0,.334,.041,0xffd858,brass).rotation.x=pi/2
  ball(bell,0,-.446,0,.094,.122,.094,honey,brass)
  roundSolid(x,z,.264,1.6)
  return bell
}
export function rooms(scene,mobile,link,effects){
  walls();crossing();bedding(mobile)
  const moving=group(scene)
  const sails=windmill(moving),swarm=grove(moving),piano=chimes(moving)
  const seesawStep=seesaw(moving),ballStep=playBall(moving)
  const bell=animatedGroup(moving,bellStand(8.676,-24.39))
  bell.position.set(8.676,1.486,-24.39)
  const lever=animatedGroup(moving,bellStand(-11.59,-24.266))
  lever.position.set(-11.59,1.486,-24.266)
  const glowCloud=glow(moving,10.96,4.145,-27.5,10,0x68f5f4,.12)
  let spinning=false,rate=0,pulse=0,bellTime=10,millTime=10,snack=0
  let nextAction
  function step(p,t,dt,state){
    state.action='';nextAction=null
    state.room=roomAt(p.x,p.z)
    function fire(key,local){
      if(key==='mill'){
        if(local||!link)spinning=!spinning
        millTime=0
      }else if(key==='bell'){pulse=1;bellTime=0}
      else effects.fire(key)
      if(local)link?.event(key)
      const location={mill:[-11.59,-24.266,spinning?67:55],bell:[8.676,-24.39,83],cake:[-9.96,-42,72],bubbles:[10.06,-42,86]}[key]
      if(Math.hypot(p.x-location[0],p.z-location[1])<10)state.cue=location[2]
    }
    if(link){
      spinning=link.mill
      for(const key of link.events.splice(0))fire(key,false)
    }
    effects.step(t,dt,p)
    moving.visible=p.z<-5.1
    const note=n=>state.cue=n
    const floor=state.area==='floor'&&p.y<.37
    function action(x,z,label,fn,radius=2.38){
      if(!floor||Math.hypot(p.x-x,p.z-z)>radius)return
      state.action=label;nextAction=fn
    }
    if(state.area==='floor'){
      const climb=climbAt(p)
      if(climb)state.hint=climb.ladder?'Keep walking to climb':'Steps to the high crossing'
      else if(p.z<-44&&Math.abs(p.x)<4)state.hint='← Berry Bakery    ·    Bubble Bay →'
      else if(p.z<-31&&p.z>-34.7&&Math.abs(p.x)<5)state.hint=p.x<0?'Follow the strawberries to the cake stand':'Find the pearl to blow bubbles'
      else if(p.z<-25.42&&p.y<.4&&p.z>=-31)state.hint=p.x<0?'Through the strawberry arch to Berry Bakery':'Through the star arch to Bubble Bay'
      else if(p.z<-25.42&&p.y>2.42)state.hint='High crossing · Stairs inside, ladders outside'
      else if(p.z<-10.12&&p.z>-15.88&&Math.abs(p.x)<4)state.hint='← Honey Hollow    ·    Moonlight Grove →'
      else if(Math.abs(p.x)<1.36&&p.z<.24&&p.z>=-10.12)state.hint='Through the castle to four more rooms'
    }
    if(moving.visible){
      if(seesawStep(dt,p))state.hint='Walk across to tip the seesaw'
      if(ballStep(dt,p,note))state.hint='Nudge the ball to roll it'
      if(piano(dt,p,note))state.hint='Walk across the keys to play'
      action(-11.59,-24.266,spinning?'Stop mill':'Start mill',()=>fire('mill',true))
      action(8.676,-24.39,'Ring moon bell',()=>fire('bell',true))
      action(-9.96,-42,'Spin the cake',()=>fire('cake',true),4.6)
      action(10.06,-42,'Blow bubbles',()=>fire('bubbles',true),4.8)
      rate=T.MathUtils.damp(rate,spinning?1.31:0,1.04,dt)
      sails.rotation.z-=rate*dt
      millTime+=dt;bellTime+=dt
      bell.rotation.z=sin(bellTime*12)*Math.exp(-bellTime*1.74)*.97
      lever.rotation.z=sin(millTime*14)*Math.exp(-millTime*2.7)*.99
      pulse*=Math.exp(-dt*.47)
      glowCloud.material.opacity=.14+.85*pulse
      swarm(t,pulse)
    }
    snack=Math.max(0,snack-dt)
    for(const [x,z] of [[-6.19,7.41],[9.56,.36]]){
      if(snack===0)action(x,z,'Nibble seed',()=>{snack=1.89;note(76)})
    }
    state.snack=snack
  }
  return {step,use(){nextAction?.();nextAction=null}}
}
