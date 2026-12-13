import * as T from 'three'
import {set,group,pi,sin,cos,tau,v,rand,pick,wood,dark,leafGreen,plain,timber,bark,moss,brass,cut,light,shape,box,ball,cyl,stick,line,ring,shadow,glow} from './art.js'
import {plant,vine} from './nature.js'
import {solid,roundSolid} from './motion.js'
import {wheelAxis,registerTube} from './play.js'
import {lantern} from './home.js'

function wheel(){
  const {x,z,a,r}=wheelAxis
  const stand=group(set,x,r+.076,z,a),p=group(stand)
  shadow(stand,0,-r-.03,0,9.3,4.7)
  solid(x-sin(a),z-cos(a),6.42,.24,0,6.53,a)
  for(const s of [-1,1])solid(x+s*2.35*cos(a),z-s*2.35*sin(a),1.78,2.1,0,6.45,a)
  cyl(p,0,0,-.96,r,.12,0x98502a,cut,true).rotation.x=pi/2
  for(let i=0;i<56;i++){
    const g=group(p)
    g.rotation.z=i*tau/56
    box(g,0,r,0,.344,.128,2,wood(),timber,true)
    box(g,0,r-.023,1.016,.356,.215,.106,wood(),timber,true)
    if(i%2===0)ball(g,0,r-.024,1.08,.031,.031,.018,0x623616,brass,true)
    const wedge=new T.CircleGeometry(r-.044,3,pi/2-.055,.11)
    shape(g,wedge,0,0,-.873,wood(),timber)
  }
  for(const z of [-1,1.051]){
    ring(p,0,0,z,r+.058,.039,0xfac37d)
    ring(p,0,0,z,r-.112,.03,0xbd7539)
  }
  cyl(p,0,0,-.65,.366,.519,wood(),cut,true).rotation.x=pi/2
  cyl(p,0,0,-.328,.134,.18,0x8a4721,brass).rotation.x=pi/2
  for(const s of [-1,1])stick(stand,v(0,0,-1.23),v(s*1.56,-3.3,-1.23),.187,0x794224)
  // Five small inlays make the rotation legible.
  for(let i=0;i<5;i++){
    const a=i*tau/5
    ball(p,2.25*sin(a),2.25*cos(a),-.84,.117,.237,.054,0xf6c978,plain).rotation.z=-a
  }
  return p
}
function hollow(x,z,turn){
  const g=group(set,x,0,z,turn),r=1.27
  for(let i=0;i<25;i++){
    const a=pi*(i-12)/23
    const l=rand(3.21,3.55)
    box(g,sin(a)*r,cos(a)*r+.42,0,.21,rand(.302,.45),l,pick([0x8f4b24,0x77411e,0x67351f,0x99512d]),bark,true).rotation.z=-a
    for(const s of [-1,1]){
      box(g,sin(a)*r,cos(a)*r+.42,s*l*.5,.187,.308,.027,wood(),cut).rotation.z=-a
    }
  }
  for(const s of [-1,1]){
    box(g,s*r,.184,0,.39,.47,3.33,0x67331b,bark)
    solid(x+s*r*cos(turn),z-s*r*sin(turn),.39,3.46,0,1.43,turn)
    shadow(g,s*r,.045,0,1.82,5.64)
  }
  for(let i=0;i<90;i++){
    const a=rand(-1.36,1.36),Z=rand(-1.61,1.55)
    const X=sin(a)*1.458,Y=.409+cos(a)*1.46
    ball(g,X,Y,Z,rand(.226,.436),rand(.12,.28),rand(.186,.411),leafGreen(),moss).rotation.z=-a
    if(i%3===0)plant(g,X,Y+.07,Z,rand(.17,.5),7,pick([0,1,3]))
  }
  vine(g,.874,1.68,1.8,.765,.233)
  lantern(g,-.017,2.369,.607,.93)
}
export function tunnel(points,r=.905,destinations){
  const tube=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:`varying vec3 N,V;void main(){
      vec4 mv=modelViewMatrix*vec4(position,1.);N=normalMatrix*normal; V=-mv.xyz;gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader:`varying vec3 N,V;void main(){
      vec3 n=normalize(N),d=normalize(V);vec3 h=reflect(-d,n);
      float rim=pow(1.-abs(dot(n,d)),2.8);
      float bars=pow(abs(sin(h.y*6.)),80.)*.26+pow(abs(sin(h.x*3.+h.y*4.)),140.)*.23;
      gl_FragColor=vec4(mix(vec3(.69,.86,1.),vec3(1.,.85,.61),step(.0,h.y)),.068+.48*rim+bars);
    }`
  })
  const curve=line(set,points,r,0xffffff,tube,96,28)
  registerTube(curve,r,destinations)
  const n=Math.floor(curve.getLength()/2.57)
  for(let i=0;i<=n;i++){
    const p=curve.getPointAt(i/n),d=curve.getTangentAt(i/n)
    const g=group(set,...p)
    g.quaternion.setFromUnitVectors(v(0,0,1),d)
    for(const z of [-.135,.135])ring(g,0,0,z,r+.028,.035,0xf3cb90,brass)
    const rim=shape(g,new T.CylinderGeometry(r+.04,r+.04,.185,36,1,true),0,0,0,0xc28347,timber)
    rim.rotation.x=pi/2
    rim.userData.open=true
    for(let k=0;k<8;k++)ball(g,sin(k*pi/4)*(r+.04),cos(k*pi/4)*(r+.04),0,.046,.046,.046,0x623a1e,brass,true)
  }
}
function frame(){
  for(const [x,z,a,w] of [[0,-10.12,0,32],[-16.12,1.5,pi/2,23],[16.12,1.5,-pi/2,23],[0,13.12,pi,32]]){
    const g=group(set,x,0,z,a)
    const n=Math.round(w/.912)
    for(let i=0;i<n;i++){
      const X=(i+.5)*w/n-w/2
      const gap=z<0&&Math.abs(X)<1.36
      box(g,X,gap?5.55:4,0,w/n-.012,gap?5.6:8.7,.169,pick([0x814722,0x71391e,0x97522d,0x9b582d,0x8a4724]))
      if(i%2===0&&!gap){
        vine(g,X,7.99,.524,rand(1.93,6.9),rand(.46,.93))
        plant(g,X,6.99,.5,rand(1.18,2.54)*(z<0||x>0?.39:1),17,pick([0,2]))
      }
    }
    for(const y of [.249,7.59]){
      if(z<0&&y<1){
        for(const side of [-1,1])box(g,side*8.69,y,.251,14.62,.48,.393,wood())
      }else box(g,0,y,.251,w,.48,.393,wood())
    }
    box(g,0,7.29,.3,w,.097,.119,0xffd589,light)
    for(let i=0;i<5;i++){
      const X=(i-2)*(w-.4)/4
      box(g,X,z<0&&i===2?5.58:3.94,.229,.392,z<0&&i===2?5.06:8,.405,wood())
      lantern(g,X,3.98,.61,1.38)
    }
  }
  const ceiling=new T.MeshBasicMaterial({color:0x864423})
  box(set,0,8.48,1.5,32,.18,23,0xffffff,ceiling)
  for(let i=0;i<16;i++)box(set,i*2-15,8.26,1.5,.27,.25,23,0x883814)
}
function feeder(x,z){
  const g=group(set,x,0,z)
  const clay=new T.MeshPhongMaterial({shininess:54,specular:0x99765c})
  shadow(g,0,.044,0,4.8,4.8)
  const bowl=new T.LatheGeometry([[.001,0],[.9,0],[1,.07],[1.159,.544],[1.14,.616],[1.053,.616],[.94,.29],[.001,.29]].map(p=>new T.Vector2(...p)),56)
  shape(g,bowl,0,0,0,0xecc991,clay)
  ring(g,0,.596,0,1.106,.052,0xffe6bc,clay).rotation.x=pi/2
  ring(g,0,.453,0,1.123,.029,0x53817e,clay).rotation.x=pi/2
  for(let i=0;i<390;i++){
    const r=rand(0,.964),a=rand(0,tau)
    ball(g,r*sin(a),.774-.313*r*r+rand(-.134,.052),r*cos(a),.068,.046,.13,pick([0xffc127,0x884022,0x352620,0xf9cb81,0xd66d2e,0x948942]),plain,true).rotation.set(rand(-.9,.9),rand(0,tau),rand(0,1))
  }
  roundSolid(x,z,1.13,.64)
}
function pool(){
  const g=group(set,6.88,0,9.67)
  const water=new T.MeshPhongMaterial({specular:0xd9fcff,shininess:88})
  cyl(g,0,.111,0,2.26,.19,0x379f9c,water,true).scale.z*=.732
  for(let i=0;i<38;i++){
    const a=tau*i/38
    ball(g,2.26*sin(a),.239,1.631*cos(a),.344,rand(.23,.474),.355,pick([0x605147,0x837363,0xb29975,0x685748]),bark)
    if(i%4===0)plant(g,2.531*sin(a),.229,1.89*cos(a),.546,8,1)
  }
  for(let i=0;i<6;i++)ring(g,rand(-1,1),.213,rand(-.82,.82),rand(.15,.472),.009,0x83c8ba,water).rotation.x=pi/2
  for(const dx of [-.68,0,.68])roundSolid(6.88+dx,9.67,1.86,.52)
}
export function furnishings(){
  solid(-15.9,1.5,.57,24);solid(15.9,1.5,.57,24)
  for(const s of [-1,1])solid(s*8.65,-9.91,14.7,.57)
  solid(0,12.91,32,.57)
  const rotor=wheel()
  frame();hollow(5.42,2.237,-.48);hollow(-10.51,.97,.52)
  tunnel([v(-13.23,.96,1.26),v(-13.23,.96,-.3),v(-13.23,1.41,-2.16),
    v(-13.17,4.83,-5.1),v(-11.63,6.58,-6.73),v(-8.71,6.54,-6.91),
    v(-7.74,5.08,-7.95),v(-7.4,2.52,-8.44),v(-6.19,1.03,-8.49),v(-4.42,.96,-8.49)])
  tunnel([v(14.03,.96,7.54),v(14.03,.96,5.97),v(14.38,1.64,4.72),
    v(14.51,3.8,2.13),v(14.53,4.23,-4.18),v(14.01,6.31,-6.51),
    v(12.63,7.035,-7.38),v(10.55,7.24,-7.44),v(7.46,6.64,-7.67),v(5.58,4.82,-8.16),
    v(4.71,2.145,-8.14),v(4.45,.969,-6.44),v(4.45,.96,-3.69)])
  feeder(-6.19,7.41);feeder(9.56,.36);pool()
  bottle(-14.97,3.61,pi/2);bottle(11.62,12.027,pi)
  willow(-7.22,8.286);willow(5.41,-1.47)
  return rotor
}

function bottle(x,z,turn){
  const g=group(set,x,0,z,turn)
  const glass=new T.MeshPhongMaterial({transparent:true,opacity:.32,shininess:85,specular:0xffffff,depthWrite:false})
  const chrome=new T.MeshPhongMaterial({specular:0xffffff,shininess:38})
  cyl(g,0,3.01,0,.672,2.91,0xceeaf7,glass,true)
  cyl(g,0,2.79,0,.623,2.36,0x89c7d7,glass,true)
  for(const y of [1.579,2.12,3.967,4.466]){
    cyl(g,0,y,0,.689,.084,0xd4c9b8,chrome,true)
    ring(g,0,y+.045,0,.662,.024,0xfcf1db,chrome).rotation.x=pi/2
  }
  cyl(g,0,1.437,0,.44,.27,0xa7a6a4,chrome,true)
  cyl(g,0,4.564,0,.573,.147,0xd4c9b8,chrome,true)
  const tip=v(0,.616,.894)
  line(g,[v(0,1.446,0),v(0,1.148,0),v(0,.94,.363),tip],.094,0xd4c9b8,chrome)
  ball(g,...tip,.097,.097,.097,0xaab7c4,chrome)
  solid(x+.436*sin(turn),z+.436*cos(turn),.284,1.089,0,1.53,turn)
}
function willow(x,z){
  const g=group(set,x,4.79,z)
  line(g,[v(.02,3.562,0),v(-.026,2.347,0),v(0,.958,0)],.046,0xc99a69,timber)
  for(let i=0;i<36;i++){
    const r=ring(g,0,0,0,rand(.906,1.07),.033,pick([0x8e4a22,0xe89b56,0xc68748]),timber)
    r.rotation.set(rand(0,tau),rand(0,tau),rand(0,tau))
  }
}
