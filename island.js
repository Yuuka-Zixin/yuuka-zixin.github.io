// An orthographic voxel diorama. A small software depth buffer keeps touch and
// keyboard controls available even on browsers without WebGL.
(async()=>{
const canvas=document.querySelector('#island'), ctx=canvas.getContext('2d')
// Decode the prelit texels once. Each face uses a zero-copy view of the atlas.
const lightMap=new Image()
lightMap.src='island-light.png?v=dawn1'
const image=new Image()
image.src="island-surface.png?v=hinge2"
await image.decode()
const atlas=document.createElement('canvas')
atlas.width=image.width;atlas.height=image.height
const paint=atlas.getContext('2d',{willReadFrequently:true})
paint.drawImage(image,0,0)
const texels=new Uint32Array(paint.getImageData(0,0,image.width,image.height).data.buffer)
// The first two texels store the face count and the start of the water
// frames. Remaining indices reference shared, prelit surface patches.
const offset=texels[1]&0xffffff
let surface=2
const faces=buildIsland((mat,w,h,shade)=>{
 const solid=/^[0-9a-f]{6}$/.test(mat)
 const W=solid?1:Math.max(1,Math.round(w*16)),H=solid?1:Math.max(1,Math.round(h*16))
 const start=texels[surface++]&0xffffff
 const pixels=texels.subarray(start,start+W*H)
 return {mat,W,H,pixels,shade}
})
if(faces.length!==(texels[0]&0xffffff))throw Error('Island model and texture versions differ')
// Keep the original material pixels for the comparison view and for offline
// fallback. The light map stores sun, sky visibility and moon in RGB order.
let shaded=false,night=false,lightReady=false
const curve=x=>Math.round(x<207?x:255-48*Math.exp((207-x)/48))
const pack=(r,g,b)=>0xff000000|curve(b)<<16|curve(g)<<8|curve(r)
function shadeFace(f,data,index){
 const {mat,W,H,pixels,normal}=f
 f.original=pixels
 if(f.cutawayOnly||f.indoor){
  return
 }
 const leaves=mat==='lime'||mat==='leaf',plant=leaves||f.twoSided||mat==='vine'
 const {base,a,b:axis,door}=f
 const [x0,y0,z0]=base,[ux,uy,uz]=a,[vx,vy,vz]=axis
 f.exposed=normal[1]>.99&&(leaves||mat==='red'||mat==='grass'||mat==='slate'&&y0>4)
 const glass=mat==='glass'
 const day=f.sunlit=new Uint32Array(pixels.length),moon=f.moonlit=new Uint32Array(pixels.length)
 // Undo the original face brightness before applying the new light.
 const l=1/Math.max(.55,f.shade)
 const green=plant||mat==='grass'&&normal[1]>0
 for(let k=0;k<pixels.length;k++,index+=4){
  const rgb=pixels[k]
  if(!rgb)continue
  const u=(k%W+.5)/W,v=(Math.floor(k/W)+.5)/H
  const x=x0+u*ux+v*vx,y=y0+u*uy+v*vy,z=z0+u*uz+v*vz
  if(mat==='eef7fa'){
   day[k]=0xfff5faff;moon[k]=0xffb59681
   continue
  }
  const sun=door ? .31:glass ? .52:data[index]/252
  const sky=door ? .38:glass ? .67:data[index+1]/252
  const lunar=door ? .04:glass ? .8:data[index+2]/252
  const r=(rgb&255)*l,g=((rgb>>>8)&255)*l,b=((rgb>>>16)&255)*l
  const fill=.25+.52*sky
  const direct=sun*(green?1.23:1.25)
  const mist=Math.max(0,Math.min(1,(-y-1)/6))
  const glow=Math.max(0,1/(.38+(x-2.8)**2+(y-1.27)**2+(z-.29)**2)
   +.6/(.38+(x-3.96)**2+(y-1.28)**2+(z+1.7)**2)
   +.17/(.38+(x-1.27)**2+(y-1.58)**2+(z-.2)**2)-.22)
  day[k]=pack(r*(fill*.83+direct*1.13)+6+glow*16+mist*17,
              g*(fill*.96+direct*.89)+5+glow*6+mist*16,
              b*(fill*1.27+direct*.59)+14+mist*28)
  const cool=.19+.29*sky+.48*lunar
  moon[k]=pack(r*cool*.64+4+glow*61+mist*7,
               g*cool*.91+7+glow*27+mist*10,
               b*cool*1.58+22+sky*14+lunar*28+glow*4+mist*20)
 }
}
async function lightSurfaces(data){
 let sliceStart=performance.now(),processed=0
 let index=0
 for(const f of faces){
  // Yield between batches on slower devices so a drag can start immediately.
  if(processed>=16000){
   processed=0
   if(performance.now()-sliceStart>7){
    if(globalThis.scheduler?.yield)await scheduler.yield()
    else await new Promise(resolve=>setTimeout(resolve,0))
    sliceStart=performance.now()
   }
  }
  shadeFace(f,data,index)
  processed+=f.pixels.length
  index+=f.pixels.length*4
 }
}
function applyLighting(){
 night=document.body.classList.contains('night')
 shaded=lightReady&&!document.body.classList.contains('flat')
 const frost=!gpu&&document.documentElement.dataset.weather==='snow'
 for(const f of faces)if(f.sunlit){
  const source=night?f.moonlit:f.sunlit
  f.pixels=shaded&&!inside?source:f.original
  // Software rendering reuses the snow caps instead of recoloring each frame.
  if(frost&&shaded&&!inside&&f.exposed){
   const key=night?'snowMoon':'snowDay'
   f.pixels=f[key]??=source.map(rgb=>{
    if(!rgb)return 0
    const k=.72+((rgb>>>8)&255)*.0012
    return night?pack(116*k,158*k,214*k):pack(220*k,239*k,255*k)
   })
  }
 }
}

// Last two faces are invisible picking surfaces. Depth-test them after
// drawing the island, so the roof and walls still block clicks from behind.
const opaque=faces.filter(f=>!f.cutawayOnly&&!f.door)
const doorFaces=[...faces.filter(f=>f.door),faces.door.opening,faces.door.panel]
const exterior=[...opaque,...doorFaces]
const interior=faces.filter(f=>f.room)
const reflected=faces.filter(f=>!f.cutawayOnly&&!f.indoor&&f.base[1]+f.b[1]>=-.111)
let doorBackdrop=null
let gpu=null,accelerated=false,pickView
function useSoftware(error){
 console.warn('Using software island renderer',error)
 gpu?.surface.remove()
 canvas.style.opacity=''
 gpu=null
 accelerated=false
 applyLighting()
 update()
}
const doorButton=document.querySelector('#door')
let doorOpen=false,swing=0,lastSwing=0
function toggleDoor(){
 doorOpen=!doorOpen
 doorButton.setAttribute('aria-pressed',String(doorOpen))
 canvas.title=''
 lastSwing=performance.now()
 update()
}
doorButton.onclick=toggleDoor
document.addEventListener('keydown',e=>{
 if(e.key.toLowerCase()!=='d'||e.altKey||e.ctrlKey||e.metaKey||e.repeat||inside||document.querySelector('#panel[open]'))return
 doorButton.click()
})
function swingDoor(now){
 const step=moving?Math.max(0,now-lastSwing)/230:1
 lastSwing=now
 swing=doorOpen?Math.min(1,swing+step):Math.max(0,swing-step)
 const eased=swing*swing*(3-2*swing)
 faces.door.setAngle(eased*Math.PI/2)
 gpu?.moveDoor()
 if(swing!==Number(doorOpen))scheduleFrame()
}
const initial=[.53,.40,Number(canvas.dataset.zoom)||1],roomInitial=[.53,.49,1]
let inside=false,hit
let [yaw,pitch,zoom]=initial
let W,H,frame,depth,scheduled=false,animationId=null,lastPaint=0
const motion=matchMedia('(prefers-reduced-motion: no-preference)')
let moving=motion.matches
let waterMap,waterPixels=[],backdrop=[],bounds
// Reproject the island mirrored about the top of a source block. The
// reflection only needs to cover the pool, at half the screen resolution.
const mirrorSize=256
const reflection=new Uint32Array(mirrorSize**2)
const reflectionDepth=new Float32Array(mirrorSize**2)
let mirrorX,mirrorY,mirrorScale,spread
function reflectPool(project,scale){
 const [x,y]=project([-.5,-.112,3.5])
 mirrorX=x+W/2
 mirrorY=y+H/2+.65*scale
 mirrorScale=Math.min(.5,mirrorSize/(8*scale))
 spread=scale*mirrorScale
 const flip=([u,v,w])=>{
  const [a,b,c]=project([u,-v,w])
  return [a*mirrorScale,b*mirrorScale,c]
 }
 const mid=flip([-.5,.112,3.5])
 reflection.fill(0)
 reflectionDepth.fill(-Infinity)
 raster(flip,mid,reflection,reflectionDepth,mirrorSize,mirrorSize,true,reflected)
}

// The opaque pass owns the bed and banks. Rasterize the sloping surface
// separately, retaining just the nearest water layer at each visible pixel.
function drawWater(project,scale,time){
 waterMap.fill(0)
 waterPixels.length=backdrop.length=0
 bounds={left:W,right:0,top:H,bottom:0}
 const behind=new Uint32Array(frame.data.buffer)
 const view=([x,y,z,u,v])=>{
  const [a,b,c]=project([x,y,z])
  return [a+W/2,b+H/2+.65*scale,c,u,v]
 }
 for(const {vertices,kind,normal} of faces.water){
  if(project(normal)[2]<.0001)continue
  const [p,q,r]=vertices.map(view)
  const ux=q[0]-p[0],uy=q[1]-p[1],vx=r[0]-p[0],vy=r[1]-p[1]
  const det=ux*vy-uy*vx
  if(Math.abs(det)<.0001)continue
  const left=Math.max(0,Math.floor(Math.min(p[0],q[0],r[0])))
  const top=Math.max(0,Math.floor(Math.min(p[1],q[1],r[1])))
  const right=Math.min(W,Math.ceil(Math.max(p[0],q[0],r[0])))
  const bottom=Math.min(H,Math.ceil(Math.max(p[1],q[1],r[1])))
  const mode=kind==='pool'?0:kind==='run'?1:normal[0]?3:2
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
   const dx=x+.5-p[0],dy=y+.5-p[1]
   const u=(dx*vy-dy*vx)/det,v=(dy*ux-dx*uy)/det,w=1-u-v
   if(Math.min(u,v,w)<-1e-6)continue
   const i=y*W+x,z=p[2]*w+q[2]*u+r[2]*v
   if(z<=depth[i])continue
   depth[i]=z
   if(!waterMap[i]){
    waterPixels.push(i)
    backdrop.push(behind[i])
    bounds.left=Math.min(bounds.left,x);bounds.right=Math.max(bounds.right,x)
    bounds.top=Math.min(bounds.top,y);bounds.bottom=Math.max(bounds.bottom,y)
   }
   const col=Math.floor((p[3]*w+q[3]*u+r[3]*v)*16)&15
   const t=p[4]*w+q[4]*u+r[4]*v
   const row=Math.floor(t*16)&15
   // Fade only below the rocks so the fall trails into the distant haze.
   const mist=kind==='fall'?Math.round(31*Math.max(0,Math.min(1,(t-4.65)/2.35))):0
   waterMap[i]=1+col+16*row+256*mode+1024*mist
  }
 }
 if(shaded&&waterPixels.length)reflectPool(project,scale)
 paintWater(time)
}
// Preserve the water sprite's 180/255 alpha against the sky. Over a
// submerged block, attenuate its warm tones before blending the surface.
const streaks=Array.from({length:16},(_,i)=>Math.max(0,.085*Math.sin(1.7*i)))
function paintWater(now){
 const fresnel=.28+.54*(1-Math.sin(pitch))**3
 const shine=(.24+.76*Math.max(0,Math.cos(yaw-.22))**7)*Math.cos(pitch)
 const phase=now*.001
 const still=offset+(Math.floor(now/100)%32)*256
 const flow=offset+8192+(Math.floor(now/50)%32)*256
 const color=new Uint32Array(frame.data.buffer)
 for(let k=0;k<waterPixels.length;k++){
  const i=waterPixels[k],code=waterMap[i]-1,mode=(code>>8)&3
  const src=texels[(mode===0?still:flow)+(code&255)],dst=backdrop[k]
  const light=mode===3 ? .73 : mode===2 ? .88 : 1
  const mist=(code>>10)/31
  const coverage=1-mist*mist*(3-2*mist)
  const a=dst?180/255*coverage:1
  const red=(src&255)*light*a+(dst&255)*(1-.58*coverage)*(1-a)
  const green=((src>>8)&255)*light*a+((dst>>8)&255)*(1-.33*coverage)*(1-a)
  const blue=((src>>16)&255)*light*a+((dst>>16)&255)*(1-a)
  if(shaded){
   const x=i%W,y=(i-x)/W
   const base=(src>>>16&255)/255
   if(mode<2){
    // Distort the reflected geometry with two crossing wave trains.
    const u=(x-mirrorX)*mirrorScale,v=(y-mirrorY)*mirrorScale
    const ripple=Math.sin(.51*v+.11*u+phase*1.8)+.6*Math.sin(.29*v-.18*u-phase*1.4)
    const ry=128+Math.floor(v+spread*(.064*ripple+.17*(base-.8)))
    const rx=128+Math.floor(u+.035*spread*ripple)
    const env=reflection[ry*mirrorSize+rx]||0
    const glint=Math.max(0,(ripple-1.21)*1.4+(base-.8)*1.6)*shine
    const f=Math.min(.91,fresnel+.06*ripple)
    const sr=env?env&255:night?82:237
    const sg=env?(env>>8)&255:night?140:214
    const sb=env?(env>>16)&255:night?205:185
    const d=night ? .52:1
    const rr=(sr*f+(1-f)*(red*.45+6)*d)+glint*(night?96:215)
    const gg=(sg*f+(1-f)*(green*.94+27)*d)+glint*(night?139:187)
    const bb=(sb*f+(1-f)*(blue*.76+21)*d)+glint*(night?198:139)
    color[i]=0xff000000|Math.min(255,bb)<<16|Math.min(255,gg)<<8|Math.min(255,rr)
   }else{
    const line=code&15
    const streak=Math.max(0,base-.74)*2.3+streaks[line]
    const side=mode===3 ? .68:1
    const d=(night ? .59:1)*side
    const rr=(red*.38+streak*109+8)*d
    const gg=(green*1.04+streak*118+12)*d
    const bb=(blue*.88+streak*98+18)*(night ? .79:1)*side
    color[i]=((dst?255:193*coverage)<<24)|Math.min(255,bb)<<16|Math.min(255,gg)<<8|Math.min(255,rr)
   }
   continue
  }
  color[i]=((dst?255:180*coverage)<<24)|(blue<<16)|(green<<8)|red
 }
}
function waterFrame(time){
 if(!moving||document.hidden||!waterPixels.length||content?.open)return
 paintWater(time)
 const {left,right,top,bottom}=bounds
 ctx.putImageData(frame,0,0,left,top,right-left+1,bottom-top+1)
}
// The glass stays clear. Only pixels seen through a real opening receive
// the additional warm light from the room, including the oak door cutouts.
let glows=[]
function lightInterior(project,scale,center){
 const night=document.body.classList.contains('night')
 glows=[]
 const screen=point=>{
  const [x,y,z]=project(point)
  return [x+W/2-center[0],y+H/2-center[1],z]
 }
 if(inside){
  for(const p of faces.lights.torchTips){
   const [x,y]=screen(p)
   glows.push({x,y,r:.63*scale,flame:true})
  }
  const [x,y,z]=screen(faces.lights.hearth)
  if(x>=0&&x<W&&y>=0&&y<H&&depth[Math.floor(y)*W+Math.floor(x)]<=z+.04)glows.push({x,y,r:.58*scale})
  return
 }
 const pixels=new Uint32Array(frame.data.buffer)
 for(const [point,normal] of [
  [[2.8,1.30,.075],[0,0,1]],[[3.975,1.30,-1.7],[1,0,0]],
  [[2.1,3.23,.035],[0,0,1]],[[1.25,1.58-.55*swing,.2],[0,0,1]]
 ]){
  const dot=project(normal)[2]
  if(dot<=0)continue
  const [x,y]=screen(point),r=scale*.84
  let lit=0
  for(let j=Math.max(0,Math.floor(y-r));j<Math.min(H,y+r);j++){
   for(let i=Math.max(0,Math.floor(x-r));i<Math.min(W,x+r);i++){
    const k=j*W+i
    if((hit[k]&3)!==2)continue
    const d=Math.max(0,1-((i-x)**2+(j-y)**2)/(r*r))
    if(d===0)continue
    const c=pixels[k],energy=(night ? .82 : .48)*(.45+.55*d)*(1-.55*((c&255)/255))
    const red=Math.min(255,(c&255)+118*energy)
    const green=Math.min(255,((c>>8)&255)+66*energy)
    const blue=Math.min(255,((c>>16)&255)+10*energy)
    pixels[k]=0xff000000|(blue<<16)|(green<<8)|red
    lit++
   }
  }
  if(lit>scale*scale*.02)glows.push({x,y,r:scale*.95,window:true})
  if(shaded&&night&&swing&&point[0]===1.25&&lit>scale*scale*.08){
   const [a,b]=screen([1.25,.09,.58])
   glows.push({x:a,y:b,r:scale*.89,window:true,spill:swing*.78})
  }
 }
}
function firelight(time){
 if(!glows.length)return
 const night=document.body.classList.contains('night')
 ctx.save()
 ctx.globalCompositeOperation='lighter'
 for(const [j,{x,y,r,window,flame,spill=1}] of glows.entries()){
  const t=time*.007+j*2.34
  const strength=.92+.06*Math.sin(t)+.04*Math.sin(t*2.8)
  const size=r*strength
  const halo=ctx.createRadialGradient(x,y,0,x,y,size)
  const a=(window?(night ? .48 : .135):flame ? .66 : .43)*strength*spill
  halo.addColorStop(0,'rgba(255,160,42,'+a+')')
  halo.addColorStop(.45,'rgba(255,101,12,'+a*.32+')')
  halo.addColorStop(1,'rgba(255,93,0,0)')
  ctx.fillStyle=halo
  ctx.fillRect(x-size,y-size,2*size,2*size)
  if(flame){
   const unit=Math.max(1,Math.round(r/13)),f=Math.floor(time/120+j*11)
   const px=Math.round(x-unit/2),py=Math.round(y)
   ctx.fillStyle='#ff931e'
   ctx.fillRect(px-unit,py-unit*2,unit*3,unit*2)
   ctx.fillRect(px,py-unit*3,unit,unit)
   ctx.fillStyle='#fff9a2'
   ctx.fillRect(px,py-unit*2,unit,unit*2)
   if(f%7<4){
    ctx.fillStyle='#ffb829'
    ctx.fillRect(px+Math.round(Math.sin(f*.75))*unit,py-(4+f%7)*unit,unit,unit)
   }
  }
 }
 ctx.restore()
}
// Restore the opaque pass below each glow before compositing the next frame.
function animate(time){
 if(scheduled)return
 if(!moving||document.hidden||content?.open)return
 if(accelerated){
  try{gpu.paint(time)}catch(error){useSoftware(error)}
  return
 }
 waterFrame(time)
 if(!glows.length)return
 for(const {x,y,r} of glows){
  const d=Math.ceil(1.1*r)+2
  ctx.putImageData(frame,0,0,Math.floor(x)-d,Math.floor(y)-d,2*d+2,2*d+2)
 }
 firelight(time)
}

function raster(project,center,color,depth,W,H,mirror,list,ids=hit){
 for(const f of list){
  if(!f.twoSided&&project(f.normal)[2]<.001)continue
  let [x0,y0,z0]=project(f.base)
  x0+=W/2-center[0];y0+=H/2-center[1]
  const [ux,uy,uz]=project(f.a),[vx,vy,vz]=project(f.b)
  const det=ux*vy-vx*uy
  if(Math.abs(det)<.0001)continue
  const xmin=Math.max(0,Math.floor(x0+Math.min(0,ux)+Math.min(0,vx)))
  const xmax=Math.min(W,Math.ceil(x0+Math.max(0,ux)+Math.max(0,vx)))
  const ymin=Math.max(0,Math.floor(y0+Math.min(0,uy)+Math.min(0,vy)))
  const ymax=Math.min(H,Math.ceil(y0+Math.max(0,uy)+Math.max(0,vy)))
  if(xmin>=xmax||ymin>=ymax)continue
  // Texture coordinates and depth are affine across each orthographic face.
  // Keep object lookups and divisions outside the pixel loop.
  const tex=f.pixels,tw=f.W|0,th=f.H|0,pick=!!f.pick
  const tag=f.door?4:f.indoor?2:f.cabin?1:0
  const du=vy/det,dv=-uy/det,dz=uz*du+vz*dv
  const dx=xmin+.5-x0
  for(let y=ymin;y<ymax;y++){
   const dy=y+.5-y0
   let u=(dx*vy-dy*vx)/det,v=(dy*ux-dx*uy)/det,z=z0+uz*u+vz*v
   const end=y*W+xmax
   for(let i=y*W+xmin;i<end;i++,u+=du,v+=dv,z+=dz){
    if(u<0||u>=1||v<0||v>=1)continue
    if(pick){
     if(z>=depth[i]-.001)ids[i]|=4
    }else if(z>depth[i]){
     const pixel=tex[(v*th|0)*tw+(u*tw|0)]
     if(!pixel)continue
     depth[i]=z;color[i]=pixel
     if(!mirror)ids[i]=tag
    }
   }
  }
 }
}
// Sample a small copy of the visible scene only after the camera or lighting
// changes. Trace short screen-space shafts back towards the projected sun.
const aura=document.createElement('canvas'),air=aura.getContext('2d')
aura.className='aura'
aura.setAttribute('aria-hidden','true')
canvas.after(aura)
const floating=canvas.getAnimations()[0],haloFloat=aura.getAnimations()[0]
if(floating&&haloFloat&&floating.startTime!==null)haloFloat.startTime=floating.startTime
const sunElement=document.querySelector('.sun')
let haloFrame,visibility
function scatter(color){
 aura.hidden=!shaded
 if(!shaded)return
 const sample=interacting?11:8,step=interacting?4:3
 const width=Math.ceil(W/sample),height=Math.ceil(H/sample)
 if(!haloFrame||aura.width!==width||aura.height!==height){
  haloFrame=air.createImageData(width,height)
  visibility=new Float32Array(width*height)
  aura.width=width;aura.height=height
 }
 if(aura.style.height!==canvas.clientHeight+'px')aura.style.height=canvas.clientHeight+'px'
 const sun=sunElement.getBoundingClientRect(),rect=canvas.getBoundingClientRect()
 const sx=(sun.x+sun.width*.5-rect.left)*width/rect.width
 const sy=(sun.y+sun.height*.5-rect.top)*height/rect.height
 const frame=haloFrame,out=frame.data,visible=visibility
 const stride=Math.max(width,height)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x
  let r=0,g=0,b=0,opacity=0
  for(let j=0;j<sample;j+=step)for(let k=0;k<sample;k+=step){
   if(x*sample+k>=W||y*sample+j>=H)continue
   const pixel=color[(y*sample+j)*W+x*sample+k]
   if(!pixel)continue
   opacity+=1/9
   const R=pixel&255,G=pixel>>8&255,B=pixel>>16&255
   const intensity=Math.max(0,Math.max(.64*R+.36*G,.72*G+.28*R)-(inside?135:157))/98
   r+=R*intensity;g+=G*intensity;b+=B*intensity
  }
  visible[i]=1-opacity
  out[i*4]=r*.05;out[i*4+1]=g*.046;out[i*4+2]=b*.038
 }
 const rays=!inside&&!night&&!['rain','storm','snow'].includes(document.documentElement.dataset.weather)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x,k=i*4
  let r=out[k],g=out[k+1],b=out[k+2]
  if(rays){
   const dx=sx-x,dy=sy-y,d=(dx*dx+dy*dy)/(stride*stride)
   let a=0
   // Fade the beam near the canvas boundary to keep its edges invisible.
   const edge=Math.min(1,Math.min(x,y,width-1-x,height-1-y)/(stride*.06))
   for(let j=1;j<=20;j+=interacting?2:1){
    const u=Math.round(x+dx*j*.042),v=Math.round(y+dy*j*.042)
    a+=u<0||v<0||u>=width||v>=height?1:visible[u+v*width]
   }
   const through=a*(interacting ? .1 : .05)
   const beam=edge*through*through*through*(.86-.65*visible[i])*88/(1+10*d)
   r+=beam;g+=beam*.67;b+=beam*.26
  }
  const alpha=Math.max(r,g,b)
  if(!alpha){out[k+3]=0;continue}
  out[k]=255*r/alpha;out[k+1]=255*g/alpha;out[k+2]=255*b/alpha;out[k+3]=alpha
 }
 air.putImageData(frame,0,0)
 // Keep the blur on this small surface, not the full viewport.
 air.filter=inside?'blur(2px)':'blur(1px)'
 air.globalCompositeOperation='copy'
 air.drawImage(aura,0,0)
 air.globalCompositeOperation='source-over'
 air.filter='none'
}

// Keep the WebGL viewport stable across individual gestures. Only the
// software renderer needs a separate pixel budget while the camera moves.
const maxSides=[1280,1024,832]
let lastWidth,lastHeight,interacting=false,settleTimer
// Learn the display cadence from repeated frame intervals. Count misses
// in short windows, so one delayed frame does not change the quality.
let pace=0,prevTick=0,samples=0,misses=0,period=1000/60,fast=0
let stableSince=0,retryDelay=6000
// Preserve the cloud position when suspending or resuming its animation.
const clouds=document.querySelector('#vista')
let windTime=0
function setPace(level){
 if(!pace&&level&&clouds){
  windTime=clouds.getAnimations()[0]?.currentTime||0
  clouds.style.transform=getComputedStyle(clouds).transform
 }
 pace=level
 if(pace)document.documentElement.dataset.pace=pace
 else{
  delete document.documentElement.dataset.pace
  if(clouds){
   clouds.style.transform=''
   const animation=clouds.getAnimations()[0]
   if(animation)animation.currentTime=windTime
  }
 }
 stableSince=0
 update()
}
function resetPace(){
 prevTick=samples=misses=fast=0
 period=1000/60
 retryDelay=6000
 if(pace)setPace(0)
}
function trackFrames(now){
 const delta=now-prevTick
 prevTick=now
 if(inside||delta<=3||delta>120)return
 if(delta<period*.85&&++fast>=6){
  period=delta
  fast=0
 }
 if(delta>period*1.45)misses++
 if(++samples<32)return
 // First keep the clouds still. If that isn't enough, lower the island
 // resolution. Retry full detail after a quiet stretch, with backoff.
 if(misses>=(pace?5:3)&&pace<2){
  setPace(pace+1)
 }else if(misses||interacting){
  stableSince=0
 }else if(pace){
  if(!stableSince)stableSince=now
  if(now-stableSince>=retryDelay){
   setPace(pace-1)
   retryDelay=Math.min(60000,retryDelay*2)
  }
 }
 samples=misses=fast=0
}
window.addEventListener('resize',resetPace)
let lastGesture=0,slowFrames=0,lightGesture=false
function measureGesture(now){
 if(!interacting||accelerated)return
 const dt=now-lastGesture
 lastGesture=now
 if(dt>24&&dt<150)slowFrames++
 else slowFrames=Math.max(0,slowFrames-.2)
 if(slowFrames>=3)lightGesture=true
}
function endGesture(){
 clearTimeout(settleTimer)
 interacting=lightGesture=false
 lastGesture=slowFrames=0
 window.islandWeather?.moving(false)
}
function adjustView(){
 if(!interacting)window.islandWeather?.moving(true)
 interacting=true
 clearTimeout(settleTimer)
 settleTimer=setTimeout(()=>{
  endGesture()
  if(!accelerated)update()
 },160)
 update()
}
// A mouse notch spans a handful of display frames. High-frequency
// touchpad deltas stay proportional and direct manipulation tracks 1:1.
let zoomGoal=null,zoomTime=0,zoomEase=30
let turnX=0,turnY=0,turnTime=0
function stopEasing(){
 zoomGoal=null
 turnX=turnY=0
}
function turnBy(x,y){
 if(!turnX&&!turnY)turnTime=(document.timeline?.currentTime??performance.now())-8
 turnX+=x;turnY+=y
 adjustView()
}
function advanceTurn(now){
 if(!turnX&&!turnY)return
 const done=!moving||Math.abs(turnX)+Math.abs(turnY)<.0008
 const fraction=done?1:1-Math.exp(-Math.max(1,now-turnTime)/28)
 turnTime=now
 yaw+=turnX*fraction
 pitch+=turnY*fraction
 turnX*=1-fraction;turnY*=1-fraction
 if(done)clampView()
 else update()
}
function zoomBy(amount){
 if(zoomGoal===null)zoomTime=(document.timeline?.currentTime??performance.now())-8
 zoomEase=Math.abs(amount)<.035?13:30
 zoomGoal=Math.max(.52,Math.min(2.1,(zoomGoal??zoom)*Math.exp(amount)))
 if(!moving){zoom=zoomGoal;zoomGoal=null}
 adjustView()
}
function advanceZoom(now){
 if(zoomGoal===null)return
 const dt=Math.max(1,now-zoomTime)
 zoomTime=now
 const distance=Math.log(zoomGoal/zoom)
 if(!moving||Math.abs(distance)<.001){
  zoom=zoomGoal
  zoomGoal=null
 }else{
  zoom*=Math.exp(distance*(1-Math.exp(-dt/zoomEase)))
  doorBackdrop=null
  scheduleFrame()
 }
}
function render(time){
 scheduled=false
 advanceZoom(time)
 advanceTurn(time)
 lastWidth=canvas.clientWidth;lastHeight=canvas.clientHeight
 accelerated=!!gpu&&!inside&&shaded
 // A burst of wheel events must not resize WebGL storage twice per
 // notch. Keep one resolution until sustained frame pressure changes it.
 const maxSide=accelerated?maxSides[pace]:maxSides[0]
 const nativeRatio=Math.min(2,devicePixelRatio,maxSide/Math.max(lastWidth,lastHeight))
 const budget=lightGesture?200000:340000
 const ratio=interacting&&!accelerated?Math.min(nativeRatio,Math.sqrt(budget/(lastWidth*lastHeight))):nativeRatio
 const w=Math.round(lastWidth*ratio),h=Math.round(lastHeight*ratio)
 if(!w||!h)return
 if(w!==W||h!==H){
  doorBackdrop=null
  W=w;H=h
  frame=null
 }
 if(!accelerated&&(!frame||frame.width!==W||frame.height!==H)){
  canvas.width=W;canvas.height=H
  frame=ctx.createImageData(W,H)
  depth=new Float32Array(W*H)
  waterMap=new Uint16Array(W*H)
  hit=new Uint8Array(W*H)
 }
 const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch)
 const scale=(inside?Math.min(W/6.65,H/6.25):Math.min(W/19.2,canvas.parentElement.clientHeight*ratio/17.6))*zoom
 const project=([x,y,z])=>[(c*x-s*z)*scale,((s*x+c*z)*b-y*a)*scale,(s*x+c*z)*a+y*b]
 const center=inside?project([2.1,1.08,-1.6]):[0,-.65*scale]
 if(!inside&&window.islandWeather){
  const r=canvas.parentElement.getBoundingClientRect()
  const screen=point=>{
   const [x,y]=project(point)
   return [(r.left+r.width/2+x/ratio)/innerWidth,(r.top+r.height/2+(y-center[1])/ratio)/innerHeight]
  }
  window.islandWeather.camera(screen([-3.5,4.6,-.5]),screen([-.5,0,3.5]),scale/ratio/innerWidth)
 }
 if(swing!==Number(doorOpen))swingDoor(time)
 if(accelerated){
  if(!aura.hidden)aura.hidden=true
  if(gpu.surface.hidden){
   canvas.style.opacity='0'
   gpu.surface.hidden=false
   const floating=canvas.getAnimations()[0],layer=gpu.surface.getAnimations()[0]
   if(floating&&layer&&floating.startTime!==null)layer.startTime=floating.startTime
  }
  if(gpu.surface.style.height!==lastHeight+'px')gpu.surface.style.height=lastHeight+'px'
  const sun=sunElement.getBoundingClientRect(),rect=gpu.surface.getBoundingClientRect()
  try{
   gpu.prepare(W,H,scale,yaw,pitch,night,(sun.x+sun.width*.5-rect.left)/rect.width,(sun.y+sun.height*.5-rect.top)/rect.height)
   gpu.paint(time)
   pickView={project,center}
  }catch(error){useSoftware(error)}
  return
 }
 canvas.style.opacity=''
 if(gpu)gpu.surface.hidden=true
 const color=new Uint32Array(frame.data.buffer)
 // Cache the scene behind the hinged panel only while it swings. Other
 // changes (camera, theme, resize) invalidate the cache through update().
 const swinging=!inside&&swing!==Number(doorOpen)
 if(swinging&&doorBackdrop){
  color.set(doorBackdrop.color)
  depth.set(doorBackdrop.depth)
  hit.set(doorBackdrop.hit)
  paintWater(time)
 }else{
  hit.fill(0)
  depth.fill(-Infinity)
  color.fill(0)
  raster(project,center,color,depth,W,H,false,inside?interior:swinging?opaque:exterior)
  if(!inside)drawWater(project,scale,time)
  else waterPixels.length=0
  doorBackdrop=swinging?{color:color.slice(),depth:depth.slice(),hit:hit.slice()}:null
 }
 if(swinging)raster(project,center,color,depth,W,H,false,doorFaces)
 lightInterior(project,scale,center)
 if(!swinging)scatter(color)
 ctx.putImageData(frame,0,0)
 firelight(time)
}
function clampView(){
 doorBackdrop=null
 zoom=Math.min(2.1,Math.max(.52,zoom))
 pitch=Math.min(1.23,Math.max(.06,pitch))
 if(inside)yaw=Math.min(1.52,Math.max(.05,yaw))
}
function update(){
 clampView()
 scheduleFrame()
}
function scheduleFrame(){
 scheduled=true
 if(animationId===null&&!document.hidden)animationId=requestAnimationFrame(tick)
}
function reset(){stopEasing();endGesture();[yaw,pitch,zoom]=inside?roomInitial:initial;update()}
const roomButton=document.querySelector('#room')
let priorView,press
function viewCabin(open){
 if(open===inside)return
 stopEasing()
 endGesture()
 if(open){
  priorView=[yaw,pitch,zoom]
  document.body.classList.add('scenic')
 }
 inside=open
 document.body.classList.toggle('inside',open)
 roomButton.setAttribute('aria-pressed',String(open))
 ;[yaw,pitch,zoom]=open?roomInitial:priorView
 canvas.style.cursor='';canvas.title=''
 update()
}
roomButton.onclick=()=>viewCabin(!inside)
new MutationObserver(()=>{
 applyLighting()
 if(!document.body.classList.contains('scenic')&&inside)viewCabin(false)
 update()
}).observe(document.body,{attributes:true,attributeFilter:['class']})
// Build this small screen-space index lazily, only if the pointer needs
// a hit test. Camera changes invalidate it by replacing pickView.
function pickFaces(view,x,y,pad){
 const cell=64,cols=Math.ceil(W/cell),rows=Math.ceil(H/cell)
 if(!view.bins){
  const {project,center}=view
  const bins=view.bins=new Array(cols*rows)
  for(const face of exterior){
   if(!face.twoSided&&project(face.normal)[2]<.001)continue
   const p=project(face.base),a=project(face.a),b=project(face.b)
   const cx=p[0]+W/2-center[0]+(a[0]+b[0])*.5,cy=p[1]+H/2-center[1]+(a[1]+b[1])*.5
   const dx=(Math.abs(a[0])+Math.abs(b[0]))*.5+1,dy=(Math.abs(a[1])+Math.abs(b[1]))*.5+1
   const x0=Math.max(0,Math.floor((cx-dx)/cell)),x1=Math.min(cols-1,Math.floor((cx+dx)/cell))
   const y0=Math.max(0,Math.floor((cy-dy)/cell)),y1=Math.min(rows-1,Math.floor((cy+dy)/cell))
   for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++)(bins[j*cols+i]??=[]).push(face)
  }
 }
 // Preserve the original depth ordering for touches spanning two bins.
 if(Math.floor((x-pad)/cell)!==Math.floor((x+pad)/cell))return exterior
 return view.bins[Math.floor(y/cell)*cols+Math.floor(x/cell)]
}
function targetAt(e){
 if(inside||(!accelerated&&!hit))return false
 const r=(accelerated?gpu.surface:canvas).getBoundingClientRect()
 const x=Math.floor((e.clientX-r.left)*W/r.width),y=Math.floor((e.clientY-r.top)*H/r.height)
 if(x<0||x>=W||y<0||y>=H)return null
 // Test only the pointer's row on the CPU. Reading a pixel back from a
 // GPU framebuffer would stall drawing until the whole frame is finished.
 if(accelerated&&pickView){
  const pad=e.pointerType==='touch'?Math.ceil(6*W/r.width):0
  const candidates=pickFaces(pickView,x,y,pad)
  if(!candidates)return null
  const span=1+2*pad,ids=new Uint8Array(span)
  const {project,center}=pickView
  const at=[center[0]+x+.5-W/2,center[1]+y+.5-H/2]
  raster(project,at,new Uint32Array(span),new Float32Array(span).fill(-Infinity),span,1,false,candidates,ids)
  if(ids.some(id=>id&4))return doorButton
  return ids[pad]?roomButton:null
 }
 const id=hit[y*W+x]
 if(id&4)return doorButton
 // Give fingers a little extra width on the narrow edge of the door.
 if(e.pointerType==='touch'){
  const pad=Math.ceil(6*W/r.width)
  for(let i=Math.max(0,x-pad);i<=Math.min(W-1,x+pad);i++){
   if(hit[y*W+i]&4)return doorButton
  }
 }
 return id?roomButton:null
}
canvas.onpointerup=e=>{
 if(press&&e.pointerId===press.id&&Math.hypot(e.x-press.x,e.y-press.y)<5){
  if(press.target===doorButton)doorButton.click()
  else if(targetAt(e)===roomButton){
   viewCabin(true)
   roomButton.focus({preventScroll:true})
  }
 }
 press=null
}
canvas.onpointercancel=()=>press=null

const pointers=new Map()
const gap=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)||1}
canvas.onpointerdown=e=>{
 if(e.button!==0)return
 stopEasing()
 const target=!pointers.size&&targetAt(e)
 press=target?{id:e.pointerId,x:e.x,y:e.y,target}:null
 canvas.style.cursor=''
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)
 canvas.classList.add('dragging')
}
canvas.onpointermove=e=>{
 const prev=pointers.get(e.pointerId)
 if(!prev){
  const over=targetAt(e)
  const cursor=over?'pointer':''
  if(canvas.style.cursor!==cursor)canvas.style.cursor=cursor
  const title=over===doorButton?doorButton.children[Number(doorOpen)].textContent+' [D]':over?roomButton.firstElementChild.textContent:''
  if(canvas.title!==title)canvas.title=title
  return
 }
 if(press&&Math.hypot(e.x-press.x,e.y-press.y)>=5)press=null
 const d=pointers.size===2?gap():0
 pointers.set(e.pointerId,e)
 if(d)zoom*=gap()/d
 else{yaw-=(e.x-prev.x)*.009;pitch+=(e.y-prev.y)*.005}
 adjustView()
}
canvas.onlostpointercapture=e=>{pointers.delete(e.pointerId);if(!pointers.size)canvas.classList.remove('dragging')}
canvas.addEventListener('wheel',e=>{
 e.preventDefault()
 const pixels=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?lastHeight:1)
 if(pixels)zoomBy(-Math.sign(pixels)*Math.min(.105,Math.abs(pixels)*(e.ctrlKey ? .008 : .00105)))
},{passive:false})
canvas.onkeydown=e=>{
 if(e.key==='Enter'){e.preventDefault();roomButton.click();roomButton.focus({preventScroll:true});return}
 if(['+','=','-'].includes(e.key)){
  e.preventDefault()
  zoomBy((e.key==='-'?-1:1)*Math.log(1.12))
  return
 }
 if(e.key==='Home'||e.key==='0'){e.preventDefault();reset();return}
 const dir={ArrowRight:[-.14,0],ArrowLeft:[.14,0],ArrowUp:[0,.09],ArrowDown:[0,-.09]}[e.key]
 if(dir){e.preventDefault();turnBy(...dir)}
}
canvas.ondblclick=e=>{if(targetAt(e)!==doorButton)reset()}
document.querySelector('#reset').onclick=reset
document.querySelector('[data-action="home"]').onclick=reset
new ResizeObserver(()=>{
 if(canvas.clientWidth!==lastWidth||canvas.clientHeight!==lastHeight)update()
}).observe(canvas)
render(moving?performance.now():0)
function refreshLighting(){applyLighting();update()}
window.addEventListener('weatherchange',refreshLighting)
// A camera update replaces the idle draw for the same refresh. In particular
// the last frame of a wheel/door animation is never composited twice.
const content=document.querySelector('#panel')
// Use the same display timestamp for animation, camera easing and lighting.
function tick(time){
 animationId=null
 trackFrames(time)
 if(scheduled){
  measureGesture(time)
  render(moving?time:0)
  lastPaint=time
 }else if(accelerated||time-lastPaint>=32){
  lastPaint=time
  animate(time)
 }
 if(animationId===null&&moving&&!document.hidden&&!content?.open)
  animationId=requestAnimationFrame(tick)
}
function playback(){
 prevTick=samples=misses=fast=stableSince=0
 if(animationId!==null)cancelAnimationFrame(animationId)
 animationId=null
 if(!document.hidden&&(scheduled||moving&&!content?.open))animationId=requestAnimationFrame(tick)
}
document.addEventListener('visibilitychange',playback)
motion.addEventListener('change',event=>{
 moving=event.matches
 update()
 playback()
})
if(content)new MutationObserver(playback).observe(content,{attributeFilter:['open']})
playback()
try{
 await lightMap.decode()
 atlas.width=lightMap.width;atlas.height=lightMap.height
 paint.drawImage(lightMap,0,0)
 await lightSurfaces(paint.getImageData(0,0,atlas.width,atlas.height).data)
 lightReady=true
 if(typeof createIslandGPU==='function'){
  try{
   gpu=createIslandGPU(opaque,doorFaces.filter(f=>!f.pick),faces.water,texels.subarray(offset))
   if(gpu){
    const layer=gpu.surface
    layer.className='gpu-island'
    layer.hidden=true
    layer.setAttribute('aria-hidden','true')
    layer.addEventListener('webglcontextlost',()=>{
     if(gpu?.surface===layer)useSoftware('WebGL context lost')
    },{once:true})
    canvas.after(layer)
   }
  }catch(error){useSoftware(error)}
 }
 applyLighting()
 update()
}catch(error){console.warn('Using base island lighting',error)}
})()
