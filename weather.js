// Two low-resolution layers keep distant precipitation behind the island and
// nearby flakes in front of it. Neither layer intercepts a pointer event.
;(()=>{
 const root=document.documentElement,trigger=$('#weather'),picker=$('#forecast')
 const choices=all('[data-sky]'),motion=matchMedia('(prefers-reduced-motion: no-preference)')
 const sky=$('#distant').getContext('2d'),fore=$('#flurry').getContext('2d')
 const cycle=[['clear',55],['rain',28],['storm',16],['rain',14],['clear',48],['snow',38]]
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

 let w,h,n
 const particles=Array.from({length:920},()=>[Math.random(),Math.random(),Math.random(),Math.random()*6.28])
 const fract=x=>x-Math.floor(x)
 const dot=(ctx,x,y,s)=>ctx.fillRect(Math.round(x),Math.round(y),s,s)
 function resize(){
  const ratio=Math.min(1,Math.sqrt(840000/(innerWidth*innerHeight)))
  w=Math.round(innerWidth*ratio);h=Math.round(innerHeight*ratio)
  for(const ctx of [sky,fore]){ctx.canvas.width=w;ctx.canvas.height=h}
  n=Math.max(90,Math.round(w*h/2100))
  position()
 }
 // The island publishes its projected trunk and pool when the camera changes.
 // No DOM measurements or hit testing are needed in the particle loop.
 window.islandWeather={camera(tree,pool,unit){view={tree,pool,unit}}}
 function birds(){
  const t=time%24
  if(t>16)return
  const scale=Math.max(1,Math.round(Math.min(w,h)/470))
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
  if(a>1.45)return
  const x=w*(.74-.24*a),y=h*(.035+.19*a)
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
 function precipitation(){
  const snow=weather==='snow',storm=weather==='storm'
  const gust=Math.sin(time*.7)*16
  const wind=storm ? .32 : .14
  const count=Math.round(n*(storm?2.2:snow ? .65:1.22))
  for(const ctx of [sky,fore]){
   const near=ctx===fore
   ctx.fillStyle=snow?'#f7fdff':'#d0eaff'
   ctx.strokeStyle=night?'#a3cdff':'#d8efff'
   ctx.lineWidth=near?1.55:1
   ctx.globalAlpha=near ? .56:.32
   ctx.beginPath()
   for(let i=near?0:1;i<count;i+=near?5:1){
    if(!near&&i%5===0)continue
    const [a,b,c,d]=particles[i]
    const speed=(snow?40:storm?705:540)*(.64+.64*c)*(near?1.23:.84)
    const y=fract(b+time*speed/(h+38))*(h+38)-18
    const drift=snow?Math.sin(d+time*.95)*16-time*10:-time*speed*wind-gust
    const x=fract(a+drift/(w+24))*(w+24)-12
    if(snow){
     const s=near?3+Math.round(c):1+Math.round(c)
     ctx.globalAlpha=(near ? .68:.34)+.29*c
     dot(ctx,x,y,s)
     if(near&&c>.65){
      ctx.globalAlpha=.56;ctx.fillRect(x-2,y+1,s+4,2);ctx.fillRect(x+1,y-2,2,s+4)
     }
    }else{
     const length=speed*.018
     ctx.moveTo(x,y);ctx.lineTo(x-wind*length,y+length)
    }
   }
   if(!snow)ctx.stroke()
   ctx.globalAlpha=1
  }
 }
 // Thunder uses the existing opt-in sound switch.
 let rumble
 function thunder(){
  if(!audio||ac?.state!=='running')return
  const noise=ac.createBuffer(1,Math.round(ac.sampleRate*2.7),ac.sampleRate)
  const data=noise.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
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
 function draw(){
  sky.clearRect(0,0,w,h);fore.clearRect(0,0,w,h)
  if(weather==='off')return
  if(weather==='clear'){
   if(!motion.matches)return
   if(night)meteor();else birds()
   meadow()
  }else{
   precipitation()
   if(weather==='storm'&&motion.matches)lightning()
  }
 }
 function tick(now){
  frame=requestAnimationFrame(tick)
  if(last&&now-last<(weather==='clear'?47:31))return
  const dt=last?Math.min(.15,(now-last)/1000):0
  if(weather==='storm'&&elapsed%10<3&&elapsed%10+dt>=3)thunder()
  last=now;time+=dt;elapsed+=dt
  if(mode==='auto'&&elapsed>=cycle[step][1]){
   step=(step+1)%cycle.length
   change()
  }else draw()
 }
 function playback(){
  cancelAnimationFrame(frame)
  last=0
  if(paused()){rumble?.stop();return}
  draw()
  if(weather!=='off'&&motion.matches)frame=requestAnimationFrame(tick)
 }
 function change(){
  rumble?.stop()
  elapsed=0
  weather=mode==='auto'?cycle[step][0]:mode
  root.dataset.weather=weather
  label()
  window.dispatchEvent(new Event('weatherchange'))
  playback()
 }
 window.addEventListener('resize',()=>{resize();playback()})
 document.addEventListener('visibilitychange',playback)
 motion.addEventListener('change',playback)
 new MutationObserver(playback).observe(panel,{attributeFilter:['open']})
 new MutationObserver(playback).observe(document.body,{attributeFilter:['class']})
 resize()
 change()
})()
