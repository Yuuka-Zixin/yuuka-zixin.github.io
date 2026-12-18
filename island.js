// An orthographic voxel diorama. A small software depth buffer keeps touch and
// keyboard controls available even on browsers without WebGL.
(async()=>{
const canvas=document.querySelector('#island'), ctx=canvas.getContext('2d')
// Decode the prelit texels once. Each face uses a zero-copy view of the atlas.
const image=new Image()
image.src="island-surface.png?v=hinge2"
await image.decode()
const atlas=document.createElement('canvas')
atlas.width=image.width;atlas.height=image.height
const paint=atlas.getContext('2d')
paint.drawImage(image,0,0)
const texels=new Uint32Array(paint.getImageData(0,0,image.width,image.height).data.buffer)
// The first two texels store the face count and the start of the water
// frames. Remaining indices reference shared, prelit surface patches.
const offset=texels[1]&0xffffff
let surface=2
const faces=buildIsland((mat,w,h)=>{
 const solid=/^[0-9a-f]{6}$/.test(mat)
 const W=solid?1:Math.max(1,Math.round(w*16)),H=solid?1:Math.max(1,Math.round(h*16))
 const start=texels[surface++]&0xffffff
 const pixels=texels.subarray(start,start+W*H)
 return {W,H,pixels}
})
if(faces.length!==(texels[0]&0xffffff))throw Error('Island model and texture versions differ')
// Last two faces are invisible picking surfaces. Depth-test them after
// drawing the island, so the roof and walls still block clicks from behind.
const exterior=[...faces,faces.door.opening,faces.door.panel]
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
function swingDoor(){
 const now=performance.now(),step=moving.matches?(now-lastSwing)/230:1
 lastSwing=now
 swing=doorOpen?Math.min(1,swing+step):Math.max(0,swing-step)
 const eased=swing*swing*(3-2*swing)
 faces.door.setAngle(eased*Math.PI/2)
 if(swing!==Number(doorOpen))update()
}
const initial=[.53,.40,1],roomInitial=[.53,.49,1]
let inside=false,hit
let [yaw,pitch,zoom]=initial
let W,H,frame,depth,scheduled=false
const moving=matchMedia('(prefers-reduced-motion: no-preference)')
let waterMap,waterPixels=[],backdrop=[],bounds
// The opaque pass owns the bed and banks. Rasterize the sloping surface
// separately, retaining just the nearest water layer at each visible pixel.
function drawWater(project,scale){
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
 paintWater(moving.matches?performance.now():0)
}
// Preserve the water sprite's 180/255 alpha against the sky. Over a
// submerged block, attenuate its warm tones before blending the surface.
function paintWater(now){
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
  color[i]=((dst?255:180*coverage)<<24)|(blue<<16)|(green<<8)|red
 }
}
function waterFrame(){
 if(!moving.matches||document.hidden||!waterPixels.length||document.querySelector('#panel[open]'))return
 paintWater(performance.now())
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
 }
}
function firelight(time){
 if(!glows.length)return
 const night=document.body.classList.contains('night')
 ctx.save()
 ctx.globalCompositeOperation='lighter'
 for(const [j,{x,y,r,window,flame}] of glows.entries()){
  const t=time*.007+j*2.34
  const strength=.92+.06*Math.sin(t)+.04*Math.sin(t*2.8)
  const size=r*strength
  const halo=ctx.createRadialGradient(x,y,0,x,y,size)
  const a=(window?(night ? .43 : .135):flame ? .66 : .43)*strength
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
function animate(){
 if(!moving.matches||document.hidden||document.querySelector('#panel[open]'))return
 waterFrame()
 if(!glows.length)return
 for(const {x,y,r} of glows){
  const d=Math.ceil(1.1*r)+2
  ctx.putImageData(frame,0,0,Math.floor(x)-d,Math.floor(y)-d,2*d+2,2*d+2)
 }
 firelight(performance.now())
}

function render(){
 scheduled=false
 const ratio=Math.min(2,devicePixelRatio,1280/Math.max(canvas.clientWidth,canvas.clientHeight))
 const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
 if(!w||!h)return
 if(w!==W||h!==H){
  canvas.width=W=w;canvas.height=H=h
  frame=ctx.createImageData(W,H)
  depth=new Float32Array(W*H)
  waterMap=new Uint16Array(W*H)
  hit=new Uint8Array(W*H)
 }
 hit.fill(0)
 depth.fill(-Infinity)
 const color=new Uint32Array(frame.data.buffer)
 color.fill(0)
 const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch)
 const scale=(inside?Math.min(W/6.65,H/6.25):Math.min(W/19.2,canvas.parentElement.clientHeight*ratio/17.6))*zoom
 const project=([x,y,z])=>[(c*x-s*z)*scale,((s*x+c*z)*b-y*a)*scale,(s*x+c*z)*a+y*b]
 const center=inside?project([2.1,1.08,-1.6]):[0,-.65*scale]
 if(swing!==Number(doorOpen))swingDoor()
 for(const f of inside?faces:exterior){
  if(inside ? !f.room : f.cutawayOnly)continue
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
  for(let y=ymin;y<ymax;y++){
   const dy=y+.5-y0
   for(let x=xmin;x<xmax;x++){
    const dx=x+.5-x0,u=(dx*vy-dy*vx)/det
    if(u<0||u>=1)continue
    const v=(dy*ux-dx*uy)/det
    if(v<0||v>=1)continue
    const i=y*W+x,z=z0+uz*u+vz*v
    if(f.pick){
     if(z>=depth[i]-.001)hit[i]|=4
     continue
    }
    if(z>depth[i]){
     const pixel=f.pixels[(v*f.H|0)*f.W+(u*f.W|0)]
     if(!pixel)continue
     depth[i]=z;color[i]=pixel;hit[i]=f.door?4:f.indoor?2:f.cabin?1:0
    }
   }
  }
 }
 if(!inside)drawWater(project,scale)
 else waterPixels.length=0
 lightInterior(project,scale,center)
 ctx.putImageData(frame,0,0)
 firelight(moving.matches?performance.now():0)
}
function update(){
 zoom=Math.min(2.1,Math.max(.52,zoom))
 pitch=Math.min(1.23,Math.max(.06,pitch))
 if(inside)yaw=Math.min(1.52,Math.max(.05,yaw))
 if(!scheduled){scheduled=true;requestAnimationFrame(render)}
}
function reset(){[yaw,pitch,zoom]=inside?roomInitial:initial;update()}
const roomButton=document.querySelector('#room')
let priorView,press
function viewCabin(open){
 if(open===inside)return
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
 if(!document.body.classList.contains('scenic')&&inside)viewCabin(false)
 update()
}).observe(document.body,{attributes:true,attributeFilter:['class']})
function targetAt(e){
 if(!hit||inside)return false
 const r=canvas.getBoundingClientRect()
 const x=Math.floor((e.clientX-r.left)*W/r.width),y=Math.floor((e.clientY-r.top)*H/r.height)
 if(x<0||x>=W||y<0||y>=H)return null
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
  canvas.style.cursor=over?'pointer':''
  canvas.title=over===doorButton?doorButton.children[Number(doorOpen)].textContent+' [D]':over?roomButton.firstElementChild.textContent:''
  return
 }
 if(press&&Math.hypot(e.x-press.x,e.y-press.y)>=5)press=null
 const d=pointers.size===2?gap():0
 pointers.set(e.pointerId,e)
 if(d)zoom*=gap()/d
 else{yaw-=(e.x-prev.x)*.009;pitch+=(e.y-prev.y)*.005}
 update()
}
canvas.onlostpointercapture=e=>{pointers.delete(e.pointerId);if(!pointers.size)canvas.classList.remove('dragging')}
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom*=Math.exp(-Math.sign(e.deltaY)*.105);update()},{passive:false})
canvas.onkeydown=e=>{
 if(e.key==='Enter'){e.preventDefault();roomButton.click();roomButton.focus({preventScroll:true});return}
 const actions={ArrowRight:()=>yaw-=.14,ArrowLeft:()=>yaw+=.14,ArrowUp:()=>pitch+=.09,ArrowDown:()=>pitch-=.09,'+':()=>zoom*=1.12,'=':()=>zoom*=1.12,'-':()=>zoom/=1.12,Home:reset,'0':reset}
 if(actions[e.key]){e.preventDefault();actions[e.key]();update()}
}
canvas.ondblclick=e=>{if(targetAt(e)!==doorButton)reset()}
document.querySelector('#reset').onclick=reset
document.querySelector('[data-action="home"]').onclick=reset
new ResizeObserver(update).observe(canvas)
render()
setInterval(animate,50)
})()
