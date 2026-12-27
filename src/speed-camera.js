import * as T from 'three'

// One fixed station at a time. Bake the post and the optics into two
// indexed meshes; leave only the little pool of light as a separate draw.
function batch(){
  const position=[],normal=[],color=[],index=[]
  const tint=new T.Color()
  function add(shape,hex){
    const first=position.length/3
    tint.setHex(hex)
    position.push(...shape.attributes.position.array)
    normal.push(...shape.attributes.normal.array)
    for(let i=0;i<shape.attributes.position.count;i++)color.push(tint.r,tint.g,tint.b)
    for(const i of shape.index.array)index.push(first+i)
  }
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setIndex(index)
    geo.setAttribute('position',new T.Float32BufferAttribute(position,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
    return geo
  }
  return {add,finish}
}

export function createSpeedCamera(scene){
  const post=new T.Group()
  post.name='Blitzersäule'
  post.visible=false
  scene.add(post)
  const metal=batch(),glass=batch()
  const shell=0x42494e,black=0x080c10,edge=0x879095
  const band=(target,base,top,r,color,cap=false,rTop=r)=>{
    const g=new T.CylinderGeometry(rTop,r,top-base,24,1,!cap)
    target.add(g.translate(0,(base+top)*.5,0),color)
  }
  // Concrete plinth, anchoring flange and a sealed service compartment.
  metal.add(new T.BoxGeometry(.74,.31,.8).translate(0,.155,0),0x8e8d88)
  band(metal,.31,.385,.353,black,true)
  band(metal,.385,.445,.34,edge,true,.312)
  band(metal,.445,1.278,.311,shell)
  band(metal,1.17,1.194,.313,0xaab0ad)
  for(const x of [-.25,.25])for(const z of [-.27,.27]){
    metal.add(new T.CylinderGeometry(.026,.026,.043,6).translate(x,.33,z),edge)
  }
  for(const bottom of [1.278,1.938,2.598]){
    band(metal,bottom,bottom+.032,.318,edge,true,.307)
    band(glass,bottom+.032,bottom+.404,.305,0x0b121a)
    band(metal,bottom+.404,bottom+.432,.318,edge,true)
    band(metal,bottom+.432,bottom+.66,.316,shell)
    band(metal,bottom+.614,bottom+.629,.317,black)
  }
  band(metal,3.258,3.286,.327,black,true)
  band(metal,3.286,3.352,.328,0x545e64,true,.275)
  // Recessed lenses under glazed rings. The central ring carries the flash.
  function lens(y,red){
    const ring=(target,z,r,inner,c)=>target.add(
      new T.RingGeometry(inner,r,20).translate(0,y,z),c)
    ring(metal,.308,.148,0,black)
    ring(metal,.31,.133,.119,0x6a7074)
    ring(glass,.312,.115,0,red?0xba0d13:0x142232)
    ring(glass,.314,.087,.07,red?0xf62314:0x385372)
    ring(glass,.316,.065,0,red?0x9a0710:0x05080d)
    glass.add(new T.CircleGeometry(.019,8).translate(-.037,y+.043,.319),0xe0f3ff)
  }
  lens(1.496,false)
  lens(2.156,true)
  lens(2.816,false)
  const casing=new T.MeshStandardMaterial({vertexColors:true,metalness:.37,roughness:.48})
  const glazing=new T.MeshStandardMaterial({vertexColors:true,metalness:.44,roughness:.19,envMapIntensity:.55})
  post.add(new T.Mesh(metal.finish(),casing),new T.Mesh(glass.finish(),glazing))

  // A soft spill above the median. Geometry in front still occludes the
  // lamp, and the centre remains a visible red lens between exposures.
  const strength={value:0}
  const glow=new T.Mesh(new T.PlaneGeometry(3.2,1.65),new T.ShaderMaterial({
    uniforms:{strength},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 offset;
      void main(){
        offset=position.xy;
        vec4 centre=modelViewMatrix*vec4(0.,0.,0.,1.);
        gl_Position=projectionMatrix*(centre+vec4(position.xy,0.,0.));
      }
    `,
    fragmentShader:`
      varying vec2 offset;
      uniform float strength;
      void main(){
        float d=length(offset);
        float iris=1.-smoothstep(.097,.119,d);
        float halo=exp(-6.2*d)*(1.-smoothstep(.49,.81,d));
        float ray=exp(-26.*abs(offset.y)-2.9*abs(offset.x))*(1.-smoothstep(1.,1.58,abs(offset.x)));
        vec3 light=vec3(.39,.009,.002)*iris+vec3(.048,.001,0.)*halo;
        light+=strength*(vec3(2.,.73,.46)*iris+vec3(1.,.046,.01)*(1.52*halo+.43*ray));
        gl_FragColor=vec4(light,1.);
      }
    `,
  }))
  glow.position.set(0,2.156,.335)
  glow.renderOrder=5
  post.add(glow)

  return function place(frame,z,flash=0){
    post.visible=z>=-14&&z<310
    if(!post.visible)return
    post.position.set(frame.x(z)-3.25,frame.y(z),-z)
    post.rotation.set((frame.y(z+1)-frame.y(z-1))*.5,.205-frame.yaw(z),0)
    const power=T.MathUtils.clamp(flash,0,1)
    strength.value=power*power*(3-2*power)
    glow.visible=z<94
    return power>0 ? glow : null
  }
}
