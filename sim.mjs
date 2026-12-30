import {createGame,step,isPickup,hazardX,LANES,clamp} from './rules.js'

function drive(s,dt,careful) {
  const h=s.hazards.find(h=>!h.done && !isPickup(h.type) && h.d>=s.distance-4)
  if(!h || h.d-s.distance>(careful?28:9)) return
  const x=hazardX(h,h.d)
  if(s.avoidId!==h.id) {
    s.avoidId=h.id
    const safe=LANES.filter(l=>Math.abs(l-x)>(h.type==='ufo'?1.7:1.15))
    s.goal=safe.sort((a,b)=>Math.abs(a-s.x)-Math.abs(b-s.x))[0]??-2.2
  }
  s.targetX=careful?s.targetX+clamp(s.goal-s.targetX,-2.9*dt,2.9*dt):s.goal
}
const bots={
  carefulBot(s,dt){s.brace=Math.abs(s.soupTilt)>0.22;drive(s,dt,true)},
  panicBot(s,dt){drive(s,dt,false)},
  noSteerBot(){}
}
for(const [name,bot] of Object.entries(bots)) {
  let finishes=0,soup=0,time=0,finishedSoup=0
  for(let seed=1;seed<=200;seed++) {
    const s=createGame(seed),dt=1/60
    while(!s.endingId) {bot(s,dt);step(s,dt);s.events.length=0}
    if(s.distance===1150) {finishes++;finishedSoup+=s.soupPct}
    soup+=s.soupPct;time+=s.elapsed
  }
  console.log(name,{runs:200,finishRate:finishes/2+'%',averageSoup:(soup/200).toFixed(1)+'%',finishSoup:finishes?(finishedSoup/finishes).toFixed(1)+'%':'—',averageSeconds:(time/200).toFixed(1)})
}
