export const COURSE = 1150
export const LIMIT = 3.4
export const LANES = [-2.2, 0, 2.2]
export const SPILL_THRESHOLD = 0.19
const SLOSH_GAIN = 0.62, SPRING_K = 17, DAMPING = 3.5
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
export const stages = ['霓虹夜街暖身', '怪獸出沒區', '荒謬極限區', '終點衝刺']
export const stageAt = d => d < 260 ? 0 : d < 560 ? 1 : d < 920 ? 2 : 3
export const names = {hole:'路面坑洞',cone:'施工路錐',bump:'減速帶',manhole:'積水人孔',yeti:'雪怪橫越',shark:'鯊魚出沒',stork:'飛鳥俯衝',android:'巡邏機器人',vampire:'吸血鬼夜襲',alien:'異形突襲',tentacle:'觸手破土',ufo:'引力光束',meat:'叉燒',egg:'溏心蛋',nori:'海苔',pouch:'濃縮湯包'}
export const isPickup = type => ['meat','egg','nori','pouch'].includes(type)
export const isBump = type => ['hole','manhole','bump'].includes(type)
function random(seed) {
  return () => { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296 }
}
export function course(seed) {
  const rng = random(seed), items = []
  function add(type,d,lane) {
    items.push({type,d,baseX:LANES[lane],phase:rng()*6.28,id:items.length,done:false,warned:false,hit:false})
  }
  const sections = [
    [30,['hole','cone','bump','cone','manhole','cone','bump','cone'],28],
    [275,['yeti','shark','stork','android','cone','shark','yeti','android','stork','manhole'],28],
    [578,['vampire','alien','tentacle','ufo','vampire','tentacle','alien','ufo','cone','vampire','alien'],30],
    [930,['ufo','shark','vampire','shark','ufo','tentacle','vampire'],29]
  ]
  for(const [start,types,gap] of sections) types.forEach((type,i)=>{
    const d=start+i*gap+Math.floor(rng()*5)
    const lane=Math.floor(rng()*3)
    add(type,d,lane)
    if(i%2===0) add(['meat','egg','nori'][Math.floor(rng()*3)],d+12,(lane+1+Math.floor(rng()*2))%3)
  })
  ;[226,487,813,1058,1128].forEach(d=>add('pouch',d,Math.floor(rng()*3)))
  return items.sort((a,b)=>a.d-b.d)
}
export function hazardX(h,d) {
  const off=d-h.d
  const wave=Math.sin(off*0.09+h.phase)
  if(h.type==='ufo') return 2.65*wave
  if(h.type==='yeti'||h.type==='android'||h.type==='stork') return clamp(h.baseX+wave*(h.type==='yeti'?1.8:1.15),-3.5,3.5)
  if(h.type==='alien'||h.type==='vampire') return h.baseX + (h.baseX>0?1:-1)*clamp((-off-2)*0.14,0,3.9)
  return h.baseX
}
export function createGame(seed=1) {
  return {seed,distance:0,courseLength:COURSE,soupPct:100,soupTilt:0,soupTiltVel:0,x:0,vx:0,ax:0,targetX:0,brace:false,speed:17.5,lives:3,toppings:0,nearMisses:0,combo:0,bonus:0,elapsed:0,invul:0,slowmo:0,spilling:false,endingId:null,stars:0,events:[],hazards:course(seed)}
}
export function finish(s) {
  s.stars=s.lives<=0||s.soupPct<=0?1:s.soupPct>=80?5:s.soupPct>=55?4:s.soupPct>=30?3:2
  s.endingId=s.stars===1?(s.lives<=0?'crash':'empty'):['','','dry','half','gold','god'][s.stars]
  s.bonus+=Math.round(s.soupPct*10+Math.max(0,100-s.elapsed)*5)
}
export function step(s,dt) {
  if(s.endingId) return
  s.elapsed+=dt
  s.slowmo=Math.max(0,s.slowmo-dt)
  if(s.slowmo>0) dt*=0.36
  const speed=s.brace?10.5:17.5
  s.speed+=(speed-s.speed)*Math.min(1,dt*4)
  s.distance=Math.min(COURSE,s.distance+s.speed*dt)
  const desired=clamp((clamp(s.targetX,-LIMIT,LIMIT)-s.x)*7,-8.5,8.5)
  const prev=s.vx
  s.vx+=(desired-prev)*Math.min(1,dt*9)
  s.x=clamp(s.x+s.vx*dt,-LIMIT,LIMIT)
  if(Math.abs(s.x)===LIMIT && s.x*s.vx>0) s.vx=0
  s.ax=(s.vx-prev)/dt
  s.soupTiltVel+=(-s.ax*SLOSH_GAIN*(s.brace?0.5:1)-SPRING_K*s.soupTilt-DAMPING*(s.brace?2:1)*s.soupTiltVel)*dt
  s.soupTilt+=s.soupTiltVel*dt
  const excess=Math.max(0,Math.abs(s.soupTilt)-SPILL_THRESHOLD)
  if(excess>0 && !s.spilling) s.events.push('slosh')
  s.spilling=excess>0
  s.soupPct-=excess*85*dt
  if(s.spilling) s.combo=0
  s.invul=Math.max(0,s.invul-dt)
  for(const h of s.hazards) {
    const ahead=h.d-s.distance
    if(h.done||ahead>32) continue
    const pickup=isPickup(h.type)
    if(!h.warned && !pickup && !isBump(h.type) && h.type!=='cone') {h.warned=true;s.events.push('warn:'+h.type)}
    const gap=Math.abs(hazardX(h,s.distance)-s.x)
    if(h.type==='ufo' && Math.abs(ahead)<5 && gap<1.05) {
      s.soupPct-=18*dt;s.spilling=true;s.combo=0
      if(!h.hit) s.events.push('beam')
      h.hit=true
    }
    if(ahead>(h.type==='ufo'?-5:0)) continue
    h.done=true
    if(pickup) {
      if(gap<0.95) {
        if(h.type==='pouch') s.soupPct=Math.min(100,s.soupPct+14)
        else {s.toppings+=100;s.bonus+=100}
        s.events.push('pick:'+h.type);h.hit=true
      }
    } else if(h.type!=='ufo' && gap<(h.type==='yeti'?0.96:0.72)) {
      h.hit=true
      if(isBump(h.type)) {
        s.soupTiltVel+=(h.phase<3?-1:1)*(s.brace?1.3:3.9);s.soupPct-=s.brace?2:5;s.combo=0;s.events.push('bump')
      } else if(s.invul<=0) {
        s.soupPct-=16+h.phase*0.95;s.lives--;s.invul=1.1;s.combo=0;s.soupTiltVel+=2.5;s.events.push('crash')
      }
    } else if(!h.hit && gap<=1.05 && !s.spilling && s.invul<=0) {
      s.nearMisses++;s.combo++;s.bonus+=50*s.combo;s.slowmo=0.14;s.events.push('near')
    }
  }
  s.soupPct=clamp(s.soupPct,0,100)
  if(s.lives<=0||s.soupPct<=0||s.distance>=COURSE) finish(s)
}
