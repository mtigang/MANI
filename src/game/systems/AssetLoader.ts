import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loader = new GLTFLoader()
const cache = new Map<string, THREE.Group>()

function baseUrl(path: string) {
  const base = import.meta.env.BASE_URL || '/'
  return `${base}${path.replace(/^\//, '')}`
}

/** Load a GLB once and return a clone ready to place */
export async function loadModel(path: string): Promise<THREE.Group> {
  const url = baseUrl(path)
  let template = cache.get(url)
  if (!template) {
    const gltf = await loader.loadAsync(url)
    template = gltf.scene
    template.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh
        m.castShadow = true
        m.receiveShadow = true
      }
    })
    cache.set(url, template)
  }
  return template.clone(true)
}

export function placeModel(
  scene: THREE.Scene,
  model: THREE.Group,
  x: number,
  z: number,
  rotY = 0,
  scale = 1
) {
  model.position.set(x, 0, z)
  model.rotation.y = rotY
  if (scale !== 1) model.scale.setScalar(scale)
  scene.add(model)
  return model
}

/** Paths under public/assets/models — CC BY 4.0 vinish.dev */
export const MODELS = {
  sofa: 'assets/models/sofa.glb',
  bed: 'assets/models/double-bed.glb',
  coffeeTable: 'assets/models/coffee-table.glb',
  wardrobe: 'assets/models/wardrobe.glb',
  floorLamp: 'assets/models/floor-lamp.glb',
  chair: 'assets/models/dining-chair.glb',
  fridge: 'assets/models/fridge-freezer.glb',
  sink: 'assets/models/sink-unit.glb',
  cooker: 'assets/models/range-cooker.glb',
  baseCabinet: 'assets/models/base-cabinet.glb',
  wallCabinet: 'assets/models/wall-cabinet.glb',
  policeCar: 'assets/models/vehicles/police.glb',
  fireTruck: 'assets/models/vehicles/firetruck.glb'
} as const


export function normalizeVehicle(group: THREE.Group, targetLength: number) {
  const box = new THREE.Box3().setFromObject(group)
  const size = new THREE.Vector3()
  box.getSize(size)
  const longest = Math.max(size.x, size.z)
  if (longest > 0.001) {
    const s = targetLength / longest
    group.scale.multiplyScalar(s)
  }
  // Recompute and put wheels on ground (y=0)
  box.setFromObject(group)
  group.position.y -= box.min.y
}

/** Place model so its bottom sits on y=0, with optional target height */
export function groundToFloor(model: THREE.Group, targetHeight?: number) {
  const box = new THREE.Box3().setFromObject(model)
  const size = new THREE.Vector3()
  box.getSize(size)
  if (targetHeight && size.y > 0.01) {
    const s = targetHeight / size.y
    model.scale.multiplyScalar(s)
    box.setFromObject(model)
  }
  model.position.y -= box.min.y
}
