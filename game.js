import {createGame,course,step,COURSE,LIMIT,stageAt,stages,clamp,names,hazardX} from './rules.js'
import {Sound} from './audio.js'
import {loadModels} from './models.js'
import {makeScene,loadSurfaceMaps} from './scene3d.js'

const $=id=>document.getElementById(id)
const audio=new Sound(),keys=new Set(),bracePointers=new Set()
let s=createGame(),screen='title',scene,loaded=0,steerPointer=null,dragOrigin=0,roadOrigin=0
let running=false,previous=0,accumulator=0,popUntil=0,qaBrace=false,frame=0
const titles=['','空碗謝罪外送員','乾拌麵製造機','半乾拌麵騎士','黃金湯頭守護者','一滴不灑外送神']
const reviews=['','「湯呢？我聽見碗底的回音了。」','「乾拌也行，可以借我一杯熱水嗎？」','「一半喝湯，一半拌麵，雙重享受。」','「隔壁的雪怪都被這碗香醒了！」','「這湯面比我家的水平儀還穩！」']
const soupPercent=()=>s.soupPct>0?Math.max(1,Math.floor(s.soupPct)):0
const changeScreen=next=>{screen=next;for(const id of ['title','play','result'])$(id).hidden=id!==next}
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
  if(id==='beam')popup('引力光束！快離開')
  if(id==='slosh' && s.elapsed>=popUntil)popup('湯灑出來了！')
}
function ui(){
  $('soupNum').textContent=soupPercent()+'%'
  document.querySelector('.soupbar i').style.width=s.soupPct+'%'
  $('remain').textContent='剩餘 '+Math.ceil(COURSE-s.distance).toLocaleString('en-US')+' m'
  $('hearts').textContent='♥'.repeat(s.lives)+'♡'.repeat(3-s.lives)
  $('zone').textContent='0'+(stageAt(s.distance)+1)+' ／ '+stages[stageAt(s.distance)]
  $('brace').classList.toggle('on',s.brace);$('brace').setAttribute('aria-pressed',s.brace)
  const threat=s.hazards.find(h=>h.warned&&!h.done&&h.d>=s.distance-5)
  $('warning').hidden=!threat;$('zone').hidden=!!threat
  if(threat){
    $('warnName').textContent=names[threat.type]
    $('warnDist').textContent=Math.max(0,Math.ceil(threat.d-s.distance))+' m'
  }
  $('steerHint').hidden=s.elapsed>5;$('pop').style.opacity=s.elapsed<popUntil?1:0
}
function resetInput(){keys.clear();bracePointers.clear();qaBrace=false;steerPointer=null;s.brace=false}
function setX(x){if(Number.isFinite(x))s.targetX=clamp(x,-LIMIT,LIMIT)}
function tick(now){
  if(!running)return
  const delta=Math.min(.16,(now-previous)/1000);previous=now
  accumulator+=delta
  while(accumulator>=1/60 && !s.endingId){
    const keyDir=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'))
    if(keyDir)setX(s.targetX+keyDir*(s.brace?2.9:4.5)/60)
    s.brace=qaBrace||bracePointers.size>0||keys.has('Space')||keys.has('ShiftRight')||keys.has('ShiftLeft')
    step(s,1/60);accumulator-=1/60
    for(const e of s.events)handleEvent(e)
    s.events.length=0
  }
  audio.engine(s.speed);ui();scene.render(s,delta)
  if(s.endingId){end();return}
  frame=requestAnimationFrame(tick)
}
function launch(){
  cancelAnimationFrame(frame);s=createGame(crypto.getRandomValues(new Uint32Array(1))[0]);resetInput()
  $('credits').close();popUntil=0;$('pop').textContent='';previous=performance.now();accumulator=0
  changeScreen('play');ui();scene.render(s,0);previous=performance.now();running=true;frame=requestAnimationFrame(tick)
}
async function start(){await ready;launch()}
function end(){
  running=false;audio.engine(0);resetInput()
  if(s.stars>1)audio.play('arrival')
  $('resultPic').style.backgroundImage='url("./assets/result-'+(s.stars>=4?'god':'dry')+'.webp")'
  $('finishLabel').textContent=s.endingId==='crash'?'翻車灑光':s.endingId==='empty'?'空碗乾麵':'配送完成 ／ '+s.bonus.toLocaleString('en-US')+' 分'
  $('ending').textContent=titles[s.stars];$('stars').textContent='★'.repeat(s.stars)+'☆'.repeat(5-s.stars)
  $('finalSoup').textContent='湯還剩 '+soupPercent()+'%'
  let review=reviews[s.stars]
  if(s.stars>=3 && s.toppings>=300)review='「加料比菜單照片還豪華，雪怪都想分一口！」'
  else if(s.stars>=4 && s.elapsed<72)review='「門鈴才響，麵還燙得讓鯊魚吐舌頭！」'
  $('review').textContent=review
  $('stats').replaceChildren()
  for(const [name,val] of [['剩餘湯量',soupPercent()+'%'],['配料加分','+'+s.toppings],['極限閃避',s.nearMisses+' 次'],['外送耗時',s.elapsed.toFixed(1)+' 秒']]){
    const pill=document.createElement('span'),v=document.createElement('b');v.textContent=val;pill.append(name,v);$('stats').append(pill)
  }
  $('copy').textContent='複製戰績';changeScreen('result')
}
for(const id of ['start','again'])$(id).onclick=()=>{audio.init();start()}
$('stage').addEventListener('pointerdown',e=>{
  if(screen!=='play'||steerPointer!==null||e.target.closest('button'))return
  steerPointer=e.pointerId;dragOrigin=e.clientX;roadOrigin=s.targetX;$('stage').setPointerCapture(e.pointerId)
})
$('stage').addEventListener('pointermove',e=>{
  if(steerPointer===e.pointerId)setX(roadOrigin+(e.clientX-dragOrigin)/$('stage').clientWidth*9)
})
function release(e){if(steerPointer===e.pointerId)steerPointer=null;bracePointers.delete(e.pointerId)}
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('stage').addEventListener(event,release)
$('brace').addEventListener('pointerdown',e=>{e.preventDefault();bracePointers.add(e.pointerId);$('brace').setPointerCapture(e.pointerId)})
window.addEventListener('keydown',e=>{
  if(screen==='play' && ['ArrowLeft','ArrowRight','KeyA','KeyD','Space','ShiftLeft','ShiftRight'].includes(e.code)){e.preventDefault();keys.add(e.code)}
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',resetInput)
document.addEventListener('visibilitychange',()=>{
  resetInput()
  if(document.hidden){cancelAnimationFrame(frame);audio.engine(0)}
  else if(running){previous=performance.now();accumulator=0;frame=requestAnimationFrame(tick)}
})
for(const button of document.querySelectorAll('.audio'))button.onclick=()=>{
  audio.init();audio.mute()
  for(const b of document.querySelectorAll('.audio')){b.querySelector('use').setAttribute('href',audio.muted?'#silent':'#sound');b.setAttribute('aria-label',audio.muted?'開啟音效':'靜音');b.setAttribute('aria-pressed',String(audio.muted))}
}
$('full').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()}
for(const [name,credit] of [['顧客・巡邏機器人','mintdotgg ／ CC0'],['騎士・雪怪・異形・鯊魚・幽浮','BabylonJS Assets Team ／ CC BY 4.0'],['吸血鬼・飛鳥','Mixamo、mirada、ro.me、Three.js ／ MIT'],['柏油・金屬材質','Poly Haven ／ CC0'],['3D 引擎','Three.js r170 ／ MIT']]){
  const row=document.createElement('div'),b=document.createElement('strong');row.className='creditgroup';b.textContent=name;row.append(b,credit);$('creditList').append(row)
}
$('creditBtn').onclick=()=>$('credits').showModal();$('close').onclick=()=>$('credits').close()
$('credits').addEventListener('click',e=>{if(e.target===$('credits')){const r=$('credits').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('credits').close()}})
$('copy').onclick=async()=>{
  const text='《外送飛車：你是一碗拉麵》'+titles[s.stars]+' '+$('stars').textContent+'｜'+$('finalSoup').textContent+'｜配料加分 '+s.toppings+'｜極限閃避 '+s.nearMisses+' 次｜'+s.elapsed.toFixed(1)+' 秒'
  try{await navigator.clipboard.writeText(text);$('copy').textContent='已複製戰績'}catch{
    const box=document.createElement('textarea');box.value=text;box.style.position='fixed';box.style.opacity=0;document.body.append(box);box.select();const ok=document.execCommand('copy');box.remove();$('copy').textContent=ok?'已複製戰績':'無法複製，請截圖保存'
  }
}
const ready=(async()=>{
  const [maps]=await Promise.all([loadSurfaceMaps(),loadModels((count,total)=>{loaded=count;const pct=Math.round(count/total*100);$('loadText').textContent='載入模型 '+count+' / '+total;$('loadValue').textContent=pct+'%';$('loadFill').style.width=pct+'%'})])
  scene=makeScene($('world'),maps);scene.render(s,0)
  $('loadText').textContent='配送準備就緒';$('start').disabled=false
})()
ready.catch(err=>{$('loadText').textContent='載入失敗，請重新整理';console.error(err)})
window.__ramen={
  projectHazards:id=>scene?.projectHazards(id)??[],
  ready,start,restart:start,setTargetX:setX,setBrace:on=>{qaBrace=!!on;s.brace=qaBrace},
  jumpToDistance(m){if(!scene||!Number.isFinite(m))return;if(screen!=='play')launch();s.distance=clamp(m,0,COURSE);s.hazards=course(s.seed);s.hazards.forEach(h=>h.done=h.d<s.distance-5);scene.render(s,0);ui()},
  state:()=>({screen,distance:s.distance,courseLength:COURSE,soupPct:s.soupPct,soupTilt:s.soupTilt,spilling:s.spilling,speed:s.speed,x:s.x,lives:s.lives,toppings:s.toppings,nearMisses:s.nearMisses,combo:s.combo,elapsed:s.elapsed,endingId:s.endingId,stars:s.stars,score:s.bonus,modelsLoaded:loaded,activeHazards:s.hazards.filter(h=>!h.done&&h.d>=s.distance-5&&h.d<s.distance+72).map(h=>({id:h.id,type:h.type,x:hazardX(h,s.distance),distance:h.d,ahead:h.d-s.distance})),canvasOk:scene?.canvasOk()??false})
}
