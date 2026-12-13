import * as T from 'three'
import {rand,glowMap} from './art.js'

export function lighting(scene,renderer,mobile){
  scene.background=new T.Color(0xfac37e)
  scene.fog=new T.FogExp2(0xc88149,.017)
  const sky=new T.HemisphereLight(0xfff4ee,0xe29b7a,.82)
  scene.add(sky)
  const sun=new T.DirectionalLight(0xffebc3,2.92)
  sun.position.set(-7,13,-8)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-19,right:19,bottom:-17,top:17,near:.5,far:42})
  sun.shadow.mapSize.setScalar(mobile?1024:2048)
  scene.add(sun.target)
  sun.shadow.normalBias=.021
  sun.shadow.bias=-.0002
  scene.add(sun)
  const fill=new T.DirectionalLight(0xfff9ff,.59)
  fill.position.set(-6,5,9);scene.add(fill)
  for(const [x,y,z,p,d] of [[0,2.4,-2.16,9,5.9],[-6.23,4,.5,13,9],[7,4.14,-2.23,22,9],[2.54,2.9,5.51,7,6],[-10,2.1,9,10,7],[0,2,-6.4,4,4]]){
    const l=new T.PointLight(0xffab5d,p,d,1.75)
    l.position.set(x,y,z);scene.add(l)
  }
  const star=new T.PointLight(0xffaf54,4.2,5,1.6)
  star.position.set(10.43,4.08,-7.76);scene.add(star)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
  const dust=new T.BufferGeometry(),pts=[]
  for(let i=0;i<800;i++)pts.push(rand(-16,16),rand(0,8),rand(-11,13))
  dust.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  const motes=new T.Points(dust,new T.PointsMaterial({map:glowMap,color:0xffe6a3,transparent:true,size:.132,depthWrite:false,blending:T.AdditiveBlending}))
  scene.add(motes)
  const lamps=scene.children.filter(m=>m.isPointLight)
  const original=lamps.map(m=>[...m.position,m.intensity,m.distance])
  const garden=[[-11,4,-21.5,23,9],[-6,4,-13,15,8],[6,4,-13,13,9],
    [0,2.1,-13.63,9,7],[-4.7,5,-27,14,9],[10.4,3.8,-19.2,28,10],[11.3,4.7,-26,39,11]]
  const annex=[[-10,5.9,-41,36,11],[-6,4,-47,22,10],[-5,4,-34,18,9],
    [0,3,-46,9,7],[5,4,-34,24,9],[10,4,-41,44,12],[12,4,-47,26,10]]
  let region=0
  const violet=new T.Color(0x919ee7),cream=new T.Color(0xfff4ee)
  const cool=new T.Color(0x9ff4ff),warm=new T.Color(0xffebc3)
  return (p,time)=>{
    const next=p.z<(region===2?-29:-30.9)?2:p.z<(region?-8:-10.12)?1:0
    if(next!==region){
      region=next
      const offset=-20*region
      sun.position.z=-8+offset;sun.target.position.z=offset
      renderer.shadowMap.needsUpdate=true
      lamps.forEach((lamp,i)=>{
        const [x,y,z,power,d]=[original,garden,annex][region][i]
        lamp.position.set(x,y,z);lamp.intensity=power;lamp.distance=d
        lamp.color.setHex(region&&i>=5?(i===5?0xb082ff:0x5fffe9):i===6?0xffaf54:0xffab5d)
      })
    }
    const moon=T.MathUtils.smoothstep(p.x,-2,7)*T.MathUtils.smoothstep(-p.z,10.5,18.3)
    sky.color.copy(cream).lerp(violet,moon)
    sun.color.copy(warm).lerp(cool,moon)
    sun.intensity=2.92-2.22*moon
    scene.fog.color.setHex(0xc88149).lerp(violet,moon)
    motes.position.set(.2*Math.cos(time*.62),.14*Math.sin(time*.71),(-20*region)+.19*Math.sin(time*.59))
  }
}
// Soft contact shadows and a very gentle miniature lens effect.
export function lens(renderer,scene,camera,mobile){
  const half=!mobile&&renderer.extensions.has('EXT_color_buffer_float')
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),type:half?T.HalfFloatType:T.UnsignedByteType})
  const screen=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const pass=new T.ShaderMaterial({
    uniforms:{tex:{value:target.texture},depth:{value:target.depthTexture},aspect:{value:1},focus:{value:4},nearZ:{value:.1}},
    vertexShader:`varying vec2 uv0; void main(){uv0=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
    varying vec2 uv0;
    uniform sampler2D tex,depth;
    uniform float aspect,focus,nearZ;
    float dist(vec2 uv){return nearZ*60./(60.-texture2D(depth,uv).r*(60.-nearZ));}
    void main(){
      vec2 uv=uv0;
      float z=dist(uv);
      vec2 coord=uv-.5;
      float blur=smoothstep(focus+1.,focus+18.,z)*.00265+smoothstep(.15,.55,1.-z/focus)*.0029;
      vec3 rgb=texture2D(tex,uv).rgb;
      vec3 soft=rgb;
      float ao=0.;
      float t=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))*6.28;
      vec2 direction=vec2(cos(t),sin(t));
      for(int i=1;i<=${mobile?6:12};i++){
        direction=mat2(-.7374,.6755,-.6755,-.7374)*direction;
        vec2 stepv=direction*vec2(1./aspect,1.);
        float r=float(i)/${mobile?6:12}.;
        float radius=.39*r*r+.014;
        float delta=z-dist(uv+stepv*radius/z);
        ao+=smoothstep(.007+radius*.17,.026+radius*.55,delta)*(1.-smoothstep(.07+radius, .19+radius*3.,delta));
        soft+=texture2D(tex,uv+stepv*blur*sqrt(r)).rgb;
      }
      rgb=mix(rgb,soft/${mobile?7:13}.,.90);
      rgb*=1.-${mobile?0.188:0.094}*ao;
      rgb*=1.14-1.11*dot(coord,coord);
      rgb=max(rgb-.008,vec3(0));
      rgb=rgb*(1.7*rgb+.33)/(rgb*(1.6*rgb+.92)+.24);
      rgb=mix(vec3(dot(rgb,vec3(.22,.67,.11))),rgb,1.02);
      gl_FragColor=vec4(max(rgb,vec3(0)),1.);
      #include <colorspace_fragment>
    }`
  })
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),pass))
  return (focus)=>{
    target.setSize(renderer.domElement.width,renderer.domElement.height)
    pass.uniforms.aspect.value=camera.aspect
    pass.uniforms.focus.value=focus
    pass.uniforms.nearZ.value=camera.near
    renderer.setRenderTarget(target);renderer.render(scene,camera)
    renderer.setRenderTarget(null);renderer.render(screen,ortho)
  }
}

// A soft overhead occlusion field grounds the bedding and little timber pieces.
// Pip's contact patch follows the floor, including individual wood shavings.
export function contacts(regions,actor,obstacles){
  const size=384,height=816,field=new Uint8Array(size*height)
  for(const o of obstacles){
    if(o.bottom>1||o.moving)continue
    const radius=Math.hypot(o.w,o.d)+(o.r||0)+1.4
    const x0=Math.max(0,Math.floor((o.x-radius+16)*size/32)),x1=Math.min(size,Math.ceil((o.x+radius+16)*size/32))
    const z0=Math.max(0,Math.floor((o.z-radius+52)*size/32)),z1=Math.min(height,Math.ceil((o.z+radius+52)*size/32))
    for(let i=x0;i<x1;i++)for(let j=z0;j<z1;j++){
      const a=i/size*32-16-o.x,b=j/size*32-52-o.z
      const x=Math.max(0,Math.abs(a*o.c-b*o.s)-o.w),z=Math.max(0,Math.abs(a*o.s+b*o.c)-o.d)
      const d=Math.max(0,Math.sqrt(x*x+z*z)-(o.r||0))
      const weight=.69*Math.exp(-d*(o.top>1?1.77:3.15))
      field[j*size+i]=Math.max(field[j*size+i],weight*255)
    }
  }
  const shade=new T.DataTexture(field,size,height,T.RedFormat)
  shade.magFilter=shade.minFilter=T.LinearFilter
  shade.needsUpdate=true
  const facing={value:new T.Vector2()}
  const materials=new Set(regions.flatMap(g=>g.children).filter(m=>m.isMesh&&m.material.isMeshPhongMaterial).map(m=>m.material))
  for(const mat of materials){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.contactField={value:shade}
      shader.uniforms.pip={value:actor.position}
      shader.uniforms.pipDir=facing
      shader.vertexShader='varying vec3 worldP;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        vec4 pWorld=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          pWorld=instanceMatrix*pWorld;
        #endif
        worldP=(modelMatrix*pWorld).xyz;
        #include <project_vertex>`)
      shader.fragmentShader='varying vec3 worldP; uniform vec3 pip; uniform vec2 pipDir; uniform sampler2D contactField;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 d=worldP.xz-pip.xz;
        float len=dot(d,d)-.49*pow(abs(dot(d,pipDir)),2.);
        float ao=texture2D(contactField,(worldP.xz+vec2(16.,52.))/vec2(32.,68.)).r*exp(-1.61*max(worldP.y-.1,0.));
        float patchShade=.9*exp(-len*2.86)*exp(-abs(pip.y-worldP.y)*2.6);
        outgoingLight*=(1.-ao)*(1.-patchShade);
        #include <opaque_fragment>`)
    }
  }
  return ()=>facing.value.set(Math.sin(actor.rotation.y),Math.cos(actor.rotation.y))
}
