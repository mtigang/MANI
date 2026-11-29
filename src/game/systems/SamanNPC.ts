import * as THREE from 'three'
import { spawnCharacter } from './CharacterGLB'

/**
 * Civilian NPC "Saman" – distinguishable from crowd.
 * Head tracks player within 10m.
 */
export class SamanNPC {
  private useGlb = false
  group = new THREE.Group()
  private head: THREE.Group
  private baseYaw: number

  constructor(x: number, z: number, yaw = Math.PI) {
    this.group.position.set(x, 0, z)
    this.group.rotation.y = yaw
    this.baseYaw = yaw

    const jacket = new THREE.MeshStandardMaterial({ color: 0xc4b59a, roughness: 0.72, metalness: 0.05 })
    const pants = new THREE.MeshStandardMaterial({ color: 0x2a2e38, roughness: 0.8 })
    const skin = new THREE.MeshStandardMaterial({ color: 0xc4a07a, roughness: 0.65 })
    const hair = new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 0.9 })
    const shoe = new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.7 })

    // Legs
    for (const sx of [-0.12, 0.12]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.55, 4, 8), pants)
      leg.position.set(sx, 0.45, 0)
      leg.castShadow = true
      this.group.add(leg)
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), shoe)
      s.position.set(sx, 0.06, 0.04)
      this.group.add(s)
    }
    // Torso – lighter jacket
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 10), jacket)
    torso.position.set(0, 1.15, 0)
    torso.castShadow = true
    this.group.add(torso)
    // Arms
    for (const sx of [-0.32, 0.32]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.4, 4, 6), jacket)
      arm.position.set(sx, 1.1, 0)
      arm.rotation.z = sx > 0 ? -0.15 : 0.15
      arm.castShadow = true
      this.group.add(arm)
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skin)
      hand.position.set(sx * 1.05, 0.72, 0.05)
      this.group.add(hand)
    }
    // Head group for look-at
    this.head = new THREE.Group()
    this.head.position.set(0, 1.55, 0)
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), skin)
    skull.castShadow = true
    this.head.add(skull)
    const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 10), hair)
    hairMesh.scale.set(1, 0.7, 1)
    hairMesh.position.y = 0.06
    this.head.add(hairMesh)
    this.group.add(this.head)

    // Subtle marker so player can spot him
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xe8e0c0, emissive: 0x886622, emissiveIntensity: 0.6 })
    )
    marker.position.set(0, 1.95, 0)
    this.group.add(marker)
  }

  addTo(scene: THREE.Object3D) {
    scene.add(this.group)
  }

  /** Prefer Kenney character GLB; keep marker if load fails */
  async loadGlb(scene: THREE.Object3D) {
    const m = await spawnCharacter(scene, this.group.position.x, this.group.position.z, this.baseYaw, 1, 1.8)
    if (m) {
      scene.remove(this.group)
      this.group = m
      this.head = m
      this.useGlb = true
    } else {
      scene.add(this.group)
    }
  }

  /** Turn toward player if within 10m */
  update(playerPos: THREE.Vector3) {
    const dx = playerPos.x - this.group.position.x
    const dz = playerPos.z - this.group.position.z
    const dist = Math.sqrt(dx * dx + dz * dz)
    if (dist < 10 && dist > 0.1) {
      const targetYaw = Math.atan2(dx, dz)
      this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, targetYaw, 0.04)
      if (!this.useGlb && this.head !== this.group) {
        let dy = targetYaw - this.group.rotation.y
        while (dy > Math.PI) dy -= Math.PI * 2
        while (dy < -Math.PI) dy += Math.PI * 2
        dy = Math.max(-0.9, Math.min(0.9, dy))
        this.head.rotation.y = THREE.MathUtils.lerp(this.head.rotation.y, dy, 0.08)
      }
    } else {
      this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, this.baseYaw, 0.03)
      if (!this.useGlb && this.head !== this.group) {
        this.head.rotation.y = THREE.MathUtils.lerp(this.head.rotation.y, 0, 0.05)
      }
    }
  }

  get position() {
    return this.group.position
  }
}

/** Seeded PRNG for reproducible crowd placement */
export function mulberry32(seed: number) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
