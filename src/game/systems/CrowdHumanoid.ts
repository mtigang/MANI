import * as THREE from 'three'

const torsoGeo = new THREE.CapsuleGeometry(0.235, 0.48, 5, 10)
const armGeo = new THREE.CapsuleGeometry(0.075, 0.42, 4, 8)
const legGeo = new THREE.CapsuleGeometry(0.095, 0.48, 4, 8)
const neckGeo = new THREE.CylinderGeometry(0.07, 0.085, 0.16, 10)
const headGeo = new THREE.SphereGeometry(0.16, 16, 14)
const hairGeo = new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)
const shoeGeo = new THREE.CapsuleGeometry(0.07, 0.18, 3, 8)

const shirts = [0x34495e, 0x7b4b3a, 0x596b52, 0x4b4d59, 0x9a8061, 0x354b46, 0x6a5366, 0x777777]
const trousers = [0x242b35, 0x35312e, 0x303b32, 0x45434a]
const skinTones = [0xb77e5c, 0xc28b68, 0x98694f, 0xd0a07c, 0xa9775e]
const shared = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.86 })

/** Smooth, non-cubic crowd people assembled from rounded anatomical forms. */
export function createCrowdHumanoid(parent: THREE.Object3D, x: number, z: number, yaw: number, variant: number) {
  const shirt = shared(shirts[variant % shirts.length])
  const pants = shared(trousers[variant % trousers.length])
  const skin = shared(skinTones[variant % skinTones.length])
  const hair = shared(0x282321)
  const shoe = shared(0x17191d)
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  group.rotation.y = yaw
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, px: number, py: number, pz: number) => {
    const m = new THREE.Mesh(geometry, material)
    m.position.set(px, py, pz)
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
    return m
  }

  mesh(torsoGeo, shirt, 0, 1.08, 0)
  mesh(neckGeo, skin, 0, 1.43, 0)
  mesh(headGeo, skin, 0, 1.65, 0.015)
  mesh(hairGeo, hair, 0, 1.72, -0.005)
  const armL = mesh(armGeo, shirt, -0.29, 1.12, 0)
  const armR = mesh(armGeo, shirt, 0.29, 1.12, 0)
  armL.rotation.z = -0.12 - (variant % 3) * 0.08
  armR.rotation.z = 0.12 + (variant % 4) * 0.06
  const legL = mesh(legGeo, pants, -0.13, 0.48, 0)
  const legR = mesh(legGeo, pants, 0.13, 0.48, 0)
  legL.rotation.z = (variant % 3 - 1) * 0.13
  legR.rotation.z = (variant % 4 - 1.5) * 0.1
  const shoeL = mesh(shoeGeo, shoe, -0.14, 0.13, 0.045)
  const shoeR = mesh(shoeGeo, shoe, 0.14, 0.13, 0.045)
  shoeL.rotation.x = Math.PI / 2
  shoeR.rotation.x = Math.PI / 2

  if (variant % 4 === 0) {
    const scarf = mesh(new THREE.CapsuleGeometry(0.035, 0.34, 3, 8), shared(0x8b3c32), 0, 1.32, 0.19)
    scarf.rotation.z = 0.12
  }
  parent.add(group)
  return group
}
