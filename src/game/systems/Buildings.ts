import * as THREE from 'three'
import type { AABB } from './Collision'

const COLORS = [0xb8a890, 0x9a8a78, 0xc4b4a0, 0x8a7a68, 0xd0c0a8, 0xa09080, 0xb0a090]

function mat(color: number, rough = 0.78) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.03 })
}

export function addDetailedBuilding(
  scene: THREE.Object3D,
  colliders: AABB[],
  x: number,
  z: number,
  w: number,
  d: number,
  floors: number,
  colorIdx: number
) {
  const h = floors * 2.9 + 0.5
  const bodyMat = mat(COLORS[colorIdx % COLORS.length])
  // Main volume
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat)
  body.position.set(x, h / 2, z)
  body.castShadow = true
  body.receiveShadow = true
  scene.add(body)

  colliders.push({
    minX: x - w / 2 - 0.05,
    maxX: x + w / 2 + 0.05,
    minZ: z - d / 2 - 0.05,
    maxZ: z + d / 2 + 0.05
  })

  // Recessed ground floor shop/entrance depth
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.55, 2.4, 0.35),
    mat(COLORS[(colorIdx + 2) % COLORS.length], 0.7)
  )
  recess.position.set(x, 1.2, z + d / 2 - 0.05)
  scene.add(recess)

  // Roof parapet
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.3, d + 0.2), mat(0x4a4540, 0.9))
  roof.position.set(x, h + 0.12, z)
  scene.add(roof)

  // 3D window frames protruding
  const winLit = new THREE.MeshStandardMaterial({
    color: 0x1a2230, emissive: 0x4a5525, emissiveIntensity: 0.45, roughness: 0.4
  })
  const winDark = new THREE.MeshStandardMaterial({ color: 0x0e1218, roughness: 0.5 })
  const frameM = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.65 })

  for (let f = 0; f < floors; f++) {
    const wy = 1.3 + f * 2.9
    const cols = Math.max(2, Math.floor(w / 1.7))
    for (let c = 0; c < cols; c++) {
      const wx = x - w / 2 + 0.95 + c * ((w - 1.8) / Math.max(1, cols - 1))
      const lit = ((f + c + colorIdx) % 3) !== 0
      // Frame box (depth)
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.12), frameM)
      frame.position.set(wx, wy, z + d / 2 + 0.02)
      scene.add(frame)
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.95, 0.06), lit ? winLit : winDark)
      glass.position.set(wx, wy, z + d / 2 + 0.08)
      scene.add(glass)
    }
    // Side windows for volume
    const sideCols = Math.max(1, Math.floor(d / 2.2))
    for (let c = 0; c < sideCols; c++) {
      const sz = z - d / 2 + 1.0 + c * ((d - 1.8) / Math.max(1, sideCols - 1))
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.8), frameM)
      frame.position.set(x + w / 2 + 0.02, wy, sz)
      scene.add(frame)
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.65), winDark)
      glass.position.set(x + w / 2 + 0.08, wy, sz)
      scene.add(glass)
    }
  }

  // Door
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.15, 0.1), mat(0x3a2a1c, 0.55))
  door.position.set(x - w * 0.12, 1.08, z + d / 2 + 0.06)
  scene.add(door)

  // Balcony volume
  if (floors >= 2) {
    const bal = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, 0.12, 0.85), mat(0x6a6a65, 0.65))
    bal.position.set(x + w * 0.12, 3.1, z + d / 2 + 0.4)
    scene.add(bal)
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, 0.45, 0.06), mat(0x888888, 0.45))
    rail.position.set(x + w * 0.12, 3.4, z + d / 2 + 0.78)
    scene.add(rail)
  }

  // AC + pipe
  const ac = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.5, 0.45), mat(0xc0c0c0, 0.5))
  ac.position.set(x + w / 2 - 0.55, h * 0.55, z + d / 2 + 0.28)
  scene.add(ac)
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h * 0.65, 6), mat(0x7a7a7a, 0.5))
  pipe.position.set(x - w / 2 + 0.22, h * 0.38, z + d / 2 + 0.1)
  scene.add(pipe)
}
