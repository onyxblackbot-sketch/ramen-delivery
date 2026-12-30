import * as T from 'three'
import {RoomEnvironment} from './vendor/RoomEnvironment.js'
import {mergeGeometries} from './vendor/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js'
import {character,courier,grabBowl} from './models.js'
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
  const lampGlows=[blue,pink,amber],c24=lettering('全日','#ffdb8a','#532724')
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
    const slice=new T.Group();slice.position.set(-.115-i*.20,.036+i*.014,.05-i*.13);p.add(slice);slice.name='叉燒';slice.rotation.y=-.7;slice.scale.z=.76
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
  curved(body,metal,0,.99,1.04,.86,.095,.79,.04)
  curved(body,black,0,.67,1.035,.53,.23,.12);curved(body,tail,0,.71,1.108,.43,.085,.018,.02)
  mesh(new T.PlaneGeometry(.39,.13),lettering('夜 0740','#282a30','#d1d3bd'),body,0,.54,1.13)
  const rider=courier();body.add(rider)
  // The local palette separates the courier's plum bun, teal jersey and dark riding trousers.
  const palette=canvasMap(64,4,c=>{
    const colors=['#fff5e7','#1c2431','#674462','#392c48','#50354f','#deb197','#283848','#f0af63','#e7edee']
    colors.forEach((color,i)=>{c.fillStyle=color;c.fillRect(i*4,0,4,4)})
  })
  palette.magFilter=T.NearestFilter;palette.minFilter=T.NearestFilter
  rider.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.map=palette}})
  const uniform=new T.Group(),jersey=mat(0x168781,.68,.02),knit=mat(0x15434b,.85,.02)
  const bonePos=name=>rider.getObjectByName('mixamorig'+name).getWorldPosition(new T.Vector3())
  const neck=bonePos('Neck')
  const torso=new T.Group();torso.position.set(.02,.95,-.22);torso.rotation.y=-.64;uniform.add(torso)
  // A cinched jacket, broad at the shoulders, leaves the head and glove silhouettes clear.
  const seam=[[.145,.00],[.164,.036],[.16,.12],[.20,.29],[.196,.34],[.13,.39],[.09,.40]]
  const coat=mesh(new T.LatheGeometry(seam.map(([r,y])=>new T.Vector2(r,y)),24),jersey,torso)
  coat.scale.z=.81
  cyl(torso,knit,0,.016,0,.15,.145,.040).scale.z=.84
  const patch=canvasMap(128,128,c=>{
    c.beginPath();c.arc(64,64,59,0,Math.PI*2);c.fillStyle='#123e42';c.fill()
    c.lineWidth=4;c.strokeStyle='#f2b678';c.stroke()
    c.fillStyle='#fff0d1';c.beginPath();c.arc(64,65,37,0,Math.PI);c.fill()
    c.fillRect(51,103,26,4);c.lineCap='round';c.lineWidth=6;c.strokeStyle='#ff9262'
    for(const x of [56,74]){c.beginPath();c.moveTo(x,56);c.lineTo(x+22,27);c.stroke()}
  })
  mesh(new T.PlaneGeometry(.17,.17),new T.MeshBasicMaterial({map:patch,transparent:true,alphaTest:.35}),torso,0,.23,.15)
  const ivory=mat(0xf4e4bb,.65,.03)
  for(const side of ['Left','Right']){
    const shoulder=bonePos(side+'Arm'),elbow=bonePos(side+'ForeArm'),hand=bonePos(side+'Hand')
    function sleeve(a,b,r1,r2,material){
      const p=a.clone().lerp(b,.5),dir=b.clone().sub(a)
      const part=cyl(uniform,material,p.x,p.y,p.z,r2,r1,dir.length()+.012,18)
      part.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())
    }
    ball(uniform,jersey,shoulder.x,shoulder.y,shoulder.z,.09,.083,.094)
    sleeve(shoulder,elbow,.088,.068,jersey)
    sleeve(shoulder.clone().lerp(elbow,.34),shoulder.clone().lerp(elbow,.45),.085,.083,ivory)
    ball(uniform,jersey,elbow.x,elbow.y,elbow.z,.072,.063,.068)
    sleeve(elbow,hand,.070,.043,jersey)
    sleeve(elbow.clone().lerp(hand,.82),hand,.05,.041,knit)
    ball(uniform,knit,hand.x,hand.y,hand.z,.05,.044,.05)
  }
  const ribbon=mat(0xe86846,.68,.03),bun=bonePos('HeadTop_End')
  const clasp=new T.Group();clasp.position.copy(bun).add(new T.Vector3(.007,-.085,.03))
  for(const side of [-1,1]){
    const loop=ball(clasp,ribbon,side*.038,.014,0,.05,.027,.023);loop.rotation.z=side*.41
  }
  ball(clasp,ivory,0,0,.016,.021,.020,.017);uniform.add(clasp)
  const kerchief=mat(0xec6234,.85,0)
  ball(uniform,kerchief,neck.x,neck.y+.012,neck.z,.103,.047,.095)
  // Folded cloth ribbons taper behind her left shoulder.
  const silk=kerchief.clone();silk.side=T.DoubleSide
  for(const [width,reach,lift] of [[.042,.39,.06],[.031,.29,0]]){
    const positions=[]
    for(let i=0;i<=9;i++){
      const t=i/9,x=neck.x-.05-.19*t,y=neck.y+.016+lift*t+.032*Math.sin(t*7),z=neck.z+.05+reach*t
      const w=width*(1-.66*t)
      positions.push(x-w,y,z,x+w,y+.018*t,z)
    }
    const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3)),idx=[]
    for(let j=0;j<18;j+=2)idx.push(j,j+1,j+2,j+1,j+3,j+2)
    geo.setIndex(idx);geo.computeVertexNormals();mesh(geo,silk,uniform)
  }
  const posture=new T.Group();body.add(posture);posture.add(rider,batch(uniform))
  const key=new T.PointLight(0xffe6d0,13,3.3)
  key.position.set(1.2,3.3,1.0);body.add(key)
  const bowl=new T.Group();bowl.position.set(-.10,1.04,1.19);bowl.scale.setScalar(.64);body.add(bowl)
  const profile=[[.001,0],[.21,0],[.25,.04],[.29,.08],[.43,.19],[.52,.33],[.55,.405],[.54,.424],[.516,.42],[.495,.35],[.42,.22],[.22,.07],[.001,.06]].map(([x,y])=>new T.Vector2(x,y))
  mesh(new T.LatheGeometry(profile,64),cream,bowl)
  ring(bowl,mat(0xca984a,.26,.53),0,.345,0,.523,.016);ring(bowl,mat(0x81999a),0,.31,0,.508,.012);ring(bowl,red,0,.094,0,.31,.013)
  for(let side of [-1,1])tube(bowl,black,[[side*.36,.21,.23],[side*.33,.145,.27],[side*.22,.016,.32],[side*.18,-.035,.35]],.033)
  const soup=new T.Group();bowl.add(soup);soup.position.y=.375
  const broth=new T.MeshStandardMaterial({map:food.soup,roughness:.24,metalness:.05,bumpMap:food.soup,bumpScale:.008})
  cyl(soup,broth,0,0,0,.502,.49,.018,64)
  const garnish=new T.Group();toppings(garnish,food);const pork=garnish.children.filter(o=>o.name==='叉燒');pork.forEach(o=>soup.add(o));soup.add(batch(garnish))
  // A thin sheet curls across the high lip when lateral acceleration sends broth over it.
  const sheet=new T.Group();bowl.add(sheet)
  const liquid=mat(0xcf7819,.14,.08);liquid.side=T.DoubleSide;liquid.transparent=true;liquid.opacity=.73
  const vertices=[],faces=[]
  for(let j=0;j<=6;j++)for(let i=0;i<=14;i++){
    const t=j/6,u=i/7-1,crest=1-u*u,wave=.55+.45*Math.cos(u*8)
    const z=u*.33,edge=Math.sqrt(.48*.48-z*z)
    vertices.push(edge+crest*(.48*t+.15*wave*t*t),.38+crest*(.69*t-.56*t*t+.15*wave*t*t),z*(1-.2*crest*t))
    if(j&&i){const k=j*15+i;faces.push(k-16,k-15,k,k-16,k,k-1)}
  }
  const skin=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  skin.setIndex(faces);skin.computeVertexNormals();mesh(skin,liquid,sheet)
  const ripple=ring(soup,mat(0xd39b4f,.24),0,.013,0,.458,.002)
  const rim=ring(bowl,glow(0xff933c),0,.414,0,.541,.012)
  const shadow=pool(sc,0x030207,0,.2,1.65,3,.89,disc)
  const light=pool(sc,0xfde7a4,0,-4,3.4,6.5,.38,disc)
  const redPool=pool(sc,0xff1f18,0,1.4,1,1.8,.34,disc)
  return {posture,pork,body,bowl,sheet,wheels,soup,ripple,rim,shadow,light,redPool}
}
const enemies={
  yeti:['yeti',3.5,'Idle'],android:['android',2.35,'walk'],shark:['shark',4.35,'bite'],
  goose:['stork',2.4,'storkFly_B_'],stork:['stork',2.65,'storkFly_B_'],vampire:['michelle',2.45,'SambaDance'],
  alien:['alien',2.65,'TwoTargetBlend'],ufo:['ufo',4.1]
}
const alerts={goose:0xffc64f,yeti:0x83daff,android:0xffaf46,shark:0x44deff,stork:0xffcd72,
  vampire:0xff244a,alien:0x97ff7b,tentacle:0xff69b9,ufo:0x40fff0}
function lightActor(actor,color,intensity){
  const materials=new Map()
  actor.traverse(o=>{
    if(!o.isMesh)return
    const source=o.material
    if(!materials.has(source)){
      const m=source.clone()
      if(m.emissive && !m.emissiveMap){m.emissive.setHex(color);m.emissiveIntensity=intensity}
      materials.set(source,m)
    }
    o.material=materials.get(source)
  })
}
function mantle(figure){
  const velvet=mat(0x711833,.8,.03);velvet.side=T.DoubleSide
  const lining=mat(0xc23a4f,.55,.08);lining.side=T.DoubleSide
  const cape=new T.Group(),rows=5,n=26,vertices=[],idx=[]
  // Open front and a scalloped hem leave the vampire's hand, stance and face visible.
  for(let j=0;j<rows;j++)for(let i=0;i<=n;i++){
    const a=(i/n-.5)*3.85,t=j/(rows-1),fold=.06*Math.cos(10*a)*t
    vertices.push((.31+t*.49+fold)*Math.sin(a),
      1.85-1.51*t+.11*t*t*Math.cos(10*a),.005-(.18+.40*t+fold)*Math.cos(a)-t*.32)
    if(j&&i){const k=j*(n+1)+i;idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)}
  }
  const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(idx);geo.computeVertexNormals();mesh(geo,velvet,cape)
  const collar=mesh(new T.CylinderGeometry(.44,.23,.27,20,1,true,Math.PI*.4,Math.PI*1.20),lining,cape,0,1.94,-.06)
  collar.rotation.x=-.26;figure.add(cape)
}
function hazard(type,disc){
  const group=new T.Group(),figure=new T.Group();group.add(figure)
  const pickup=isPickup(type)
  const color=alerts[type]??(pickup?0xfec666:type==='manhole'?0x54ebf4:0xff7652)
  const marker=ring(group,glow(color),0,.080,0,alerts[type]?1.31:pickup?.54:.86,alerts[type] ? .036 : .021)
  marker.scale.y=1.08
  const halo=pool(group,color,0,0,alerts[type]?3.7:2,alerts[type]?3.7:2.4,.34,disc)
  if(alerts[type]){
    group.userData.marker=marker
    const aura=new T.Sprite(new T.SpriteMaterial({map:disc,color,transparent:true,opacity:.32,blending:T.AdditiveBlending,depthWrite:false}))
    aura.position.set(0,1.35,-.55);aura.scale.set(4,4,1);figure.add(aura)
    if(type==='ufo'){aura.position.y=.5;aura.scale.set(5.4,2.7,1)}
  }
  if(enemies[type]){
    const actor=character(...enemies[type]);lightActor(actor,color,type==='alien'?.034:.085);figure.add(actor);group.userData.subject=actor;group.userData.mixer=actor.userData.mixer
    if(type==='goose'){
      actor.traverse(o=>{if(o.isMesh){o.material.vertexColors=false;o.material.color.setHex(0xfff7e5)}})
      const beak=new T.Group();figure.add(beak)
      ball(beak,mat(0xfff3da),0,.08,-.11,.14,.15,.18)
      for(const sign of [-1,1]){
        ball(beak,glow(0x262129),sign*.116,.13,-.053,.031,.036,.031)
        ball(beak,glow(0xffffff),sign*.132,.145,-.032,.010,.010,.010)
      }
      const bill=mesh(new T.ConeGeometry(.115,.42,8),mat(0xf58920),beak);bill.rotation.x=Math.PI/2;bill.scale.set(1.18,1,.62)
      const pork=cyl(beak,mat(0xba6135),0,-.14,.20,.23,.23,.065);pork.rotation.x=1.18
      const swirl=[]
      for(let k=0;k<33;k++)swirl.push([Math.cos(k*.43)*k*.006,.04,Math.sin(k*.43)*k*.006])
      tube(pork,mat(0xffdb96),swirl,.021)
      // Find the animated beak tip of the morphed bird in actor coordinates.
      actor.updateMatrixWorld(true)
      const vertex=new T.Vector3();let tip=-Infinity
      actor.traverse(o=>{if(o.isMesh)for(let i=0;i<o.geometry.attributes.position.count;i++){
        o.getVertexPosition(i,vertex);o.localToWorld(vertex)
        if(vertex.z>tip){tip=vertex.z;group.userData.billTip={part:o,index:i,beak};beak.position.copy(vertex)}
      }})
      beak.position.z+=.09
      const flag=mesh(new T.OctahedronGeometry(.20),glow(0xffdc66),figure,0,1.35,0)
      ring(figure,glow(0xffcb53),0,1.1,0,.24,.022)
      group.userData.beacon=flag
    }
    if(type==='goose'){
      const feet=[]
      for(const side of [-1,1]){
        const leg=new T.Group();figure.add(leg);leg.position.set(side*.1,.23,-.13)
        tube(leg,mat(0xe68d30),[[0,.07,-.09],[0,-.12,0],[0,-.20,.08]],.032)
        ball(leg,mat(0xef9536),0,-.21,.14,.074,.026,.14)
        feet.push(leg)
      }
      group.userData.feet=feet
    }
    if(type==='yeti'){
      const arm=actor.getObjectByName('Yeti_RightArm')
      group.userData.throwArm={arm,rest:arm.rotation.x}
      const ice=new T.Group();group.add(ice);group.userData.ice=ice
      mesh(new T.IcosahedronGeometry(.55,1),mat(0xacf4ff,.2,.28),ice)
      ring(ice,glow(0x60efff),0,0,0,.63,.026).rotation.x=.58
      ring(ice,glow(0xeaf8ff),0,0,0,.62,.014).rotation.z=1.2
    }
    if(type==='android'){
      const laser=new T.Group();group.add(laser);group.userData.laser=laser
      for(const x of [-4.3,4.3]){
        box(laser,mat(0x313944),x,0,0,.23,.5,.28)
        ball(laser,glow(0xff8268),x,0,0,.12,.15,.17)
      }
      box(laser,glow(0xffe9b7),0,0,0,8.55,.05,.07)
      box(laser,new T.MeshBasicMaterial({color:0xff4738,transparent:true,opacity:.37,depthWrite:false}),0,0,0,8.6,.18,.17)
    }
    if(type==='alien'){
      const trail=new T.Group();group.add(trail);group.userData.trail=trail
      for(let i=0;i<8;i++)ball(trail,glow(0x4ced80),0,.11,-i*.4,.18-i*.012,.035,.28)
      // The original bust crawls through the opening, bracing on two long forelimbs.
      const suit=mat(0x39494c,.56,.28),hide=mat(0x82956f,.56,.07),nail=mat(0xe0dbab,.33,.17)
      const limbs=new T.Group()
      for(const side of [-1,1]){
        const reach=side===1?.58:0
        tube(limbs,suit,[[side*.62,.52,0],[side*.86,.50,.04],[side*1.08,.19,.30]],.185)
        tube(limbs,hide,[[side*1.08,.19,.30],[side*1.10,.22+reach*.48,.50],[side*.88,.16+reach*.60,.91+reach]],.092)
        ball(limbs,hide,side*.87,.15+reach*.6,.92+reach,.14,.095,.14)
        for(let k=-1;k<=1;k++){
          const x=side*.87+k*.088,y=.13+reach*.60,z=1+reach
          tube(limbs,nail,[[x,y,z],[x+k*.04,y-.015,z+.13],[x+k*.055,y-.09,z+.20]],.029)
        }
      }
      figure.add(batch(limbs))
      const gate=cyl(group,mat(0x163d37,.23,.34),0,.043,0,1.05,1.05,.03);gate.scale.z=.65
    }
    if(type==='vampire'){
      mantle(figure)
      actor.traverse(o=>{if(o.isMesh){
        // Shift the dance costume's golden fabric to burgundy, preserving its weave.
        o.material.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
            '#include <map_fragment>\nif(diffuseColor.r > diffuseColor.b * 3.0 && diffuseColor.g > diffuseColor.r * .48) diffuseColor.rgb *= vec3(.31,.035,.19);')
        }
      }})
    }
    if(type==='shark')actor.rotation.y=1.03
    if(type==='yeti'||type==='android')actor.rotation.y=.7
    if(type==='stork') {
      group.userData.flock=[]
      for(const sign of [-1,1]){
        const bird=character(...enemies.stork);lightActor(bird,color,.08)
        bird.scale.setScalar(.73);bird.position.set(sign*1.3,.36,-1.5);bird.rotation.y=sign*.15
        figure.add(bird);bird.userData.mixer.setTime(sign===1?.20:.47);group.userData.flock.push(bird.userData.mixer)
      }
    }
    if(type==='ufo'){
      const m=new T.MeshBasicMaterial({color:0x4effeb,transparent:true,opacity:.18,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
      group.userData.beam=mesh(new T.ConeGeometry(1.28,3.37,32,1,true),m,group,0,1.73,0)
      group.userData.sweep=box(group,glow(0x66fff1),0,1.68,0,8.8,.072,.13)
      for(const r of [.48,.78]) ring(group,glow(0x73fff5),0,.065,0,r,.012)
    }
  }else if(type==='tentacle'){
    const segments=13,spine=[],skin=mat(0x91366c,.36,.13),sucker=mat(0xf6a0ac,.4,.15)
    const flesh=mat(0x8e3159,.64,0);sucker.emissive.setHex(0xff6598);sucker.emissiveIntensity=.27
    const shape=[]
    for(let i=0;i<=segments;i++){
      const t=i/segments
      shape.push(new T.Vector3(t*t*5.7,2.04*Math.sin(t*2.18)+.23*Math.sin(t*8),.26*Math.sin(t*4)))
    }
    for(let i=0;i<segments;i++){
      const a=shape[i],delta=shape[i+1].clone().sub(a),r=.43*(1-i/segments),next=.43*(1-(i+1)/segments)
      const joint=new T.Group();joint.position.copy(i?a.clone().sub(shape[i-1]):a)
      ;(spine[i-1]??figure).add(joint);spine.push(joint)
      const section=cyl(joint,skin,delta.x/2,delta.y/2,delta.z/2,Math.max(.009,next),r,delta.length()+.045,20)
      section.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize())
      for(const side of [-1,1]){
        const cup=new T.Group();joint.add(cup);cup.position.set(delta.x*.40+side*r*.48,delta.y*.42,r*.86+delta.z*.4)
        cup.rotation.y=side*.42
        mesh(new T.TorusGeometry(r*.235,r*.072,7,14),sucker,cup)
        ball(cup,flesh,0,0,-.012,r*.22,r*.22,r*.065)
      }
    }
    group.userData.spine=spine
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
  if(type==='shark'||type==='tentacle'){
    const well=cyl(group,mat(0x203d50,.13,.55),0,.033,0,1.14,1.14,.036)
    well.scale.z=.82
    ring(group,mat(0x9aafbc,.21,.65),0,.056,0,1.13,.055).scale.y=.82
    const glass=mat(0x62d9e5,.16,.20);glass.side=T.DoubleSide;glass.transparent=true;glass.opacity=.68
    const splash=[],idx=[]
    for(let i=0;i<=60;i++){
      const a=Math.PI*2*i/60,tip=Math.pow(.5+.5*Math.sin(11*a+.7*Math.cos(5*a)),4)
      splash.push(.55*Math.cos(a),.045,.48*Math.sin(a),
        (.71+.29*tip)*Math.cos(a),.09+.51*tip,(.59+.25*tip)*Math.sin(a))
      if(i){const k=i*2;idx.push(k-2,k-1,k,k-1,k+1,k)}
    }
    const crown=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(splash,3))
    crown.setIndex(idx);crown.computeVertexNormals();group.userData.crown=mesh(crown,glass,group)
    const spray=particles(30,.20,0xa8f8ff,1,disc);group.add(spray);group.userData.spray=spray
  }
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
  const scene=new T.Scene();scene.background=new T.Color(0x111b30);scene.fog=new T.FogExp2(0x1e2940,.014)
  const camera=new T.PerspectiveCamera(43,1,.08,145)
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
  const asphalt=pbr('asphalt',.48,.24),metal=pbr('metal',.36,.7),disc=discTexture()
  const road=mesh(new T.PlaneGeometry(10,180),asphalt,scene,0,0,-68);road.rotation.x=-Math.PI/2
  asphalt.color.set(0x718698);asphalt.envMap=env.texture;asphalt.envMapIntensity=.20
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
  // Glazed apartment door, illuminated unit number and brass pull.
  const doorMetal=mat(0x29474c,.30,.58),wood=mat(0x28343a,.57,.19)
  curved(finish,wood,0,1.55,-.83,2.05,3.08,.16)
  for(const side of [-1,1]){
    box(finish,doorMetal,side*1.07,1.62,-.69,.086,3.25,.10)
    box(finish,glow(side<0?0x7cded0:0xff9c7c),side*1.09,1.62,-.62,.028,3.25,.035)
  }
  for(const y of [.53,1.4,2.43])curved(finish,doorMetal,0,y,-.71,1.68,.68,.038,.025)
  tube(finish,mat(0xce9f69),[[.71,.98,-.69],[.71,.99,-.53],[.71,1.29,-.53],[.71,1.30,-.69]],.033)
  mesh(new T.PlaneGeometry(.39,.97),lettering('霓虹公寓','#9bffe9','#143e42',true),finish,-.67,1.91,-.64)
  mesh(new T.PlaneGeometry(.48,.19),lettering('七〇四','#ffe0a8','#533d2a'),finish,.54,1.98,-.64)
  const customer=character('gamer-girl',2.1,'cheer-two-arms');customer.position.set(1.3,.04,1.4);finish.add(customer)
  pool(finish,0x58dccc,0,0,5,5,.45,disc)
  const effects=new T.Group();scene.add(effects)
  const dust=ring(effects,mat(0xc8ad89),0,.04,0,.64,.045)
  const grit=particles(21,.22,0xc8af94,.7,disc);effects.add(grit)
  const duckRings=[0x8ffff1,0xffc477].map(c=>ring(effects,glow(c),0,.4,0,.75,.016))
  const noodles=new T.Group();scene.add(noodles)
  const noodleMat=mat(0xffce6a,.48),brothMat=mat(0xff9538,.22)
  for(let i=0;i<28;i++){
    const points=[]
    for(let j=0;j<8;j++)points.push([j*.072,Math.sin(j*.82+i)*.067,Math.cos(j*.7)*.075])
    if(i<12)tube(noodles,noodleMat,points,.018+(i%3)*.003)
    else ball(noodles,brothMat,0,0,0,.045,.077,.048)
  }
  const noodlesFace=new T.Group();finish.add(noodlesFace)
  // Uneven curls cling to one side of her bangs, leaving the other eye readable.
  for(const [i,x] of [-.165,-.13,-.086,.135].entries()){
    const len=[.13,.28,.19,.10][i]
    tube(noodlesFace,noodleMat,[[x+.07,.214,-.03],[x+.035,.226,.046],[x-.01,.18,.126],[x-.028,.115,.17],[x+.013,.06,.198],[x-.018,.012,.19],[x+.006,-len*.62,.172],[x-.035,-len,.13]],.009)
  }
  tube(noodlesFace,noodleMat,[[-.19,.14,.08],[-.145,.172,.146],[-.058,.135,.188],[.036,.10,.197],[.11,.162,.148],[.15,.191,.086]],.010)
  tube(noodlesFace,noodleMat,[[.04,.21,.045],[.072,.155,.135],[.05,.088,.18],[.012,.025,.209],[-.026,.009,.221],[-.031,-.06,.177],[-.002,-.12,.145]],.008)
  const nori=curved(noodlesFace,new T.MeshStandardMaterial({map:food.sea}),.154,.175,.074,.113,.158,.018,.008);nori.rotation.set(-.52,.24,-.48)
  for(let i=0;i<7;i++)ball(noodlesFace,brothMat,-.08+.069*Math.sin(i*4.8),.035+.072*Math.cos(i*2),.18,.016,.024,.009)
  const head=customer.getObjectByName('Head'),headPos=new T.Vector3()
  const affection=new T.Group();finish.add(affection)
  const heart=new T.Shape()
  heart.moveTo(0,-.072);heart.bezierCurveTo(-.14,.025,-.058,.113,0,.043);heart.bezierCurveTo(.061,.113,.141,.025,0,-.072)
  for(let i=0;i<3;i++){
    const h=mesh(new T.ShapeGeometry(heart),glow(i===1?0xffb7a4:0xff6b80),affection)
    h.scale.setScalar(.56+i*.25)
  }
  const boss=character('yeti',6.4);scene.add(boss);boss.rotation.y=Math.PI
  lightActor(boss,0xb32647,.16)
  const eyes=boss.getObjectByName('YetiEyes_low')
  if(eyes)eyes.material=glow(0xff1939)
  const stride=[]
  for(const [bone,amount] of [['Arm',.58],['Leg',-.6],['Knee',.45]])for(const [side,sign] of [['Left',1],['Right',-1]]){
    const part=boss.getObjectByName('Yeti_'+side+bone)
    if(part)stride.push({part,rest:part.rotation.x,amplitude:amount*sign})
  }
  const aura=new T.Sprite(new T.SpriteMaterial({map:disc,color:0xff264b,transparent:true,opacity:.68,depthWrite:false,blending:T.AdditiveBlending}))
  boss.add(aura);aura.position.set(0,3,-.9);aura.scale.set(9,9,1)
  const paws=new T.Group();scene.add(camera);camera.add(paws)
  for(const sign of [-1,1]){
    const fur=mat(0x463246,.8),claw=mat(0xcb909c)
    tube(paws,fur,[[sign*1.32,-1.35,-2.5],[sign*.82,-1.02,-2.85],[sign*.51,-.88,-3.08]],.14)
    ball(paws,fur,sign*.50,-.85,-3.08,.15,.11,.17)
    for(let j=0;j<3;j++)tube(paws,claw,[[sign*(.40+j*.09),-.85,-3.10],[sign*(.37+j*.09),-.78,-3.24],[sign*(.34+j*.09),-.81,-3.35+j*.04]],.035)
  }
  const rearCam=new T.PerspectiveCamera(49,1,.1,100)
  const mirror=document.getElementById('mirror')
  const actors=new Map(),cache=new Map()
  const rainCount=265,positions=new Float32Array(rainCount*6)
  const rainGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(positions,3))
  const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0xb8cde4,transparent:true,opacity:.22}));rain.frustumCulled=false;scene.add(rain)
  const drops=Array.from({length:rainCount},()=>[Math.random()*20-10,Math.random()*13,Math.random()*45])
  const steam=particles(13,.11,0xffead0,.24,disc);bike.bowl.add(steam)
  const splashes=new T.InstancedMesh(new T.SphereGeometry(1,9,6),mat(0xf29924,.19,.08),65)
  const dropPose=new T.Object3D(),upAxis=new T.Vector3(0,1,0),velocity=new T.Vector3()
  splashes.frustumCulled=false;scene.add(splashes)
  const lip=new T.Vector3()
  const bits=Array.from({length:65},()=>({life:0}));let index=0,shake=0,lastTime=0
  function splash(s,n,up=false){
    bike.bowl.localToWorld(lip.set(-Math.sign(s.soupTilt)*.58,.47,0))
    for(let i=0;i<n;i++){
      const b=bits[index++%bits.length];b.life=.25+Math.random()*.34
      b.x=lip.x+(Math.random()-.5)*.09;b.y=lip.y;b.z=lip.z+(Math.random()-.5)*.32
      b.radius=.011+Math.random()*.024
      b.vx=s.vx+(Math.random()-.5)*1.5-Math.sign(s.soupTilt)*2.4;b.vy=up?5.6:1.7+Math.random()*1.7;b.vz=.4+Math.random()*1.8;b.up=up
    }
  }
  let lastState=null,viewW=0,viewH=0
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    if(!h||!w||(w===viewW&&h===viewH))return
    viewW=w;viewH=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
    if(lastState)render(lastState,0)
  }
  new ResizeObserver(resize).observe(host);resize()
  function render(s,dt){
    lastState=s
    const t=lastTime+=s.crashing?dt*.22:dt
    const arrival=!!s.endingId&&s.mode==='standard'&&(!s.crashing||s.distance>=COURSE-6)
    const crash=s.crashAnim,grab=s.interaction,goose=s.goose
    const beam=grab?.type==='ufo'?clamp((grab.duration-grab.time)*3.3,0,1):s.bowlDrop/.36
    const bowlParent=crash||arrival?scene:bike.body
    if(bike.bowl.parent!==bowlParent)bowlParent.add(bike.bowl)
    bike.body.rotation.x=.23*Math.sin(Math.PI*s.jumpTime/.7)+crash*.12
    bike.posture.rotation.x=s.duckTime?-.37*Math.min(1,s.duckTime*12,(.86-s.duckTime)*12):0
    bike.posture.position.set(0,s.duckTime?.025:0,s.duckTime?.36:0)
    bike.posture.scale.y=s.duckTime?.88:1
    bike.bowl.position.set(-.1+(crash?s.x:0)+crash*.92,1.04+beam*1.53+crash*(6.9-3.8*crash),1.19-crash*1.65)
    bike.bowl.rotation.set(-crash*3.85,0,crash*1.25)
    bike.pork.forEach((o,i)=>o.visible=i<s.meat)
    noodles.visible=!!crash&&!arrival
    if(noodles.visible)noodles.children.forEach((o,i)=>{
      const a=i*2.4,f=crash,r=(.36+(i%5)*.18)*f
      o.position.set(s.x+.22+Math.cos(a)*r*2,1.32+f*(6.1-3*f)+Math.sin(a)*r,1.2+f*((i%6)*.44-2))
      o.rotation.set(i+f*4,a+f*4,i*.3+f*2)
    })
    dust.visible=s.landTime>0;dust.position.x=s.x;dust.scale.setScalar(1+(.32-s.landTime)*3)
    grit.visible=dust.visible
    if(grit.visible){
      const age=1-s.landTime/.32,positions=grit.geometry.attributes.position
      grit.position.x=s.x;grit.material.opacity=.75*(1-age)
      for(let i=0;i<positions.count;i++){
        const angle=i*2.4,spread=.23+age*(.42+(i%4)*.13)
        positions.setXYZ(i,Math.cos(angle)*spread,.04+Math.sin(age*Math.PI)*(.06+(i%3)*.05),.63+Math.sin(angle)*spread)
      }
      positions.needsUpdate=true
    }
    duckRings.forEach((r,i)=>{r.visible=s.duckTime>0;r.position.set(s.x,.24+i*.22,0);r.scale.set(1,1.65,1).multiplyScalar(.94+.1*Math.sin(t*15+i))})
    boss.visible=s.bossActive&&!arrival;boss.position.set(s.x+Math.sin(t*2)*.25,.20*Math.abs(Math.sin(t*6)),8+s.bossDistance*.54)
    for(const {part,rest,amplitude} of stride)part.rotation.x=rest+Math.sin(t*6)*amplitude
    paws.visible=boss.visible&&s.bossDistance<14&&!crash
    paws.scale.x=camera.aspect/.46;paws.position.set(0,-.10+.042*Math.sin(t*10)-clamp((s.bossDistance-7)*.015,0,.14),0)

    const dz=s.distance%60
    strips.forEach((strip,i)=>strip.position.z=dz+(1-i)*60-60)
    // Keep one section behind the camera as the next section moves through it.
    strips[2].position.z=dz<14?dz+60:dz-120
    for(const tex of [asphalt.map,asphalt.normalMap,asphalt.roughnessMap])tex.offset.y=(s.distance/5)%1
    bike.body.position.set(s.x-.18*crash,s.jumpY+.007*Math.sin(s.distance*2.1),.52*crash)
    bike.body.rotation.z=s.vx*.027-crash*.14;bike.body.visible=!arrival
    bike.soup.rotation.z=clamp(s.soupTilt,-.30,.30)
    bike.soup.position.y=.18+.202*s.soupPct/100
    bike.soup.scale.setScalar(.72+.28*s.soupPct/100)
    bike.sheet.visible=s.spilling&&Math.abs(s.soupTilt)>SPILL_THRESHOLD
    bike.sheet.scale.set(-Math.sign(s.soupTilt),clamp((Math.abs(s.soupTilt)-.10)*2.3,.45,1.15),1)
    bike.ripple.scale.setScalar(.96+.05*Math.sin(t*7))
    bike.rim.visible=Math.abs(s.soupTilt)>SPILL_THRESHOLD*.78
    bike.wheels.forEach(w=>w.rotation.x=-s.distance/.33)
    bike.light.position.x=bike.redPool.position.x=bike.shadow.position.x=s.x
    for(const [id,obj] of actors){if(obj.userData.seed!==s.seed||(obj.userData.d<s.distance-3&&id!==grab?.id&&id!==goose?.id)||obj.userData.d>s.distance+72){
      scene.remove(obj);actors.delete(id);const type=obj.userData.type;if(!cache.has(type))cache.set(type,[]);cache.get(type).push(obj)
    }}
    for(const h of s.hazards){
      const ahead=h.d-s.distance
      const held=h.id===grab?.id,chased=h.id===goose?.id
      if((ahead< -3&&!held&&!chased)||ahead>72)continue
      let o=actors.get(h.id)
      if(!o){o=cache.get(h.type)?.pop()??hazard(h.type,disc);Object.assign(o.userData,{seed:s.seed,type:h.type,d:h.d});actors.set(h.id,o);scene.add(o)}
      o.visible=!(isPickup(h.type)&&h.hit)
      o.position.set(clamp(hazardX(h,s.distance),-4.5,4.5),0,-ahead)
      const fig=o.userData.figure
      if(h.type==='android'){o.userData.laser.position.y=h.high?1.76:.54;fig.position.x=-3.65;fig.position.z=-.85}
      if(h.type==='alien')o.userData.trail.children.forEach((dot,i)=>dot.position.x=hazardX(h,s.distance-i*1.3)-o.position.x)
      if(h.type==='yeti'){
        const throwSide=h.baseX<0?1.65:-1.65
        fig.position.set(throwSide,0,-1.7-9*clamp(1-ahead/28,0,1))
        const ice=o.userData.ice
        ice.position.set(throwSide*clamp((ahead-4)/30,0,1),.52+clamp(ahead/28,0,1)*1.8,0)
        ice.rotation.x=t*5
      }
      if(h.type==='tentacle')o.position.x=-1.87
      if(h.type==='goose'){
        o.position.x=chased?goose.x:h.baseX
        if(chased){
          const dash=clamp((3.5-goose.time)*2.5,0,1)
          o.position.z=.3-dash*(5.15-4.45*goose.reach)
          o.position.x=T.MathUtils.lerp(s.x+.64,goose.x,dash)
        }
        fig.position.y=.26+.16*Math.abs(Math.sin(t*9));fig.rotation.y=-.85;fig.rotation.z=.07*Math.sin(t*9)
        o.userData.feet.forEach((leg,i)=>leg.rotation.x=Math.sin(t*14+i*Math.PI)*.68);o.userData.beacon.rotation.y=t*3
        o.visible=!h.done||chased
      }
      if(h.type==='vampire'||h.type==='ufo'&&!h.high){
        const side=s.x>1?-1:1
        const blend=clamp(1-ahead/22,0,1)
        o.position.x=T.MathUtils.lerp(h.baseX,s.x+(h.type==='vampire'?side*.96:-.1),blend)
        o.position.z=held?(h.type==='vampire'?.95:.38):-ahead+.38*blend
        o.visible=!h.done||held
      }
      if(isPickup(h.type)){fig.position.y=.57+.13*Math.sin(t*3+h.phase);fig.rotation.y=Math.sin(t*2)*.55}
      if(h.type==='ufo'){
        o.userData.beam.visible=!h.high;o.userData.sweep.visible=h.high
        if(h.high)fig.position.x=Math.sin(ahead*.18)*2.45
        else fig.position.x=0
        fig.scale.setScalar(h.high?.85:1-.44*clamp(1-ahead/24,0,1));fig.position.y=(h.high?1.69:3.30)+.11*Math.sin(t*3);fig.rotation.y=t*.45}
      if(h.type==='stork'){
        fig.position.y=1.12+Math.min(1.5,Math.abs(ahead)*.035)+Math.sin(t*4)*.16
        fig.rotation.z=.12*Math.sin(t*3+h.phase);fig.rotation.y=.30*Math.cos(ahead*.09-h.phase)
      }
      if(h.type==='shark'){const leap=clamp((30-ahead)/37,0,1), arc=4*leap*(1-leap);fig.position.y=-.48+1.55*arc;fig.rotation.x=(leap-.5)*.75;fig.rotation.z=.14*Math.cos(ahead*.073)}
      if(h.type==='tentacle'){
        fig.rotation.y=1.12*(1-clamp((28-ahead)/26,0,1))+.09*Math.sin(t*4)
        fig.scale.y=.16+.84*clamp((65-ahead)/11,0,1);fig.rotation.z=Math.sin(t*2.2)*.055;
        o.userData.spine.forEach((joint,i)=>{joint.rotation.z=.036*Math.sin(t*3-i*.48);joint.rotation.x=.026*Math.cos(t*2.3-i*.52)})}
      if(h.type==='alien'||h.type==='vampire'){
        const side=h.baseX>0?1:-1,reach=clamp((28-ahead)/24,0,1)
        fig.rotation.z=h.type==='vampire'?(s.x>1?-1:1)*.34:side*(.08+.26*reach);fig.rotation.y=h.type==='vampire'?-.65:-side*.40
        if(h.type==='alien'){fig.position.y=-.12+.15*Math.sin(Math.PI*reach);fig.rotation.x=.09+.20*reach}
      }
      if(h.type==='yeti'||h.type==='android')fig.rotation.y=Math.cos(-ahead*.09+h.phase)*.48-.6
      if(o.userData.marker)o.userData.marker.scale.setScalar(.99+.12*Math.sin(t*5+h.phase))
      if(o.userData.spray){
        o.userData.crown.scale.y=.75+.34*Math.sin(t*5+h.phase)
        const drops=o.userData.spray.geometry.attributes.position
        for(let i=0;i<drops.count;i++){
          const f=(t*1.52+i*.38196)%1,a=i*2.4,r=.47+.93*f
          drops.setXYZ(i,Math.cos(a)*r,.08+4*f*(1-f)*(.55+(i%5)*.14),Math.sin(a)*r*.8)
        }
        drops.needsUpdate=true
      }
      o.userData.flock?.forEach(m=>m.update(dt))
      o.userData.halo.material.opacity=.3+Math.sin(t*5)*.1
      if(h.type==='shark'){
        // Hold the open bite at the crest and snap shut as it meets the scooter.
        const bite=.12+.29*clamp((46-ahead)/29,0,1)+.24*clamp((8-ahead)/8,0,1)
        o.userData.mixer?.setTime(bite)
      }else if(h.type==='vampire')o.userData.mixer.setTime(.32+.075*Math.sin(t*1.8))
      else if(o.visible)o.userData.mixer?.update(dt)
      if(h.type==='goose'){
        const {part,index,beak}=o.userData.billTip
        part.getVertexPosition(index,lip);part.localToWorld(lip);fig.worldToLocal(lip)
        beak.position.copy(lip);beak.position.z+=.02
      }
      if(h.type==='yeti'){
        const {arm,rest}=o.userData.throwArm,release=clamp((34-ahead)/17,0,1)
        arm.rotation.x=rest+.88*Math.sin(Math.PI*release)-.49*release
      }
      if(held&&h.type==='vampire'){
        o.updateMatrixWorld(true);bike.bowl.localToWorld(lip.set(s.x>1?-.47:.47,.37,.02))
        grabBowl(o.userData.subject,lip,s.x>1?'Left':'Right')
      }
    }
    finish.position.z=s.distance-COURSE-3;finish.visible=s.mode==='standard'&&s.distance>COURSE-95
    if(finish.visible)customer.userData.mixer?.update(dt)
    for(let i=0;i<drops.length;i++){
      const [x,y,z]=drops[i],j=i*6
      positions[j]=x;positions[j+1]=(y+13000-t*13)%13;positions[j+2]=6-(z+45000-s.distance)%45
      positions[j+3]=x+.021;positions[j+4]=positions[j+1]+.34;positions[j+5]=positions[j+2]-.14
    }
    rainGeo.attributes.position.needsUpdate=true
    const sp=steam.geometry.attributes.position
    for(let i=0;i<13;i++){const k=(t*.59+i/13)%1;sp.setXYZ(i,Math.sin(i*9+k*7)*(.11+k*.095),.46+k*.66,Math.cos(i*2)*.18+k*.20)}
    sp.needsUpdate=true
    if(s.spilling)splash(s,Math.max(1,Math.round(dt*57)),s.hazards.some(h=>h.type==='ufo'&&h.hit&&!h.done))
    let visible=0
    for(const b of bits){
      if(b.life<=0)continue
      b.life-=dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vy-=(b.up?2:10)*dt
      dropPose.position.set(b.x,b.y,b.z)
      dropPose.scale.set(b.radius,b.radius*1.9,b.radius)
      dropPose.quaternion.setFromUnitVectors(upAxis,velocity.set(b.vx,b.vy,b.vz).normalize())
      dropPose.updateMatrix();splashes.setMatrixAt(visible++,dropPose.matrix)
    }
    splashes.count=visible;splashes.instanceMatrix.needsUpdate=true
    shake=Math.max(0,shake-dt)
    const pulse=shake*Math.sin(t*86)*.19
    camera.position.set(s.x*1.18+.63+pulse,4.50+pulse,7.12)
    camera.lookAt((s.x*1.18+.63)*.713-.35,1.06,-6.4)
    affection.visible=arrival&&s.soupPct>=55&&!s.crashing
    steam.material.opacity=arrival?.52:.24
    if(arrival){
      finish.visible=true;finish.position.z=-3
      customer.position.set(0,.04,1.4)
      finish.updateMatrixWorld(true)
      head.getWorldPosition(headPos)
      if(affection.visible){
        affection.position.copy(finish.worldToLocal(headPos.clone()))
        affection.children.forEach((h,i)=>{h.position.set(.25+i*.057,.08+i*.10+.04*Math.sin(t*3+i),.03);h.rotation.z=.18*Math.sin(t*2+i)})
      }
      noodlesFace.position.copy(finish.worldToLocal(headPos.clone()))
      noodlesFace.visible=s.soupPct<55||s.crashing
      // Frame her face and the steaming bowl above the receipt.
      camera.position.set(.08,2.0,1.72)
      camera.lookAt(0,1.0,-1.62)
      bike.body.visible=false
      bike.bowl.position.set(-.28,1.18,-.97);bike.bowl.scale.setScalar(.65);bike.bowl.rotation.set(.14,0,-.05)
    }else{
      bike.bowl.scale.setScalar(.64);noodlesFace.visible=false
      customer.position.x=1.3
    }
    renderer.setScissorTest(false);renderer.setViewport(0,0,host.clientWidth,host.clientHeight)
    renderer.render(scene,camera)
    if(boss.visible&&!s.endingId&&!mirror.hidden){
      const showPaws=paws.visible;paws.visible=false
      const mr=mirror.getBoundingClientRect(),hr=host.getBoundingClientRect()
      const w=mr.width-4,h=mr.height-4,x=mr.left-hr.left+2,y=hr.bottom-mr.bottom+2
      rearCam.aspect=w/h;rearCam.updateProjectionMatrix()
      rearCam.position.set(s.x,2.9,boss.position.z-7.2-s.bossDistance*.10)
      rearCam.lookAt(boss.position.x,3.35,boss.position.z)
      renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);renderer.setScissorTest(true)
      renderer.render(scene,rearCam);renderer.setScissorTest(false)
      renderer.setViewport(0,0,hr.width,hr.height);paws.visible=showPaws
    }
  }
  // Measure the posed subject on demand, excluding warning rings, beams and sprites.
  function projectHazards(onlyId){
    const rect=host.getBoundingClientRect(),bounds=new T.Box3(),point=new T.Vector3()
    const result=[]
    for(const [id,o] of actors){
      const {type,subject,figure}=o.userData
      if(!o.visible || !alerts[type] || (onlyId!==undefined && id!==onlyId))continue
      bounds.makeEmpty()
      if(subject)bounds.setFromObject(subject,true)
      else figure.traverse(part=>{if(part.isMesh)bounds.expandByObject(part,true)})
      const px=[],py=[]
      for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
        point.set(x,y,z).project(camera)
        px.push(rect.left+(1+point.x)*rect.width/2);py.push(rect.top+(1-point.y)*rect.height/2)
      }
      bounds.getCenter(point).project(camera)
      result.push({id,type,ahead:-o.position.z,x:rect.left+(1+point.x)*rect.width/2,
        y:rect.top+(1-point.y)*rect.height/2,left:Math.min(...px),right:Math.max(...px),top:Math.min(...py),bottom:Math.max(...py)})
    }
    return result
  }
  return {render,projectHazards,impact(s,hard){shake=hard?.45:.21;splash(s,hard?44:19)},canvasOk:()=>!renderer.getContext().isContextLost()}
}
