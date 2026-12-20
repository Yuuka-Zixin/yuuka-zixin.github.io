(()=>{
// Rasterize these infrequently updated canvases into the page's static
// backing store. Keeping them GPU-backed adds viewport-sized layers.
const title=document.querySelector('#wordmark'),ink=title.getContext('2d',{willReadFrequently:true})
const glyphs={
 Z:['1111111','1111111','0000111','0001110','0011100','0111000','1110000','1111111','1111111'],
 I:['1111','1111','0110','0110','0110','0110','0110','1111','1111'],
 X:['1100011','1100011','1110111','0111110','0011100','0111110','1110111','1100011','1100011'],
 N:['1100011','1110011','1110011','1111011','1111111','1101111','1100111','1100111','1100011'],
 H:['1100011','1100011','1100011','1111111','1111111','1100011','1100011','1100011','1100011'],
 U:['1100011','1100011','1100011','1100011','1100011','1100011','1100011','1111111','0111110']
}
let seed=74
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
let dx=1
const tiles=[]
for(const ch of 'ZIXIN ZHU'){
 if(ch===' '){dx+=2.6;continue}
 glyphs[ch].forEach((row,y)=>[...row].forEach((v,x)=>{if(v==='1')tiles.push([Math.round((dx+x)*10),y*10+10])}))
 dx+=glyphs[ch][0].length+1
}
title.width=Math.round(dx*10);title.height=132
const rect=(color,x,y,w,h)=>{ink.fillStyle=color;ink.fillRect(x,y,w,h)}
for(const [x,y] of tiles)rect('#19222a',x-6,y-6,22,44)
for(const [x,y] of tiles)rect('#454954',x,y+9,10,23)
for(const [x,y] of tiles)rect('#828690',x,y+5,10,19)
for(const [x,y] of tiles)rect('#f9fbf5',x,y,10,12)
for(const [x,y] of tiles){
 const val=Math.floor(242-y*.47-rand()*12)
 rect('rgb('+val+','+(val+1)+','+(val+3)+')',x,y+3,10,10)
 if(rand()<.45)rect('rgba(65,68,77,.17)',x+Math.floor(rand()*3)*3,y+3+Math.floor(rand()*2)*4,3+Math.round(rand())*3,3)
 if(rand()<.28)rect('rgba(255,255,255,.5)',x,y+4,4,3)
}
const bg=document.querySelector('#vista'),g=bg.getContext('2d',{willReadFrequently:true})

function atmosphere(w,h){
 const night=document.body.classList.contains('night')
 if(night){
  for(let j=0;j<1050;j++){
   const x=rand()*w,y=rand()*h*.58,r=.4+rand()**6*1.9
   g.fillStyle='rgba(223,242,255,'+(.28+rand()*.72)+')'
   g.fillRect(x,y,r,r)
   if(r>2.1){
    g.fillStyle='#c0e9ff84'
    g.fillRect(x-3,y+.5,8,1);g.fillRect(x+.5,y-3,1,8)
   }
  }
 }
 const poly=(points,style)=>{
  g.fillStyle=style;g.beginPath()
  for(const [x,y] of points)g.lineTo(x,y)
  g.closePath();g.fill()
 }
 const P=(x,y,z)=>[w*.53+865*x/z,h*.56-865*y/z]
 const clouds=[]
 for(let i=0;i<83;i++){
  const z=14+rand()**1.25*111,x=(rand()-.5)*z*2.1
  const width=1.7+rand()*5,height=.38+rand()*.92
  if(Math.abs((x+3)/z)<.23&&z<42)continue
  for(let j=0;j<1+Math.floor(rand()*4);j++){
   clouds.push([x+j*width*.71,8+rand()*.44,z+Math.floor(rand()*3)*2.5,width,height*(.6+rand()*.7)])
  }
 }
 clouds.sort((a,b)=>b[2]-a[2])
 for(const [x,y,z,l,k] of clouds){
  const t=x+l,b=z+2.9
  const A=P(x,y,z),B=P(t,y,z),C=P(t,y,b),D=P(x,y,b),E=P(x,y+k,z),F=P(t,y+k,z)
  const hot=Math.max(0,1-Math.abs((x+t)*.5/z)*1.4)
  g.globalAlpha=(night ? .65:.97)*Math.min(.98,1.27-z*.0085)
  const underside=g.createLinearGradient(...A,...D)
  underside.addColorStop(0,night?'#2d436b':'#b798a6')
  underside.addColorStop(1,night?'#5678aa':hot>.45?'#ffd8ad':'#edbba9')
  const wall=g.createLinearGradient(...E,...A)
  wall.addColorStop(0,night?'#7aa3ce':hot>.44?'#fff5c5':'#ffdbbd')
  wall.addColorStop(.26,night?'#405c8d':'#ffcaab')
  wall.addColorStop(1,night?'#203761':hot>.5?'#f1b099':'#b898a9')
  poly([A,B,C,D],underside)
  poly([A,E,F,B],wall)
  if(x>0)poly([A,E,P(x,y+k,b),D],night?'#7194c5':'#ffe4b1')
  if(t<0)poly([B,F,P(t,y+k,b),C],night?'#7194c5':'#ffe4b1')
 }
 g.globalAlpha=1
}

// Bake the blur and distance fade once per sky change. Keeping CSS masks
// on two viewport-sized layers forces the compositor to blend them on
// every frame, even when all that changed was the island's orientation.
function soften(canvas,radius,start,end,reverse=false){
 const w=canvas.width,h=canvas.height
 const ctx=canvas.getContext('2d')
 ctx.save()
 if('filter' in ctx){
  ctx.filter='blur('+radius+'px)'
  ctx.globalCompositeOperation='copy'
  ctx.drawImage(canvas,0,0)
  ctx.filter='none'
 }
 const fade=ctx.createLinearGradient(0,0,0,h)
 fade.addColorStop(start,reverse?'black':'transparent')
 fade.addColorStop(end,reverse?'transparent':'black')
 ctx.globalCompositeOperation='destination-in'
 ctx.fillStyle=fade
 ctx.fillRect(0,0,w,h)
 ctx.restore()
}
const valley=document.querySelector('.valley')
const landscape=document.createElement('canvas')
landscape.setAttribute('aria-hidden','true')
valley.append(landscape)
const photos=new Map()
let lastSky
async function backdrop(night){
 const key=night?'moon':'day'
 if(!photos.has(key)){
  const img=new Image()
  img.src='river-'+key+'.webp?v=dawn1'
  photos.set(key,img)
 }
 const img=photos.get(key)
 try{await img.decode()}catch{return}
 if(lastSky!==key)return
 landscape.width=1440;landscape.height=810
 landscape.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0,1440,810)
 soften(landscape,night?2.4:2.8,.33,.5)
 valley.classList.add('ready')
}
function scenery(){
 const night=document.body.classList.contains('night'),flat=document.body.classList.contains('flat')
 const key=flat?'flat'+night:night?'moon':'day'
 if(lastSky===key)return
 lastSky=key
 if(!flat)backdrop(night)
 else valley.classList.remove('ready')
 seed=782
 const W=bg.width=1440,H=850
 bg.height=flat?H:Math.ceil(H*.55)
 if(!flat){
  atmosphere(W,H)
  soften(bg,.75,.3,.55,true)
  return
 }
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
 if(document.body.classList.contains("night"))for(let i=0;i<240;i++)rect(rand()*W,rand()*.72*H,2,2,"rgba(255,255,255,.85)")
 const poly=(pts,c)=>{g.beginPath(); for(const [x,y] of pts)g.lineTo(x,y);g.closePath();g.fillStyle=c;g.fill()}
 // Project thin clouds toward a common horizon, with the undersides in shade.
 const point=(x,y,z)=>[720+840*x/z,479-840*y/z]
 for(let z=113;z>6;z-=4){
  if(z<16)continue
  const offset=rand()*3
  for(let x=-z;x<=z;x+=3){
   if(rand()>(z>40 ? .17:.24))continue
   const a=x+offset,b=a+3+3*Math.floor(3*rand()),d=z+3
   const p=point(a,8,z),q=point(b,8,z),r=point(b,8,d),t=point(a,8,d)
   const f=point(a,8.25,z),k=point(b,8.25,z)
   poly([p,q,r,t],'#ccd9ed');poly([p,f,k,q],'#ffffff')
   if(a>0)poly([p,t,point(a,8.25,d),f],'#e4ecfc')
   if(b<0)poly([q,r,point(b,8.25,d),k],'#e4ecfc')
  }
 }
}
new MutationObserver(scenery).observe(document.body,{attributes:true,attributeFilter:["class"]})
scenery()
})()
