// From the site root: install pngjs in a build directory and run this with
// NODE_PATH set to its node_modules. The browser needs only the finished PNG.
const fs=require('node:fs'),{PNG}=require('pngjs')
const source=PNG.sync.read(fs.readFileSync('island-surface.png'))
const tex=new Uint32Array(source.data.buffer,source.data.byteOffset,source.width*source.height)
const build=new Function(fs.readFileSync('island-model.js','utf8')+';return buildIsland')()
let n=2,count=0
const faces=build((mat,w,h)=>{
 const solid=/^[a-f0-9]{6}$/.test(mat)
 const W=solid?1:Math.max(1,Math.round(w*16)),H=solid?1:Math.max(1,Math.round(h*16))
 const id=count
 count+=W*H
 return {mat,id,W,H,start:tex[n++]&0xffffff}
})
if((tex[0]&0xffffff)!==faces.length)throw Error('Atlas mismatch')
const size=960,scale=size/22,depth=new Float32Array(size*size)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const unit=a=>a.map(x=>x/Math.hypot(...a))
const light=new Float32Array(count*3)
const visible=faces.filter(f=>!f.cutawayOnly&&!f.indoor&&!f.door&&f.mat!=='glass'&&f.mat!=='eef7fa')
for(const f of visible)f.N=unit(f.normal)
// Each sample is an orthographic depth map from a point on the sky.
// Leaves, flowers and vines cast their actual alpha silhouettes.
function sample(direction,channel,weight){
 const d=unit(direction),u=unit([d[2],0,-d[0]])
 const v=[u[2]*d[1],u[0]*d[2]-u[2]*d[0],-u[0]*d[1]]
 const project=a=>[dot(a,u)*scale,dot(a,v)*scale,dot(a,d)]
 depth.fill(-50)
 for(const f of visible){
  const [x,y,z]=project(f.base),[a,b,c]=project(f.a),[p,q,r]=project(f.b)
  const x0=x+size/2,y0=y+size/2,det=a*q-p*b
  f.s=[x0,y0,z,a,b,c,p,q,r]
  if(Math.abs(det)<.0001)continue
  const left=Math.floor(x0+Math.min(0,a)+Math.min(0,p)),right=Math.ceil(x0+Math.max(0,a)+Math.max(0,p))
  const top=Math.floor(y0+Math.min(0,b)+Math.min(0,q)),bottom=Math.ceil(y0+Math.max(0,b)+Math.max(0,q))
  for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
   const dx=i+.5-x0,dy=j+.5-y0,t=(dx*q-dy*p)/det,h=(dy*a-dx*b)/det
   if(t<0||t>=1||h<0||h>=1||!tex[f.start+Math.floor(t*f.W)+Math.floor(h*f.H)*f.W])continue
   const k=i+j*size
   depth[k]=Math.max(depth[k],z+t*c+h*r)
  }
 }
 for(const f of visible){
  const [x,y,z,a,b,c,p,q,r]=f.s
  const diffuse=dot(f.N,d)
  const foliage=f.mat==='lime'||f.mat==='leaf'||f.twoSided
  const intensity=foliage ? .38+.62*Math.abs(diffuse):Math.max(0,diffuse)
  if(!intensity)continue
  const bias=Math.min(.095,.017/Math.max(.01,Math.abs(diffuse)))
  for(let j=0;j<f.H;j++)for(let i=0;i<f.W;i++){
   const k=i+j*f.W
   if(!tex[f.start+k])continue
   const t=(i+.5)/f.W,h=(j+.5)/f.H
   const idx=Math.floor(x+t*a+h*p)+size*Math.floor(y+t*b+h*q)
   const lit=depth[idx]<=z+t*c+h*r+bias
   light[3*(f.id+k)+channel]+=weight*intensity*(lit?1:foliage ? .09:0)
  }
 }
}
const N=72,M=32
for(let i=0;i<N;i++){
 const y=(i+.5)/N,r=Math.sqrt(1-y*y),angle=i*2.399963
 sample([r*Math.cos(angle),y,r*Math.sin(angle)],1,2/N)
}
for(let i=0;i<M;i++){
 const t=i*2.399963,r=Math.sqrt((i+.5)/M)*.065
 sample([-.92,.82+r*Math.cos(t),.49+r*Math.sin(t)],0,1/M)
 sample([-.58,.93+r*Math.cos(t),-.46+r*Math.sin(t)],2,1/M)
}
const out=new PNG({width:512,height:Math.ceil(count/512)})
out.data.fill(255)
for(let i=0;i<count;i++)for(let c=0;c<3;c++)out.data[i*4+c]=Math.min(255,Math.round(light[i*3+c]*63)*4)
fs.writeFileSync('island-light.png',PNG.sync.write(out,{colorType:2}))
console.log('Baked sky, sunlight and moonlight for',count,'texels')
