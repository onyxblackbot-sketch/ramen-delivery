import {createGame,step,actionFor,hazardX,isPickup,LANES,jump,duck,mashTap,wiggle,clamp,COURSE} from './rules.js'

const dt=1/60
function carefulBot(s){
  const h=s.hazards.find(h=>!h.done&&!isPickup(h.type))
  let target=s.goal??0
  if(h&&h.d-s.distance<32){
    const gap=Math.abs(s.x-hazardX(h,h.d))
    if(h.type==='alien')target=LANES.reduce((a,b)=>Math.abs(a-hazardX(h,h.d))>Math.abs(b-hazardX(h,h.d))?a:b)
    if(h.d-s.distance<s.speed*.33 && (gap<2.7||h.high||['android','tentacle'].includes(h.type))){
      if(actionFor(h)==='jump')jump(s)
      if(actionFor(h)==='duck')duck(s)
    }
  }
  const pickup=s.hazards.find(h=>!h.done&&isPickup(h.type)&&h.d-s.distance<24)
  if(pickup)target=pickup.baseX
  if(s.goose)target=s.goose.x
  if(s.interaction && s.elapsed>=(s.nextInput??0)){
    if(s.interaction.type==='vampire')mashTap(s)
    else{s.dir=-(s.dir??-1);target=clamp(s.x+s.dir*.65,-3.4,3.4);wiggle(s,s.dir)}
    s.nextInput=s.elapsed+.19
  }
  s.goal=target;s.targetX+=clamp(target-s.targetX,-4*dt,4*dt)
  s.brace=(Math.abs(s.soupTilt)>.25||s.jumpTime>0&&s.jumpTime<.08)&&(!s.bossActive||s.bossDistance>13)
}
function panicBot(s){
  const h=s.hazards.find(h=>!h.done&&!isPickup(h.type))
  if(h&&h.d-s.distance<7)s.targetX=hazardX(h,h.d)>0?-3:3
  s.brace=s.invul>0
}
function noSteerBot(){}
for(const mode of ['standard','endless'])for(const bot of [carefulBot,panicBot,noSteerBot]){
  let wins=0,soup=0,time=0,distance=0
  for(let seed=1;seed<=200;seed++){
    const s=createGame(seed,mode)
    while(!s.endingId){bot(s);step(s,dt);s.events.length=0}
    distance+=s.distance
    if(mode==='standard'&&s.distance===COURSE&&!s.crashing){wins++;soup+=s.soupPct;time+=s.elapsed}
  }
  console.log(mode,bot.name,'200 趟',mode==='standard'?
    '送達率 '+wins/2+'%　送達平均湯量 '+(wins?(soup/wins).toFixed(1)+'%':'—')+'　送達平均耗時 '+(wins?(time/wins).toFixed(1)+' 秒':'—'):
    '平均里程 '+(distance/200).toFixed(1)+' 公尺')
}
