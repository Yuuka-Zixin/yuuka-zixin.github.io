// Two low-resolution layers keep distant precipitation behind the island and
// nearby flakes in front of it. Neither layer intercepts a pointer event.
;(()=>{
 const root=document.documentElement,trigger=$('#weather'),picker=$('#forecast')
 const choices=all('[data-sky]'),motion=matchMedia('(prefers-reduced-motion: no-preference)')
 const sky=$('#distant').getContext('2d'),fore=$('#flurry').getContext('2d')
 const cycle=[['clear',55],['rain',28],['storm',16],['rain',14],['clear',48],['snow',38]]
 let animate=motion.matches
 let mode='auto',weather,step=0,elapsed=0,time=0,last=0,frame=0,view
 try{
  const pref=localStorage.getItem('zixin-weather')
  if(choices.some(b=>b.dataset.sky===pref))mode=pref
 }catch{}
 const nativePicker='showPopover' in picker
 const isOpen=()=>nativePicker?picker.matches(':popover-open'):!picker.hidden
 function closePicker(){
  if(nativePicker)picker.hidePopover()
  else picker.hidden=true
 }
 if(!nativePicker){
  picker.hidden=true
  trigger.onclick=()=>{
   picker.hidden=!picker.hidden
   position()
  }
  document.addEventListener('pointerdown',e=>{
   if(!picker.contains(e.target)&&!trigger.contains(e.target))closePicker()
  })
 }
 const paused=()=>document.hidden||panel.open||document.body.classList.contains('inside')
 function label(){
  const text=$('[data-sky="'+weather+'"] span').textContent
  $('#conditions').textContent=text
  trigger.title=trigger.ariaLabel=$('#weather-name').textContent+' · '+text+' [W]'
  $('#weather use').setAttribute('href','#wx-'+(weather==='clear'?'auto':weather))
  for(const choice of choices)choice.setAttribute('aria-pressed',String(choice.dataset.sky===mode))
 }
 function position(){
  if(!isOpen())return
  const r=trigger.getBoundingClientRect()
  const x=r.left>innerWidth/2?r.left-picker.offsetWidth-9:r.left
  const y=r.top>picker.offsetHeight+16?r.top-picker.offsetHeight-10:r.top
  picker.style.left=clamp(x,8,innerWidth-picker.offsetWidth-8)+'px'
  picker.style.top=clamp(y,8,innerHeight-picker.offsetHeight-8)+'px'
 }
 picker.addEventListener('beforetoggle',e=>{
  if(e.newState==='open')requestAnimationFrame(position)
 })
 for(const button of choices)button.onclick=()=>{
  mode=button.dataset.sky
  try{localStorage.setItem('zixin-weather',mode)}catch{}
  step=0
  change()
  closePicker()
  trigger.focus({preventScroll:true})
 }
 document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.repeat||panel.open)return
  if(e.key==='Escape'&&isOpen()){
   e.preventDefault();e.stopPropagation();closePicker();trigger.focus({preventScroll:true})
  }else if(e.key.toLowerCase()==='w'&&!document.body.classList.contains('inside')){
   trigger.click()
   if(isOpen())picker.querySelector('[aria-pressed=true]').focus()
  }else if(/^[1-9]$/.test(e.key)&&isOpen())closePicker()
 },true)
 new MutationObserver(label).observe(root,{attributeFilter:['lang']})

 // A transparent full-screen canvas still has to be blended at display
 // resolution. Fit each clear-weather canvas to the animated group instead.
 // Round up in tiles so a zoom doesn't reallocate storage on every frame.
 function patch(ctx,x,y,width,height){
  const el=ctx.canvas
  const cw=Math.ceil(width/64)*64,ch=Math.ceil(height/64)*64
  if(el.width!==cw||el.height!==ch){
   el.width=cw;el.height=ch
   el.style.width=100*cw/w+'%'
   el.style.height=100*ch/h+'%'
  }
  if(el.hidden)el.hidden=false
  el.style.transform='translate3d('+100*x/cw+'%,'+100*y/ch+'%,0)'
  ctx.setTransform(1,0,0,1,-x,-y)
 }
 function resetLayers(){
  for(const {ctx} of layers){
   const el=ctx.canvas
   el.removeAttribute('style')
   el.hidden=weather==='off'||weather==='clear'
   const width=el.hidden?1:w,height=el.hidden?1:h
   if(el.width!==width)el.width=width
   if(el.height!==height)el.height=height
   ctx.resetTransform()
  }
 }
 let w,h,n
 const particles=Array.from({length:920},()=>[Math.random(),Math.random(),Math.random(),Math.random()*6.28])
 const fract=x=>x-Math.floor(x)
 const dot=(ctx,x,y,s)=>ctx.fillRect(Math.round(x),Math.round(y),s,s)
 function resize(){
  const ratio=Math.min(1,Math.sqrt(840000/(innerWidth*innerHeight)))
  w=Math.round(innerWidth*ratio);h=Math.round(innerHeight*ratio)
  n=Math.max(90,Math.round(w*h/2100))
  if(weather){
   resetLayers()
   if(weather!=='off'&&weather!=='clear')seedPrecipitation()
  }
  position()
 }
 // The island publishes its projected trunk and pool when the camera changes.
 // No DOM measurements or hit testing are needed in the particle loop.
 let movingCamera=false,nextLayer=0
 window.islandWeather={
  camera(tree,pool,unit){view={tree,pool,unit}},
  moving(active){movingCamera=active}
 }
 function hideSky(){
  if(!sky.canvas.hidden)sky.canvas.hidden=true
 }
 function birds(){
  const t=time%24
  if(t>16){hideSky();return}
  const scale=Math.max(1,Math.round(Math.min(w,h)/470))
  patch(sky,Math.floor(w*(1.08-.076*t))-8*scale,Math.floor(.1*h)-22*scale,50*scale,Math.ceil(.11*h)+44*scale)
  sky.fillStyle='#343143'
  for(let i=0;i<5;i++){
   const x=Math.round(w*(1.08-.076*t)+[0,19,34,13,27][i]*scale)
   const y=Math.round(h*(.155+.036*Math.sin(.3*t)+.012*Math.sin(t+i))+[0,6,11,-7,-16][i]*scale)
   sky.globalAlpha=.78-i*.055
   const lift=Math.round(2*Math.sin(5*t+i*1.7))
   sky.fillRect(x-scale*2,y,scale*4,scale)
   for(let j=1;j<=3;j++)for(const sign of [-1,1])
    sky.fillRect(x+(sign*(j+1)-1)*scale,y+Math.round(lift*j/3)*scale,2*scale,scale)
  }
  sky.globalAlpha=1
 }
 function meteor(){
  const a=(time+13)%17
  if(a>1.45){hideSky();return}
  const x=w*(.74-.24*a),y=h*(.035+.19*a)
  patch(sky,Math.floor(x)-3,Math.floor(y-63*h/w)-3,86,Math.ceil(63*h/w)+9)
  for(let i=0;i<26;i++){
   sky.fillStyle=i?'#aadffe':'white'
   sky.globalAlpha=(1-i/26)*Math.sin(Math.PI*a/1.45)
   dot(sky,x+i*3,y-i*2.37*h/w,i?2:3)
  }
  sky.globalAlpha=1
 }
 function meadow(){
  if(!view)return
  const unit=view.unit*w
  if(night){
   const [u,v]=view.pool
   patch(fore,Math.floor(u*w-5.1*unit)-10,Math.floor(v*h-3.1*unit)-10,Math.ceil(10.2*unit)+20,Math.ceil(4.2*unit)+20)
   for(let i=0;i<19;i++){
    const [a,b,c,d]=particles[i],t=time*(.5+c*.56)+d
    const x=u*w+((a-.5)*9+Math.sin(t)*.54)*unit
    const y=v*h+((b-.5)*3.4-1.05+.29*Math.cos(1.3*t))*unit
    const power=(.5+.5*Math.sin(t*2.33))**2
    fore.fillStyle='#e0ff58'
    for(const size of [13,7,4]){
     fore.globalAlpha=power*(size===4 ? .26:.065)
     dot(fore,x-size/2,y-size/2,size)
    }
    fore.globalAlpha=.1+.9*power;fore.fillStyle='#fcffab';dot(fore,x-1,y-1,2)
   }
  }else{
   const [u,v]=view.tree
   patch(fore,Math.floor(u*w-2.5*unit)-6,Math.floor(v*h-.2*unit)-8,Math.ceil(7.7*unit)+22,Math.ceil(5.9*unit)+18)
   for(let i=0;i<8;i++){
    const [a,b,c,d]=particles[i],t=fract(time*(.105+.06*c)+a)
    const x=u*w+((b-.5)*3.5+t*2.6+Math.sin(d+t*11)*.7)*unit
    const y=v*h+(t*5.4+.18*Math.sin(d+t*16))*unit
    const s=Math.max(1,Math.min(4,Math.round(unit*.061)))
    fore.globalAlpha=Math.sin(Math.PI*t)*.94
    fore.fillStyle=i%3?'#d4da51':'#88af34'
    fore.fillRect(Math.round(x),Math.round(y),s*(1+Math.round(2*Math.abs(Math.sin(d+t*15)))),s)
    dot(fore,x+s,y-s,s)
   }
  }
  fore.globalAlpha=1
 }
 // Precompute fixed per-drop parameters. Bin the snow by opacity for
 // batching, and keep rain in two stroke paths, one per depth layer.
 const layers=[{ctx:sky,near:false},{ctx:fore,near:true}]
 function seedPrecipitation(){
  const snow=weather==='snow',storm=weather==='storm'
  const count=Math.round(n*(storm?2.2:snow ? .65:1.22))
  for(const layer of layers)layer.drops=[]
  for(let i=0;i<count;i++){
   const layer=layers[i%5===0?1:0],near=layer.near
   const [a,b,c,d]=particles[i]
   const speed=(snow?40:storm?705:540)*(.64+.64*c)*(near?1.23:.84)
   const size=near?3+Math.round(c):1+Math.round(c)
   layer.drops.push({x:a*(w+24),y:b*(h+38),speed,length:speed*.018,d,size,cross:near&&c>.65,alpha:Math.round(c*4)})
  }
  if(snow)for(const layer of layers)layer.drops.sort((a,b)=>a.alpha-b.alpha)
 }
 function precipitation(layer){
  const snow=weather==='snow',storm=weather==='storm'
  const gust=Math.sin(time*.7)*16
  const wind=storm ? .32 : .14
  for(let i=0;i<layers.length;i++){
   if(layer!==-1&&layer!==i)continue
   const {ctx,near,drops}=layers[i]
   ctx.clearRect(0,0,w,h)
   if(snow){
    ctx.fillStyle='#f7fdff'
    let opacity=-1
    for(const drop of drops){
     if(drop.alpha!==opacity){
      opacity=drop.alpha
      ctx.globalAlpha=(near ? .68:.34)+.0725*opacity
     }
     const x=Math.round((drop.x+Math.sin(drop.d+time*.95)*16-time*10)%(w+24))
     const y=Math.round((drop.y+time*drop.speed)%(h+38))-18
     const px=(x<0?x+w+24:x)-12
     ctx.fillRect(px,y,drop.size,drop.size)
     if(drop.cross){
      ctx.fillRect(px-2,y+1,drop.size+4,2)
      ctx.fillRect(px+1,y-2,2,drop.size+4)
     }
    }
   }else{
    ctx.strokeStyle=night?'#a3cdff':'#d8efff'
    ctx.lineWidth=near?1.55:1
    ctx.globalAlpha=near ? .56:.32
    ctx.beginPath()
    for(const drop of drops){
     const offset=time*drop.speed
     const tx=(drop.x-offset*wind-gust)%(w+24)
     const x=(tx<0?tx+w+24:tx)-12,y=(drop.y+offset)%(h+38)-18
     ctx.moveTo(x,y);ctx.lineTo(x-wind*drop.length,y+drop.length)
    }
    ctx.stroke()
   }
   ctx.globalAlpha=1
  }
 }
 // Thunder uses the existing opt-in sound switch.
 let rumble,noise
 function thunder(){
  if(!audio||ac?.state!=='running')return
  if(!noise){
   noise=ac.createBuffer(1,Math.round(ac.sampleRate*2.7),ac.sampleRate)
   const data=noise.getChannelData(0)
   for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  }
  const source=ac.createBufferSource(),low=ac.createBiquadFilter(),level=ac.createGain()
  const start=ac.currentTime+.55
  source.buffer=noise
  low.type='lowpass';low.frequency.value=155
  level.gain.setValueAtTime(0,start)
  level.gain.linearRampToValueAtTime(.52,start+.24)
  level.gain.exponentialRampToValueAtTime(.001,start+2.65)
  source.connect(low).connect(level).connect(ac.destination)
  source.start(start);rumble=source
 }
 $('#audio').addEventListener('click',()=>{if(!audio)rumble?.stop()})
 // A single dim pulse localized to the distant cloud, never a full-screen flash.
 function lightning(){
  const t=(elapsed+7)%10
  if(t>.86)return
  let x=(.48+.39*Math.abs(Math.sin(Math.floor((elapsed+7)/10)*21.8+3.32)))*w
  const glow=sky.createRadialGradient(x,h*.18,0,x,h*.18,h*.4)
  glow.addColorStop(0,'#d2ebff99');glow.addColorStop(1,'#979eff00')
  sky.globalAlpha=Math.sin(Math.PI*t/.86)
  sky.fillStyle=glow;sky.fillRect(0,0,w,h)
  sky.strokeStyle='#e0f4ff';sky.lineWidth=2
  sky.beginPath();sky.moveTo(x,0)
  for(let j=0;j<16;j++){
   x+=h*(j%4===3 ? .026:-.016+Math.cos(j*15.8)*.021)
   const y=(j+1)*h*.028
   sky.lineTo(x,y)
   if(j===5||j===9){
    sky.lineTo(x+h*.05,y+h*.042);sky.lineTo(x+h*.041,y+h*.05);sky.lineTo(x+h*.069,y+h*.092);sky.moveTo(x,y)
   }
  }
  sky.stroke();sky.globalAlpha=1
 }
 function draw(layer=-1){
  if(weather==='off')return
  if(weather==='clear'){
   for(const {ctx} of layers){
    if(ctx.canvas.hidden)continue
    ctx.resetTransform()
    ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
   }
   if(!animate)return
   if(night)meteor();else birds()
   meadow()
  }else{
   precipitation(layer)
   if(layer!==1&&weather==='storm'&&animate)lightning()
  }
 }
 function tick(now){
  frame=requestAnimationFrame(tick)
  const dt=last?Math.min(.15,(now-last)/1000):0
  if(weather==='storm'&&elapsed%10<3&&elapsed%10+dt>=3)thunder()
  last=now;time+=dt;elapsed+=dt
  if(mode==='auto'&&elapsed>=cycle[step][1]){
   step=(step+1)%cycle.length
   change()
  }else{
   // Spread the two full-screen uploads over adjacent refreshes rather
   // than submitting both on one frame. Each uses the current simulation time.
   if(weather!=='clear'&&(movingCamera||root.dataset.pace)){
    draw(nextLayer)
    nextLayer=1-nextLayer
   }else draw()
  }
 }
 function playback(){
  cancelAnimationFrame(frame)
  last=0
  if(paused()){rumble?.stop();return}
  draw()
  if(weather!=='off'&&animate)frame=requestAnimationFrame(tick)
 }
 function change(){
  rumble?.stop()
  elapsed=0
  weather=mode==='auto'?cycle[step][0]:mode
  resetLayers()
  if(weather!=='clear'&&weather!=='off')seedPrecipitation()
  root.dataset.weather=weather
  label()
  window.dispatchEvent(new Event('weatherchange'))
  playback()
 }
 window.addEventListener('resize',()=>{resize();playback()})
 document.addEventListener('visibilitychange',playback)
 motion.addEventListener('change',event=>{animate=event.matches;playback()})
 new MutationObserver(playback).observe(panel,{attributeFilter:['open']})
 new MutationObserver(playback).observe(document.body,{attributeFilter:['class']})
 resize()
 change()
})()
