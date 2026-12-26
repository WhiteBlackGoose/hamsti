import * as T from 'three'
import {variants} from './variants.js'
import {group,v,pi,tau,sin,cos,rand,material,haloMap} from './art.js'
import {coat,furMaterial,strands} from './coat.js'

const skin=material({color:0xe9a294,specular:0x432518})
const pink=material({color:0xe18580,specular:0x562925,shininess:22})
const black=material({color:0x0d0b10,shininess:105,specular:0x807979})
const dark=material({color:0x3f3338})
const shine=new T.MeshBasicMaterial({color:0xfffdfb})
const glint=new T.MeshBasicMaterial({color:0xabcaec})
const lip=material({color:0x7d423f})
const white=material({color:0xfff6f1})
const down=furMaterial()
const unit=new T.SphereGeometry(1,24,16)
function ellipsoid(g,mat,x,y,z,a,b,c){
  const m=new T.Mesh(unit,mat)
  m.position.set(x,y,z);m.scale.set(a,b,c);g.add(m);m.receiveShadow=true
  return m
}
function arc(parent,points,mat,r){
  const mesh=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),12,r,5),mat)
  parent.add(mesh)
  return mesh
}

// A rolled outer edge, recessed pink inner ear and a soft, silver back.
function pinna(head,side,remote){
  const ear=group(head,side*.29,.889,-.404)
  ear.rotation.order='YXZ'
  ear.rotation.y=-side*.735
  ear.rotation.z=-side*.425
  const p=[],tints=[],index=[],steps=40
  const sections=[
    [0,.064,0x645a59],[.5,.053,0x837879],[.87,.02,0x948783],
    [1,-.015,0xccc1b9],[.955,-.037,0xe5d9d3],[.85,-.04,0xc79991],
    [.72,-.018,0xc79c98],[.46,.008,0xb08282],[0,.027,0x654445]
  ]
  function shape(a,r,z,out){
    const y=cos(a)*r
    return out.set(.128*r*sin(a)*(1+.18*y),.143*y,z+.014*y+.016*sin(a*2)*r)
  }
  const q=v()
  sections.forEach(([r,z,color],i)=>{
    for(let j=0;j<steps;j++){
      const a=j*tau/steps
      p.push(...shape(a,r,z,q))
      tints.push(...new T.Color(color).multiplyScalar(.83+.25*q.y/.143).toArray())
      const A=i*steps+j,B=i*steps+(j+1)%steps
      if(i)index.push(A-steps,A,B,B,B-steps,A-steps)
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  g.setIndex(index);g.computeVertexNormals()
  ear.add(new T.Mesh(g,down))
  strands(ear,down,remote?320:2200,(p,n,d)=>{
    const a=rand(0,tau),r=Math.sqrt(rand())
    shape(a,r,.064-.071*r*r,p)
    n.set(sin(a)*r,cos(a)*r,1-r*r).normalize()
    d.set(rand(-.36,.36)+sin(a)*.47,1,rand(-.31,-.18))
    const color=new T.Color(0x736d70).lerp(new T.Color(0xe4dcd6),r**6).multiplyScalar(rand(.6,1.3))
    return {color,length:rand(.009,.027),width:.0027,lift:.009}
  })
  arc(ear,[v(-side*.076,-.073,-.026),v(0,-.049,-.038),v(side*.036,-.104,-.032)],skin,.013)
  return ear
}

function face(head,asleep,remote){
  const nose=group(head,0,.446,-.877)
  ellipsoid(nose,pink,0,0,0,.047,.032,.026)
  arc(head,[v(0,.43,-.892),v(0,.404,-.884),v(0,.383,-.853)],lip,.003)
  const eyes=[],ears=[],whiskers=[]
  for(const s of [-1,1]){
    ears.push(pinna(head,s,remote))
    ellipsoid(nose,lip,s*.022,-.001,-.022,.009,.005,.004).rotation.z=s*.7
    arc(head,[v(0,.382,-.855),v(s*.021,.375,-.852),v(s*.054,.38,-.846)],lip,.0045)
    const eye=group(head,s*.211,.638,-.672,-s*.68)
    eyes.push(eye)
    if(asleep){
      arc(eye,[v(-.073,.003,-.032),v(0,-.021,-.045),v(.071,.004,-.027)],dark,.009)
    }else{
      ellipsoid(eye,dark,0,0,-.012,.077,.081,.046)
      ellipsoid(eye,black,0,.002,-.018,.069,.074,.061)
      ellipsoid(eye,glint,.009,.036,-.069,.023,.01,.004).rotation.z=-.23
      ellipsoid(eye,shine,.019,.036,-.071,.009,.009,.004)
      ellipsoid(eye,shine,-.024,-.009,-.075,.004,.004,.002)
    }
    const pad=group(head,s*.087,.429,-.841)
    whiskers.push(pad)
    for(let i=0;i<12;i+=remote?3:1){
      const h=i/11,reach=rand(.29,.64)*(1-.32*Math.abs(2*h-1))
      const origin=v(s*rand(0,.049),rand(-.039,.044),rand(-.016,.005))
      const control=v(s*reach*.52,(h-.44)*.17,rand(-.154,-.062))
      const end=v(s*reach,(h-.53)*.539+rand(-.032,.032),rand(-.135,.19))
      const path=new T.QuadraticBezierCurve3(origin,control,end)
      const geo=new T.TubeGeometry(path,12,.0023,3)
      const pos=geo.attributes.position,pt=v()
      for(let j=0;j<pos.count;j++){
        const t=Math.floor(j/4)/12
        pt.fromBufferAttribute(pos,j).lerp(path.getPointAt(t),.86*t)
        pos.setXYZ(j,...pt)
      }
      const color=i%3===0?0x493333:0xfff8ea
      pad.add(new T.Mesh(geo,new T.MeshBasicMaterial({color,transparent:true,opacity:.61})))
      ellipsoid(pad,dark,...origin,.003,.003,.003)
    }
  }
  return {eyes,ears,nose,whiskers}
}

function paws(actor,remote){
  const feet=[]
  for(const side of [-1,1])for(const back of [false,true]){
    const foot=group(actor,side*(back?.312:.232),.114,back?.393:-.429)
    feet.push({foot,side,back})
    const scale=v(.101,.144,.123)
    ellipsoid(foot,white,0,.07,0,...scale)
    strands(foot,down,remote?140:1050,(p,n,d)=>{
      const a=rand(0,tau),h=rand(-1,.37),r=Math.sqrt(1-h*h)
      p.set(sin(a)*r,h,cos(a)*r).multiply(scale)
      n.copy(p).divide(scale).divide(scale).normalize()
      p.y+=.07;d.set(rand(-.2,.2),-1,-.41)
      return {color:new T.Color(0xfffaf7),length:.024,lift:.012,width:.003}
    })
    ellipsoid(foot,skin,0,-.061,-.036,.073,.043,.107)
    if(!remote)for(let j=-1;j<3;j++){
      const x=(j-.5)*.032
      ellipsoid(foot,skin,x,-.071,-.116,.019,.022,.049)
      ellipsoid(foot,white,x,-.071,-.16,.009,.009,.019)
    }
  }
  return feet
}

export function hamster(scene,asleep=false,mobile=false,variant=0,remote=false){
  const actor=group(scene)
  let model=dress(actor,asleep,mobile,variant,remote)
  function changeVariant(next){
    if(variant===next)return
    model.dispose()
    actor.clear()
    variant=next
    model=dress(actor,asleep,mobile,variant,remote)
  }
  return {actor,changeVariant,pose:(...args)=>model.pose(...args),dispose(){
    actor.removeFromParent()
    model.dispose()
  }}
}

// Keep the same transform for movement, camera follow and contact shadows.
function dress(actor,asleep,mobile,variant,remote){
  const torso=group(actor)
  const neck=group(torso,0,.56,-.27),head=group(neck,0,-.56,.27)
  actor.scale.set(...variants[variant].size)
  coat(torso,neck,asleep,mobile,variant,remote)
  const {eyes,ears,nose,whiskers}=face(head,asleep,remote)
  const feet=asleep?[]:paws(actor,remote)
  // Just the tip of a dwarf hamster's tail shows through the haunches.
  ellipsoid(torso,white,0,.248,.72,.045,.042,.053)
  const shadow=new T.Mesh(new T.PlaneGeometry(1.95,2.38),new T.MeshBasicMaterial({map:haloMap,transparent:true,color:0x270f06,opacity:.68,depthWrite:false}))
  actor.add(shadow);shadow.rotation.x=-pi/2;shadow.position.y=.024
  if(asleep){
    neck.rotation.set(-.34,.53,-.13)
    torso.position.y=-.065
    for(const ear of ears)ear.rotation.x=-.69
  }
  const seed=ellipsoid(torso,material({color:0xb97831}),0,.37,-.75,.059,.113,.067)
  seed.visible=false
  let phase=0,bounce=0,touching=false
  function pose(t,speed,dt,slope,snack=0,bump=false){
    if(asleep){
      torso.scale.y=.98+.022*sin(t*2.7)
      nose.position.y=.446+.003*cos(t*12)
      return
    }
    if(bump&&!touching&&bounce<=0)bounce=.39
    touching=bump
    const spring=bounce>0?Math.sin((.39-bounce)*19)*bounce/.39:0
    bounce=Math.max(0,bounce-dt)
    phase+=dt*speed*8.15
    const amount=Math.min(1,speed*.46),sway=sin(phase)*amount
    const breath=sin(t*3.9)*.01
    const sniff=(.5+.5*cos(t*2.7))**4
    actor.rotation.order='YXZ'
    actor.rotation.x+=(slope-actor.rotation.x)*(1-Math.exp(-dt*17))
    torso.position.set(sway*.019,breath-.027+amount*.031*(.5-.5*cos(phase*2)),0)
    torso.rotation.z=sway*.04;torso.rotation.y=-sway*.051
    torso.scale.y=1+breath*1.35+.077*spring
    torso.scale.z=1-.092*spring
    torso.position.y+=.057*Math.max(0,spring)
    neck.rotation.x=.055+sniff*.133*(1-amount)+amount*.038*sin(phase*2)+.018*sin(t*24)*sniff
    neck.rotation.y=(sin(t*1.9)*.13+.22*sin(t*.71))*(1-amount)+.052*sway
    nose.position.y=.446+sin(t*23)*.006
    for(const [i,pad] of whiskers.entries())pad.rotation.y=(i?1:-1)*(.037+sniff*.124)*sin(t*16)
    for(const [i,e] of ears.entries())e.rotation.x=-.16+amount*cos(phase*2)*.072+.3*(.5+.5*sin(t*2.5+i*2))**16*sin(t*29)
    for(const e of eyes)e.scale.y=1-.96*Math.pow(Math.max(0,cos(t*1.68-2)),250)
    const nibble=Math.min(1,snack*4,(1.89-snack)*5)*(1-amount)
    seed.visible=nibble>.08
    seed.position.y=.414+.015*sin(t*24)
    seed.scale.y=.113*nibble
    neck.rotation.x-=nibble*(.096+.049*sin(t*24))
    for(const {foot,side,back} of feet){
      const offset=phase+(side===1?pi:0)+(back?pi+.24:0)
      foot.position.z=(back?.393:-.429)+cos(offset)*amount*.137
      foot.position.y=.114+Math.max(0,sin(offset))*.096*amount
      foot.rotation.x=Math.sin(offset+.53)*amount*.32
      if(!back){
        foot.position.x=side*(.232-.148*nibble)
        foot.position.z-=.237*nibble
        foot.position.y+=.242*nibble
        foot.rotation.x+=.87*nibble
      }
    }
  }
  function dispose(){
    const shared=[skin,pink,black,dark,shine,glint,lip,white,down]
    const owned=new Set()
    actor.traverse(m=>{
      if(!m.isMesh)return
      if(m.geometry!==unit)m.geometry.dispose()
      if(!shared.includes(m.material))owned.add(m.material)
    })
    for(const mat of owned)mat.dispose()
  }
  return {pose,dispose}
}
