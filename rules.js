export const COURSE = 740, LIMIT = 3.4, LANES = [-2.2, 0, 2.2], SPILL_THRESHOLD = .19
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
export const stages = ['深夜拉麵店', '怪客攔車', '巨怪追逐', '公寓衝刺']
export const stageAt = d => d < 173 ? 0 : d < COURSE*.48 ? 1 : d < 612 ? 2 : 3
export const names = {hole:'坑洞',cone:'路錐',bump:'減速帶',manhole:'積水人孔',yeti:'雪怪冰球',shark:'水坑飛鯊',stork:'俯衝鳥群',android:'雷射封鎖',vampire:'吸血鬼搶碗',alien:'暴衝異形',tentacle:'人孔觸手',ufo:'幽浮引力場',goose:'叉燒飛賊',meat:'叉燒',egg:'溏心蛋',nori:'海苔',pouch:'濃縮湯包'}
export const isPickup = t => ['meat','egg','nori','pouch'].includes(t)
export const isBump = t => ['hole','manhole','bump'].includes(t)
export const actionFor = h => ['stork','tentacle'].includes(h.type)||h.high ? 'duck' : ['shark','yeti','android','cone'].includes(h.type)||isBump(h.type) ? 'jump' : ''
const schedule = ['shark','stork','goose','yeti','android','alien','vampire','tentacle','ufo','android','ufo']
const endlessTypes = [...new Set([...schedule,'hole','cone'])]
function random(s) {
  s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0
  return s.rng/4294967296
}
function add(s,type,d,high=false) {
  const baseX=LANES[Math.floor(random(s)*3)],phase=random(s)*Math.PI*2
  s.hazards.push({id:s.serial++,type,d,baseX,phase,high,done:false,hit:false})
}
function populate(s) {
  if(s.mode==='standard') {
    schedule.forEach((type,i)=>{
      const d=[42,110,178,252,316,382,446,514,580,648,712][i]
      add(s,type,d,i>=9)
      if(i%3===0)add(s,'egg',d+24)
    })
  }else{
    s.hazards=s.hazards.filter(h=>h.d>s.distance-95)
    while(s.nextEvent<s.distance+160){
      const pool=endlessTypes.filter(t=>t!==s.lastType)
      const type=pool[Math.floor(random(s)*pool.length)]
      add(s,type,s.nextEvent,(type==='android'||type==='ufo')&&random(s)<.45)
      if(random(s)<.4)add(s,random(s)<.16?'pouch':'meat',s.nextEvent+26)
      s.lastType=type;s.nextEvent+=64+random(s)*14
    }
  }
}
export function hazardX(h,d) {
  if(h.type==='tentacle'||h.type==='android'||h.high&&h.type==='ufo')return 0
  if(h.type==='shark')return .8*Math.sin((d-h.d)*.12)
  if(h.type==='alien')return 2.75*Math.sin((d-h.d)*.13+h.phase)
  if(h.type==='stork')return h.baseX*.7+Math.sin((d-h.d)*.08)*.7
  return h.baseX
}
export function createGame(seed=1,mode='standard') {
  const s={seed,mode:mode==='endless'?'endless':'standard',rng:seed,serial:0,nextEvent:42,lastType:'',hazards:[],distance:0,soupPct:100,soupTilt:0,soupTiltVel:0,x:0,vx:0,targetX:0,brace:false,speed:18.5,lives:3,toppings:0,meat:2,nearMisses:0,combo:0,bonus:0,elapsed:0,invul:0,slowmo:0,spilling:false,endingId:null,stars:0,events:[],jumpTime:0,jumpY:0,duckTime:0,landTime:0,interaction:null,goose:null,bossActive:false,bossDistance:22,stompTime:0,crashAnim:0,crashing:false,bowlDrop:0}
  populate(s);return s
}
export function seek(s,m){
  s.distance=clamp(m,0,s.mode==='standard'?COURSE:1e7)
  s.rng=s.seed;s.serial=0;s.nextEvent=42;s.lastType='';s.hazards=[];populate(s)
  s.hazards=s.hazards.filter(h=>h.d>=s.distance-4)
  for(const h of s.hazards)h.done=h.d<s.distance
  s.interaction=s.goose=null;s.bossActive=s.distance>=(s.mode==='endless'?340:COURSE*.48)
}
export function jump(s){
  if(s.jumpTime||s.duckTime||s.crashing||s.endingId)return false
  s.jumpTime=.70;s.airTime=0;s.events.push('jump');return true
}
export function duck(s){
  if(s.jumpTime||s.duckTime||s.crashing||s.endingId)return false
  s.duckTime=.85;s.events.push('duck');return true
}
function reward(s,event){
  s.combo++;s.bonus+=50*Math.min(s.combo,10);s.slowmo=.20;s.events.push(event)
}
function escape(s) {
  const i=s.interaction
  if(++i.count<i.goal)return
  if(i.type==='ufo')s.bowlDrop=.36
  reward(s,i.type==='ufo'?'escaped':'repelled');s.interaction=null
}
export function mashTap(s){
  if(s.interaction?.type!=='vampire')return
  s.events.push('tap');escape(s)
}
export function wiggle(s,dir){
  const i=s.interaction
  if(i?.type!=='ufo'||!dir||dir===i.lastDir)return
  const reversal=i.lastDir!==0;i.lastDir=dir
  if(reversal)escape(s)
}
function encounter(s,h){
  const type=h.type
  if(type==='goose'){
    s.goose={id:h.id,x:s.x>0?-1.38:1.38,time:3.5,reach:0,stolen:s.meat>0}
    s.meat=Math.max(0,s.meat-1);s.events.push('honk');return
  }
  const duration=type==='vampire'?1.55:1.65
  s.interaction={id:h.id,type,time:duration,duration,goal:type==='ufo'?4:5,count:0,lastDir:0}
  s.events.push(type==='ufo'?'beam':'grab')
}
function updateEncounter(s,dt){
  const i=s.interaction
  if(i && (i.time-=dt)<=0){
    const beam=i.type==='ufo'
    s.soupPct-=beam?22:24;s.combo=0
    if(beam){s.meat=Math.max(0,s.meat-1);s.bowlDrop=.36}
    s.events.push(beam?'abducted':'sipped');s.interaction=null
  }
  const g=s.goose
  if(g){
    g.time-=dt
    g.reach=clamp(g.reach+dt*(Math.abs(s.x-g.x)<.78?2.8:-1.8),0,1)
    if(g.time<2.65&&g.reach>=1){
      if(g.stolen)s.meat++
      s.soupPct=Math.min(100,s.soupPct+8);s.toppings+=100
      reward(s,'recovered');s.goose=null
    }else if(g.time<=0){s.events.push('gooseGone');s.goose=null}
  }
}
export function triggerCrash(s){
  if(s.crashing||s.endingId)return
  s.crashing=true;s.crashAnim=.0001;s.interaction=s.goose=null;s.combo=0;s.events.push('splat')
}
function finish(s){
  if(s.mode==='standard'&&!s.crashing)s.bonus+=Math.round(s.soupPct*10+Math.max(0,48-s.elapsed)*5)
  s.stars=s.crashing?1:s.soupPct>=80?5:s.soupPct>=55?4:s.soupPct>=30?3:2
  s.endingId=s.crashing?(s.soupPct<=0?'empty':'crash'):['','','dry','half','gold','god'][s.stars]
}
function resolve(s,h){
  const gap=Math.abs(hazardX(h,s.distance)-s.x),type=h.type
  if(isPickup(type)){
    if(gap<.9){h.hit=true;s.events.push('pick:'+type)
      if(type==='pouch')s.soupPct=Math.min(100,s.soupPct+14)
      else{s.toppings+=100;if(type==='meat')s.meat=Math.min(2,s.meat+1)}
    }
    return
  }
  if(type==='vampire'||type==='goose'||type==='ufo'&&!h.high){encounter(s,h);return}
  const width=type==='android'||type==='tentacle'||h.high?4.4:type==='stork'?1.85:type==='shark'?1.55:1.05
  const action=actionFor(h)
  if(gap<width){
    if((action==='jump'&&s.jumpY>.48)||(action==='duck'&&s.duckTime>.05)){
      reward(s,action==='jump'?'vault':'under');return
    }
    h.hit=true;s.lives--;s.soupPct-=type==='yeti'?16:18;s.soupTiltVel+=2;s.invul=.48;s.combo=0;s.events.push('crash')
  }else if(gap<width+.54){s.nearMisses++;reward(s,'near')}
}
export function step(s,realDt){
  if(s.endingId)return
  if(s.crashing){s.crashAnim=Math.min(1,s.crashAnim+realDt/1.2);if(s.crashAnim===1)finish(s);return}
  s.elapsed+=realDt
  const dt=realDt*(s.slowmo>0?.45:1)
  s.slowmo=Math.max(0,s.slowmo-realDt)
  const cruise=18.5+(s.mode==='endless'?9.5*(1-Math.exp(-s.distance/1200)):0)
  s.speed+=((s.brace?cruise*.64:cruise)-s.speed)*Math.min(1,dt*5)
  s.distance+=s.speed*dt
  if(s.mode==='standard')s.distance=Math.min(COURSE,s.distance)
  else if(s.nextEvent<s.distance+140)populate(s)
  const prev=s.vx,desired=clamp((s.targetX-s.x)*7,-8.5,8.5)
  s.vx+=(desired-prev)*Math.min(1,dt*9);s.x=clamp(s.x+s.vx*dt,-LIMIT,LIMIT)
  s.soupTiltVel+=-(s.vx-prev)*.62*(s.brace?.5:1)-(17*s.soupTilt+3.5*(s.brace?2:1)*s.soupTiltVel)*dt
  s.soupTilt+=s.soupTiltVel*dt
  const excess=Math.max(0,Math.abs(s.soupTilt)-SPILL_THRESHOLD)
  s.spilling=excess>0;s.soupPct-=excess*62*dt
  s.invul=Math.max(0,s.invul-dt);s.duckTime=Math.max(0,s.duckTime-dt)
  if(s.bowlDrop>0){s.bowlDrop=Math.max(0,s.bowlDrop-dt);if(!s.bowlDrop)s.events.push('splashdown')}
  s.landTime=Math.max(0,s.landTime-dt)
  if(s.jumpTime){
    s.airTime+=Math.min(s.jumpTime,dt);s.jumpTime=Math.max(0,s.jumpTime-dt)
    const f=s.jumpTime/.7;s.jumpY=1.46*4*f*(1-f)
    if(!s.jumpTime){const impact=s.airTime*(s.brace?.72:1);s.soupPct-=7*impact;s.soupTiltVel+=4.2*impact;s.landTime=.32;s.events.push('land')}
  }
  updateEncounter(s,dt)
  if(s.distance>=(s.mode==='endless'?340:COURSE*.48)){
    if(!s.bossActive){s.bossActive=true;s.events.push('pursuit')}
    s.bossDistance=clamp(s.bossDistance+dt*(s.brace?-8:1.35),0,24)
    if(s.bossDistance<14 && (s.stompTime-=dt)<=0){s.events.push('stomp');s.stompTime=.58}
    if(s.bossDistance===0){s.lives=0;triggerCrash(s);return}
  }
  for(const h of s.hazards){
    if(h.done)continue
    const ahead=h.d-s.distance
    if(!h.warned&&ahead<34&&!isPickup(h.type)){h.warned=true;s.events.push('warn:'+h.type)}
    if(ahead<=0){h.done=true;resolve(s,h)}
  }
  s.soupPct=clamp(s.soupPct,0,100)
  if(s.soupPct<=0||s.lives<=0)triggerCrash(s)
  else if(s.mode==='standard'&&s.distance===COURSE)finish(s)
}
