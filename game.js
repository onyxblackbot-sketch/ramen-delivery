import {createGame,seek,actionFor,mashTap,wiggle,jump,duck,triggerCrash,step,COURSE,LIMIT,stageAt,stages,clamp,names,hazardX} from './rules.js'
import {Sound} from './audio.js'
import {loadModels} from './models.js'
import {makeScene,loadSurfaceMaps} from './scene3d.js'

const $=id=>document.getElementById(id)
const audio=new Sound(),keys=new Set(),bracePointers=new Set()
let s=createGame(),screen='title',scene,loaded=0,gesture=null,selected='standard',best=0,bestScore=0,steerExtreme=0,steerDir=0
try{best=Math.max(0,Number(localStorage.getItem('ramen_best_endless_m'))||0);bestScore=Math.max(0,Number(localStorage.getItem('ramen_best_endless_score'))||0)}catch{}
let paused=false,running=false,previous=0,accumulator=0,popUntil=0,qaBrace=false,frame=0
const titles=['','空碗謝罪外送員','乾拌麵製造機','半乾拌麵騎士','黃金湯頭守護者','一滴不灑外送神']
const reviews=['','「湯呢？我聽見碗底的回音了。」','「乾拌也行，可以借我一杯熱水嗎？」','「一半喝湯，一半拌麵，雙重享受。」','「隔壁的雪怪都被這碗香醒了！」','「這湯面比我家的水平儀還穩！」']
const soupPercent=()=>s.soupPct>0?Math.max(1,Math.floor(s.soupPct)):0
const changeScreen=next=>{screen=next;for(const id of ['title','play','result'])$(id).hidden=id!==(next==='crashing'?'play':next)}
function appHeight(){document.documentElement.style.setProperty('--app-h',(window.visualViewport?.height??innerHeight)+'px')}
appHeight();visualViewport?.addEventListener('resize',appHeight);window.addEventListener('resize',appHeight)
function popup(text){$('pop').textContent=text;popUntil=s.elapsed+1.05;$('pop').style.opacity=1}
function handleEvent(e) {
  audio.play(e)
  const [id,detail]=e.split(':')
  if(id==='near')popup('極限閃避！ ×'+s.combo)
  if(id==='pick')popup(detail==='pouch'?'濃縮湯包 ＋14%':names[detail]+' ＋100')
  if(id==='crash'){scene.impact(s,true);popup('撞擊！耐久 −1')}
  if(id==='bump'){scene.impact(s,false);popup('路面顛簸！')}
  const messages={vault:'完美飛躍！',under:'低頭閃過！',repelled:'甩開吸血鬼！',escaped:'掙脫引力光束！',recovered:'搶回叉燒！',sipped:'吸血鬼偷喝一大口：比血還好喝！',abducted:'幽浮吸走半碗湯和叉燒！',gooseGone:'白鵝帶著叉燒溜了！',pursuit:'巨型暴走雪怪追上來了！'}
  if(messages[id])popup(messages[id])
  if(['splashdown','land','stomp','splat','abducted'].includes(id))scene.impact(s,id==='splat')
}
function setMode(mode){
  selected=mode==='endless'?'endless':'standard'
  for(const m of ['standard','endless'])$(m).setAttribute('aria-pressed',m===selected)
  $('personal').textContent='最遠 '+best+' 公尺 ／ 最高 '+bestScore+' 分'
  document.querySelector('.distance').innerHTML=selected==='standard'?'740 <small>公尺</small>':'∞ <small>公尺</small>'
}
function ui(){
  $('soupNum').textContent=soupPercent()+'%'
  document.querySelector('.soupbar i').style.width=s.soupPct+'%'
  $('remain').textContent=(s.mode==='standard'?'剩餘 '+Math.ceil(COURSE-s.distance):'已騎 '+Math.floor(s.distance))+' 公尺'
  $('hearts').textContent='♥'.repeat(s.lives)+'♡'.repeat(3-s.lives)
  $('zone').textContent=s.mode==='endless'?'無限外送':stages[stageAt(s.distance)]
  $('brace').classList.toggle('on',s.brace);$('brace').setAttribute('aria-pressed',s.brace)
  const threat=s.hazards.find(h=>h.warned&&!h.done)
  $('warning').hidden=!threat;$('zone').hidden=!!threat
  if(threat){$('warnName').textContent=names[threat.type];$('warnDist').textContent=Math.ceil(threat.d-s.distance)+' 公尺'}
  const i=s.interaction,close=s.bossActive&&s.bossDistance<14
  let label='',msg='',color='#8ee8d9'
  if(i){const ufo=i.type==='ufo';label=ufo?'引力鎖定':'吸血鬼搶碗';msg=ufo?'左右甩開光束！':'狂點甩開她！';color=ufo?'#81fffc':'#ffa1b6'}
  else if(s.goose){label='配料失竊';msg='追回叉燒！';color='#ffcb6a'}
  else if(threat&&actionFor(threat)){label=names[threat.type];msg=actionFor(threat)==='jump'?'上滑跳躍！':'下滑低頭！';color=actionFor(threat)==='jump'?'#ffd093':'#96f0ed'}
  else if(close){label='巨型暴走雪怪';msg='快逃！巨怪逼近！';color='#ff9b89'}
  $('prompt').hidden=!msg||s.crashing;$('promptText').textContent=msg;$('promptLabel').textContent=label
  $('prompt').style.setProperty('--accent',color)
  $('meter').hidden=$('clockDial').hidden=!i
  if(i){$('prompt').style.setProperty('--time',(i.time/i.duration*100)+'%');document.querySelector('#meter i').style.width=(i.count/i.goal*100)+'%'}
  $('mirror').hidden=!s.bossActive||s.crashing;$('mirror').classList.toggle('danger',close);$('mirrorDist').textContent=Math.ceil(s.bossDistance)+' m'
  $('combo').hidden=!s.combo||s.crashing;$('combo').textContent='連擊 ×'+s.combo
  $('steerHint').hidden=s.elapsed>3||!!s.combo;$('pop').style.opacity=s.elapsed<popUntil&&!s.crashing?1:0
  $('brace').hidden=s.crashing
}
function resetInput(){keys.clear();bracePointers.clear();qaBrace=false;gesture=null;s.brace=false;steerDir=0;steerExtreme=s.targetX}
function setX(x){
  if(!Number.isFinite(x)||screen!=='play')return
  x=clamp(x,-LIMIT,LIMIT)
  // Require actual travel away from the previous extremum to count a reversal.
  if(steerDir>0)steerExtreme=Math.max(steerExtreme,x)
  if(steerDir<0)steerExtreme=Math.min(steerExtreme,x)
  if(Math.abs(x-steerExtreme)>.21){steerDir=Math.sign(x-steerExtreme);steerExtreme=x;wiggle(s,steerDir)}
  s.targetX=x
}
function tick(now){
  if(!running||paused)return
  const delta=Math.min(.5,(now-previous)/1000);previous=now
  accumulator+=delta
  while(accumulator>=1/60 && !s.endingId){
    const keyDir=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'))
    if(keyDir)setX(s.targetX+keyDir*(s.brace?2.9:4.5)/60)
    s.brace=qaBrace||bracePointers.size>0||keys.has('KeyB')||keys.has('ShiftRight')||keys.has('ShiftLeft')
    step(s,1/60);accumulator-=1/60
    for(const e of s.events)handleEvent(e)
    s.events.length=0
  }
  if(s.crashing&&screen==='play')changeScreen('crashing')
  audio.engine(s.crashing?0:s.speed);ui();scene.render(s,delta)
  if(s.endingId){end();return}
  frame=requestAnimationFrame(tick)
}
function launch(mode=selected){
  setMode(mode);paused=false;
  cancelAnimationFrame(frame);s=createGame(crypto.getRandomValues(new Uint32Array(1))[0],selected);resetInput()
  $('credits').close();popUntil=0;$('pop').textContent='';previous=performance.now();accumulator=0
  changeScreen('play');ui();scene.render(s,0);previous=performance.now();running=true;frame=requestAnimationFrame(tick)
}
async function start(mode=selected){await ready;launch(mode)}
function end(){
  running=false;audio.engine(0);resetInput()
  if(s.stars>1)audio.play('arrival')
  $('finishLabel').textContent=s.endingId==='crash'?'翻車灑光':s.endingId==='empty'?'空碗乾麵':'配送完成 ／ '+(s.bonus+s.toppings).toLocaleString('zh-TW')+' 分'
  $('ending').textContent=titles[s.stars];$('stars').textContent='★'.repeat(s.stars)+'☆'.repeat(5-s.stars)
  $('finalSoup').textContent='湯還剩 '+soupPercent()+'%'
  let review=reviews[s.stars]
  if(s.stars>=3 && s.toppings>=300)review='「加料比菜單照片還豪華，雪怪都想分一口！」'
  else if(s.stars>=4 && s.elapsed<44)review='「門鈴才響，麵還燙得讓鯊魚吐舌頭！」'
  const endless=s.mode==='endless',meters=Math.floor(s.distance)
  if(endless){
    best=Math.max(best,meters);bestScore=Math.max(bestScore,meters+s.bonus+s.toppings)
    try{localStorage.setItem('ramen_best_endless_m',String(best));localStorage.setItem('ramen_best_endless_score',String(bestScore))}catch{}
    setMode(selected)
  }
  if(s.mode==='standard'&&(!s.crashing||s.distance>=COURSE-6)&&s.soupPct<55)review='「麵條掛在臉上，但勉強算熱的……」'
  if(endless){
    $('finishLabel').textContent='無限外送 ／ 本趟結算'
    $('ending').textContent='狂奔 '+meters+' 公尺'
    $('stars').textContent='最遠 '+best+' 公尺 ・ 最高 '+bestScore+' 分'
    $('finalSoup').textContent='總分 '+(meters+s.bonus+s.toppings)
    review='「這碗麵飛得比外送還快！」'
  }
  $('review').textContent=review
  $('stats').replaceChildren()
  for(const [name,val] of [['剩餘湯量',soupPercent()+'%'],['配料加分','+'+s.toppings],['極限閃避',s.nearMisses+' 次'],['外送耗時',s.elapsed.toFixed(1)+' 秒']]){
    const pill=document.createElement('span'),v=document.createElement('b');v.textContent=val;pill.append(name,v);$('stats').append(pill)
  }
  $('copy').textContent='複製戰績';changeScreen('result')
  if(s.mode==='standard'&&(!s.crashing||s.distance>=COURSE-6)){
    previous=performance.now();frame=requestAnimationFrame(animateCustomer)
  }
}
function animateCustomer(now){
  if(screen!=='result'||document.hidden)return
  scene.render(s,Math.min(.1,(now-previous)/1000));previous=now;frame=requestAnimationFrame(animateCustomer)
}
for(const id of ['start','again'])$(id).onclick=()=>{audio.init();start()}
for(const mode of ['standard','endless'])$(mode).onclick=()=>setMode(mode)
$('home').onclick=()=>{changeScreen('title');setMode(selected)}
const stage=$('stage')
stage.addEventListener('pointerdown',e=>{
  if(screen!=='play'||e.target.closest('button'))return
  if(s.interaction?.type==='vampire'){mashTap(s);return}
  if(gesture)return
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,road:s.targetX,start:e.timeStamp,axis:null}
  stage.setPointerCapture(e.pointerId)
})
function moveGesture(e){
  const g=gesture
  if(!g||g.id!==e.pointerId||g.axis==='vertical')return
  const dx=e.clientX-g.x,dy=e.clientY-g.y
  if(!g.axis){
    if(Math.abs(dy)>=32&&Math.abs(dy)>1.25*Math.abs(dx)&&e.timeStamp-g.start<=260){
      g.axis='vertical';(dy<0?jump:duck)(s);return
    }
    if(Math.abs(dx)<9||Math.abs(dx)<Math.abs(dy)*1.25)return
    g.axis='horizontal'
  }
  setX(g.road+dx/stage.clientWidth*9)
}
stage.addEventListener('pointermove',moveGesture)
function release(e){if(gesture?.id===e.pointerId){if(e.type==='pointerup')moveGesture(e);gesture=null};bracePointers.delete(e.pointerId)}
for(const event of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(event,release)
$('brace').addEventListener('pointerdown',e=>{e.preventDefault();bracePointers.add(e.pointerId);$('brace').setPointerCapture(e.pointerId)})
window.addEventListener('keydown',e=>{
  if(screen!=='play'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','KeyB','Space','ShiftLeft','ShiftRight'].includes(e.code))return
  e.preventDefault();keys.add(e.code)
  if(e.repeat)return
  if(['ArrowUp','KeyW'].includes(e.code))jump(s)
  if(['ArrowDown','KeyS'].includes(e.code))duck(s)
  if(e.code==='Space')mashTap(s)
  if(['ArrowLeft','KeyA'].includes(e.code))wiggle(s,-1)
  if(['ArrowRight','KeyD'].includes(e.code))wiggle(s,1)
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',resetInput)
document.addEventListener('visibilitychange',()=>{
  resetInput()
  if(document.hidden){cancelAnimationFrame(frame);audio.engine(0)}
  else if(running){previous=performance.now();accumulator=0;frame=requestAnimationFrame(tick)}
  else if(screen==='result'&&s.mode==='standard'&&(!s.crashing||s.distance>=COURSE-6)){previous=performance.now();frame=requestAnimationFrame(animateCustomer)}
})
for(const button of document.querySelectorAll('.audio'))button.onclick=()=>{
  audio.init();audio.mute()
  for(const b of document.querySelectorAll('.audio')){b.querySelector('use').setAttribute('href',audio.muted?'#silent':'#sound');b.setAttribute('aria-label',audio.muted?'開啟音效':'靜音');b.setAttribute('aria-pressed',String(audio.muted))}
}
$('full').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()}
for(const [name,credit] of [['顧客・巡邏機器人','mintdotgg ／ CC0'],['騎士・雪怪・異形・鯊魚・幽浮','BabylonJS Assets Team ／ CC BY 4.0'],['吸血鬼・飛鳥・白鵝','Mixamo、mirada、ro.me、Three.js ／ MIT'],['柏油・金屬材質','Poly Haven ／ CC0'],['3D 引擎','Three.js r170 ／ MIT']]){
  const row=document.createElement('div'),b=document.createElement('strong');row.className='creditgroup';b.textContent=name;row.append(b,credit);$('creditList').append(row)
}
$('creditBtn').onclick=()=>$('credits').showModal();$('close').onclick=()=>$('credits').close()
$('credits').addEventListener('click',e=>{if(e.target===$('credits')){const r=$('credits').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('credits').close()}})
$('copy').onclick=async()=>{
  const text='《外送飛車：你是一碗拉麵》'+$('ending').textContent+' '+$('stars').textContent+'｜'+$('finalSoup').textContent+'｜配料加分 '+s.toppings+'｜極限閃避 '+s.nearMisses+' 次｜'+s.elapsed.toFixed(1)+' 秒'
  try{await navigator.clipboard.writeText(text);$('copy').textContent='已複製戰績'}catch{
    const box=document.createElement('textarea');box.value=text;box.style.position='fixed';box.style.opacity=0;document.body.append(box);box.select();const ok=document.execCommand('copy');box.remove();$('copy').textContent=ok?'已複製戰績':'無法複製，請截圖保存'
  }
}
const ready=(async()=>{
  const [maps]=await Promise.all([loadSurfaceMaps(),loadModels((count,total)=>{loaded=count;const pct=Math.round(count/total*100);$('loadText').textContent='載入模型 '+count+' / '+total;$('loadFill').style.width=pct+'%'})])
  scene=makeScene($('world'),maps);scene.render(s,0)
  $('loadText').textContent='配送準備就緒';$('start').disabled=false
})()
ready.catch(err=>{$('loadText').textContent='載入失敗，請重新整理';console.error(err)})
setMode('standard')
window.__ramen={
  projectHazards:id=>scene?.projectHazards(id)??[],
  ready,start,restart:start,setTargetX:setX,setBrace:on=>{qaBrace=!!on;s.brace=qaBrace},
  setMode,jump:()=>screen==='play'&&jump(s),duck:()=>screen==='play'&&duck(s),mashTap:()=>screen==='play'&&mashTap(s),
  triggerCrash:()=>{if(screen==='play')triggerCrash(s)},
  pause(on=true){paused=on;cancelAnimationFrame(frame);if(!on&&running){previous=performance.now();frame=requestAnimationFrame(tick)}},
  jumpToDistance(m){if(!scene||!Number.isFinite(m))return;if(screen!=='play')launch();seek(s,m);ui();scene.render(s,0)},
  state:()=>({screen,mode:screen==='title'?selected:s.mode,distance:s.distance,courseLength:s.mode==='standard'?COURSE:null,soupPct:s.soupPct,soupTilt:s.soupTilt,spilling:s.spilling,speed:s.speed,x:s.x,targetX:s.targetX,lives:s.lives,toppings:s.toppings,meat:s.meat,nearMisses:s.nearMisses,combo:s.combo,elapsed:s.elapsed,endingId:s.endingId,stars:s.stars,score:s.bonus+s.toppings+(s.mode==='endless'?Math.floor(s.distance):0),modelsLoaded:loaded,
    jumping:s.jumpTime>0,jumpY:s.jumpY,ducking:s.duckTime>0,activeInteraction:s.interaction?.type??null,interactionProgress:s.interaction?s.interaction.count/s.interaction.goal:0,bossActive:s.bossActive,bossDistance:s.bossDistance,gooseActive:!!s.goose,gooseX:s.goose?.x,crashAnim:s.crashAnim,bestEndless:best,bestEndlessScore:bestScore,
    activeHazards:s.hazards.filter(h=>(!h.done&&h.d>=s.distance-4&&h.d<s.distance+72)||s.interaction?.id===h.id||s.goose?.id===h.id).map(h=>({id:h.id,type:h.type,x:hazardX(h,s.distance),impactX:hazardX(h,h.d),action:actionFor(h),high:h.high,distance:h.d,ahead:h.d-s.distance})),canvasOk:scene?.canvasOk()??false})
}
