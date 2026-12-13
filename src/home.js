import * as T from 'three'
import {set,group,pi,sin,cos,tau,v,rand,pick,wood,dark,leafGreen,plain,timber,bark,moss,brass,light,shape,box,ball,cyl,stick,line,ring,shadow,glow} from './art.js'
import {solid,roundSolid,walks} from './motion.js'
import {vine} from './nature.js'

const amber=0xffc054,metal=0x613618
function deck(x,z,w,d,h=2.62){
  const n=Math.ceil(w/.44)
  for(let i=0;i<n;i++)box(set,x-w/2+w/n*(i+.5),h-.109,z,w/n-.013,.22,d,wood(),timber,true)
  box(set,x,h-.265,z+d/2-.14,w,.19,.23,dark())
  walks.push({x,z,w:w/2,d:d/2,y:()=>h})
}
export function lantern(p,x,y,z,s=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  cyl(g,0,0,0,.164,.415,amber,light)
  for(const a of [-1,1]){
    cyl(g,0,.213*a,0,.212,.068,metal,brass)
    for(const b of [-1,1])cyl(g,a*.12,0,b*.12,.018,.43,metal,brass)
  }
  cyl(g,0,.268,0,.135,.05,metal,brass)
  ring(g,0,.357,0,.076,.017,metal,brass)
  glow(g,0,0,.19,2.4,0xff9521,1.08)
}
export function twine(p,a,b,sag,n=9){
  const path=line(p,[a,a.clone().lerp(b,.5).add(v(0,-sag,0)),b],.021,0x56301b,plain,24)
  for(let i=1;i<=n;i++){
    const pt=path.getPoint(i/(n+1))
    cyl(p,...pt,.04,.16,0x502815,brass)
    pt.y-=.107
    ball(p,...pt,.072,.097,.072,0xffe994,light)
    glow(p,...pt,rand(1.15,1.85),0xffac37,1.3)
  }
}
export function windowArch(p,x,y,z,r,h,angle=0){
  const g=group(p,x,y,z,angle)
  const t=r*.22
  box(g,0,h/2,0,r*2,h,.086,amber,light)
  cyl(g,0,h,0,r,.088,amber,light,true).rotation.x=pi/2
  for(const a of [-1,1])box(g,a*r,h/2,.04,t,h,t,0x8e4820)
  const arch=[]
  for(let i=0;i<=12;i++)arch.push(v(r*cos(i*pi/12),h+r*sin(i*pi/12),.04))
  line(g,arch,t*.58,0x8e4820,timber,14)
  box(g,0,h*.46+r*.5,.06,t*.39,h+r,t*.5,metal)
  box(g,0,h*.86,.062,2*r,t*.38,t*.5,metal)
  box(g,0,0,.062,r*2.7,t,.29,wood(),timber,true)
  glow(g,0,h*.6,.19,r*5.6,0xff8a0d,.86)
}
function tower(x,y,z,r,h){
  const g=group(set,x,y,z)
  const n=Math.round(17*r)
  for(let i=0;i<n;i++){
    const a=tau*i/n
    box(g,sin(a)*r,h/2,cos(a)*r,tau*r/n+.025,h,.133,wood(),timber,true).rotation.y=a
    if(i%2===0)ball(g,sin(a)*(r+.07),h-.43,cos(a)*(r+.07),.038,.038,.038,metal,brass,true)
  }
  for(const [Y,R,H] of [[.11,.116,.22],[h-.24,.116,.11],[h-.075,.173,.19]]){
    cyl(g,0,Y,0,r+R,H,wood(),timber,true)
  }
  const m=Math.round(10*r)
  for(let i=0;i<m;i++){
    const a=tau*i/m
    box(g,sin(a)*(r+.047),h+.146,cos(a)*(r+.047),tau*r/m*.65,.35,.231,wood(),timber,true).rotation.y=a
  }
  for(let i=-1;i<=1;i++){
    const a=i*1.14
    windowArch(g,sin(a)*(r+.085),h-1.6,cos(a)*(r+.085),.255*r,.63,a)
  }
  vine(g,-.68*r,h+.14,.97*r,rand(1.16,2.46),.35)
  if(y===0)shadow(g,0,.045,0,r*3.9,r*3.8)
  roundSolid(x,z,r+.105,y+h+.35,y)
}
function castle(){
  const p=set
  deck(-1,-6.14,8.28,3.54)
  tower(0,2.62,-7.39,1.43,2.89)
  for(const s of [-1,1]){
    tower(s*2.11,0,-3.62,.977,s<0?3.83:3.34)
    for(const z of [-5.59,-7.57]){
      cyl(p,s*2.7,1.24,z,.135,2.51,dark())
      solid(s*2.7,z,.255,.255,0,2.6)
    }
    box(p,s*1.32,.68,-3.81,.59,1.36,.51,wood())
    solid(s*1.16,-3.529,.29,.71,0,1.67)
    lantern(p,s*1.14,1.236,-3.16,1.1)
    vine(p,s*1.5,2.68,-3.355,1.18,.32)
    for(let i=0;i<5;i++){
      const z=-3.96-i*.86
      box(p,s*1.47,1.25,z,.15,2.44,.88,wood())
    }
    solid(s*1.47,-5.7,.16,4.35,0,2.53)
    windowArch(group(p,s*1.35,.55,-5.74,-s*pi/2),0,0,0,.31,.71)
  }
  // segmented gate with an open passage below the upper walkway
  for(let i=0;i<17;i++){
    const x=(i-8)*.16
    const h=1.19+Math.sqrt(Math.max(0,1.085-x*x))
    box(p,x,(h+2.63)/2,-3.88,.161,2.64-h,1.13,wood())
  }
  for(let i=0;i<15;i++){
    const a=(i+.5)*pi/15
    box(p,1.127*cos(a),1.2+1.127*sin(a),-3.282,.204,.23,.213,i%2?0xf9c889:0xe9a455,timber,true).rotation.z=a
  }
  for(const s of [-1,1])box(p,s*1.127,.6,-3.282,.204,1.22,.21,0xfac488)
  box(p,0,2.64,-3.32,3.36,.17,.22,0xf0af6c)
  for(let i=-2;i<=2;i++)box(p,i*.57,2.829,-3.32,.35,.33,.222,wood(),timber,true)
  walks.push({x:0,z:-3.86,w:1.55,d:.58,y:()=>2.62})
  solid(0,-3.34,2.9,.17,2.57,3.01)
  cyl(p,0,6.21,-7.33,.038,1.97,0x693412)
  ball(p,0,7.23,-7.33,.085,.085,.085,0xffbf4b,brass)
  const cloth=new T.PlaneGeometry(1.39,.65,18,4),pos=cloth.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+.69,y=pos.getY(i)
    pos.setXYZ(i,x-(1-Math.abs(y)/.325)*.32*x*x*.5,y+.068*sin(x*5),.18*sin(x*6))
  }
  cloth.computeVertexNormals()
  shape(p,cloth,0,6.79,-7.33,0xeb4529,new T.MeshPhongMaterial({side:T.DoubleSide}))
  railing(-5.09,-7.86,-5.09,-4.47)
  railing(-5.09,-7.86,-1.34,-7.86)
  railing(1.34,-7.86,3.09,-7.86)
  railing(3.09,-7.86,3.09,-6.69)
  railing(7.936,-6.69,7.936,-8.936)
  railing(13.247,-8.936,13.247,-4.14)
  ramp(-3.87,2.37,-4.41)
  bridge()
}
export function railing(x,z,X,Z){
  const a=v(x,2.62,z),b=v(X,2.62,Z)
  const n=Math.ceil(a.distanceTo(b)/.59)
  for(let i=0;i<=n;i++){
    const p=a.clone().lerp(b,i/n)
    cyl(set,p.x,2.97,p.z,.053,.76,wood())
  }
  for(const y of [2.91,3.266])stick(set,a.clone().setY(y),b.clone().setY(y),.052,wood())
  solid((x+X)/2,(z+Z)/2,.08+Math.abs(x-X),.08+Math.abs(z-Z),2.6,3.36)
}
function ramp(x,start,end){
  const len=start-end,h=2.62,slope=Math.atan(h/len),n=Math.ceil(len/.34)
  const at=t=>v(x,.04+t*(h-.04),start-t*len)
  walks.push({x,z:(start+end)/2,w:1.04,d:len/2+.065,y:(x,z)=>Math.min(h,.062+(start-z)/len*(h-.06))})
  for(let i=0;i<n;i++){
    const pt=at((i+.5)/n)
    box(set,x,pt.y-.08,pt.z,2.15,.151,len/n*1.064,wood(),timber,true).rotation.x=slope
    for(const s of [-1,1])cyl(set,x+s*.81,pt.y,pt.z,.032,.022,0x794626,brass)
  }
  // The deck has two levels. Block only the low end from underneath.
  solid(x,start-len*.327,2.13,len*.287,-1,.219)
  for(const s of [-1,1]){
    const a=at(0),b=at(1)
    a.x=b.x=x+s*1.02
    stick(set,a.clone().add(v(0,-.157,0)),b.clone().add(v(0,-.157,0)),.099,dark())
    for(let i=0;i<=6;i++){
      const p=a.clone().lerp(b,i/6)
      cyl(set,p.x,p.y+.29,p.z,.062,.77,wood())
      if(i===0)lantern(set,p.x,p.y+.864,p.z,.86)
    }
    for(const dy of [.31,.616])stick(set,a.clone().add(v(0,dy,0)),b.clone().add(v(0,dy,0)),.046,wood())
    for(let i=0;i<16;i++){
      const pt=a.clone().lerp(b,(i+.5)/16)
      solid(pt.x,pt.z,.047,len/16,pt.y-.17,pt.y+.68)
    }
  }
}
function bridge(){
  const p=set,x0=2.93,x1=7.95,z=-5.74,len=x1-x0
  const height=x=>2.62-.48*sin(pi*(x-x0)/len)
  walks.push({x:(x0+x1)/2,z,w:len/2+.056,d:.99,y:height})
  for(let i=0;i<16;i++){
    const x=x0+(i+.5)*len/16
    box(p,x,height(x)-.096,z,.302,.173,2.08,wood(),timber,true).rotation.z=Math.atan((height(x+.04)-height(x))/.08)
  }
  for(const s of [-1,1]){
    const Z=z+s*.946
    for(let j=0;j<3;j++){
      const points=[]
      for(let i=0;i<=8;i++){
        const x=x0+i*len/8
        points.push(v(x,height(x)+j*.391-.075,Z))
        if(!j){
          cyl(p,x,height(x)+.32,Z,.055,.94,wood())
          for(let k=0;k<3;k++)cyl(p,x,height(x)+.658+.042*k,Z,.074,.035,0x996733,plain)
        }
      }
      line(p,points,j===0?.077:.047,0xedc083,plain,24)
    }
    solid((x1+x0)/2,Z,len,.05,1.97,3.48)
  }
}
function cottage(x,y,z){
  const g=group(set,x,y,z)
  for(const s of [-1,1]){
    for(let j=0;j<12;j++){
      const X=.94+j*.126
      const h=3.54-X*.536
      box(g,s*X,h/2,0,.122,h,.2,wood())
    }
    for(let j=0;j<12;j++)box(g,s*2.32,1.11,-.16-j*.24,.168,2.24,.235,wood())
    windowArch(g,s*1.606,.59,.131,.366,.788)
    lantern(g,s*.913,1.73,.266,.86)
    box(g,s*.839,.933,.094,.127,1.866,.253,dark())
    for(let j=0;j<7;j++){
      const X=.1+j*.41
      for(let k=0;k<10;k++){
        box(g,s*X,3.65-X*.526,-3.266+k*.398+rand(-.044,.044),.651,.132,.38,dark(),bark,true).rotation.z=-s*.51
      }
    }
    stick(g,v(0,3.65,.609),v(s*2.902,2.085,.609),.124,wood())
    vine(g,s*2.28,2.386,.325,1.39,.46)
    for(let j=0;j<8;j++)ball(g,s*rand(1.92,2.82),2.52,-j*.41,.35,.29,.46,leafGreen(),moss)
    solid(x+s*1.59,z,1.49,.215,y,y+2.62)
    solid(x+s*2.32,z-1.56,.21,3.091,y,y+2.62)
  }
  box(g,0,2.45,0,1.8,1.21,.2,wood())
  box(g,0,1.902,.064,1.88,.18,.256,dark())
  box(g,0,1.23,-3.04,4.8,2.52,.187,dark())
  box(g,0,3.25,0,.967,.51,.21,wood())
  windowArch(g,0,2.229,.115,.284,.356)
  windowArch(g,0,.59,-2.881,.445,.74)
  solid(x,z-3.04,4.8,.2,y,y+2.9)
  twine(g,v(-2.78,2.12,.71),v(0,3.6,.71),.37,6)
  twine(g,v(0,3.6,.71),v(2.78,2.12,.71),.37,6)
}
function lodge(){
  deck(10.59,-6.497,5.46,5.01)
  cottage(10.57,2.62,-6.16)
  ramp(12.16,3.22,-4.02)
  for(const x of [8.14,10.45,13.029]){
    for(const z of [-4.26,-8.67]){
      cyl(set,x,1.232,z,.174,2.477,dark())
      solid(x,z,.35,.35,0,2.58)
    }
  }
  for(let i=0;i<=7;i++)cyl(set,8.1+i*.414,2.963,-4.169,.067,.78,wood())
  for(const y of [2.91,3.27])stick(set,v(7.92,y,-4.169),v(11.04,y,-4.169),.057,wood())
  solid(9.49,-4.169,3.03,.15,2.59,3.46)
  lantern(set,8.1,3.59,-4.169)
  vine(set,8.31,2.68,-3.89,1.98,.49)
}
export function buildings(){
  castle();lodge()
  cottage(-11.56,0,7.74)
  twine(set,v(-15.8,7.87,-1),v(-3.4,6.93,-6.92),1.96,15)
  twine(set,v(-3.4,6.93,-6.92),v(8,7.77,-4.87),2.29,16)
  twine(set,v(8,7.77,-4.87),v(15.7,7.6,1.68),2.33,12)
  twine(set,v(-15.6,6.94,8),v(.7,7.5,12),2.81,23)
  twine(set,v(.7,7.5,12),v(15.7,6.94,8),2.81,23)
}
