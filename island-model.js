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
function box(x,y,z,w,h,d,mat,grid=false,materials={}){
 const size=[w,h,d],p=[x,y,z]
 const light=mat.length===6&&/^[a-f0-9]+$/.test(mat)?1:.98+rand()*.04
 sides.forEach(([normal,o,u,v,sh],dir)=>{
  if(dir===5)return
  const adjacent=grid&&terrain.get(pos(x+normal[0],y+normal[1],z+normal[2]))
  if(adjacent&&!leafy(adjacent.mat))return
  const axis=a=>a.map((n,i)=>n*size[i])
  const a=axis(u),b=axis(v)
  const base=axis(o).map((n,i)=>n+p[i])
  const shade=sh*light*(adjacent?.mat ? .71 : 1)
  faces.push({normal,base,a,b,roomSurface:mat==="interior",...texture(materials[dir]||mat,Math.max(...a),Math.max(...b),shade,dir,...base,heights)})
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
// Carve a one-block-deep bed. Let the bank sides and the bed render
// through the water, instead of covering them with solid blue cubes.
const pool=[[-1,1],[-2,1],[-1,2],[-2,2],[-2,3],[-1,3],[-1,4],[0,4],[0,3],[0,2]]
for(const [x,z] of pool){
 terrain.delete(pos(x,-1,z))
 heights.delete(x+','+z)
}
seed=101473450 // Keep the oak independent of how the outlet is drawn.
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
// A hollow timber shell, including openings behind the top half of the door.
// Panes sit halfway through the walls, with a 2/16-block gap between faces.
const cabinStart=faces.length
function pane(x,y,z,side=false){
 const normal=side?[1,0,0]:[0,0,1],a=side?[0,0,1]:[1,0,0]
 for(const sign of [-1,1]){
  const base=[x,y,z].map((n,i)=>n+normal[i]*sign/16)
  faces.push({normal:normal.map(n=>sign*n),base,a,b:[0,1,0],
   ...texture('glass',1,1,1,side?0:2,...base)})
 }
}
// The inner walls and floor are in shade. The opposite wall is visible as
// the viewing angle changes, including through the cutouts in the oak door.
box(.10,0,-3.40,4,.07,3.6,'trim')
box(.35,.07,-3.14,3.5,.01,3.09,'interior')
box(.10,0,-3.40,4,2.45,.25,'board')
box(.10,0,-3.15,.25,2.45,3.1,'board')
box(.35,.07,-3.15,3.50,2.38,.01,'interior')
box(.35,.07,-3.14,.01,2.38,3.09,'interior')
const facadeStart=faces.length
// Front wall, with a one-block-wide door and a window beside it.
function front(x,y,w,h){box(x,y,-.05,w,h,.25,'board')}
front(.10,0,.65,2.45)
front(.75,2.08,1,.37)
front(1.75,0,.55,2.45)
front(2.30,0,1,.80)
front(2.30,1.80,1,.65)
front(3.30,0,.80,2.45)
pane(2.30,.80,.075)
// The outside left corner is the hinge. Both halves swing as one, just
// above the stone step. Always rotate from the original pose to avoid drift.
const hinge=.75,frontZ=.2,thickness=3/16,doorStart=faces.length
box(hinge,.08,frontZ-thickness,1,1,thickness,'door')
box(hinge,1.08,frontZ-thickness,1,1,thickness,'doorTop')
const leaf=faces.slice(doorStart)
const closed=leaf.map(f=>({...f}))
for(const f of leaf)f.door=true
// Include the whole opening and the cutouts in the moving panel for picking.
const opening={base:[hinge,.08,frontZ],normal:[0,0,1],a:[1,0,0],b:[0,2,0],pick:true}
const panel={...opening,twoSided:true}
faces.door={opening,panel,setAngle(angle){
 const c=Math.cos(angle),s=Math.sin(angle)
 const rotate=([x,y,z])=>[c*x-s*z,y,s*x+c*z]
 const point=([x,y,z])=>{
  const [u,v,w]=rotate([x-hinge,y,z-frontZ])
  return [u+hinge,v,w+frontZ]
 }
 leaf.forEach((f,i)=>{
  f.base=point(closed[i].base)
  for(const k of ['a','b','normal'])f[k]=rotate(closed[i][k])
 })
 panel.a=rotate(opening.a)
}}
box(.57,0,.2,1.4,.079,.68,'cobble')
// East wall.
box(3.85,0,-3.15,.25,2.45,.95,'board')
box(3.85,0,-2.20,.25,.80,1,'board')
box(3.85,1.80,-2.20,.25,.65,1,'board')
box(3.85,0,-1.20,.25,2.45,1.15,'board')
pane(3.975,.8,-2.2,true)
for(const x of [.02,3.8])for(const z of [-3.5,-.06])box(x,0,z,.35,2.55,.37,'wood')
// The attic has an actual recess behind its pane too.
box(.10,2.43,-3.36,4,.23,3.52,'board')
box(1.6,2.66,-3.09,1,.01,3,'interior')
for(const x of [1.60,2.59])box(x,2.67,-3.09,.01,1.06,3,'interior')
for(let i=0;i<4;i++){
 const span=4-i*.98,lo=2.1-span/2,y=2.43+i*.44
 if(i===3){box(lo,y,-3.36,span,.45,3.52,'board');continue}
 box(lo,y,-3.36,span,.45,.25,'board')
 box(lo,y,-3.11,span,.45,.02,'interior')
 for(const x of [lo,2.60])box(x,y,-3.09,(span-1)/2,.45,3.25,'board')
}
box(1.6,2.66,-.09,1,.07,.25,'board')
box(1.6,3.73,-.09,1,.08,.25,'board')
pane(1.60,2.73,.035)
for(let i=0;i<5;i++)for(const side of [-1,1]){
 const x=2.1+side*(2.4-i*.53)-.33
 box(x,2.15+i*.48,-3.95,.67,.52,4.74,'red')
 box(x,2.04+i*.48,.65,.69,.27,.19,'trim')
}
box(1.83,4.49,-4,.55,.33,4.89,'red')
box(2.92,3.1,-2.9,.72,1.99,.74,'cobble');box(2.83,5.09,-2.99,.9,.19,.92,'slate')
for(let j=0;j<4;j++)box(3.08+j*.23,5.58+j*.51,-2.95-j*.14,.27+.06*j,.27+j*.05,.3+j*.06,'eef7fa')
// A small workshop. The same room is seen through the windows and in the
// close-up. The framing below the floor is only exposed in the cutaway.
const workshopStart=faces.length
function station(x,z,front,side,top){
 box(x,.08,z,1,1,1,side,false,{1:top,2:front})
}
station(1.17,-3.10,'litFurnace','stoveSide','stoveTop')
station(2.17,-3.10,'benchFront','benchSide','benchTop')
station(.37,-2.09,'shelf','shelf','shelfTop')
box(1.45,.081,-1.75,2,.0625,1,'carpet')
const torchTips=[]
function wallTorch(x,y,z){
 const start=faces.length
 box(x-1/16,y,z-1/16,2/16,10/16,2/16,'torch')
 // Rotate the handle out from its wall anchor.
 const angle=Math.PI/8,cs=Math.cos(angle),sn=Math.sin(angle)
 const tilt=([u,v,w])=>[u,v*cs-w*sn,v*sn+w*cs]
 const origin=[x,y,z]
 for(let i=start;i<faces.length;i++){
  const f=faces[i]
  f.base=tilt(f.base.map((n,j)=>n-origin[j])).map((n,j)=>n+origin[j])
  for(const key of ['a','b','normal'])f[key]=tilt(f[key])
 }
 torchTips.push([x,y+.625*cs,z+.625*sn])
}
wallTorch(.91,1.32,-3.12)
wallTorch(3.28,1.32,-3.12)
faces.lights={torchTips,hearth:[1.67,.29,-2.08]}
const plinthStart=faces.length
box(.08,-.28,-3.42,4.04,.28,3.64,'trim')
for(const [x,z] of [[.02,-3.5],[3.8,-3.5],[.02,-.06]]){
 box(x,-.28,z,.35,2.83,.37,'wood')
}
box(.35,2.38,-3.43,3.45,.14,.35,'trim')
box(.02,2.38,-3.1,.35,.14,3.04,'trim')
const workshopEnd=faces.length
for(let i=cabinStart;i<workshopEnd;i++){
 const f=faces[i]
 f.cabin=true
 f.indoor=i>=workshopStart&&i<plinthStart||f.roomSurface
 f.room=i<facadeStart||i>=workshopStart
 f.cutawayOnly=i>=plinthStart
}

for(const [x,z] of [[1,1],[2,1],[2,2],[2,3],[3,3]])box(x,.005,z,.94,.035,.93,'path')
function fence(x,z,n,axis){
 for(let i=0;i<n;i++){
  box(x+axis*i,0,z+(1-axis)*i,.2,.94,.2,'board')
  if(i<n-1)for(const y of [.32,.65])box(x+axis*i+.04,y,z+(1-axis)*i+.04,axis||.12,.155,1-axis||.12,'board')
 }
}
fence(3.06,3.04,3,1);fence(5.06,.04,4,0);fence(-5.03,2.45,3,1)
seed=2282069129 // Preserve the original meadow placement.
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
// Solid neighbours contribute no air to a corner. Weight a level-eight
// source more heavily than running water to keep the pool nearly level.
function surfaceMesh(){
 const cells=new Map(),mesh=[]
 for(const [x,z] of pool)cells.set(x+','+z,z===4?7:8)
 for(const x of [-1,0])cells.set(x+',5',6)
 const corner=(x,z)=>{
  let weight=0,height=0
  for(const i of [x-1,x])for(const k of [z-1,z]){
   const n=cells.get(i+','+k)||0
   if(!n&&terrain.has(pos(i,-1,k)))continue
   const w=n===8?10:1
   height+=w*n/9;weight+=w
  }
  return -1+height/weight-.001
 }
 // Each vertex contains its position and texture coordinates in blocks.
 function quad(a,b,c,d,kind,normal){
  mesh.push({vertices:[a,b,c],kind,normal},{vertices:[a,c,d],kind,normal})
 }
 for(const key of cells.keys()){
  const [x,z]=key.split(',').map(Number)
  const vertex=(u,v)=>[x+u,corner(x+u,z+v),z+v,u,v]
  quad(vertex(0,0),vertex(1,0),vertex(1,1),vertex(0,1),z>=3?'run':'pool',[0,1,0])
 }
 // One full grid cell beyond the bank. The top and the vertical faces
 // share all edge vertices. Align the side texture to the world Y axis.
 function wall(x,z,X,Z,normal,base=-7){
  const v=(a,b,u,h)=>[a,h,b,u,-h]
  quad(v(x,z,0,corner(x,z)),v(X,Z,1,corner(X,Z)),v(X,Z,1,base),v(x,z,0,base),'fall',normal)
 }
 for(const x of [-1,0]){
  wall(x,6,x+1,6,[0,0,1])
  wall(x+1,5,x,5,[0,0,-1])
 }
 wall(-1,5,-1,6,[-1,0,0])
 wall(1,6,1,5,[1,0,0])
 return mesh
}
faces.water=surfaceMesh()
return faces
}
