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
  if(name==='gamer-girl'){
    for(const side of ['Left','Right']){
      const pose=(part,x,z=0)=>{const bone=model.getObjectByName(side+part);if(bone) bone.rotation.set(x,0,z)}
      pose('UpperLeg',-1.27,side==='Left'?.10:-.10)
      pose('LowerLeg',1.38)
      pose('UpperArm',-.78,side==='Left'?.1:-.1)
      pose('LowerArm',-.67)
    }
  }
  return root
}
