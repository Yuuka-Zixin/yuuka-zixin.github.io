// The browser and the offline texture baker visit the same faces in order.
// Lighting and biome tints are baked into the scene, not computed per frame.
function buildIsland(texture){
const faces=[], terrain=new Map(), heights=new Map()
let seed=23846
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const pos=(x,y,z)=>x+','+y+','+z
function cube(x,y,z,mat){terrain.set(pos(x,y,z),{x,y,z,mat})}
const leafy=mat=>mat==='leaf'||mat==='lime'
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
 const light=mat.length===6&&/^[a-f0-9]+$/.test(mat)?1:.98+rand()*.04
 sides.forEach(([normal,o,u,v,sh],dir)=>{
  if(dir===5)return
  const adjacent=grid&&terrain.get(pos(x+normal[0],y+normal[1],z+normal[2]))
  if(adjacent&&!leafy(adjacent.mat))return
  const axis=a=>a.map((n,i)=>n*size[i])
  const a=axis(u),b=axis(v)
  const base=axis(o).map((n,i)=>n+p[i])
  const shade=(mat==='fall'||mat==='pond'?0.5+sh*.52:sh)*light*(adjacent?.mat ? .71 : 1)
  faces.push({normal,base,a,b,...texture(mat,Math.max(...a),Math.max(...b),shade,dir,...base,heights)})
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
box(2.92,3.1,-2.9,.72,1.99,.74,'cobble');box(2.83,5.09,-2.99,.9,.19,.92,'slate')
for(let j=0;j<4;j++)box(3.08+j*.23,5.58+j*.51,-2.95-j*.14,.27+.06*j,.27+j*.05,.3+j*.06,'eef7fa')
box(.73,.01,.21,1.05,1.95,.1,'wood')
box(.80,.06,.32,.91,.92,.05,'door')
box(.80,.98,.32,.91,.91,.05,'doorTop')
box(.57,0,.32,1.4,.18,.56,'cobble')
function windowPane(x,y,z,s,side=false){
 const part=(u,v,f,w,h,d,m)=>side?box(x+f,y+v*s,z+u*s,d,h*s,w*s,m):box(x+u*s,y+v*s,z+f,w*s,h*s,d,m)
 part(0,0,0,1,1,.09,'trim');part(.09,.09,.1,.82,.82,.05,'glass')
 part(.455,.05,.15,.09,.9,.07,'board');part(.05,.46,.15,.9,.09,.07,'board')
 part(-.09,-.06,.08,1.18,.13,.27,'wood')
}
windowPane(2.28,.78,.21,1.05);windowPane(1.78,2.81,.18,.64);windowPane(4.1,.8,-2.21,1.08,true)
for(const [x,z] of [[1,1],[2,1],[2,2],[2,3],[3,3]])box(x,.005,z,.94,.035,.93,'path')
function fence(x,z,n,axis){
 for(let i=0;i<n;i++){
  box(x+axis*i,0,z+(1-axis)*i,.2,.94,.2,'board')
  if(i<n-1)for(const y of [.32,.65])box(x+axis*i+.04,y,z+(1-axis)*i+.04,axis||.12,.155,1-axis||.12,'board')
 }
}
fence(3.06,3.04,3,1);fence(5.06,.04,4,0);fence(-5.03,2.45,3,1)
const flowers={'ff5040':'poppy','fffce6':'daisy','ffbd14':'gold','f979ad':'aster','ff3b2e':'poppy','fffceb':'daisy','ffda38':'gold'}
function sprout(x,y,z,c){
 const mat=flowers[c]||'tuft'
 for(const sign of [-1,1]){
  faces.push({normal:[sign,0,-1],twoSided:true,base:[x-.48,y,z-sign*.48],a:[.96,0,sign*.96],b:[0,1,0],...texture(mat,1,1,sign===1 ? .97 : 1.08,2,x,y,z)})
 }
}
for(const [k,l] of heights){
 const [x,z]=k.split(',').map(Number)
 if(terrain.get(pos(x,l-1,z)).mat!=='grass'||x>=0&&x<5&&z<4||x===-4&&z===-1)continue
 if(rand()<.64)sprout(x+.15+rand()*.7,l,z+.13+rand()*.74,rand()<.52?null:['ff5040','fffce6','ffbd14','f979ad'][Math.floor(rand()*4)])
}
for(const [x,z] of [[1,3],[3,2],[4,1],[1,4],[-3,3],[-4,3],[-2,4]])sprout(x+.48,0,z+.35,x%2?'ff3b2e':'fffceb')
for(const [x,z] of [[-4,4],[-3,5],[2,5],[4,4],[6,2],[5,3],[-5,3]]){
 if(!heights.has(x+','+(z-1)))continue
 for(let j=0;j<1+rand()*5;j++)box(x+.04+j%2*.08,-.99-j*.81,z+.008,.86,.91,.015,'vine')
}
for(const [x,y,z,s] of [[-8.9,-1.5,-2,.82],[7.8,-1,-1,.68],[7.3,-2.3,-.5,.38],[-5.6,-3.5,2.5,.5],[3.1,-5,0,.54],[-2,-6.65,1,.44]]){
 box(x,y,z,s,s,s,y>-2?'grass':'rock')
 if(y>-2){box(x+.07,y-s*.6,z+.07,s*.7,s*.6,s*.7,'earth');sprout(x+s*.48,y+s,z+s*.5,'ffda38')}
}
return faces
}
