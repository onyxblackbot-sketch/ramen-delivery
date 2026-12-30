import * as T from 'three'
import {RoomEnvironment} from './vendor/RoomEnvironment.js'
import {mergeGeometries} from './vendor/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js'
import {character} from './models.js'
import {COURSE,hazardX,isPickup,isBump,SPILL_THRESHOLD,clamp} from './rules.js'

const mat=(color,roughness=.45,metalness=.15)=>new T.MeshStandardMaterial({color,roughness,metalness})
const glow=color=>new T.MeshBasicMaterial({color})
const mesh=(geo,material,parent,x=0,y=0,z=0)=>{
  const m=new T.Mesh(geo,material);m.position.set(x,y,z);parent.add(m);return m
}
const box=(p,m,x,y,z,w,h,d)=>mesh(new T.BoxGeometry(w,h,d),m,p,x,y,z)
const curved=(p,m,x,y,z,w,h,d,r=.06)=>mesh(new RoundedBoxGeometry(w,h,d,2,r),m,p,x,y,z)
const ball=(p,m,x,y,z,w,h,d)=>{
  const o=mesh(new T.SphereGeometry(1,18,12),m,p,x,y,z);o.scale.set(w,h,d);return o
}
const cyl=(p,m,x,y,z,top,bottom,h,n=32)=>mesh(new T.CylinderGeometry(top,bottom,h,n),m,p,x,y,z)
function tube(p,m,points,r) {
  return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v))),Math.max(8,points.length*4),r,7,false),m,p)
}
function ring(p,m,x,y,z,r,t=.025){
  const o=mesh(new T.TorusGeometry(r,t,6,56),m,p,x,y,z);o.rotation.x=Math.PI/2;return o
}
function canvasMap(w,h,draw) {
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h)
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;return texture
}
const flatMap=map=>new T.MeshBasicMaterial({map,side:T.DoubleSide})
function lettering(word,fg,bg,vertical=false){
  const w=vertical?96:384,h=vertical?384:96
  return flatMap(canvasMap(w,h,(c)=>{
    c.fillStyle=bg;c.fillRect(0,0,w,h);c.strokeStyle=fg;c.lineWidth=3;c.strokeRect(5,5,w-10,h-10)
    c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';c.shadowBlur=8;c.shadowColor=fg
    if(vertical){c.font='bold 66px sans-serif';[...word].forEach((v,i)=>c.fillText(v,w/2,24+(i+.5)*(h-48)/word.length))}
    else{c.font='bold 55px sans-serif';c.fillText(word,w/2,h/2,w-24)}
  }))
}
function batch(group){
  group.updateMatrixWorld(true)
  const groups=new Map()
  group.traverse(o=>{if(o.isMesh){const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);if(!groups.has(o.material))groups.set(o.material,[]);groups.get(o.material).push(g)}})
  const result=new T.Group()
  for(const [material,geos] of groups){mesh(mergeGeometries(geos),material,result);geos.forEach(g=>g.dispose())}
  return result
}
function discTexture(){
  return canvasMap(64,64,(c)=>{const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#ffffffe0');g.addColorStop(.38,'#ffffff70');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,64,64)})
}
function pool(parent,color,x,z,w,d,opacity,texture) {
  const m=new T.MeshBasicMaterial({color,map:texture,transparent:true,opacity,depthWrite:false})
  const o=mesh(new T.PlaneGeometry(w,d),m,parent,x,.026,z);o.rotation.x=-Math.PI/2;return o
}
function facade(seed) {
  return flatMap(canvasMap(256,512,(c,w,h)=>{
    const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    c.fillStyle=['#16202f','#1e2230','#292330'][seed%3];c.fillRect(0,0,w,h)
    for(let row=0;row<15;row++)for(let col=0;col<6;col++){
      let x=col*43+4,y=row*35+6
      const colors=['#365258','#435264','#846755','#803f58','#48787a','#c79a67']
      c.fillStyle=rand()<.62?'#121b27':colors[Math.floor(rand()*colors.length)]
      c.fillRect(x,y,32,19);c.fillStyle='#15202ac4';c.fillRect(x+15,y,2,20);c.fillRect(x,y+14,32,2)
      c.fillStyle='#64708025';c.fillRect(x-2,y+20,36,2)
    }
  }))
}
function street(sc,disc){
  const section=new T.Group(),concrete=mat(0x27313e,.74,.02),white=mat(0xcdc8c6),yellow=mat(0xcd9857),pole=mat(0x4d5c6f,.25,.75)
  const signs=[['深夜拉麵','#ff8866','#501923'],['怪獸注意','#ffce72','#44341f'],['熱湯外送','#82e7ea','#123c48'],['霓虹公寓','#ff8cc5','#4d183c']]
  const boards=signs.map(([a,b,c])=>lettering(a,b,c,true)),shop=signs.map(([a,b,c])=>lettering(a,b,c))
  const walls=[facade(4),facade(17),facade(29),facade(8)],blue=glow(0x8ffff3),pink=glow(0xff5099),amber=glow(0xffca73)
  const lampGlows=[blue,pink,amber],c24=lettering('24H','#ffdb8a','#532724')
  const shutters=flatMap(canvasMap(128,128,(c)=>{c.fillStyle='#202932';c.fillRect(0,0,128,128)
    c.fillStyle='#303c45';for(let y=0;y<128;y+=6)c.fillRect(0,y,128,2)
    c.fillStyle='#162028';c.fillRect(4,17,57,111);c.fillStyle='#3a4850';c.fillRect(7,21,51,107)
    const light=c.createLinearGradient(0,24,0,96);light.addColorStop(0,'#bb9476');light.addColorStop(.49,'#4a504d');light.addColorStop(1,'#4d3744')
    c.fillStyle=light;c.fillRect(10,25,45,64);c.fillStyle='#29303b';c.fillRect(31,25,3,68);c.fillRect(9,63,48,3)
    c.fillStyle='#718481';c.fillRect(65,33,15,24);c.fillStyle='#384248';c.fillRect(67,38,10,3);c.fillRect(67,44,8,2)}))
  for(let side of [-1,1]){
    box(section,concrete,side*6,.095,-30,3.2,.2,60)
    box(section,yellow,side*4.17,.012,-30,.105,.015,60)
    for(let i=0;i<6;i++){
      const id=(i+(side+1))%4,z=-i*10-5,height=9+((i*11+(side+1)*4)%18)
      box(section,walls[id],side*10,height/2+.15,z,6,height,9.85)
      box(section,shutters,side*7,1.45,z,.23,2.65,8.7)
      box(section,shop[id],side*6.9,3.45,z,.28,1.05,8.3)
      const awning=box(section,lampGlows[id%3],side*6.65,2.86,z,.8,.09,8.2);awning.rotation.z=side*-.09
      box(section,walls[(id+1)%4],side*(14+i%3),height*.85,z-2,7,height*1.7,8)
      if(i%2===0){
        box(section,pole,side*5.55,4.2,z,.10,8.4,.10)
        box(section,pole,side*4.85,8.35,z,1.5,.1,.12)
        box(section,amber,side*4.14,8.28,z,.69,.09,.27)
        mesh(new T.PlaneGeometry(1.15,4.3),boards[id],section,side*5.93,5.65,z+1.3)
        box(section,pole,side*6.6,7.58,z+1.26,1.45,.09,.08)
      }else{
        mesh(new T.PlaneGeometry(2.05,.85),c24,section,side*6.2,3.25,z+.8)
      }
    }
  }
  for(let z=-2;z>-60;z-=6) for(const x of [-1.1,1.1])box(section,white,x,.016,z,.066,.015,2.65)
  const cable=mat(0x0c111c)
  for(const z of [-13,-44]) for(let k=0;k<3;k++){
    tube(section,cable,[[-7,8.6+k*.24,z],[0,7.8+k*.24,z+.35],[7,8.9+k*.24,z+.5]],.014)
  }
  const tiles=batch(section)
  const haze=new T.MeshBasicMaterial({map:disc,color:0xf16caf,transparent:true,blending:T.AdditiveBlending,opacity:.16,depthWrite:false})
  const ice=haze.clone();ice.color.set(0x65efff)
  for(let i=0;i<6;i++){
    const side=i%2?1:-1
    mesh(new T.PlaneGeometry(4.25,8),i%2?haze:ice,tiles,side*5.95,5.65,-i*10-3.8)
  }
  const strips=[]
  // Streaked reflections run along the wet street in the color of each shop sign.
  const reflect=canvasMap(256,512,(c,w,h)=>{
    let seed=43
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    const colors=['251,90,142','91,213,225','239,147,75']
    for(let j=0;j<15;j++){
      const k=j%3,cx=j%2===0?12+rng()*73:170+rng()*78,cy=rng()*h,width=4+rng()*16,len=50+rng()*220
      for(let row=0;row<len;row+=rng()*1.3+.8){
        const spread=.4+row/len*.9,jitter=(rng()-.5)*width*.55,rad=width*spread*rng()
        const grad=c.createLinearGradient(cx-rad,0,cx+rad+.01,0),intensity=.5*(1-row/len)*(.3+rng()*.7)
        grad.addColorStop(0,'rgba('+colors[k]+',0)');grad.addColorStop(.5,'rgba('+colors[k]+','+intensity+')');grad.addColorStop(1,'rgba('+colors[k]+',0)')
        c.fillStyle=grad;c.fillRect(cx-rad+jitter,(cy+row)%h,rad*2+1,2)
      }
    }
    for(let i=0;i<2450;i++){
      const band=i%6,x=(band+.5)*w/6+(rng()-.5)*33,y=rng()*h
      c.fillStyle='rgba('+colors[band%3]+','+(rng()*.26)+')';c.fillRect(x,y,rng()*8+.6,rng()*2+.4)
    }
  })
  const reflection=new T.MeshBasicMaterial({map:reflect,transparent:true,opacity:.82,depthWrite:false})
  const wet=mesh(new T.PlaneGeometry(8.8,60),reflection,tiles,0,.022,-30);wet.rotation.x=-Math.PI/2
  for(let i=0;i<6;i++){let side=i%2===0?1:-1;pool(tiles,[0xdd3377,0x40ccdd,0xff9e51][i%3],side*3.7,-i*10-3,3.2,9,.17,disc)}
  for(let i=0;i<3;i++){const tile=i?tiles.clone():tiles;sc.add(tile);strips.push(tile)}
  return strips
}
function toppings(p,food){
  const sliceTop=new T.MeshStandardMaterial({map:food.pork,roughness:.47})
  const eggTop=new T.MeshStandardMaterial({map:food.egg,roughness:.35})
  const face=(parent,material,r,w,d,y)=>{
    const top=mesh(new T.CircleGeometry(r,48),material,parent,0,y,0)
    top.rotation.x=-Math.PI/2;top.scale.set(w,d,1);return top
  }
  const pork=mat(0xa86d45),leaf=new T.MeshStandardMaterial({map:food.sea,roughness:.54,bumpMap:food.sea,bumpScale:.016}),white=mat(0xffedc7),onion=mat(0x6fbf44)
  for(let i=0;i<2;i++){
    const slice=new T.Group();slice.position.set(-.115-i*.20,.036+i*.014,.05-i*.13);p.add(slice);slice.rotation.y=-.7;slice.scale.z=.76
    cyl(slice,pork,0,.008,0,.217,.207,.047)
    face(slice,sliceTop,.216,1,1,.032)
  }
  const half=new T.Group();p.add(half);half.position.set(.24,.033,.085);half.rotation.z=-.18;half.rotation.x=.16
  ball(half,white,0,.008,0,.164,.073,.196)
  face(half,eggTop,.168,1,1.2,.083)
  const edge=cyl(half,white,0,.062,0,.168,.143,.04);edge.scale.z=1.20
  const seaweed=curved(p,leaf,.2,.18,-.22,.33,.37,.025,.01);seaweed.rotation.set(-.3,0,-.19)
  for(let i=0;i<13;i++){const a=i*2.4,r=.04+.027*(i%5);ring(p,onion,Math.cos(a)*r,.06,Math.sin(a)*r-.19,.026,.009)}
  const noodles=mat(0xf6c166)
  for(let i=0;i<6;i++){
    const pts=[];for(let j=0;j<11;j++)pts.push([-.32+j*.047,.029,.225+i*.019+Math.sin(j*1.2+i*.7)*.019]);tube(p,noodles,pts,.011)
  }
}
function scooter(sc,metal,disc,food){
  const body=new T.Group();sc.add(body)
  const red=mat(0xa32e2c,.24,.64),black=mat(0x131a24,.6,.17),silver=mat(0x99adb5,.23,.85),cream=mat(0x172d37,.22,.30),blue=mat(0x203844,.29,.56),tail=glow(0xff473a)
  const wheels=[]
  for(const z of [-.88,.88]){
    const wheel=new T.Group();wheel.position.set(0,.33,z);body.add(wheel)
    const tyre=mesh(new T.TorusGeometry(.255,.085,10,32),black,wheel);tyre.rotation.y=Math.PI/2
    const hub=cyl(wheel,silver,0,0,0,.205,.205,.12);hub.rotation.z=Math.PI/2
    for(let i=0;i<5;i++){const spoke=box(wheel,blue,.07,0,0,.15,.365,.035);spoke.rotation.x=i*Math.PI/5}
    wheels.push(wheel)
  }
  curved(body,blue,0,.35,-.05,.53,.15,1.65);ball(body,red,0,.59,.51,.40,.28,.66)
  curved(body,black,0,.85,.34,.62,.18,.96)
  const panel=curved(body,red,0,.81,-.7,.65,.89,.23,.11);panel.rotation.x=-.23
  curved(body,red,0,1.29,-.81,.46,.27,.25);curved(body,glow(0xffefbe),0,1.31,-.952,.32,.13,.045)
  tube(body,silver,[[-.51,1.35,-.62],[-.31,1.39,-.8],[0,1.31,-.82],[.31,1.39,-.8],[.51,1.35,-.62]],.034)
  for(const side of [-1,1]){
    tube(body,silver,[[side*.42,1.35,-.65],[side*.44,1.56,-.77],[side*.54,1.66,-.78]],.015)
    ball(body,silver,side*.54,1.66,-.78,.105,.062,.038)
    tube(body,metal,[[side*.27,.55,.35],[side*.48,.85,1.28],[side*.48,1,1.33]],.035)
  }
  curved(body,metal,0,.99,1.04,1.02,.095,.84,.04)
  curved(body,black,0,.67,1.035,.53,.23,.12);curved(body,tail,0,.71,1.108,.43,.085,.018,.02)
  mesh(new T.PlaneGeometry(.39,.13),lettering('RD 1150','#282a30','#d1d3bd'),body,0,.54,1.13)
  const rider=character('gamer-girl',1.77);rider.rotation.y=Math.PI;rider.position.set(0,.13,-.02);body.add(rider)
  const bowl=new T.Group();bowl.position.set(0,1.04,1.12);body.add(bowl)
  const profile=[[.001,0],[.21,0],[.25,.04],[.29,.08],[.43,.19],[.52,.33],[.55,.405],[.54,.424],[.516,.42],[.495,.35],[.42,.22],[.22,.07],[.001,.06]].map(([x,y])=>new T.Vector2(x,y))
  mesh(new T.LatheGeometry(profile,64),cream,bowl)
  ring(bowl,mat(0xca984a,.26,.53),0,.345,0,.523,.016);ring(bowl,mat(0x81999a),0,.31,0,.508,.012);ring(bowl,red,0,.094,0,.31,.013)
  for(let side of [-1,1])tube(bowl,black,[[side*.36,.21,.23],[side*.33,.145,.27],[side*.22,.016,.32],[side*.18,-.035,.35]],.033)
  const soup=new T.Group();bowl.add(soup);soup.position.y=.375
  const broth=new T.MeshStandardMaterial({map:food.soup,roughness:.24,metalness:.05,bumpMap:food.soup,bumpScale:.008})
  cyl(soup,broth,0,0,0,.502,.49,.018,64)
  const garnish=new T.Group();toppings(garnish,food);soup.add(batch(garnish))
  const ripple=ring(soup,mat(0xd39b4f,.24),0,.013,0,.458,.002)
  const rim=ring(bowl,glow(0xff933c),0,.414,0,.541,.012)
  const shadow=pool(sc,0x030207,0,.2,1.65,3,.89,disc)
  const light=pool(sc,0xfde7a4,0,-4,3.4,6.5,.38,disc)
  const redPool=pool(sc,0xff1f18,0,1.4,1,1.8,.34,disc)
  return {body,wheels,soup,ripple,rim,shadow,light,redPool}
}
const enemies={yeti:['yeti',2.85,'Idle'],android:['android',1.95,'walk'],shark:['shark',3.2,'swimming'],stork:['stork',2.5,'storkFly_B_'],vampire:['michelle',2,'SambaDance'],alien:['alien',2.35,'TwoTargetBlend'],ufo:['ufo',2.8,'hover']}
function hazard(type,disc){
  const group=new T.Group(),figure=new T.Group();group.add(figure)
  const aquatic=type==='shark'||type==='manhole',cyan=type==='ufo'||aquatic, pickup=isPickup(type)
  const color=pickup?0xfec666:cyan?0x54ebf4:type==='vampire'?0xff305c:0xff7652
  const marker=ring(group,glow(color),0,.042,0,type==='ufo'?1.07:pickup?.54:.86,.021)
  marker.scale.y=1.08
  const halo=pool(group,color,0,0,type==='ufo'?2.4:2,2.4,.34,disc)
  if(enemies[type]){
    const actor=character(...enemies[type]);figure.add(actor);group.userData.mixer=actor.userData.mixer
    if(type==='shark')actor.rotation.y=.85
    if(type==='yeti'||type==='android')actor.rotation.y=.7
    if(type==='ufo'){
      const m=new T.MeshBasicMaterial({color:0x4effeb,transparent:true,opacity:.15,depthWrite:false,side:T.DoubleSide})
      mesh(new T.ConeGeometry(1.05,3.2,32,1,true),m,group,0,1.65,0)
      for(const r of [.48,.78]) ring(group,glow(0x73fff5),0,.065,0,r,.012)
    }
  }else if(type==='tentacle'){
    const pts=[];for(let i=0;i<10;i++){const t=i/9;pts.push([.48*Math.sin(t*5),t*2.8,Math.sin(t*4)*.22])}
    for(let i=0;i<9;i++){
      const a=new T.Vector3(...pts[i]),b=new T.Vector3(...pts[i+1]),r=.34*(1-i/9)
      const arm=cyl(figure,mat(0x8b417e),0,0,0,Math.max(.013,r-.035),r,b.distanceTo(a)+.05,14)
      arm.position.addVectors(a,b).multiplyScalar(.5);arm.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize())
      ball(figure,glow(0xe89aa4),a.x,a.y,a.z+r*.77,r*.48,r*.4,r*.26)
    }
  }else if(type==='cone'){
    box(figure,mat(0x251b1b),0,.06,0,.68,.12,.68);cyl(figure,mat(0xf05e21),0,.5,0,.055,.29,.85)
    cyl(figure,mat(0xffddb3),0,.55,0,.14,.18,.14)
  }else if(isBump(type)){
    if(type==='bump'){
      curved(figure,mat(0xdea13c),0,.08,0,1.5,.21,.62)
      for(let x of [-.4,0,.4])box(figure,mat(0x28292b),x,.187,0,.17,.015,.43)
    }else{const water=cyl(figure,mat(0x102f3e,.08,.76),0,.031,0,.69,.69,.03);water.scale.z=1.35}
  }else if(pickup){
    if(type==='pouch'){
      const gold=mat(0xfcac43,.25,.65);curved(figure,gold,0,.19,0,.62,.78,.18)
      mesh(new T.PlaneGeometry(.5,.27),lettering('濃湯','#ffda94','#7c301d'),figure,0,.23,.10)
    }else if(type==='nori'){
      const seaweed=curved(figure,mat(0x344e30),0,.2,0,.50,.73,.042);seaweed.rotation.z=-.18
    }else if(type==='egg'){
      ball(figure,mat(0xffebba),0,.2,0,.34,.43,.20);ball(figure,mat(0xffa718),0,.17,.16,.21,.20,.085)
    }else{
      const slice=cyl(figure,mat(0xc66a40),0,.24,0,.36,.34,.16);slice.rotation.x=1.05
      const spiral=[];for(let i=0;i<50;i++)spiral.push([i*.006*Math.cos(i*.3),.09,i*.006*Math.sin(i*.3)])
      tube(slice,mat(0xffcf95),spiral,.027)
    }
  }
  if(type==='shark'||type==='tentacle')cyl(group,mat(0x18313a,.09,.72),0,.03,0,.79,.79,.024)
  group.userData.figure=figure;group.userData.halo=halo
  return group
}
function particles(count,size,color,opacity,map){
  const p=new Float32Array(count*3);p.fill(-999)
  const geo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(p,3))
  const points=new T.Points(geo,new T.PointsMaterial({color,size,map,transparent:true,opacity,depthWrite:false}))
  points.frustumCulled=false
  return points
}
export async function loadSurfaceMaps(){
  const loader=new T.TextureLoader()
  const paths=['ramen-detail',...['asphalt','metal'].flatMap(type=>['diff','rough','nor'].map(channel=>'pbr/'+type+'_'+channel))]
  const loaded=await Promise.all(paths.map(async path=>[path,await loader.loadAsync('./assets/'+path+'.webp')]))
  return Object.fromEntries(loaded)
}
export function makeScene(host,maps){
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false})
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.65));host.append(renderer.domElement)
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02
  const scene=new T.Scene();scene.background=new T.Color(0x111b30);scene.fog=new T.FogExp2(0x1e2940,.021)
  const camera=new T.PerspectiveCamera(54,1,.08,145)
  const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),env=pmrem.fromScene(room,.04)
  scene.environment=env.texture;scene.environmentIntensity=.64;room.dispose();pmrem.dispose()
  scene.add(new T.HemisphereLight(0xa8caff,0xad576d,.93))
  const light=new T.DirectionalLight(0xffdda5,1.5);light.position.set(-3,7,4);scene.add(light)
  function pbr(id,rough,metal) {
    const map=maps['pbr/'+id+'_diff'],normalMap=maps['pbr/'+id+'_nor'],roughnessMap=maps['pbr/'+id+'_rough']
    map.colorSpace=T.SRGBColorSpace
    for(const t of [map,normalMap,roughnessMap]){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(id==='asphalt'?2:1,id==='asphalt'?36:1)}
    return new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.35,.35),roughnessMap,roughness:rough,metalness:metal})
  }
  const asphalt=pbr('asphalt',.22,.51),metal=pbr('metal',.36,.7),disc=discTexture()
  const road=mesh(new T.PlaneGeometry(10,180),asphalt,scene,0,0,-68);road.rotation.x=-Math.PI/2
  asphalt.color.set(0x475965);asphalt.envMap=env.texture;asphalt.envMapIntensity=.045
  const atlas=maps['ramen-detail'];atlas.colorSpace=T.SRGBColorSpace
  const food={}
  for(const [name,x,y] of [['pork',0,0],['egg',.5,0],['soup',0,.5],['sea',.5,.5]]){
    const texture=atlas.clone();texture.repeat.set(.498,.498);texture.offset.set(x+.001,y+.001);texture.needsUpdate=true;food[name]=texture
  }
  const strips=street(scene,disc),bike=scooter(scene,metal,disc,food)
  const skyline=canvasMap(960,384,(c,w,h)=>{
    const sky=c.createLinearGradient(0,0,0,h)
    sky.addColorStop(0,'#0c142a');sky.addColorStop(.64,'#303551');sky.addColorStop(1,'#4e4558');c.fillStyle=sky;c.fillRect(0,0,w,h)
    let seed=72
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    for(let layer=0;layer<2;layer++)for(let x=0;x<w;){
      const bw=8+rng()*33,top=h*(.21+.41*rng()+layer*.15)
      c.fillStyle=layer?'#273146':'#30384e';c.fillRect(x,top,bw,h-top)
      if(rng()>.69){c.fillRect(x+bw*.58,top-17,1,17);c.fillStyle='#df6d6d';c.fillRect(x+bw*.58,top-18,1,2)}
      for(let y=top+3;y<h-3;y+=5)for(let col=x+2;col<x+bw-2;col+=4){
        if(rng()>.73){c.fillStyle=['#535c65','#485168','#716360','#455662'][Math.floor(rng()*4)];c.fillRect(col,y,2,1.5)}
      }
      x+=bw+rng()*6
    }
  })
  const backdrop=flatMap(skyline);backdrop.fog=false
  mesh(new T.PlaneGeometry(205,66),backdrop,scene,0,27,-118)
  const finish=new T.Group();scene.add(finish)
  box(finish,mat(0x22333a),0,3.8,-2,10,7.6,1.3)
  box(finish,mat(0x3b2029),0,2.55,-1.2,4.6,5.05,.5)
  for(const side of [-1,1])box(finish,glow(0xff877a),side*2.25,2.4,-.87,.11,4.7,.11)
  mesh(new T.PlaneGeometry(5.9,1.3),lettering('霓虹公寓','#90fff1','#163f44'),finish,0,5.65,-1)
  const customer=character('hvgirl',2.1,'Idle');customer.position.set(1.3,.04,1.4);finish.add(customer)
  pool(finish,0x58dccc,0,0,5,5,.45,disc)
  const actors=new Map(),cache=new Map()
  const rainCount=265,positions=new Float32Array(rainCount*6)
  const rainGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(positions,3))
  const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0xb8cde4,transparent:true,opacity:.22}));rain.frustumCulled=false;scene.add(rain)
  const drops=Array.from({length:rainCount},()=>[Math.random()*20-10,Math.random()*13,Math.random()*45])
  const steam=particles(13,.19,0xffead0,.20,disc);bike.body.add(steam)
  const splashes=particles(65,.104,0xffba37,.98,disc);scene.add(splashes)
  const bits=Array.from({length:65},()=>({life:0}));let index=0,shake=0,lastTime=0
  function splash(s,n,up=false){
    for(let i=0;i<n;i++){
      const b=bits[index++%bits.length];b.life=.25+Math.random()*.45;b.x=s.x+(Math.random()-.5)*.68;b.y=1.49;b.z=1.15+(Math.random()-.5)*.5
      b.vx=(Math.random()-.5)*2.1+Math.sign(s.soupTilt)*1.4;b.vy=up?5.6:1.7+Math.random()*1.7;b.vz=.4+Math.random()*1.8;b.up=up
    }
  }
  function resize(){const w=host.clientWidth,h=host.clientHeight;if(!h||!w)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
  new ResizeObserver(resize).observe(host);resize()
  function render(s,dt){
    const t=lastTime+=dt
    const dz=s.distance%60
    strips.forEach((strip,i)=>strip.position.z=dz+(1-i)*60-60)
    // Keep one section behind the camera as the next section moves through it.
    strips[2].position.z=dz<14?dz+60:dz-120
    for(const tex of [asphalt.map,asphalt.normalMap,asphalt.roughnessMap])tex.offset.y=(s.distance/5)%1
    bike.body.position.set(s.x,.007*Math.sin(s.distance*2.1),0)
    bike.body.rotation.z=s.vx*.027;bike.body.visible=s.invul<=0||Math.floor(s.invul*14)%2===0
    bike.soup.rotation.z=clamp(s.soupTilt,-.30,.30)
    bike.soup.position.y=.18+.202*s.soupPct/100
    bike.soup.scale.setScalar(.72+.28*s.soupPct/100)
    bike.ripple.scale.setScalar(.96+.05*Math.sin(t*7))
    bike.rim.visible=Math.abs(s.soupTilt)>SPILL_THRESHOLD*.78
    bike.wheels.forEach(w=>w.rotation.x=-s.distance/.33)
    bike.light.position.x=bike.redPool.position.x=bike.shadow.position.x=s.x
    for(const [id,obj] of actors){if(obj.userData.seed!==s.seed||obj.userData.d<s.distance-3||obj.userData.d>s.distance+72){
      scene.remove(obj);actors.delete(id);const type=obj.userData.type;if(!cache.has(type))cache.set(type,[]);cache.get(type).push(obj)
    }}
    for(const h of s.hazards){
      const ahead=h.d-s.distance
      if(ahead< -3||ahead>72)continue
      let o=actors.get(h.id)
      if(!o){o=cache.get(h.type)?.pop()??hazard(h.type,disc);Object.assign(o.userData,{seed:s.seed,type:h.type,d:h.d});actors.set(h.id,o);scene.add(o)}
      o.visible=!(isPickup(h.type)&&h.hit)
      o.position.set(hazardX(h,s.distance),0,-ahead)
      const fig=o.userData.figure
      if(isPickup(h.type)){fig.position.y=.57+.13*Math.sin(t*3+h.phase);fig.rotation.y=Math.sin(t*2)*.55}
      if(h.type==='ufo')fig.position.y=3.18+.16*Math.sin(t*3)
      if(h.type==='stork')fig.position.y=.87+Math.min(2,Math.abs(ahead)*.045)+Math.sin(t*4)*.22
      if(h.type==='shark'){fig.position.y=-.82+1.65*Math.max(0,1-Math.abs(ahead-1)/15);fig.rotation.z=Math.sin(ahead*.13)*.4}
      if(h.type==='tentacle'){fig.scale.y=.07+.93*clamp((20-ahead)/16,0,1);fig.rotation.z=Math.sin(t*3)*.13}
      if(h.type==='alien'||h.type==='vampire')fig.rotation.z=Math.sin(t*3)*.07
      o.userData.halo.material.opacity=.3+Math.sin(t*5)*.1
      if(o.visible)o.userData.mixer?.update(dt)
    }
    finish.position.z=s.distance-COURSE-3;finish.visible=s.distance>COURSE-95
    if(finish.visible)customer.userData.mixer?.update(dt)
    for(let i=0;i<drops.length;i++){
      const [x,y,z]=drops[i],j=i*6
      positions[j]=x;positions[j+1]=(y+13000-t*13)%13;positions[j+2]=6-(z+45000-s.distance)%45
      positions[j+3]=x+.021;positions[j+4]=positions[j+1]+.34;positions[j+5]=positions[j+2]-.14
    }
    rainGeo.attributes.position.needsUpdate=true
    const sp=steam.geometry.attributes.position
    for(let i=0;i<13;i++){const k=(t*.59+i/13)%1;sp.setXYZ(i,Math.sin(i*9+k*7)*(.11+k*.095),1.49+k*.57,1.06+Math.cos(i*2)*.18+k*.20)}
    sp.needsUpdate=true
    if(s.spilling)splash(s,Math.max(1,Math.round(dt*57)),s.hazards.some(h=>h.type==='ufo'&&h.hit&&!h.done))
    const bp=splashes.geometry.attributes.position
    bits.forEach((b,i)=>{if(b.life>0){b.life-=dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vy-=(b.up?2:10)*dt;bp.setXYZ(i,b.x,b.y,b.z)}else bp.setXYZ(i,0,-999,0)})
    bp.needsUpdate=true
    shake=Math.max(0,shake-dt)
    const pulse=shake*Math.sin(t*86)*.19
    camera.position.set(s.x*.78+pulse,2.75+pulse,4.52)
    camera.lookAt(s.x*.63,1.16,-3.5)
    renderer.render(scene,camera)
  }
  return {render,impact(s,hard){shake=hard?.45:.21;splash(s,hard?44:19)},canvasOk:()=>!renderer.getContext().isContextLost()}
}
