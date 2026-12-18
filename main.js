const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const apps=all('.win'), desk=$('main'), mobile=matchMedia('(max-width:760px)')
const titleCN=document.title, cn=new Map(all('[data-en]').map(el=>[el,el.textContent]))
const labels=new Map(all('[data-label]').map(el=>[el,el.ariaLabel]))
const tr=(zh,us)=>english?us:zh, pix=id=>'<svg class="pix" aria-hidden="true"><use href="icons.svg#'+id+'"/></svg>'
let english=new URL(location.href).searchParams.get('lang')==='en',night=false,highest=1,drag=null
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)), pad=n=>String(n).padStart(2,'0')
const front=()=>apps.filter(w=>!w.hidden).sort((a,b)=>Number(b.style.zIndex)-Number(a.style.zIndex))[0]
function reflect(){
 const active=front()
 apps.forEach(w=>{
  const dock=$('#dock [data-open='+w.id+']')
  dock.classList.toggle('active',w===active)
  dock.classList.toggle('live',w.dataset.open==='1')
  dock.setAttribute('aria-pressed',String(w===active))
  w.inert=mobile.matches&&w!==active
  w.classList.toggle('behind',mobile.matches&&w!==active)
 })
 $('#desktop').textContent=active?tr('显示桌面','Desktop'):tr('恢复窗口','Restore')
}
function place(w,reset=false){
 if(mobile.matches||w.classList.contains('max')||w.hidden)return
 let x=parseFloat(w.style.left), y=parseFloat(w.style.top)
 const W=desk.clientWidth,H=desk.clientHeight,ww=w.offsetWidth,hh=w.offsetHeight
 if(reset||!Number.isFinite(x)){
  x=w.id==='about'? Math.max(24,W*.086):Math.min(W-ww-35,W*.49)
  if(w.id==='lab')x=(W-ww)*.57
 }
 if(reset||!Number.isFinite(y))y=(H-hh)*(w.id==='about'?.48:.5)
 w.style.left=Math.round(clamp(x,10,W-ww-12))+'px'
 w.style.top=Math.round(clamp(y,10,H-hh-10))+'px'
}
function focusWin(w){
 if(w!==front()||!w.style.zIndex)w.style.zIndex=++highest
 reflect()
}
function show(w,focus=true){
 const restarting=w.dataset.open!=='1'
 const hidden=w.hidden
 w.dataset.open='1';w.hidden=false
 if(hidden){w.classList.remove('appear');void w.offsetWidth;w.classList.add('appear')}
 w.style.zIndex=++highest
 reflect()
 place(w,restarting)
 if(focus)w.focus({preventScroll:true})
}
function hide(w,close){
 w.hidden=true
 if(close){
  w.dataset.open='0';w.classList.remove('max')
  w.querySelector('.body').scrollTop=0
  if(w.id==='cv'){$('.preview').scrollTo(0,0);setZoom(false)}
  if(w.id==='lab')resetGame()
  if(w.id==='research')all('.expand[aria-expanded="true"]').forEach(b=>b.click())
  setControls(w)
 }
 reflect()
 if(front())front().focus({preventScroll:true})
 else $('#dock [data-open='+w.id+']').focus({preventScroll:true})
}
function maximize(w){
 w.classList.toggle('max');place(w);setControls(w)
}
const paths=['M4 17h16','M5 5h14v14H5z','M5 5l14 14M19 5 5 19']
function setControls(w){
 const max=w.classList.contains('max')
 const names=[tr('最小化','Minimize'),max?tr('还原','Restore'):tr('最大化','Maximize'),tr('关闭','Close')]
 w.querySelectorAll('.cap button').forEach((b,i)=>{
  b.title=b.ariaLabel=names[i]
  b.querySelector('path').setAttribute('d',i===1&&max?'M4 8h12v12H4zM8 8V4h12v12h-4':paths[i])
 })
}
for(const w of apps){
 w.tabIndex=-1
 w.setAttribute('aria-labelledby',w.id+'-name')
 const cap=document.createElement('div');cap.className='cap'
 cap.innerHTML=pix(w.id)+'<span id="'+w.id+'-name"></span>'+paths.map(d=>'<button><svg viewBox="0 0 24 24"><path d="'+d+'"/></svg></button>').join('')
 w.prepend(cap)
 const dock=document.createElement('button')
 dock.dataset.open=w.id;dock.innerHTML=pix(w.id)+'<span></span>'
 $('#dock').append(dock)
 const [min,max,close]=cap.querySelectorAll('button')
 min.onclick=()=>hide(w,false);max.onclick=()=>maximize(w);close.onclick=()=>hide(w,true)
 cap.ondblclick=e=>{if(!e.target.closest('button'))maximize(w)}
 w.addEventListener('pointerdown',()=>focusWin(w))
 w.addEventListener('focusin',()=>{if(!w.hidden)focusWin(w)})
 cap.onpointerdown=e=>{
  if(e.button!==0||mobile.matches||e.target.closest('button')||w.classList.contains('max'))return
  drag={id:e.pointerId,w,x:e.clientX-w.offsetLeft,y:e.clientY-w.offsetTop}
  cap.setPointerCapture(e.pointerId)
 }
 cap.onpointermove=e=>{
  if(!drag||drag.w!==w||drag.id!==e.pointerId)return
  w.style.left=(e.clientX-drag.x)+'px';w.style.top=(e.clientY-drag.y)+'px';place(w)
 }
 cap.onlostpointercapture=()=>drag=null
}
all('[data-open]').forEach(b=>b.onclick=()=>{
 const w=document.getElementById(b.dataset.open)
 if(b.parentElement.id==='dock'&&w===front())hide(w,false)
 else show(w)
 if(b.classList.contains('note'))$('.papers').scrollTop=0
})
let previous=[]
$('#desktop').onclick=()=>{
 if(front()){
  previous=apps.filter(w=>!w.hidden).sort((a,b)=>a.style.zIndex-b.style.zIndex)
  previous.forEach(w=>w.hidden=true);reflect()
 }else{
  const last=previous.filter(w=>w.dataset.open==='1')
  ;(last.length?last:[$('#about')]).forEach(w=>show(w,false))
 }
}
all('.expand').forEach(b=>b.onclick=()=>{
 const p=document.getElementById(b.getAttribute('aria-controls'))
 p.hidden=!p.hidden;b.setAttribute('aria-expanded',String(!p.hidden))
 if(!p.hidden)p.scrollIntoView({block:'nearest'})
})
function setZoom(on){
 $('.preview').classList.toggle('zoom',on)
 $('#zoom').textContent=on?tr('适应宽度','Fit'):tr('放大','Zoom')
}
$('#zoom').onclick=()=>setZoom(!$('.preview').classList.contains('zoom'))
window.addEventListener('resize',()=>{reflect();apps.forEach(w=>place(w))})
let talkTimer,hello=0
function sayHi(){
 const sayings=[tr('你好呀，欢迎来我的桌面！','Hello! Welcome to my desk!'),tr('试试下方的「抓方块」吧！','Try Robo Claw in the dock!'),tr('点月亮，看看夜晚的海。','Try the moon for a night view.'),tr('喵！','Meow!')]
 const bubble=$('.friend span')
 bubble.textContent=sayings[hello++%sayings.length];bubble.hidden=false
 $('.avatar').classList.add('hi')
 clearTimeout(talkTimer)
 talkTimer=setTimeout(()=>{bubble.hidden=true;$('.avatar').classList.remove('hi')},2600)
}
$('.friend').onclick=$('.avatar').onclick=sayHi
let offset=0
const calendar=$('#calendar')
function clock(){
 const d=new Date(), start=new Date(d.getFullYear(),d.getMonth()+offset,1)
 const date=english?d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}):`${d.getMonth()+1}月${d.getDate()}日 周${'日一二三四五六'[d.getDay()]}`
 $('#clock').innerHTML='<span>'+date+'</span><b>'+pad(d.getHours())+':'+pad(d.getMinutes())+'</b>'
 $('#clock').ariaLabel=tr('日历 ','Calendar ')+date+' '+pad(d.getHours())+':'+pad(d.getMinutes())
 $('.calHead span').textContent=start.toLocaleDateString(english?'en-US':'zh-CN',{year:'numeric',month:'long'})
 $('.calDays').innerHTML=(english?'SMTWTFS':'日一二三四五六').split('').map(s=>'<span>'+s+'</span>').join('')
 const n=new Date(start.getFullYear(),start.getMonth()+1,0).getDate()
 $('.calGrid').innerHTML='<span></span>'.repeat(start.getDay())+Array.from({length:n},(_,i)=>'<span class="'+(!offset&&i+1===d.getDate()?'today':'')+'">'+(i+1)+'</span>').join('')
}
function showCalendar(on){calendar.hidden=!on;$('#clock').setAttribute('aria-expanded',String(on));if(on){offset=0;clock()}}
$('#clock').onclick=()=>showCalendar(calendar.hidden)
all('[data-step]').forEach(b=>b.onclick=()=>{offset=Number(b.dataset.step)?offset+Number(b.dataset.step):0;clock()})
document.addEventListener('click',e=>{if(!e.composedPath().includes($('#clock'))&&!e.composedPath().includes(calendar))showCalendar(false)})
setInterval(clock,10000)
function setTheme(on){
 night=on;document.body.classList.toggle('night',on)
 const b=$('#theme')
 b.title=b.ariaLabel=on?tr('切换白天','Day mode'):tr('切换夜景','Night mode')
 b.innerHTML=on?'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg>':'<svg viewBox="0 0 24 24"><path d="M20.8 14A9.2 9.2 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/></svg>'
}
$('#theme').onclick=()=>{setTheme(!night);try{localStorage.setItem('zixin-night',String(night))}catch{}}
try{night=localStorage.getItem('zixin-night')==='true'}catch{}
function translate(){
 document.documentElement.lang=english?'en':'zh-CN'
 document.title=english?'Zixin Zhu · Robotics · Harbin Institute of Technology':titleCN
 cn.forEach((v,el)=>el.textContent=tr(v,el.dataset.en))
 labels.forEach((v,el)=>el.ariaLabel=tr(v,el.dataset.label))
 $('#lang span').textContent=tr('EN','中文')
 $('#lang').ariaLabel=tr('English','中文')
 $('#dock').ariaLabel=tr('应用栏','Applications')
 $('[data-step="-1"]').ariaLabel=tr('上月','Previous month');$('[data-step="1"]').ariaLabel=tr('下月','Next month')
 $('#play').ariaLabel=tr('机械爪抓取方块','Robotic claw and cube')
 $('.preview img').alt=tr('朱梓昕的中文简历','Zixin Zhu’s CV in Chinese')
 $('.friend span').hidden=true
 for(const w of apps){
  const name=tr(w.dataset.cn,w.dataset.enTitle)
  w.querySelector('.cap span').textContent=name
  $('#dock [data-open='+w.id+'] span').textContent=name
  setControls(w)
 }
 clock();setTheme(night);setZoom($('.preview').classList.contains('zoom'));reflect();updateHint()
 apps.forEach(w=>place(w))
}
$('#lang').onclick=()=>{
 english=!english
 const u=new URL(location.href)
 if(english)u.searchParams.set('lang','en');else u.searchParams.delete('lang')
 history.replaceState(null,'',u);translate()
}
let pos=82,target=290,score=0,busy=false,played='',generation=0
const play=$('#play')
function draw(y=47,closed=false,carry=false){
 $('#rail').setAttribute('transform','translate('+pos+' 0)')
 $('#claw').setAttribute('transform','translate(0 '+y+')')
 $('#cord').setAttribute('d','M0 20V'+y)
 $('#fingers').setAttribute('d',closed?'M-10 5h-6l-4 14v18h4M10 5h6l4 14v18h-4':'M-10 5h-10l-10 14v18h8M10 5h10l10 14v18h-8')
 $('#block').setAttribute('transform','translate('+(carry?pos:target)+' '+(carry?y+29:169)+')')
 $('#points').textContent=pad(score)
}
function updateHint(){
 $('#hint').textContent=played==='hit'?tr('抓到了！再试下一个。','Got it! Try the next cube.'):played==='miss'?tr('差一点！将夹爪中心对准方块再试。','Almost! Line up with the center and try again.'):tr('点击画面移动机械爪，对准方块后抓取。也可以用方向键和空格键。','Tap to aim, then grab. You can also use the arrow keys and space bar.')
}
function resetGame(){generation++;busy=false;pos=82;target=290;score=0;played='';updateHint();draw()}
function move(x){if(!busy){pos=clamp(Math.round(x),34,386);draw()}}
play.onpointerdown=e=>{play.setPointerCapture(e.pointerId);move((e.clientX-play.getBoundingClientRect().left)*420/play.getBoundingClientRect().width)}
play.onpointermove=e=>{if(play.hasPointerCapture(e.pointerId))move((e.clientX-play.getBoundingClientRect().left)*420/play.getBoundingClientRect().width)}
all('[data-move]').forEach(b=>b.onclick=()=>move(pos+Number(b.dataset.move)*16))
function grab(){
 if(busy)return
 busy=true
 const attempt=++generation,hit=Math.abs(pos-target)<=12,start=performance.now()
 function frame(now){
  if(attempt!==generation)return
  const t=(now-start)/900
  if(t>=1){
   busy=false;played=hit?'hit':'miss'
   if(hit){score++;target=pos<210?235+Math.round(Math.random()*137):45+Math.round(Math.random()*140)}
   draw();updateHint();return
  }
  const y=47+93*Math.min(1,t/.43,(1-t)/.43)
  draw(y,t>=.5,hit&&t>=.5)
  requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
}
$('#restart').onclick=resetGame;$('#grab').onclick=grab
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(!calendar.hidden)showCalendar(false);else if(front())hide(front(),false);return}
 if(front()!==$('#lab')||!calendar.hidden||e.altKey||e.ctrlKey||e.metaKey)return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(pos+(e.key==='ArrowRight'?16:-16))}
 if(e.code==='Space'&&!e.target.closest('nav,header,.cap')){e.preventDefault();if(!e.repeat)grab()}
})
translate()
show($('#about'),false)
function byHash(){
 const id=location.hash.slice(1)
 const w=apps.find(w=>w.id===({home:'about',carve:'research'}[id]||id))
 if(w)show(w,false)
}
byHash();window.addEventListener('hashchange',byHash)
