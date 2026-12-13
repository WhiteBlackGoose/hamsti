import * as T from 'three'
import {variants} from './variants.js'
import {v,rand,material,noise,tau,sin,cos} from './art.js'

const {smoothstep:smooth}=T.MathUtils
const palettes=variants.map(v=>({
  sable:new T.Color(v.base),almond:new T.Color(v.highlights),
  charcoal:new T.Color(v.stripe),snow:new T.Color(v.bib)
}))
const silver=new T.Color(0xd3d9e3)
const spot=(x,y)=>Math.exp(-x*x-y*y)
const eye=(x,y,z)=>spot((x-.219)/.103,(y-.651)/.086)*(1-smooth(z,-.69,-.55))

// Cross sections run from the nose to the rump. Each point gives half
// width, height of the back, height of the underside, and longitudinal position.
const profile=[
  [0,.45,.45,-.878],[.084,.51,.365,-.858],[.154,.58,.306,-.816],
  [.226,.678,.27,-.757],[.292,.761,.228,-.692],[.378,.837,.183,-.606],
  [.436,.893,.145,-.518],[.469,.927,.117,-.418],[.474,.941,.103,-.301],
  [.471,.946,.096,-.192],[.481,.97,.087,-.065],[.509,1,.08,.063],
  [.53,1.017,.074,.198],[.533,1.006,.075,.333],[.502,.967,.085,.452],
  [.442,.897,.106,.57],[.357,.801,.146,.659],[.239,.696,.22,.728],
  [.122,.59,.301,.767],[0,.435,.435,.78]
]
function section(t,dim){
  const n=profile.length-1,i=Math.min(n-1,Math.floor(t*n)),f=t*n-i
  const p=profile[Math.max(i-1,0)][dim],a=profile[i][dim]
  const b=profile[i+1][dim],q=profile[Math.min(i+2,n)][dim]
  return a+.5*f*(b-p+f*(2*p-5*a+4*b-q+f*(3*(a-b)+q-p)))
}
function point(t,a,out){
  const z=section(t,3),up=section(t,1),down=section(t,2),c=cos(a)
  const y=down+(up-down)*(.5+.5*c),face=1-smooth(z,-.51,-.14)
  const cheek=spot((z+.593)/.175,(y-.392)/.128)
  let x=section(t,0)*sin(a)*(1-c*(.068+face*.106)+cheek*.118)
  x*=1-.073*eye(Math.abs(x),y,z)
  return out.set(x,y,z)
}
const tangent=v(),other=v(),ref=v()
function surface(t,a,p,n){
  point(t,a,p)
  point(t,a+.002,tangent).sub(point(t,a-.002,ref))
  point(Math.min(1,t+.0005),a,other).sub(point(Math.max(0,t-.0005),a,ref))
  n.crossVectors(other,tangent).normalize()
}
function pigment(p,pearl,{sable,almond,charcoal,snow}){
  const x=Math.abs(p.x),y=p.y,z=p.z
  const grain=noise(x+.41*y,z,64,32)*.017+noise(z,y,16,16)*.017
  const chin=.52+.045*cos(11*z+.3)-.067*smooth(z,.45,.79)
  const border=chin-.072*spot((z+.234)/.094,(y-.53)/.22)
  const bib=1-smooth(y+grain,border-.029,border+.063)
  const band=spot((x+.48*y-.47)/.134,(z+.34)/.188)
  const cheek=spot((x-.398)/.094,(z+.414)/.134)*spot(0,(y-.651)/.09)
  const eyebrow=spot((x-.186)/.104,(y-.765)/.098)*(1-smooth(z,-.61,-.441))
  const blaze=spot(x/.148,(z+.745)/.151)
  const width=.037+.043*smooth(z,-.65,.21)+.012*sin(z*13)
  const stripe=(1-smooth(x+grain*.36,width*.42,width*1.65))*smooth(y,.633,.839)
  const mantle=smooth(y,.56,.99)
  const warm=pearl?.07:.31+.29*band
  const coat=sable.clone().lerp(almond,warm).lerp(charcoal,.32*mantle+.1*sin(z*9+y*6))
  coat.lerp(charcoal,.75*cheek).lerp(snow,eyebrow*.61+blaze*.24)
  coat.lerp(charcoal,.92*stripe)
  coat.lerp(snow,bib*.972)
  if(pearl)coat.lerp(silver,.69-.4*stripe)
  const shadow=1-.81*eye(x,y,z)-.48*spot((x-.294)/.12,(z+.395)/.108)*smooth(y,.71,.9)
  return coat.multiplyScalar(shadow*(.68+.32*smooth(y,.117,.4))*(1+grain*6))
}

export function furMaterial(neck){
  const fur=material({vertexColors:true,side:T.DoubleSide,specular:0x10131a,shininess:16})
  fur.onBeforeCompile=s=>{
    if(neck){
      // The muzzle follows the head joint, easing out into the shoulders.
      s.uniforms.neckPose={value:neck.matrix}
      s.vertexShader='uniform mat4 neckPose;\n'+s.vertexShader
        .replace('#include <beginnormal_vertex>',`
          #include <beginnormal_vertex>
          float influence=1.-smoothstep(-.345,.112,position.z);
          objectNormal=normalize(mix(objectNormal,mat3(neckPose)*objectNormal,influence));`)
        .replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vec3 local=position-vec3(0.,.56,-.27);
          transformed=mix(transformed,(neckPose*vec4(local,1.)).xyz,influence);`)
    }
    s.fragmentShader=s.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if(!gl_FrontFacing)normal=-normal;')
      .replace('#include <opaque_fragment>',`
        float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.5);
        outgoingLight*=vec3(.91,.993,1.19);
        outgoingLight+=vec3(.32,.259,.198)*rim*smoothstep(-.32,.68,normal.y);
        #include <opaque_fragment>`)
  }
  fur.customProgramCacheKey=()=>neck?'body':'down'
  return fur
}

function mesh(parent,mat,positions,normals,colors,index){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3))
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  if(index)geometry.setIndex(index)
  const model=new T.Mesh(geometry,mat)
  model.receiveShadow=true
  parent.add(model)
}

// Use the same tapered strands on the ear rims and paws as on the body.
export function strands(parent,mat,count,generate){
  const pos=new Float32Array(count*9),norms=new Float32Array(count*9),colors=new Float32Array(count*9)
  const p=v(),n=v(),d=v(),cross=v(),tip=v(),curl=v()
  for(let i=0;i<count;i++){
    const {color,length,width,lift}=generate(p,n,d)
    d.addScaledVector(n,-n.dot(d)).normalize()
    cross.crossVectors(d,n).normalize().multiplyScalar(width)
    p.addScaledVector(n,-.002)
    tip.copy(p).addScaledVector(n,lift).addScaledVector(d,length)
    curl.copy(n).addScaledVector(d,rand(-.22,.13)).normalize()
    const j=i*9
    p.sub(cross).toArray(pos,j)
    p.addScaledVector(cross,2).toArray(pos,j+3)
    tip.toArray(pos,j+6)
    for(let k=0;k<3;k++){
      const offset=j+3*k,lum=k===2?1.26:.73
      curl.toArray(norms,offset)
      colors[offset]=color.r*lum
      colors[offset+1]=color.g*lum
      colors[offset+2]=color.b*lum
    }
  }
  mesh(parent,mat,pos,norms,colors)
}

export function coat(parent,neck,pearl,mobile,variant,remote){
  const palette=palettes[variant],{charcoal,snow}=palette
  const mat=furMaterial(neck)
  const rows=remote?44:104,cols=remote?48:108,total=(rows+1)*cols
  const pos=new Float32Array(total*3),norms=new Float32Array(total*3),tints=new Float32Array(total*3)
  const index=[],p=v(),n=v()
  for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
    const a=cols*i+j,b=cols*i+(j+1)%cols
    surface(T.MathUtils.clamp(i/rows,.0001,.9999),tau*j/cols,p,n)
    p.toArray(pos,a*3);n.toArray(norms,a*3)
    pigment(p,pearl,palette).multiplyScalar(.78).toArray(tints,a*3)
    if(i<rows)index.push(a,a+cols,b,b,a+cols,b+cols)
  }
  mesh(parent,mat,pos,norms,tints,index)
  strands(parent,mat,remote?(mobile?5800:14500):pearl?26000:mobile?53500:98500,(p,n,d)=>{
    // Distribute by girth so the small nose and tail don't get oversized tufts.
    const t=.5+Math.asin(rand(-1,1))/Math.PI
    const a=rand(0,tau)
    surface(t,a,p,n)
    const x=Math.abs(p.x),y=p.y,z=p.z
    const aroundEye=eye(x,y,z),short=smooth(z,-.875,-.508)*(1-.78*aroundEye)
    const fluff=spot((z+.45)/.2,(y-.39)/.15)
    const length=(.018+.046*short+.018*fluff)*rand(.68,1.29)
    const lift=length*rand(.27,.53)
    const tuft=noise(y+.47*p.x,z,32,16)
    d.set(p.x*1.19+rand(-.185,.185)+.18*tuft,rand(-.34,-.07)-.47*smooth(z,.05,.69)+tuft*.15,1)
    if(z<-.62)d.y+=.92*(y-.525)
    const color=pigment(p,pearl,palette)
    const fleck=rand()
    if(fleck<.104&&y>.56)color.lerp(charcoal,.67)
    else if(fleck>.928)color.lerp(snow,.128)
    color.multiplyScalar(rand(.62,1.33))
    return {color,length,width:rand(.0021,.0058)*(remote?1.6:1)*(.57+.43*short),lift}
  })
}
