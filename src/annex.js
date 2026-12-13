import * as T from 'three'
import {set,group,v,tau,pi,sin,cos,rand,pick,wood,dark,box,cyl,stick,ball,ring,shape,shadow,glow,plain,brass,timber,light,ground,bake} from './art.js'
import {solid,roundSolid,walks} from './motion.js'
import {vine,plant} from './nature.js'
import {lantern,twine,windowArch} from './home.js'
import {tunnel} from './furnish.js'

const gold=0xffc763,cream=0xffe6bf,red=0xc83747,teal=0x168185
const sugar=[0xff80a1,0x77ffe4,0xffcf61,0xab9aff,0xfff7df]
function arch(x,z,angle,color){
  const g=group(set,x,0,z,angle)
  for(const s of [-1,1]){
    box(g,s*1.63,1.15,0,.32,2.38,.67,color,timber,true)
    box(g,s*1.63,.18,0,.49,.39,.79,gold,brass)
    for(const f of [-1,1])lantern(g,s*1.69,1.92,f*.49,.88)
  }
  for(let i=0;i<15;i++){
    const a=pi*(i+.5)/15
    box(g,1.63*cos(a),2.27+1.63*sin(a),0,.41,.36,.7,i%2?color:cream,timber,true).rotation.z=a
  }
  box(g,0,6.34,0,3.32,4.52,.38,color)
  for(const s of [-1,1])vine(g,1.92*s,6.16,.52,3,.54)
}

const wallColor=bay=>bay?pick([0x12435e,0x145375,0x103953]):pick([0xb75047,0x9e4644,0xb35c48])
export function gateways(){
  for(const side of [-1,1]){
    const bay=side===1,trim=bay?teal:0x9c3d35
    const paint=()=>wallColor(bay)
    // Open lanes continue straight under the two staircases' landings.
    for(const [a,b] of [[0,2],[5,16]]){
      const x=side*(a+b)/2
      solid(x,-31,b-a,.4)
      for(let i=a;i<b;i++)box(set,side*(i+.5),4.3,-31,.995,8.65,.32,paint())
      for(const y of [.24,4.1,7.88])box(set,x,y,-31,b-a,.3,.49,trim)
    }
    arch(side*3.5,-31,0,trim)
    const sign=group(set,side*3.5,4.98,-30.73)
    cyl(sign,0,0,0,.86,.166,trim,timber,true).rotation.x=pi/2
    ring(sign,0,0,.105,.87,.054,gold,brass)
    if(bay)star(sign,0,0,.14,.53,gold)
    else berry(sign,0,0,.26,.48)
  }
}
function shell(){
  for(const side of [-1,1]){
    const bay=side===1,trim=bay?teal:0x9c3d35
    const paint=()=>wallColor(bay)
    solid(side*16,-40.5,.4,19)
    solid(side*8,-50,16,.4)
    for(const [x,z,turn,n] of [[side*16,-40.5,-side*pi/2,19],[side*8,-50,0,16]]){
      const g=group(set,x,0,z,turn)
      for(let i=0;i<n;i++){
        const X=i+.5-n/2
        box(g,X,4.22,0,.994,8.62,.26,paint())
        box(g,X,1.04,.16,.971,2.1,.14,bay?0x26767b:0xda9163)
        if(i%5===1){
          box(g,X,4.19,.25,.32,8.4,.31,trim)
          lantern(g,X,2.84,.56)
          vine(g,X,7.98,.49,rand(1.7,3.6),.61)
        }
      }
      for(const y of [.25,2.1,7.7])box(g,0,y,.264,n,.21,.23,wood())
      box(g,0,7.45,.24,n,.073,.135,bay?0x8afaff:gold,light)
    }
    box(set,side*8,8.57,-40.5,16,.23,19,bay?0x174165:0x8c4333,timber)
    box(set,side*8,-.138,-40.5,16,.27,19,bay?0x55b3b0:0xc07451,ground)
    for(let i=0;i<10;i++){
      for(let j=0;j<12;j++){
        const x=side*(i+.5)*1.6,z=-31-(j+.5)*19/12
        if(bay){
          for(let k=0;k<8;k++)ball(set,x+rand(-.7,.7),.01,z+rand(-.7,.7),.133,.044,.105,pick([0x90d7cb,0x65bcb7,0xf2daae]),plain,true)
        }else box(set,x,.008,z,1.585,.076,1.568,(i+j)%2?0xf9cca2:0xd9866c,plain)
      }
    }
    for(const z of [-32.2,-37,-43,-48.7]){
      box(set,side*8,8.18,z,16,.39,.34,trim)
      twine(set,v(side*.26,8.12,z),v(side*15.51,8.03,z),1.34,14)
    }
    for(let i=0;i<11;i++){
      const z=-31.55-i*1.034
      cyl(set,side*3.5,.052,z,.62,.107,bay?0xa9dfe0:wood(),timber,true)
    }
    walks.push({x:side*3.5,z:-36.6,w:.64,d:5.72,y:()=>.106})
  }
  // An opening high in the divider admits the tube. A second route is on foot.
  for(const [a,b] of [[31,39.6],[42.4,44.5],[47.5,50]]){
    box(set,0,4.24,-(a+b)/2,.32,8.58,b-a,0x915134)
  }
  box(set,0,1.795,-41,.32,3.59,2.8,0x915134)
  box(set,0,7.32,-41,.32,2.47,2.8,0x915134)
  solid(0,-37.75,.4,13.5,0,3.59)
  solid(0,-48.75,.4,2.5)
  arch(0,-46,pi/2,0xa86442)
  tunnel([v(-6.9,.96,-35.82),v(-6.9,.96,-37.1),v(-6.12,2.11,-39.62),
    v(-3.29,4.39,-41),v(0,4.86,-41),v(3.29,4.39,-41),v(6.12,2.11,-39.62),
    v(6.9,.96,-37.1),v(6.9,.96,-35.82)],.905,['Bubble Bay','Berry Bakery'])
}

function berry(p,x,y,z,r){
  const g=group(p,x,y,z)
  g.scale.setScalar(r)
  ball(g,0,0,0,.78,1,.75,red,plain)
  for(let i=0;i<6;i++){
    const a=tau*i/6
    ball(g,.34*sin(a),.89,.34*cos(a),.164,.106,.54,0x72a939,plain,true).rotation.y=a
  }
  for(let i=0;i<22;i++){
    const a=i*2.4,h=-.82+i*.076,t=Math.sqrt(1-h*h)
    ball(g,.772*t*sin(a),h,.743*t*cos(a),.046,.078,.045,gold,plain,true)
  }
}
function bakery(parent){
  for(const x of [-13,-9,-5]){
    const oven=group(set,x,0,-49.07)
    roundSolid(x,-49.07,1.78,4.35)
    box(oven,0,1.96,0,3.77,3.95,1.82,0x843623,timber,true)
    box(oven,0,3.99,0,3.86,.24,2.04,wood(),timber,true)
    windowArch(oven,0,.66,.943,1.13,1.24)
    for(const s of [-1,1])ball(oven,s*1.44,.27,.917,.123,.123,.13,gold,brass)
    berry(oven,0,4.77,0,.72)
  }
  for(let i=0;i<12;i++){
    const z=-32-i*1.4
    box(set,-14.5,5.63,z,3.04,.28,1.398,i%2?red:cream,timber,true).rotation.z=-.27
    ball(set,-13,5.13,z,.177,.48,.693,i%2?red:cream,plain)
    windowArch(set,-15.58,2.6,z,.43,.84,pi/2)
  }
  for(const z of [-34,-37.5,-41,-44.5]){
    const g=group(set,-14.4,0,z)
    roundSolid(-14.4,z,1.33,2.2)
    cyl(g,0,.66,0,1.28,1.29,wood(),timber,true)
    for(let i=0;i<6;i++){
      const x=.66*sin(i*tau/6),Z=.66*cos(i*tau/6)
      cyl(g,x,1.49,Z,.313,.39,i%2?0xf799a4:0xad4725,timber)
      ball(g,x,1.72,Z,.343,.215,.343,cream,plain)
      ball(g,x,1.944,Z,.095,.123,.095,red,plain)
    }
  }
  const stand=new T.Group()
  roundSolid(-9.96,-42,2.38,4.77)
  shadow(set,-9.96,.066,-42,8,8)
  for(const [y,r,h,c] of [[.18,1.86,.32,0xad5946],[.51,.91,.61,gold],[.862,2.48,.24,teal]]){
    cyl(stand,0,y,0,r,h,c,timber,true)
    ring(stand,0,y+h*.42,0,r,.051,gold,brass).rotation.x=pi/2
  }
  for(let k=0;k<3;k++){
    const r=2.08-.506*k,y=1.44+k
    cyl(stand,0,y,0,r,.98,0xf39898,plain,true)
    cyl(stand,0,y-.12,0,r+.01,.186,red,plain,true)
    cyl(stand,0,y+.397,0,r+.036,.269,cream,plain,true)
    for(let i=0;i<34;i++){
      const a=i*tau/34
      ball(stand,r*sin(a),y+.329,r*cos(a),.204,.226+.12*cos(a*8),.204,cream,plain)
      if(i%2===0)ball(stand,(r-.174)*sin(a),y+.615,(r-.174)*cos(a),.146,.146,.146,i%4?red:0x724058,plain)
    }
  }
  berry(stand,0,4.63,0,.76)
  const cake=group(parent)
  bake(cake,stand)
  cake.position.set(-9.96,0,-42)
  const sprinkles=new T.Group()
  for(let i=0;i<85;i++){
    const a=i*2.4,r=rand(.9,3.36)
    ball(sprinkles,r*sin(a),rand(-1,3.1),r*cos(a),.049,.135,.049,pick(sugar),light,true).rotation.z=a
  }
  const shower=group(parent);bake(shower,sprinkles)
  let spin=0
  return (dt,amount)=>{
    spin+=dt*(.083+amount*3.2)
    cake.rotation.y=spin
    shower.visible=amount>.02
    shower.position.set(-9.96,amount*6.4-1.6,-42)
    shower.rotation.y=-spin
  }
}

function star(g,x,y,z,r,color){
  for(let i=0;i<5;i++){
    const a=tau*i/5
    ball(g,x+sin(a)*r*.45,y+cos(a)*r*.45,z,r*.23,r*.62,r*.16,color,plain).rotation.z=-a
  }
  ball(g,x,y,z+.04,r*.34,r*.34,r*.17,color,plain)
}
function bay(parent){
  for(let i=0;i<6;i++){
    const g=i<3?group(set,3.78+i*4.4,4.63,-49.62):group(set,15.6,4.64,-34.5-(i-3)*5.5,-pi/2)
    cyl(g,0,0,0,1.69,.13,0x146fa1,light,true).rotation.x=pi/2
    ring(g,0,0,.08,1.73,.19,gold,brass)
    for(let j=0;j<10;j++){
      const a=tau*j/10
      ball(g,1.74*sin(a),1.74*cos(a),.259,.063,.063,.051,0x6a4626,brass,true)
    }
    for(const s of [-1,1]){
      const fish=group(g,s*.17,s*.542,.154,s===1?0:pi)
      ball(fish,0,0,0,.728,.386,.088,s===1?gold:0xff9088,light)
      for(const d of [-1,1])ball(fish,-.72,d*.13,0,.31,.158,.073,0xff9666,plain).rotation.z=-d*.56
      ball(fish,.44,.066,.132*s,.079,.079,.057,0x132d4d,plain)
    }
    glow(g,0,0,.19,5.1,0x50caff,.55)
  }
  for(let i=0;i<19;i++){
    const x=i<10?14.76:1.75+(i-10)*1.49,z=i<10?-32.85-i*1.65:-48.76
    plant(set,x,0,z,rand(1.4,2.55),14,1)
    roundSolid(x,z,.63,1.63)
    const c=pick([0xff658c,0x9d7af5,0xff956b])
    for(let j=-1;j<=1;j++){
      const h=rand(.6,2.16)
      stick(set,v(x,0,z),v(x+j*.5,h,z+.19),.117,c,plain)
      ball(set,x+j*.5,h,z+.19,.147,.207,.147,c,plain)
    }
  }
  const g=group(set,10.06,0,-42,-.33)
  roundSolid(10.06,-42,2.55,3.74)
  cyl(g,0,.22,0,2.625,.4,teal,timber,true)
  ring(g,0,.42,0,2.56,.092,gold,brass).rotation.x=pi/2
  for(let i=-6;i<=6;i++){
    const a=i*.198
    for(const lid of [true,false]){
      const part=group(g,0,.59,-1.34)
      part.rotation.x=lid?-1.27:-.052
      part.rotation.order='XYZ';part.rotation.y=a
      ball(part,0,0,1.63,.415,.265,1.998,i%2?0xffafbb:0xffdfcd,plain)
    }
  }
  ball(g,0,1.74,.23,.978,.978,.978,0xfff3eb,brass)
  glow(g,0,2.01,.71,4.1,0xffbace,.81)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    star(g,2.07*sin(a),.541,2.07*cos(a),.327,gold)
  }
  const foam=group(parent)
  foam.position.set(10.06,0,-42)
  const soap=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec3 N,V;void main(){
      vec4 mv=modelViewMatrix*vec4(position,1.);N=normalMatrix*normal;V=-mv.xyz;gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader:`varying vec3 N,V;void main(){
      vec3 n=normalize(N);float fres=pow(1.-abs(dot(n,normalize(V))),1.3);
      vec3 color=.68+.32*cos(n.y*6.+n.x*3.+vec3(.2,2.,4.));
      float glint=smoothstep(.957,.995,dot(n,normalize(vec3(-.44,.54,.67))));
      gl_FragColor=vec4(color+glint,.066+.88*fres+.82*glint);
    }`
  })
  const geometry=new T.SphereGeometry(1,20,14),bubbles=[]
  for(let i=0;i<42;i++){
    const b=new T.Mesh(geometry,soap);foam.add(b);bubbles.push(b)
  }
  return (t,power)=>{
    bubbles.forEach((b,i)=>{
      const h=(t*(.13+.012*(i%6))+i*.618)%1,a=t*.58+i*2.4
      b.visible=i<11||power>.016
      const r=1+h*(1.9+power*4)
      b.position.set(sin(a)*r,.78+h*7.04,cos(a)*r)
      b.scale.setScalar((i<11?1:Math.min(1,power*4))*(.19+.062*(i%6))*sin(h*pi)**.48*(1+power))
    })
  }
}

export function annex(scene){
  shell()
  const moving=group(scene)
  const spin=bakery(moving),foam=bay(moving)
  let cake=0,bubbles=0
  return {
    fire(key){if(key==='cake')cake=1;if(key==='bubbles')bubbles=1},
    step(t,dt,p){
      moving.visible=p.z<-22
      cake=Math.max(0,cake-dt*.24)
      bubbles=Math.max(0,bubbles-dt*.155)
      if(moving.visible){spin(dt,cake);foam(t,bubbles)}
    }
  }
}
