import * as T from 'three'
import {roundSolid,walks} from './motion.js'
import {set,group,pi,sin,cos,tau,v,rand,pick,wood,dark,leafGreen,plain,timber,bark,moss,ground,green,cut,shape,box,ball,cyl,stick,line,shadow} from './art.js'

function leafMesh(width,drop){
  const pos=[],tint=[],idx=[]
  for(let i=0;i<9;i++){
    const u=i/8,w=Math.pow(sin(pi*u),.69)*width*(1.16-u*.38)+.001
    for(const j of [-1,0,1]){
      pos.push(j*w,u-drop*u*u,Math.abs(j)*.42*w+u*u*.79)
      const lum=(j===0?1.12:.9)*(.44+.7*u)
      tint.push(lum,lum,lum)
    }
    const a=3*i
    if(i<8)for(const b of [a,a+1])idx.push(b,b+3,b+1,b+3,b+4,b+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  geo.setIndex(idx);geo.computeVertexNormals()
  return geo
}
const leaves=[leafMesh(.21,.17),leafMesh(.137,.56),leafMesh(.32,.54),leafMesh(.046,.18)]
export function plant(p,x,y,z,s,count=14,type=0){
  for(let i=0;i<count;i++){
    const a=i*2.399,l=rand(.54,1.22)*s
    const m=shape(p,leaves[type],x+sin(a)*.12*s,y,z+cos(a)*.12*s,leafGreen(),green,l,l,l)
    m.rotation.order='YXZ'
    m.rotation.set(rand(-.55,.37),a,rand(-.42,.42))
  }
}
export function vine(p,x,y,z,length,scale=.48){
  const n=Math.ceil(length/(scale*.45)),pts=[]
  for(let i=0;i<=n;i++){
    const a=i/n
    const pt=v(x+sin(i*.89)*.13,y-a*length,z+cos(i*.9)*.053)
    pts.push(pt)
    const s=scale*rand(.57,1.16)*(1-a*.47)
    const leaf=shape(p,leaves[2],...pt,leafGreen(),green,s,s,s)
    leaf.rotation.order='ZXY';leaf.rotation.set(.41,rand(-.3,.3),i%2?2.16:-2.16)
  }
  line(p,pts,.019,0x54651a,plain,n*2,4)
}
function daisy(p,x,y,z,s){
  const g=group(p,x,y,z,rand(0,tau))
  stick(g,v(),v(0,s,0),.017,0x7d941f,plain)
  const flower=group(g,0,s,0)
  flower.rotation.x=rand(.36,1.14)
  for(let i=0;i<9;i++){
    const a=tau*i/9
    ball(flower,.138*sin(a)*s,0,.138*cos(a)*s,.065*s,.036*s,.129*s,0xfff8d4,plain,true).rotation.y=a
  }
  ball(flower,0,.023*s,0,.10*s,.065*s,.1*s,0xffb420,plain)
}
export function mound(p,x,z,r,h,flowers=false){
  // Low moss is a soft slope. Leaves and blossoms can brush past the camera.
  p=group(p)
  p.userData.foliage=true
  walks.push({x,z,w:r*1.35,d:r*1.35,y:(X,Z)=>{
    const d=Math.hypot(X-x,Z-z)/r
    return .052+h*.75*Math.max(0,1-(d/1.35)**2)**2
  }})
  shadow(p,x,.056,z,3.8*r,3.46*r)
  for(let i=0;i<16;i++){
    const a=i*2.4,t=Math.sqrt(i/16),s=rand(.3,.54)*r
    const X=x+sin(a)*t*r,Z=z+cos(a)*t*r*.79,Y=h*(1-t*t)
    ball(p,X,Y*.38-.03,Z,s,h*rand(.44,.67),s*.96,pick([0x7b9115,0x637b1a,0x94a428,0x586e0f]),moss)
    plant(p,X,Y*.74,Z,s*rand(1.05,1.76),10,pick([0,1,3]))
    if(flowers&&i%3===0)daisy(p,X,Y*.71,Z,rand(.46,.79))
  }
  plant(p,x,h*.5,z,r*1.04,18,0)
}
export function stump(p,x,z,r,h){
  roundSolid(x,z,r,h)
  cyl(p,x,h*.5,z,r,h,dark(),bark)
  cyl(p,x,h+.005,z,r*.9,.02,wood(),cut)
  shadow(p,x,.052,z,r*3.5,r*3.5)
}
export function forest(mobile){
  const p=set
  box(p,0,-.142,1.5,32,.28,23,0xe9b077,ground)
  // curled, randomly folded flakes, with warmer shadows inside the fold
  const flake=new T.BufferGeometry()
  flake.setAttribute('position',new T.Float32BufferAttribute([
    -.49,.28,-.38, -.43,.41,.38, -.06,.07,-.52, .07,0,.48, .41,.37,-.36, .51,.57,.45
  ],3))
  flake.setIndex([0,1,2,2,1,3,2,3,4,4,3,5])
  flake.setAttribute('color',new T.Float32BufferAttribute([1,1,1,.97,.94,.9,.72,.68,.59,.78,.7,.63,1,1,1,1,1,1],3))
  flake.computeVertexNormals()
  for(let i=0;i<(mobile?22500:43500);i++){
    const x=rand(-16,16),z=rand(-10,13)
    const hill=Math.max(0,.15*(sin(x*1.4)+cos(z*2.7))-.12)
    const h=hill+Math.max(0,Math.abs(x)-14,Math.abs(z-1.5)-10)*.24
    const s=rand(.104,.385)*(mobile?1.26:1)
    const m=shape(p,flake,x,rand(-.032,.04)+h*rand(.2,1),z,
      pick([0xffdb9c,0xf8cca0,0xffe6bc,0xe2a262,0xf8d597,0xffedc5,0xc99052]),green,s,rand(.064,.217),s*rand(.25,.78))
    m.rotation.set(rand(-.46,.46),rand(0,tau),rand(-.49,.49))
  }
  for(const [x,z,r,h,f] of [
    [-3.88,5.51,1.08,.46,true],[-5.46,4,1.32,.68],[-2.85,7.4,.72,.37],
    [3.4,6.6,.96,.53,true],[2.98,3.84,.73,.47],[6.79,4.24,1.36,.74,true],
    [-2.13,.77,.84,.42,true],[-5.55,.25,.71,.38],[-9.21,1.21,.68,.39],
    [2.4,-2.14,.91,.57,true],[6.8,-1.55,1.2,.65],
    [10,4.6,1.4,.72],[-9.4,7.5,1.4,.45,true],[11.46,7,1.05,.49,true],
    [-11,-4,1.74,.65],[9.85,9.71,1,.48],[-4.7,10.66,1.1,.5],[3.3,11.45,1.01,.67,true]
  ])mound(p,x,z,r,h,f)
  for(let i=0;i<70;i++){
    const x=rand(-15.8,15.8)
    plant(p,Math.abs(x)<1.96?x+5:x,0,pick([rand(-10,-8.6),rand(11.9,13)]),rand(.52,1.9),17,pick([0,1,2,3]))
  }
  for(let i=0;i<36;i++)plant(p,pick([-15,15]),0,rand(-10,13),rand(1,2.4),20,pick([0,1,2]))
  for(const [x,z,h] of [[-2.67,5.21,.61],[-2.97,4.76,.81],[-3.29,4.42,.53],[2.55,6.84,.39],[2.85,7.25,.62],[3.25,7.42,.46],[-1.95,-.74,.49],[-2.31,-.5,.71]]){
    stump(p,x,z,rand(.19,.28),h)
    plant(p,x-.14,.03,z+.15,.42,8,3)
  }
  for(let i=0;i<12;i++){
    const z=5.1-i*1.03,x=.55*sin(i*.58)
    const r=rand(.52,.76)
    const g=group(p,x,0,z,rand(-.4,.4));g.scale.x=1.31
    shadow(g,0,.05,0,r*3.3,r*3.3)
    cyl(g,0,.054,0,r,.119,0x975425,bark)
    cyl(g,0,.112,0,r*.92,.029,pick([0xfac281,0xecac66,0xf4c082]),cut)
  }
}
