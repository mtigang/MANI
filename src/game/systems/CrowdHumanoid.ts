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
const maskColors = [0xf2f2f0, 0xe8e4dc, 0xd0d0d0, 0x2a2a2a, 0x1a3a2a]
const shared = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.86 })

/** Protest crowd person: face + mask + idle animation data */
export function createCrowdHumanoid(parent: THREE.Object3D, x: number, z: number, yaw: number, variant: number) {
  const shirt = shared(shirts[variant % shirts.length])
  const pants = shared(trousers[variant % trousers.length])
  const skin = shared(skinTones[variant % skinTones.length])
  const hair = shared(0x282321)
  const shoe = shared(0x17191d)
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  group.rotation.y = yaw
  group.userData.crowdAnim = {
    phase: variant * 0.7,
    baseY: 0,
    armL: null as THREE.Object3D | null,
    armR: null as THREE.Object3D | null,
    body: group
  }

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

  // Face features
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.4 })
  const white = new THREE.MeshStandardMaterial({ color: 0xf0ebe3, roughness: 0.55 })
  for (const sx of [-0.045, 0.045]) {
    mesh(new THREE.SphereGeometry(0.022, 8, 8), white, sx, 1.68, 0.12)
    mesh(new THREE.SphereGeometry(0.012, 8, 8), eyeMat, sx, 1.68, 0.135)
  }
  mesh(new THREE.BoxGeometry(0.022, 0.03, 0.02), skin, 0, 1.64, 0.15)

  // Cloth mask covering nose/mouth
  const mask = mesh(
    new THREE.SphereGeometry(0.11, 12, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.45),
    shared(maskColors[variant % maskColors.length]),
    0, 1.58, 0.08
  )
  mask.scale.set(1.05, 0.75, 1.1)

  const armL = mesh(armGeo, shirt, -0.29, 1.12, 0)
  const armR = mesh(armGeo, shirt, 0.29, 1.12, 0)
  armL.rotation.z = -0.12
  armR.rotation.z = 0.12
  group.userData.crowdAnim.armL = armL
  group.userData.crowdAnim.armR = armR

  mesh(legGeo, pants, -0.13, 0.48, 0)
  mesh(legGeo, pants, 0.13, 0.48, 0)
  const shoeL = mesh(shoeGeo, shoe, -0.14, 0.13, 0.045)
  const shoeR = mesh(shoeGeo, shoe, 0.14, 0.13, 0.045)
  shoeL.rotation.x = Math.PI / 2
  shoeR.rotation.x = Math.PI / 2

  parent.add(group)
  return group
}

/** Call each frame for idle protest motion */
export function updateCrowdHumanoid(group: THREE.Group, t: number) {
  const a = group.userData.crowdAnim
  if (!a) return
  const s = Math.sin(t * 1.6 + a.phase)
  group.position.y = a.baseY + Math.abs(s) * 0.02
  if (a.armL) a.armL.rotation.x = s * 0.35
  if (a.armR) a.armR.rotation.x = -s * 0.28 + 0.15
  group.rotation.y += Math.sin(t * 0.4 + a.phase) * 0.0015
}
