(()=>{
const title=document.querySelector('#wordmark'),ink=title.getContext('2d')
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
const bg=document.querySelector('#vista'),g=bg.getContext('2d')

function scenery(){
 seed=782
 const W=bg.width=1440,H=bg.height=850
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
 if(document.body.classList.contains("night"))for(let i=0;i<240;i++)rect(rand()*W,rand()*.72*H,2,2,"rgba(255,255,255,.85)")
 const poly=(pts,c)=>{g.beginPath(); for(const [x,y] of pts)g.lineTo(x,y);g.closePath();g.fillStyle=c;g.fill()}
 // Project thin clouds toward a common horizon, with the undersides in shade.
 const point=(x,y,z)=>[720+840*x/z,479-840*y/z]
 for(let z=113;z>6;z-=4){
  if(z<16)continue
  const offset=rand()*3
  for(let x=-z;x<=z;x+=3){
   if(rand()>(z>40?.17:.24))continue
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
