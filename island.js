// An orthographic voxel diorama. A small software depth buffer keeps touch and
// keyboard controls available even on browsers without WebGL.
(()=>{
const canvas=document.querySelector('#island'), ctx=canvas.getContext('2d')
const faces=[], terrain=new Map(), heights=new Map()
let seed=23846
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const palette={
 grass:['83c141','92cb46','77b73d','a0d553','6ca732'], earth:['94623f','a67248','8d5839','ba8554','7e4e35','856650'],
 rock:['777580','83818b','918992','696879','9f98a0'], slate:['535368','666477','59596d','726b78'],
 leaf:['428a27','529a28','60a62b','357722','70ae2e','447b20'],lime:['68a62c','77b732','84c539','589a26','9dcc43'],
 wood:['754422','60361e','8c562e','774624'], board:['d0904c','c78242','dfa05b','ce8d4a'],
 red:['ac4027','cf512b','dc6234','c94e26','ab3923'], trim:['623121','763a25','904427'],
 pond:['28b2ef','3bc6f1','56d2ff','2dbdf4'],fall:['269ff1','58c9ff','3bbaff','2eacfc','89e5ff'],
 path:['daa961','e8c57d','d7ac6a','c99956'], iron:['5d5660','777078','857a73']
}
const rgb=(str,light=1)=>{
 const c=parseInt(str,16)
 const channel=v=>Math.min(255,Math.max(0,Math.round((v&255)*light)))
 return (0xff000000|channel(c<<0)<<16|channel(c>>8)<<8|channel(c>>16))>>>0
}
const pos=(x,y,z)=>x+','+y+','+z
function cube(x,y,z,mat){terrain.set(pos(x,y,z),{x,y,z,mat})}
function texture(mat,w,h,shade,dir,x,y,z){
 const colors=palette[mat], top=dir===1
 const W=colors?Math.max(1,Math.round(w*8)):1,H=colors?Math.max(1,Math.round(h*8)):1
 const pixels=new Uint32Array(W*H)
 const pick=list=>list[Math.floor(rand()*list.length)]
 const row=Array.from({length:W},()=>pick(colors||[mat]))
 const fringe=row.map(()=>5+Math.floor(rand()*2.5))
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  let c=colors?pick(colors):mat,l=shade
  if(mat==='grass'&&!top){
   if(j<fringe[i]){c=pick(palette.earth);if(j===fringe[i]-1)l*=.82}
   else if(j<H-1)l*=.88
  }
  if(mat==='grass'&&top){
   const u=x+i/8,v=z+j/8
   if((u+2.1)**2+(v+.8)**2<6.4||u>-.2&&u<4.75&&v> -3.8&&v<1.15)l*=.72
   if(heights.get(Math.floor(u-0.45)+','+Math.floor(v+.25))>y)l*=.81
  }
  if(mat==='wood'&&!top||mat==='fall')c=rand()<.74?row[i]:c
  if(mat==='board'&&!top&&j%4===0)l*=.78
  if(mat==='red'&&top&&j%4===0)l*=.78
  if(mat==='leaf'||mat==='lime'){
   if(rand()<.15)l*=.75
   if(j===0&&!top)l*=.86
  }
  if(mat==='fall'&&j<9&&rand()<.2)c='caefff'
  pixels[j*W+i]=rgb(c,l)
 }
 return {W,H,pixels}
}
// Face normal, origin offset and two texture axes.
const sides=[
 [[1,0,0],[1,0,0],[0,0,1],[0,1,0],.73],
 [[0,1,0],[0,1,0],[1,0,0],[0,0,1],1.12],
 [[0,0,1],[0,0,1],[1,0,0],[0,1,0],.97],
 [[-1,0,0],[0,0,0],[0,0,1],[0,1,0],1],
 [[0,0,-1],[0,0,0],[1,0,0],[0,1,0],.84],
 [[0,-1,0],[0,0,0],[1,0,0],[0,0,1],.58]]
function box(x,y,z,w,h,d,mat,grid=false){
 const size=[w,h,d],p=[x,y,z]
 const light=palette[mat] ? .94+rand()*.1 : 1
 sides.forEach(([normal,o,u,v,sh],dir)=>{
  if(dir===5)return
  if(grid&&terrain.has(pos(x+normal[0],y+normal[1],z+normal[2])))return
  const axis=a=>a.map((n,i)=>n*size[i])
  const a=axis(u),b=axis(v)
  const base=axis(o).map((n,i)=>n+p[i])
  const shade=(mat==='fall'||mat==='pond'?0.5+sh*.52:sh)*light
  faces.push({normal,base,a,b,...texture(mat,Math.max(...a),Math.max(...b),shade,dir,...base)})
 })
}
for(let x=-7;x<=6;x++)for(let z=-6;z<=5;z++){
 const r=Math.hypot((x+.5)/6.65,(z+.5)/5.35)
 if(r>1+rand()*.12-.055)continue
 const level=x<=-2&&z<1&&r<.89?1:0
 const bottom=-Math.round(1.28+(1-r)*4.5+rand()*1.35)
 heights.set(x+','+z,level)
 for(let y=bottom;y<level;y++){
  const mat=y===level-1?'grass':y>=level-2-rand()*1.35?'earth':y< -4.5?'slate':'rock'
  cube(x,y,z,mat)
 }
}
for(const [x,z] of [[-1,1],[-2,1],[-1,2],[-2,2],[-2,3],[-1,3],[-1,4],[0,4],[0,3],[0,2]]){
 if(heights.has(x+','+z))cube(x,-1,z,'pond')
}
for(let x=-1;x<1;x++){
 const edge=heights.has(x+',5')?6:5
 if(edge===6)cube(x,-1,5,'pond')
 box(x,-5.9+(x?.45:0),edge-.09,1,5.9-(x?.45:0),.39,'fall')
 for(let i=0;i<11;i++)box(x+rand(),-5.1-rand()*1.65,edge+rand()*.5,.09,.12+rand()*.25,.095,rand()<.5?'a8efff':'58bfff')
}
// Oak trunk, a stepped canopy and a few exposed branches.
for(let y=1;y<5;y++)cube(-4,y,-1,'wood')
cube(-3,3,-1,'wood');cube(-3,4,-1,'wood');cube(-4,3,-2,'wood')
for(let y=4;y<=7;y++)for(let x=-6;x<=-2;x++)for(let z=-3;z<=1;z++){
 const r=Math.hypot(x+4,z+1)
 if(r>[2.33,2.75,2.07,1.18][y-4]+rand()*.47)continue
 if(!terrain.has(pos(x,y,z)))cube(x,y,z,y>=6||rand()<.26?'lime':'leaf')
}
for(const [x,y,z] of [[-6,3,0],[-2,3,-2],[-5,3,-3],[-3,3,1]])cube(x,y,z,'leaf')
for(const {x,y,z,mat} of terrain.values())box(x,y,z,1,1,1,mat,true)
// Little timber field station with a gable roof, glazed windows and chimney.
box(.1,0,-3.4,4,2.45,3.6,'board')
for(const x of [.02,3.8])for(const z of [-3.5,-.06])box(x,0,z,.35,2.55,.37,'wood')
for(let i=0;i<4;i++){
 const span=4-i*.98
 box(2.1-span/2,2.43+i*.44,-3.36,span,.45,3.52,'board')
}
for(let i=0;i<5;i++)for(const side of [-1,1]){
 const x=2.1+side*(2.4-i*.53)-.33
 box(x,2.15+i*.48,-3.95,.67,.52,4.74,'red')
 box(x,2.04+i*.48,.65,.69,.27,.19,'trim')
}
box(1.83,4.49,-4,.55,.33,4.89,'red')
box(2.92,3.1,-2.9,.72,1.99,.74,'rock');box(2.83,5.09,-2.99,.9,.19,.92,'slate')
for(let j=0;j<4;j++)box(3.08+j*.23,5.58+j*.51,-2.95-j*.14,.27+.06*j,.27+j*.05,.3+j*.06,'eef7fa')
box(.73,.01,.21,1.05,1.95,.1,'wood')
box(.86,.07,.32,.8,1.71,.05,'a65a2c');box(1.39,.81,.375,.125,.125,.08,'ffe286')
box(.57,0,.32,1.4,.18,.56,'rock')
function windowPane(x,y,z,s,side=false){
 const part=(u,v,f,w,h,d,m)=>side?box(x+f,y+v*s,z+u*s,d,h*s,w*s,m):box(x+u*s,y+v*s,z+f,w*s,h*s,d,m)
 part(0,0,0,1,1,.09,'613821');part(.09,.09,.1,.82,.82,.05,'ffdf73')
 part(.455,.05,.15,.09,.9,.07,'a55925');part(.05,.46,.15,.9,.09,.07,'a55925')
 part(-.09,-.06,.08,1.18,.13,.27,'wood')
}
windowPane(2.28,.78,.21,1.05);windowPane(1.78,2.81,.18,.64);windowPane(4.1,.8,-2.21,1.08,true)
for(const [x,z] of [[1,1],[2,1],[2,2],[2,3],[3,3]])box(x,.005,z,.94,.035,.93,'path')
function fence(x,z,n,axis){
 for(let i=0;i<n;i++){
  box(x+axis*i,0,z+(1-axis)*i,.2,.94,.2,'wood')
  if(i<n-1)for(const y of [.32,.65])box(x+axis*i+.04,y,z+(1-axis)*i+.04,axis||.12,.155,1-axis||.12,'board')
 }
}
fence(3.06,3.04,3,1);fence(5.06,.04,4,0);fence(-5.03,2.45,3,1)
function sprout(x,y,z,c){
 box(x,y,z,.085,.52,.085,'438129')
 box(x-.11,y+.14,z,.12,.15,.08,'5b9f2c')
 if(!c){box(x+.15,y,z-.1,.09,.33,.08,'75b636');return}
 box(x-.105,y+.45,z-.08,.32,.25,.24,c)
 box(x-.02,y+.62,z-.03,.14,.15,.14,c)
 box(x-.004,y+.48,z+.16,.12,.1,.04,'ffd746')
}
for(const [k,l] of heights){
 const [x,z]=k.split(',').map(Number)
 if(terrain.get(pos(x,l-1,z)).mat!=='grass'||x>=0&&x<5&&z<4||x===-4&&z===-1)continue
 if(rand()<.64)sprout(x+.15+rand()*.7,l,z+.13+rand()*.74,rand()<.52?null:['ff5040','fffce6','ffbd14','f979ad'][Math.floor(rand()*4)])
}
for(const [x,z] of [[1,3],[3,2],[4,1],[1,4],[-3,3],[-4,3],[-2,4]])sprout(x+.48,0,z+.35,x%2?'ff3b2e':'fffceb')
for(const [x,z] of [[-4,4],[-3,5],[2,5],[4,4],[6,2],[5,3],[-5,3]]){
 if(!heights.has(x+','+(z-1)))continue
 for(let j=0;j<1+rand()*5;j++)box(x+.14+j%2*.12,-.78-j*.47,z,.42,.49,.105,j%2?'579c2f':'448327')
}
for(const [x,y,z,s] of [[-8.9,-1.5,-2,.82],[7.8,-1,-1,.68],[7.3,-2.3,-.5,.38],[-5.6,-3.5,2.5,.5],[3.1,-5,0,.54],[-2,-6.65,1,.44]]){
 box(x,y,z,s,s,s,y>-2?'grass':'rock')
 if(y>-2){box(x+.07,y-s*.6,z+.07,s*.7,s*.6,s*.7,'earth');sprout(x+s*.48,y+s,z+s*.5,'ffda38')}
}
const initial=[.53,.40,1]
let [yaw,pitch,zoom]=initial
let W,H,frame,depth,scheduled=false
function render(){
 scheduled=false
 const ratio=Math.min(2,devicePixelRatio,1280/Math.max(canvas.clientWidth,canvas.clientHeight))
 const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
 if(!w||!h)return
 if(w!==W||h!==H){
  canvas.width=W=w;canvas.height=H=h
  frame=ctx.createImageData(W,H)
  depth=new Float32Array(W*H)
 }
 depth.fill(-Infinity)
 const color=new Uint32Array(frame.data.buffer)
 color.fill(0)
 const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch)
 const scale=Math.min(W/19.2,canvas.parentElement.clientHeight*ratio/17.6)*zoom
 const project=([x,y,z])=>[(c*x-s*z)*scale,((s*x+c*z)*b-y*a)*scale,(s*x+c*z)*a+y*b]
 for(const f of faces){
  if(project(f.normal)[2]<.001)continue
  let [x0,y0,z0]=project(f.base)
  x0+=W/2;y0+=H/2+.65*scale
  const [ux,uy,uz]=project(f.a),[vx,vy,vz]=project(f.b)
  const det=ux*vy-vx*uy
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
     depth[i]=z;color[i]=f.pixels[(v*f.H|0)*f.W+(u*f.W|0)]
    }
   }
  }
 }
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
})()
