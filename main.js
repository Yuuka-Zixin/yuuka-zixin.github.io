const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const apps=all('.win'),panel=$('#panel'),dock=$('#dock')
const cn=new Map(all('[data-en]').map(e=>[e,e.textContent]))
const figureAlts=new Map(all('.art img[data-alt]').map(img=>[img,img.alt]))
const labels=new Map(all('[data-label]').map(e=>[e,e.ariaLabel]))
const tr=(zh,en)=>english?en:zh, titleCN=document.title
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)),pad=n=>String(n).padStart(2,'0')
let english=new URL(location.href).searchParams.get('lang')==='en',night=false,audio=false,active,ac
const syncTime=$('#sync-time')
function localNight(){
 const hour=new Date().getHours()
 return hour<6||hour>=18
}
let savedTime=null
try{savedTime=localStorage.getItem('zixin-night')}catch{}
syncTime.checked=savedTime===null
night=syncTime.checked?localNight():savedTime==='true'
const icon=id=>'<svg aria-hidden="true"><use href="items.svg?v=sky9#'+id+'"/></svg>'
$('.hearts').innerHTML=icon('heart').repeat(10)
$('.hunger').innerHTML=icon('food').repeat(10)
const entries=['home',...apps.map(a=>a.id),'view','github','time']
;['book','gem','scroll','cup','lab','view','compass','time'].forEach((id,i)=>{
 const b=document.createElement('button')
 b.innerHTML=id==='lab'?icon(id).replace('items.svg?v=sky9','icons.svg'):icon(id)
 b.dataset.action=entries[i+1];dock.append(b)
})
const slots=all('#dock button')
function sound(){
 if(!audio||!window.AudioContext)return
 ac??=new AudioContext()
 if(ac.state==='suspended')ac.resume()
 const note=ac.createOscillator(),gain=ac.createGain(),now=ac.currentTime
 note.type='triangle';note.frequency.value=620
 note.frequency.exponentialRampToValueAtTime(225,now+.06)
 gain.gain.setValueAtTime(.12,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.085)
 note.connect(gain).connect(ac.destination);note.start();note.stop(now+.09)
}
function setZoom(on){
 $('.preview').classList.toggle('zoom',on)
 $('#zoom').textContent=on?tr('适应宽度','Fit'):tr('放大','Zoom')
}
function show(id){
 const w=apps.find(el=>el.id===id)
 if(!w)return
 for(const el of apps)el.hidden=el!==w
 if(id==='research')all('.papers article:not([hidden]) img[data-src]').forEach(img=>{
   img.src=img.dataset.src
   delete img.dataset.src
 })
 active=w
 $('#heading').textContent=tr(w.dataset.cn,w.dataset.enTitle)
 panel.dataset.section=id;panel.setAttribute('aria-labelledby','heading')
 if(!panel.open)panel.showModal()
 $('#panel .close').focus({preventScroll:true})
 w.querySelector('.body').scrollTop=0
 slots.forEach(b=>b.classList.toggle('selected',b.dataset.action===id))
}
function exitView(){document.body.classList.remove('scenic');slots[6].focus({preventScroll:true})}
$('#leave').onclick=exitView
slots.forEach((b,i)=>{
 if(i===0)return
 b.onclick=()=>{
  if(entries[i]==='github')return $('.pair a').click()
  if(entries[i]==='time')return $('#theme').click()
  if(i===6){document.body.classList.add('scenic');$('#leave').focus({preventScroll:true})}
  else show(entries[i])
 }
})
$('#panel .close').onclick=()=>panel.close()
panel.onclick=e=>{
 if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()}}
panel.onclose=()=>{
 active=null
 slots.forEach((b,i)=>b.classList.toggle('selected',i===0))
 for(const el of apps)el.hidden=true
 setZoom(false);resetGame()
 all('.expand[aria-expanded="true"]').forEach(b=>b.click())
 if(location.hash)history.replaceState(null,'',location.pathname+location.search)
}
all('[data-open]').forEach(b=>b.onclick=()=>show(b.dataset.open))
all('.expand').forEach(b=>b.onclick=()=>{
 const p=document.getElementById(b.getAttribute('aria-controls'))
 p.hidden=!p.hidden;b.setAttribute('aria-expanded',String(!p.hidden))
 if(!p.hidden)p.scrollIntoView({block:'nearest'})
})
$('#zoom').onclick=()=>setZoom(!$('.preview').classList.contains('zoom'))
function settings(){
 document.body.classList.toggle('night',night)
 $('#theme').title=$('#theme').ariaLabel=night?tr('切换白天','Day mode'):tr('切换夜景','Night mode')
 $('#audio').title=$('#audio').ariaLabel=audio?tr('关闭音效','Mute sounds'):tr('开启音效','Enable sounds')
 $('#audio').setAttribute('aria-pressed',String(audio))
}
function followTime(){
 if(syncTime.checked&&!document.hidden&&night!==localNight()){night=localNight();settings()}
}
syncTime.onchange=()=>{
 followTime()
 try{
  if(syncTime.checked)localStorage.removeItem('zixin-night')
  else localStorage.setItem('zixin-night',night)
 }catch{}
}
setInterval(followTime,60000)
document.addEventListener('visibilitychange',followTime)
$('#theme').onclick=()=>{
 night=!night
 syncTime.checked=false
 syncTime.onchange()
 settings()
}
$('#audio').onclick=()=>{audio=!audio;settings()}
document.addEventListener('click',e=>{if(e.target.closest('button,a'))sound()})
function translate(){
 document.documentElement.lang=tr('zh-CN','en')
 document.title=tr(titleCN,'Zixin Zhu · Robotics · Harbin Institute of Technology')
 cn.forEach((v,e)=>e.textContent=tr(v,e.dataset.en))
 labels.forEach((v,e)=>e.ariaLabel=tr(v,e.dataset.label))
 figureAlts.forEach((v,img)=>img.alt=tr(v,img.dataset.alt))
 $('#lang').textContent=tr('EN','中文')
 $('#lang').title=$('#lang').ariaLabel=tr('English','中文')
 dock.ariaLabel=tr('快捷栏','Hotbar')
 $('#play').ariaLabel=tr('机械爪抓取方块','Robotic claw and cube')
 $('.preview img').alt=tr('朱梓昕的中文简历','Zixin Zhu’s CV in Chinese')
 const hints=[tr('重置视角','Reset view'),...apps.map(w=>tr(w.dataset.cn,w.dataset.enTitle)),tr('欣赏空岛','Island view'),'GitHub',tr('昼夜切换','Day / night')]
 slots.forEach((b,i)=>b.ariaLabel=b.dataset.tip=hints[i]+' ['+(i+1)+']')
 $('#reset').title=hints[0]
 settings();setZoom(false);updateHint()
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
 if(e.altKey||e.ctrlKey||e.metaKey)return
 if(document.body.classList.contains('scenic')){if(e.key==='Escape'||e.key==='7')exitView();return}
 if(!panel.open&&/^[1-9]$/.test(e.key)){slots[Number(e.key)-1].click();return}
 if(active!==$('#lab'))return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(pos+(e.key==='ArrowRight'?16:-16))}
 if(e.code==='Space'&&!e.target.closest('.cap,.controls')){e.preventDefault();if(!e.repeat)grab()}
})
// Featured and classic homepage menus share the same dialogs and 3D scene.
;(()=>{
 const featured=$('#featured-menu'), classic=$('#classic-menu')
 $('#layout-switch').onclick=()=>{
   const useClassic=document.documentElement.classList.toggle('classic')
   featured.hidden=useClassic
   classic.hidden=!useClassic
 }

 const papers=$('.papers'), more=$('.show-all'), award=$('#challenge-cup')
 const articles=all('.papers article')
 function resetSelection(){
   papers.classList.remove('only')
   articles.forEach(e=>e.hidden=false)
   more.hidden=true
   award.classList.remove('focused')
 }
 // Each paper can be shared directly, including the current language.
 function openPaper(id){
   papers.classList.toggle('only',!!id)
   articles.forEach(article=>article.hidden=!!id&&article.id!==id)
   more.hidden=!id
   history.replaceState(null,'',location.pathname+location.search+'#'+(id||'research'))
   show('research')
 }
 all('[data-feature]').forEach(button=>button.onclick=()=>{
   const id=button.dataset.feature
   if(id!=='cup')return openPaper(id)
   award.classList.add('focused')
   show('honors')
   award.scrollIntoView({block:'nearest'})
 })
 more.onclick=()=>openPaper()
 function byHash(){
   const id=location.hash.slice(1)
   if(!id)return
   if(articles.some(article=>article.id===id))return openPaper(id)
   resetSelection()
   show(id==='home'?'about':id)
 }
 window.addEventListener('hashchange',byHash)
 slots[0].classList.add('selected')
 translate()
 byHash()
 panel.addEventListener('close',resetSelection)
})()

// Keep the selected paper and its scroll position behind the enlarged figure.
;(()=>{
 const viewer=$('#figure-view'),pane=$('.figure-pane'),img=$('.figure-pane img')
 const zoom=$('#figure-zoom')
 function setScale(large){
   pane.classList.toggle('large',large)
   zoom.textContent=large?tr('适应宽度','Fit'):tr('放大','Zoom')
   pane.scrollTo(0,0)
 }
 all('a.art').forEach(link=>link.onclick=e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
   e.preventDefault()
   const figure=link.querySelector('img')
   const name=figure.alt
   $('#figure-name').textContent=name
   img.alt=name
   img.src=link.href
   viewer.showModal()
   setScale(false)
 })
 zoom.onclick=()=>setScale(!pane.classList.contains('large'))
 img.onclick=()=>zoom.click()
 $('#figure-close').onclick=()=>viewer.close()
 viewer.onclick=e=>{
   if(e.target!==viewer)return
   const r=viewer.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)viewer.close()
 }
})()
