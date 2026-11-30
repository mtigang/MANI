import * as THREE from 'three'
import { spawnCharacter } from './CharacterGLB'

function shortestAngle(from: number, to: number): number {
  let d = to - from
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

type SamanState = 'idle' | 'noticing' | 'waving' | 'approach' | 'return' | 'dialogue'

/**
 * Civilian NPC "Saman" – procedural animation + smooth facing.
 */
export class SamanNPC {
  private useGlb = false
  group = new THREE.Group()
  private head: THREE.Group
  private shoulderL: THREE.Group
  private shoulderR: THREE.Group
  private armL: THREE.Mesh
  private armR: THREE.Mesh
  private baseYaw: number
  private homeX: number
  private homeZ: number
  private state: SamanState = 'idle'
  private stateT = 0
  private breath = 0
  private lookTimer = 0
  private lookOffset = 0
  private dialogueBeat = 0
  private weightSide = 1

  constructor(x: number, z: number, yaw = Math.PI) {
    this.group.position.set(x, 0, z)
    this.group.rotation.y = yaw
    this.baseYaw = yaw
    this.homeX = x
    this.homeZ = z

    const jacket = new THREE.MeshStandardMaterial({ color: 0xc4b59a, roughness: 0.72, metalness: 0.05 })
    const pants = new THREE.MeshStandardMaterial({ color: 0x2a2e38, roughness: 0.8 })
    const skin = new THREE.MeshStandardMaterial({ color: 0xc4a07a, roughness: 0.65 })
    const hair = new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 0.9 })
    const shoe = new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.7 })

    for (const sx of [-0.12, 0.12]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.55, 4, 8), pants)
      leg.position.set(sx, 0.45, 0)
      leg.castShadow = true
      this.group.add(leg)
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), shoe)
      s.position.set(sx, 0.06, 0.04)
      this.group.add(s)
    }
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 10), jacket)
    torso.position.set(0, 1.15, 0)
    torso.castShadow = true
    this.group.add(torso)

    this.shoulderL = new THREE.Group()
    this.shoulderL.position.set(-0.32, 1.35, 0)
    this.group.add(this.shoulderL)
    this.shoulderR = new THREE.Group()
    this.shoulderR.position.set(0.32, 1.35, 0)
    this.group.add(this.shoulderR)

    this.armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.4, 4, 6), jacket)
    this.armL.position.set(0, -0.22, 0)
    this.armL.castShadow = true
    this.shoulderL.add(this.armL)
    this.armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.4, 4, 6), jacket)
    this.armR.position.set(0, -0.22, 0)
    this.armR.castShadow = true
    this.shoulderR.add(this.armR)
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skin)
    handL.position.set(0, -0.45, 0.02)
    this.shoulderL.add(handL)
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skin)
    handR.position.set(0, -0.45, 0.02)
    this.shoulderR.add(handR)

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

    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xe8c070, emissive: 0x886622, emissiveIntensity: 0.4 })
    )
    marker.position.set(0, 1.95, 0)
    this.group.add(marker)
  }

  async loadGlb(scene: THREE.Object3D) {
    const m = await spawnCharacter(scene, this.group.position.x, this.group.position.z, this.baseYaw, 3, 1.78)
    if (m) {
      // Keep procedural for animation control; remove GLB if present to avoid double
      scene.remove(m)
      scene.add(this.group)
      this.useGlb = false
    } else {
      scene.add(this.group)
    }
  }

  setDialogue(active: boolean) {
    if (active) {
      this.state = 'dialogue'
      this.stateT = 0
      this.dialogueBeat = 0
    } else if (this.state === 'dialogue') {
      this.state = 'idle'
    }
  }

  /** Turn toward player if within 10m; state machine for presence */
  update(playerPos: THREE.Vector3, dt = 0.016) {
    const dx = playerPos.x - this.group.position.x
    const dz = playerPos.z - this.group.position.z
    const dist = Math.sqrt(dx * dx + dz * dz)
    const targetYaw = dist > 0.05 ? Math.atan2(dx, dz) : this.baseYaw

    this.stateT += dt
    this.breath += dt

    // State transitions (skip if dialogue)
    if (this.state !== 'dialogue') {
      if (dist < 8 && dist > 2.3) {
        if (this.state === 'idle' || this.state === 'noticing') this.state = 'waving'
      } else if (dist < 10) {
        if (this.state === 'idle') this.state = 'noticing'
      } else if (dist > 12) {
        if (this.state !== 'return' && this.state !== 'idle') this.state = 'return'
      }

      if (this.state === 'waving' && dist < 2.5 && dist > 0.5) {
        // optional short approach capped
        const toHome = Math.hypot(this.group.position.x - this.homeX, this.group.position.z - this.homeZ)
        if (toHome < 1.5 && dist > 2.2) this.state = 'approach'
      }
    }

    // Smooth body yaw (shortest path)
    const bodyTarget =
      this.state === 'return' || (this.state === 'idle' && dist > 10)
        ? this.baseYaw
        : targetYaw
    const turn = shortestAngle(this.group.rotation.y, bodyTarget)
    this.group.rotation.y += turn * Math.min(1, 4.5 * dt)

    // Head look
    if (!this.useGlb) {
      let headTarget = shortestAngle(this.group.rotation.y, targetYaw)
      headTarget = Math.max(-0.95, Math.min(0.95, headTarget))
      if (this.state === 'idle') {
        this.lookTimer -= dt
        if (this.lookTimer <= 0) {
          this.lookOffset = (Math.random() - 0.5) * 0.7
          this.lookTimer = 2 + Math.random() * 3
        }
        headTarget = this.lookOffset
      }
      this.head.rotation.y += (headTarget - this.head.rotation.y) * Math.min(1, 6 * dt)
    }

    // Procedural motion
    const b = Math.sin(this.breath * 2.2) * 0.012
    this.group.position.y = b

    if (this.state === 'idle') {
      this.shoulderL.rotation.x = -0.12 + Math.sin(this.breath * 1.5) * 0.04
      this.shoulderR.rotation.x = -0.12 + Math.sin(this.breath * 1.6 + 0.5) * 0.04
      // weight shift
      this.weightSide = Math.sin(this.breath * 0.4)
      this.group.rotation.z = this.weightSide * 0.02
    } else if (this.state === 'noticing') {
      this.shoulderL.rotation.x = -0.2
      this.shoulderR.rotation.x = -0.15
    } else if (this.state === 'waving') {
      this.shoulderR.rotation.x = -1.5 + Math.sin(this.breath * 7) * 0.35
      this.shoulderR.rotation.z = 0.2
      this.shoulderL.rotation.x = -0.2
    } else if (this.state === 'approach') {
      if (dist > 2.25) {
        const step = 0.9 * dt
        this.group.position.x += (dx / dist) * step
        this.group.position.z += (dz / dist) * step
        // clamp to 1.5m from home
        const hx = this.group.position.x - this.homeX
        const hz = this.group.position.z - this.homeZ
        const hd = Math.sqrt(hx * hx + hz * hz)
        if (hd > 1.5) {
          this.group.position.x = this.homeX + (hx / hd) * 1.5
          this.group.position.z = this.homeZ + (hz / hd) * 1.5
        }
      }
      this.shoulderL.rotation.x = Math.sin(this.breath * 5) * 0.3
      this.shoulderR.rotation.x = -Math.sin(this.breath * 5) * 0.3
    } else if (this.state === 'return') {
      const rx = this.homeX - this.group.position.x
      const rz = this.homeZ - this.group.position.z
      const rd = Math.sqrt(rx * rx + rz * rz)
      if (rd > 0.08) {
        this.group.position.x += (rx / rd) * 1.1 * dt
        this.group.position.z += (rz / rd) * 1.1 * dt
      } else {
        this.state = 'idle'
        this.group.position.x = this.homeX
        this.group.position.z = this.homeZ
      }
    } else if (this.state === 'dialogue') {
      // Gesture beats ~1.2, 4.0, 7.2
      const beats = [1.2, 4.0, 7.2]
      this.dialogueBeat = this.stateT
      let gesture = 0
      for (const b of beats) {
        if (this.stateT > b && this.stateT < b + 0.8) gesture = 1
      }
      this.shoulderR.rotation.x = gesture ? -0.9 - Math.sin((this.stateT % 1) * 8) * 0.2 : -0.25
      this.shoulderL.rotation.x = -0.2
      this.head.rotation.x = Math.sin(this.stateT * 3) * 0.05
      // face player
      this.group.rotation.y += shortestAngle(this.group.rotation.y, targetYaw) * Math.min(1, 5 * dt)
    }

    if (this.state !== 'waving') this.shoulderR.rotation.z *= 0.9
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
