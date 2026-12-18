// An orthographic voxel diorama. A small software depth buffer keeps touch and
// keyboard controls available even on browsers without WebGL.
(async()=>{
const canvas=document.querySelector('#island'), ctx=canvas.getContext('2d')
// Decode the prelit texels once. Each face uses a zero-copy view of the atlas.
const image=new Image()
image.src="island-surface.png?v=stream2"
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
const initial=[.53,.40,1]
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
 }
 depth.fill(-Infinity)
 const color=new Uint32Array(frame.data.buffer)
 color.fill(0)
 const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch)
 const scale=Math.min(W/19.2,canvas.parentElement.clientHeight*ratio/17.6)*zoom
 const project=([x,y,z])=>[(c*x-s*z)*scale,((s*x+c*z)*b-y*a)*scale,(s*x+c*z)*a+y*b]
 for(const f of faces){
  if(!f.twoSided&&project(f.normal)[2]<.001)continue
  let [x0,y0,z0]=project(f.base)
  x0+=W/2;y0+=H/2+.65*scale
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
    if(z>depth[i]){
     const pixel=f.pixels[(v*f.H|0)*f.W+(u*f.W|0)]
     if(!pixel)continue
     depth[i]=z;color[i]=pixel
    }
   }
  }
 }
 drawWater(project,scale)
 ctx.putImageData(frame,0,0)
}
function update(){
 zoom=Math.min(2.1,Math.max(.52,zoom))
 pitch=Math.min(1.23,Math.max(.06,pitch))
 if(!scheduled){scheduled=true;requestAnimationFrame(render)}
}
function reset(){[yaw,pitch,zoom]=initial;update()}
const pointers=new Map()
const gap=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)||1}
canvas.onpointerdown=e=>{
 if(e.button!==0)return
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)
 canvas.classList.add('dragging')
}
canvas.onpointermove=e=>{
 const prev=pointers.get(e.pointerId)
 if(!prev)return
 const d=pointers.size===2?gap():0
 pointers.set(e.pointerId,e)
 if(d)zoom*=gap()/d
 else{yaw-=(e.x-prev.x)*.009;pitch+=(e.y-prev.y)*.005}
 update()
}
canvas.onlostpointercapture=e=>{pointers.delete(e.pointerId);if(!pointers.size)canvas.classList.remove('dragging')}
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom*=Math.exp(-Math.sign(e.deltaY)*.105);update()},{passive:false})
canvas.onkeydown=e=>{
 const actions={ArrowRight:()=>yaw-=.14,ArrowLeft:()=>yaw+=.14,ArrowUp:()=>pitch+=.09,ArrowDown:()=>pitch-=.09,'+':()=>zoom*=1.12,'=':()=>zoom*=1.12,'-':()=>zoom/=1.12,Home:reset,'0':reset}
 if(actions[e.key]){e.preventDefault();actions[e.key]();update()}
}
canvas.ondblclick=reset
document.querySelector('#reset').onclick=reset
document.querySelector('[data-action="home"]').onclick=reset
new ResizeObserver(update).observe(canvas)
render()
setInterval(waterFrame,50)
})()
