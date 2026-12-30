import * as T from 'three'
import {GLTFLoader} from './vendor/GLTFLoader.js'
import {DRACOLoader} from './vendor/DRACOLoader.js'
import {clone} from './vendor/SkeletonUtils.js'

const files=['gamer-girl','hvgirl','michelle','android','yeti','alien','shark','stork','ufo']
const library=new Map()
export async function loadModels(progress) {
  const draco=new DRACOLoader().setDecoderPath('./vendor/draco/').setWorkerLimit(2)
  const loader=new GLTFLoader().setDRACOLoader(draco)
  let count=0
  try {
    await Promise.all(files.map(async name=>{
      const gltf=await loader.loadAsync('./models/'+name+'.glb')
      gltf.scene.traverse(o=>{
        if(o.isSkinnedMesh) o.frustumCulled=false
        if(o.isMesh){o.castShadow=false;o.receiveShadow=false}
      })
      library.set(name,gltf)
      progress(++count,files.length)
    }))
  } finally {draco.dispose()}
}
export function character(name,size,clip) {
  const gltf=library.get(name)
  const model=clone(gltf.scene)
  // Sibling skeleton roots must be in world space before measuring skinned vertices.
  model.updateMatrixWorld(true)
  const bounds=new T.Box3().setFromObject(model,true)
  const extent=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3())
  const scale=size/(name==='shark'||name==='stork'||name==='ufo'?Math.max(extent.x,extent.y,extent.z):extent.y)
  const root=new T.Group(),holder=new T.Group()
  model.position.sub(new T.Vector3(center.x,bounds.min.y,center.z))
  holder.add(model);holder.scale.setScalar(scale);root.add(holder)
  if(clip) {
    const animation=gltf.animations.find(a=>a.name===clip)??gltf.animations[0]
    if(animation){root.userData.mixer=new T.AnimationMixer(model);root.userData.mixer.clipAction(animation).play()}
  }
  return root
}

// Pose a limb in bike coordinates. The elbow or knee bends toward the supplied pole.
function reach(root,upper,lower,end,target,pole){
  const position=bone=>bone.getWorldPosition(new T.Vector3())
  const aim=(bone,from,to)=>{
    const turn=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize())
    const parent=bone.parent.getWorldQuaternion(new T.Quaternion())
    bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent))
    root.updateMatrixWorld(true)
  }
  const a=position(upper),b=position(lower),c=position(end)
  const axis=target.clone().sub(a).normalize(),ab=a.distanceTo(b),bc=b.distanceTo(c)
  const d=T.MathUtils.clamp(target.distanceTo(a),Math.abs(ab-bc)+.001,ab+bc-.001)
  const along=(ab*ab+d*d-bc*bc)/(2*d)
  const perp=pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  const bend=axis.clone().multiplyScalar(along).addScaledVector(perp,Math.sqrt(Math.max(0,ab*ab-along*along)))
  aim(upper,b.sub(a),bend)
  aim(lower,position(end).sub(position(lower)),target.clone().sub(position(lower)))
}
export function grabBowl(actor,target,side){
  const bone=n=>actor.getObjectByName('mixamorig'+side+n)
  const arm=bone('Arm'),elbow=bone('ForeArm'),hand=bone('Hand')
  if(arm&&elbow&&hand)reach(actor,arm,elbow,hand,target,new T.Vector3(side==='Right'?1:-1,-.2,.3))
}
export function courier(){
  const rider=character('hvgirl',2.08)
  rider.rotation.y=Math.PI-.38
  rider.position.set(0,-.06,-.13)
  const bone=name=>rider.getObjectByName('mixamorig'+name)
  rider.updateMatrixWorld(true)
  function turn(name,angle){
    const part=bone(name),parent=part.parent.getWorldQuaternion(new T.Quaternion())
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),angle)
    part.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent))
    rider.updateMatrixWorld(true)
  }
  turn('Spine1',-.32);turn('Neck',-.53);turn('Head',-.90)
  for(const [side,sign] of [['Left',-1],['Right',1]]){
    const v=(x,y,z)=>new T.Vector3(x*sign,y,z)
    reach(rider,bone(side+'Arm'),bone(side+'ForeArm'),bone(side+'Hand'),v(.43,1.36,-.62),v(1,-1,.4))
    reach(rider,bone(side+'UpLeg'),bone(side+'Leg'),bone(side+'Foot'),v(.28,.37,-.19),v(.65,.2,-1))
  }
  return rider
}
