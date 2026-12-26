// WebGL 2 exterior. Upload the same prelit face textures as the software
// renderer. All targets stay on the GPU, including the pool reflection.
function createIslandGPU(opaque,doors,water,frames){
 const surface=document.createElement('canvas')
 const gl=surface.getContext('webgl2',{
  alpha:true,antialias:false,depth:false,failIfMajorPerformanceCaveat:true,
  desynchronized:true,powerPreference:'high-performance'
 })
 if(!gl)return null
 const header=`#version 300 es
 precision highp float;
 precision highp int;
 `
 function program(vertex,fragment){
  const p=gl.createProgram()
  for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const s=gl.createShader(kind)
   gl.shaderSource(s,header+src)
   gl.compileShader(s)
   gl.attachShader(p,s)
   gl.deleteShader(s)
  }
  gl.linkProgram(p)
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
   throw Error(gl.getProgramInfoLog(p)+gl.getAttachedShaders(p).map(s=>gl.getShaderInfoLog(s)).join(' '))
  }
  const locations={}
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
   const name=gl.getActiveUniform(p,i).name
   locations[name]=gl.getUniformLocation(p,name)
  }
  return {p,...locations}
 }
 const projection=`
 uniform mat3 basis;
 uniform vec2 size;
 uniform vec2 origin;
 vec4 project(vec3 point){
  vec3 v=basis*point;
  return vec4((v.xy-origin)*vec2(2.,-2.)/size,-v.z/24.,1.);
 }
 `
 const blocks=program(projection+`
 layout(location=0) in vec3 base;
 layout(location=1) in vec3 a;
 layout(location=2) in vec3 b;
 layout(location=3) in vec3 normal;
 layout(location=4) in vec4 tile;
 uniform bool mirror;
 out vec2 uv;
 flat out ivec4 info;
 void main(){
  uv=vec2(gl_VertexID&1,gl_VertexID>>1);
  info=ivec4(tile);
  bool hide=(basis*normal).z<.001 && dot(normal,normal)>.01;
  hide=hide||(mirror&&(base.y+b.y<-.111||info.w==1));
  gl_Position=hide?vec4(2.,2.,2.,1.):project(base+a*uv.x+b*uv.y);
 }`,`
 uniform sampler2D atlas;
 uniform float clouds;
 uniform bool snow,night;
 in vec2 uv;
 flat in ivec4 info;
 out vec4 result;
 void main(){
  ivec2 xy=clamp(ivec2(uv*vec2(info.xy)),ivec2(0),info.xy-1);
  int id=info.z+xy.x+xy.y*info.x;
  vec4 col=texelFetch(atlas,ivec2(id&1023,id>>10),0);
  if(col.a<.5)discard;
  // The alpha channel also identifies the lit workshop and moving foliage.
  bool foliage=(info.w&2)!=0;
  if(info.w!=1&&clouds>0.){
   vec3 tint=night?vec3(.78,.88,1.04):vec3(.6,.76,.98);
   col.rgb=mix(col.rgb,col.rgb*tint+vec3(.009,.021,.05),clouds);
   if(snow&&(info.w&4)!=0){
    float value=dot(col.rgb,vec3(.28,.58,.14));
    vec3 ice=night?vec3(.46,.62,.84):vec3(.85,.93,1.);
    col.rgb=mix(col.rgb,ice*(.75+value*.36),.88);
   }
  }
  result=vec4(col.rgb,info.w==1?.5:foliage?.75:1.);
 }`)
 const liquid=program(projection+`
 layout(location=0) in vec3 pt;
 layout(location=1) in vec2 tex;
 layout(location=2) in vec3 normal;
 layout(location=3) in float kind;
 out vec2 uv,surfaceXZ;
 flat out int mode;
 void main(){
  mode=int(kind);
  surfaceXZ=pt.xz;
  uv=tex;
  gl_Position=(basis*normal).z<.0001?vec4(2.,2.,2.,1.):project(pt);
 }`,`
 uniform sampler2D scene,mirror,flow;
 uniform vec2 pool;
 uniform float spread,ratio,clock,fresnel,shine;
 uniform bool night;
 uniform float rain,clouds;
 in vec2 uv,surfaceXZ;
 flat in int mode;
 out vec4 result;
 void main(){
  ivec2 xy=ivec2(floor(uv*16.))&15;
  int anim=int(clock*(mode==0?10.:20.))%32;
  vec3 src=texelFetch(flow,ivec2(xy.x,xy.y+16*anim+(mode==0?0:512)),0).rgb;
  vec4 dst=texelFetch(scene,ivec2(gl_FragCoord.xy),0);
  float opacity=mode<2?1.:1.-smoothstep(4.65,7.,uv.y);
  float f=dst.a>0.?opacity*.706:1.;
  vec3 col=mix(dst.rgb*(vec3(1.)-vec3(.58,.33,0.)*opacity),src*(mode==3?.73:mode==2?.88:1.),f);
  if(mode<2){
   vec2 pos=(gl_FragCoord.xy-pool)*vec2(ratio,-ratio);
   float wave=sin(.51*pos.y+.11*pos.x+clock*1.8)+.6*sin(.29*pos.y-.18*pos.x-clock*1.4);
   // A ripple expands from one random point per world-space cell. Keep
   // each ring within its cell so reflections stay continuous across tiles.
   float ring=0.;
   if(rain>0.){
    vec2 p=surfaceXZ*1.32;
    float seed=fract(sin(dot(floor(p),vec2(17.31,43.19)))*1468.23);
    float t=fract(clock*(1.2+seed*.8)+seed*9.);
    vec2 center=.35+.3*fract(vec2(19.51,8.17)*seed);
    float r=length(fract(p)-center)-t*.35;
    ring=rain*(1.-t)*(1.-smoothstep(.006,.048,abs(r)));
    wave+=sign(r)*ring*1.8;
   }
   vec2 delta=vec2(.035*wave,.064*wave+.17*(src.b-.8));
   vec4 env=texture(mirror,.5+(pos+spread*delta)*vec2(1.,-1.)/256.);
   vec3 sky=night?vec3(82.,140.,205.):vec3(237.,214.,185.);
   sky=mix(sky,night?vec3(72.,101.,161.):vec3(155.,186.,215.),clouds);
   float glint=max(0.,(wave-1.21)*1.4+(src.b-.8)*1.6)*shine;
   vec3 bed=(col*vec3(.45,.94,.76)+vec3(6.,27.,21.)/255.)*(night?.52:1.);
   col=mix(bed,env.a>0.?env.rgb:sky/255.,min(.91,fresnel+.06*wave));
   col+=ring*vec3(.38,.51,.56)+glint*(night?vec3(96.,139.,198.):vec3(215.,187.,139.))/255.;
   result=vec4(col,1.);
  }else{
   float streak=max(0.,src.b-.74)*2.3+max(0.,.085*sin(1.7*float(xy.x)));
   col=col*vec3(.38,1.04,.88)+(streak*vec3(109.,118.,98.)+vec3(8.,12.,18.))/255.;
   col*=(mode==3?.68:1.)*(night?vec3(.59,.59,.79):vec3(1.));
   result=vec4(col,dst.a>0.?1.:.757*opacity);
  }
 }`)
 const quad=`
 out vec2 uv;
 void main(){
  uv=vec2(gl_VertexID&1,gl_VertexID>>1);
  gl_Position=vec4(uv*2.-1.,0.,1.);
 }`
 const glow=program(quad,`
 uniform sampler2D scene;
 uniform vec2 sun;
 uniform bool night;
 uniform float radius;
 in vec2 uv;
 out vec4 result;
 void main(){
  vec2 stepUV=2.5/vec2(textureSize(scene,0));
  vec3 bounce=vec3(0.);
  float cover=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec4 s=texture(scene,uv+vec2(i,j)*stepUV);
   if(s.a==0.)continue;
   cover+=1./9.;
   float power=max(dot(s.rg,vec2(.64,.36)),dot(s.rg,vec2(.28,.72)));
   bounce+=s.rgb*max(0.,power-.616);
  }
  vec3 rgb=bounce*vec3(.13,.12,.1);
  if(!night){
   float visible=0.;
   for(int j=1;j<=16;j++){
    vec2 p=mix(uv,sun,float(j)*.0525);
    if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.)))||texture(scene,p).a==0.)visible+=.0625;
   }
   vec2 d=(sun-uv)*vec2(textureSize(scene,0));
   float span=float(max(textureSize(scene,0).x,textureSize(scene,0).y));
   vec2 edge=min(uv,1.-uv)*vec2(textureSize(scene,0));
   float beam=min(1.,min(edge.x,edge.y)/(.06*span))*visible*visible*visible*(.21+.65*cover)*.345/(1.+10.*dot(d,d)/(span*span));
   rgb+=beam*vec3(1.,.67,.26);
  }
  // Only visible indoor fragments can emit light. Occluded windows
  // and doorways therefore contribute no glow behind the cabin.
  float warmth=0.;
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
   vec2 delta=vec2(i,j);
   float a=texture(scene,uv+stepUV*delta*radius).a;
   if(a>.4&&a<.6)warmth+=max(0.,1.-dot(delta,delta)/7.);
  }
  rgb+=warmth*vec3(1.,.48,.08)*(night?.044:.014);
  result=vec4(rgb,max(max(rgb.r,rgb.g),rgb.b));
 }`)
 // Bake the soft halo when the camera changes. The animated composite
 // now needs only one filtered lookup instead of four per output pixel.
 const soften=program(quad,`
 uniform sampler2D light;
 in vec2 uv;
 out vec4 result;
 void main(){
  vec2 d=.8/vec2(textureSize(light,0));
  result=.25*(texture(light,uv+d)+texture(light,uv-d)+texture(light,uv+vec2(d.x,-d.y))+texture(light,uv+vec2(-d.x,d.y)));
 }`)
 const composite=program(quad,`
 uniform sampler2D scene,water,aura;
 uniform float fire,wind,phase;
 uniform vec4 wetBox;
 uniform bool night;
 in vec2 uv;
 out vec4 result;
 void main(){
  vec4 c=texture(scene,uv);
  if(c.a>.68&&c.a<.82&&wind>0.){
   float gust=sin(phase+uv.y*15.)+.43*sin(phase*2.6+uv.x*23.+uv.y*21.);
   vec4 leaf=texture(scene,uv+vec2(wind*gust,.25*wind*gust)/vec2(textureSize(scene,0)));
   if(leaf.a>.68&&leaf.a<.82)c=leaf;
  }
  if(c.a>.4&&c.a<.6)c.rgb+=vec3(.28,.145,.025)*(night?1.:.62)*fire;
  if(c.a>0.)c.a=1.;
  if(all(greaterThanEqual(gl_FragCoord.xy,wetBox.xy))&&all(lessThanEqual(gl_FragCoord.xy,wetBox.zw))){
   vec4 w=texelFetch(water,ivec2(gl_FragCoord.xy),0);
   if(w.a>0.)c=w;
  }
  vec4 h=texture(aura,uv);
  if(h.r>h.g*1.5)h*=fire;
  result=vec4(c.rgb*c.a,c.a)*(1.-h.a*.62)+h;
 }`)
 function geometry(data,widths,instanced){
  const vao=gl.createVertexArray(),buffer=gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,data,instanced?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)
  const stride=widths.reduce((sum,n)=>sum+n,0)*4
  let offset=0
  widths.forEach((n,i)=>{
   gl.enableVertexAttribArray(i)
   gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride,offset)
   gl.vertexAttribDivisor(i,instanced?1:0)
   offset+=n*4
  })
  return {vao,buffer}
 }
 const list=[...opaque,...doors]
 const attrs=new Float32Array(list.length*16)
 function pose(i){
  const f=list[i],at=i*16
  attrs.set(f.base,at);attrs.set(f.a,at+3);attrs.set(f.b,at+6)
  if(!f.twoSided)attrs.set(f.normal,at+9)
 }
 let count=0
 list.forEach((f,i)=>{
  pose(i)
  const foliage=f.mat==='leaf'||f.mat==='lime'
  const flags=f.indoor?1:(foliage?2:0)|(f.exposed?4:0)
  attrs.set([f.W,f.H,count,flags],i*16+12)
  count+=f.W*f.H
 })
 const mesh=geometry(attrs,[3,3,3,3,4],true)
 const stream=geometry(new Float32Array(water.flatMap(f=>{
  const mode=f.kind==='pool'?0:f.kind==='run'?1:f.normal[0]?3:2
  return f.vertices.flatMap(v=>[...v,...f.normal,mode])
 })),[3,2,3,1],false)
 function texture(width,height,data=null,smooth=false){
  const t=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,t)
  for(const k of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,smooth?gl.LINEAR:gl.NEAREST)
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
  return t
 }
 const materials=[]
 function atlas(night){
  const index=night?1:0
  if(!materials[index]){
   const rows=Math.ceil(count/1024),pixels=new Uint32Array(rows*1024)
   for(const [i,f] of list.entries())pixels.set((night?f.moonlit:f.sunlit)||f.pixels,attrs[i*16+14])
   materials[index]=texture(1024,rows,new Uint8Array(pixels.buffer))
  }
  return materials[index]
 }
 const flow=texture(16,1024,new Uint8Array(frames.buffer,frames.byteOffset,65536))
 function target(w,h,depth,smooth=false){
  const fb=gl.createFramebuffer(),tex=texture(w,h,null,smooth)
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
  if(depth===true){
   depth=gl.createRenderbuffer()
   gl.bindRenderbuffer(gl.RENDERBUFFER,depth)
   gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h)
  }
  if(depth)gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete island framebuffer')
  return {fb,tex,depth,w,h}
 }
 const mirror=target(256,256,true)
 let scene,wet,halo,softHalo
 // Resize storage in place on layout/quality changes. The attachment
 // graph and formats stay fixed, so validate them only at creation.
 function resizeTarget(dest,w,h){
  dest.w=w;dest.h=h
  gl.bindTexture(gl.TEXTURE_2D,dest.tex)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
 }
 function resize(w,h){
  if(scene&&w===scene.w&&h===scene.h)return
  if(surface.width!==w)surface.width=w
  if(surface.height!==h)surface.height=h
  const sw=Math.ceil(w/8),sh=Math.ceil(h/8)
  if(!scene){
   scene=target(w,h,true)
   wet=target(w,h,scene.depth)
   halo=target(sw,sh,null,true)
   softHalo=target(sw,sh,null,true)
   return
  }
  gl.bindRenderbuffer(gl.RENDERBUFFER,scene.depth)
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h)
  resizeTarget(scene,w,h)
  resizeTarget(wet,w,h)
  resizeTarget(halo,sw,sh)
  resizeTarget(softHalo,sw,sh)
 }
 function begin(shader,dest,geometry,clearDepth){
  gl.useProgram(shader.p)
  gl.bindFramebuffer(gl.FRAMEBUFFER,dest?.fb||null)
  gl.bindVertexArray(geometry?.vao||null)
  gl.viewport(0,0,dest?.w||scene.w,dest?.h||scene.h)
  if(geometry)gl.enable(gl.DEPTH_TEST)
  else gl.disable(gl.DEPTH_TEST)
  // Screen quads cover the whole target. Animated water overwrites
  // the same fragments until a new camera or door pose is prepared.
  if(clearDepth)gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 }
 function bind(slot,tex,unit){
  gl.activeTexture(gl.TEXTURE0+unit)
  gl.bindTexture(gl.TEXTURE_2D,tex)
  gl.uniform1i(slot,unit)
 }
 gl.depthFunc(gl.LEQUAL)
 const drawQuad=()=>gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
 // Derive a conservative projected water rectangle from the mesh.
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(const face of water)for(const pt of face.vertices)for(let j=0;j<3;j++){
  lo[j]=Math.min(lo[j],pt[j]);hi[j]=Math.max(hi[j],pt[j])
 }
 function waterBounds(w,h){
  let x0=w/2-1,x1=w/2+1,y0=h/2+.65*scale-1,y1=h/2+.65*scale+1
  for(let j=0;j<3;j++){
   const dx=view[j*3],dy=view[j*3+1]
   x0+=Math.min(lo[j]*dx,hi[j]*dx);x1+=Math.max(lo[j]*dx,hi[j]*dx)
   y0+=Math.min(lo[j]*dy,hi[j]*dy);y1+=Math.max(lo[j]*dy,hi[j]*dy)
  }
  // Fragment coordinates start at the lower left.
  gl.uniform4f(composite.wetBox,x0,h-y1,x1,h-y0)
 }
 let ratio,pool,scale,night,view,yaw,pitch,weather,clouds,rain
 let doorChanged=true
 function prepare(w,h,zoomScale,angle,elevation,isNight,sunX,sunY){
  resize(w,h)
  scale=zoomScale;night=isNight;yaw=angle;pitch=elevation
  weather=document.documentElement.dataset.weather
  clouds=weather==='storm'?1:weather==='rain' ? .72:weather==='snow' ? .58:0
  rain=weather==='storm'?1:weather==='rain' ? .65:0
  const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch)
  ratio=Math.min(.5,32/scale)
  const basis=(k,sign)=>[c*k,s*b*k,s*a,0,-a*k*sign,b*sign,-s*k,c*b*k,c*a]
  view=basis(scale,1)
  const centerX=(-.5*c-3.5*s)*scale,centerY=((-.5*s+3.5*c)*b+.112*a)*scale
  pool=[w*.5+centerX,h*.5-centerY-.65*scale]
  if(doorChanged){
   for(let i=opaque.length;i<list.length;i++)pose(i)
   gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer)
   gl.bufferSubData(gl.ARRAY_BUFFER,opaque.length*64,attrs,opaque.length*16)
   doorChanged=false
  }
  const materials=atlas(night)
  for(const dest of [mirror,scene]){
   const flip=dest===mirror
   begin(blocks,dest,mesh,true)
   bind(blocks.atlas,materials,0)
   gl.uniformMatrix3fv(blocks.basis,false,flip?basis(scale*ratio,-1):view)
   gl.uniform2f(blocks.size,dest.w,dest.h)
   gl.uniform2f(blocks.origin,flip?centerX*ratio:0,flip?centerY*ratio:-.65*scale)
   gl.uniform1i(blocks.mirror,flip)
   gl.uniform1f(blocks.clouds,clouds)
   gl.uniform1i(blocks.snow,weather==='snow')
   gl.uniform1i(blocks.night,night)
   gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,list.length)
  }
  begin(glow,halo)
  bind(glow.scene,scene.tex,0)
  gl.uniform2f(glow.sun,sunX,1-sunY)
  gl.uniform1i(glow.night,night||clouds>0)
  gl.uniform1f(glow.radius,scale*.11)
  drawQuad()
  begin(soften,softHalo)
  bind(soften.light,halo.tex,0)
  drawQuad()
  gl.bindFramebuffer(gl.FRAMEBUFFER,wet.fb)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.useProgram(liquid.p)
  gl.uniformMatrix3fv(liquid.basis,false,view)
  gl.uniform2f(liquid.size,scene.w,scene.h)
  gl.uniform2f(liquid.origin,0,-.65*scale)
  gl.uniform2fv(liquid.pool,pool)
  gl.uniform1f(liquid.ratio,ratio)
  gl.uniform1f(liquid.spread,scale*ratio)
  gl.uniform1i(liquid.night,night)
  gl.uniform1f(liquid.fresnel,.28+.54*(1-Math.sin(pitch))**3)
  gl.uniform1f(liquid.rain,rain)
  gl.uniform1f(liquid.clouds,clouds)
  gl.uniform1f(liquid.shine,(1.-clouds*.95)*(.24+.76*Math.max(0,Math.cos(yaw-.22))**7)*Math.cos(pitch))
  bind(liquid.scene,scene.tex,0);bind(liquid.mirror,mirror.tex,1);bind(liquid.flow,flow,2)
  gl.useProgram(composite.p)
  waterBounds(w,h)
  gl.uniform1i(composite.night,night)
  gl.uniform1f(composite.wind,weather&&weather!=='off'?scale*(.025+.032*rain):0)
  // Keep all five textures bound while idle. Only time uniforms change.
  gl.uniform1i(composite.scene,0)
  bind(composite.water,wet.tex,3);bind(composite.aura,softHalo.tex,4)
 }
 function paint(time){
  begin(liquid,wet,stream)
  gl.uniform1f(liquid.clock,time*.001)
  gl.drawArrays(gl.TRIANGLES,0,water.length*3)
  begin(composite,null)
  gl.uniform1f(composite.fire,.96+.055*Math.sin(time*.007)+.04*Math.sin(time*.0196))
  gl.uniform1f(composite.phase,time*.0017)
  drawQuad()
 }
 return {prepare,paint,surface,moveDoor(){doorChanged=true}}
}
