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
  fireTruck: 'assets/models/vehicles/firetruck.glb',
  sedan: 'assets/models/vehicles/sedan.glb',
  suv: 'assets/models/vehicles/suv.glb',
  taxi: 'assets/models/vehicles/taxi.glb',
  buildingA: 'assets/models/outdoor/building-type-a.glb',
  buildingB: 'assets/models/outdoor/building-type-b.glb',
  buildingC: 'assets/models/outdoor/building-type-c.glb',
  buildingD: 'assets/models/outdoor/building-type-d.glb',
  buildingE: 'assets/models/outdoor/building-type-e.glb',
  buildingF: 'assets/models/outdoor/building-type-f.glb',
  buildingG: 'assets/models/outdoor/building-type-g.glb',
  buildingH: 'assets/models/outdoor/building-type-h.glb',
  shopA: 'assets/models/outdoor/building-a.glb',
  shopB: 'assets/models/outdoor/building-b.glb',
  shopC: 'assets/models/outdoor/building-c.glb',
  shopD: 'assets/models/outdoor/building-d.glb',
  shopE: 'assets/models/outdoor/building-e.glb',
  charA: 'assets/models/characters/character-a.glb',
  charB: 'assets/models/characters/character-b.glb',
  charC: 'assets/models/characters/character-c.glb',
  charD: 'assets/models/characters/character-d.glb',
  charE: 'assets/models/characters/character-e.glb',
  charF: 'assets/models/characters/character-f.glb',
  charG: 'assets/models/characters/character-g.glb',
  charH: 'assets/models/characters/character-h.glb',
  charI: 'assets/models/characters/character-i.glb',
  charJ: 'assets/models/characters/character-j.glb'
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
