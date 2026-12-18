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
 seed=863
 const W=bg.width=Math.round(innerWidth/3), H=bg.height=Math.round(innerHeight/3)
 const fill=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
 // A distant valley, with its ridges separated by bands of sky haze.
 const noise=(x,k)=>Math.cos(x*.057+k)*2+Math.sin(x*.114+k)*1.8+Math.cos(x*.029)*3
 for(let i=0;i<180;i++)fill("rgba(255,255,255,.9)",rand()*W,rand()*.75*H,1,1)
 for(const [layer,base,amp,c,side,tip] of [
 [0,.82,.29,'#9fcbea','#8cbee3','#d7eff8'],[1,.87,.22,'#83bde0','#74b2d5','#c5e5ee'],
 [2,.93,.19,'#68abcd','#589dbe','#87c1d7'],[3,1,.2,'#488da9','#367e9d','#62a4b5'],
 [4,1.09,.22,'#28748a','#205e7e','#478f9c']]){
  for(let x=0;x<W;x+=3){
   const u=x/W,edge=Math.abs(u-.5)*2
   const crest=.64+.36*Math.cos(u*26+layer*4)
   const y=Math.floor((H*(base-amp*edge*crest)+noise(x,layer)*1.4)/3)*3
   fill(c,x,y,3,H-y);fill(tip,x,y,3,2)
   if(rand()<.44)fill(side,x,y+2,3,rand()*20+6)
   if(layer>=2&&rand()<.6){
    const m=layer-1,top=y-(2+rand()*5)*m
    fill(side,x+1,top,1,y-top+2)
    for(let j=1;j<=3;j++)fill(rand()<.7?c:side,x+1-j*m/2,top+j*m,j*m,m+1)
   }
  }
 }
}
scenery();window.addEventListener('resize',scenery)
})()
