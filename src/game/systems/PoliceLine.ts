import * as THREE from 'three'
import type { AABB } from './Collision'
import { audio } from '../core/AudioManager'

/**
 * Stylized, fully procedural roadblock. Officers are deliberately low-detail
 * silhouettes built from primitive meshes; no real-world weapon props/models.
 */
export class PoliceLine {
  private warned = false
  private nearTime = 0
  private failed = false
  private sirenMeshes: THREE.Mesh[] = []
  private sirenLights: THREE.PointLight[] = []
  private officers: THREE.Group[] = []
  private ready = false
  private sharedColliders: AABB[] = []

  constructor(
    private scene: THREE.Scene,
    private lineX: number,
    private streetZ: number
  ) {}

  async build(sharedColliders: AABB[]) {
    this.sharedColliders = sharedColliders
    const uniform = new THREE.MeshStandardMaterial({ color: 0x182b28, roughness: 0.82 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x101719, roughness: 0.9 })
    const skin = new THREE.MeshStandardMaterial({ color: 0xb88968, roughness: 0.92 })
    const helmet = new THREE.MeshStandardMaterial({ color: 0x202c2b, roughness: 0.55, metalness: 0.12 })
    const badge = new THREE.MeshStandardMaterial({ color: 0xc3a35b, metalness: 0.55, roughness: 0.35 })
    const barrierMat = new THREE.MeshStandardMaterial({ color: 0xc9c5b8, roughness: 0.8 })
    const red = new THREE.MeshStandardMaterial({ color: 0xa92e32, roughness: 0.72 })

    const makeOfficer = (x: number, z: number, scale = 1) => {
      const o = new THREE.Group()
      o.position.set(x, 0, z)
      // The local front (+Z) is rotated toward the player approaching from +X.
      o.rotation.y = Math.PI / 2
      o.scale.setScalar(scale)

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.78, 0.34), uniform)
      torso.position.y = 1.08
      torso.castShadow = true
      o.add(torso)
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.42, 0.36), dark)
      vest.position.set(0, 1.12, 0.015)
      o.add(vest)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skin)
      head.position.y = 1.62
      o.add(head)
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), helmet)
      cap.position.y = 1.72
      o.add(cap)
      const badgeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.025), badge)
      badgeMesh.position.set(0.17, 1.2, 0.19)
      o.add(badgeMesh)

      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.62, 0.18), uniform)
        arm.position.set(side * 0.38, 1.1, 0.015)
        arm.rotation.z = side * -0.08
        o.add(arm)
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.24), dark)
        leg.position.set(side * 0.16, 0.37, 0)
        o.add(leg)
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.13, 0.36), dark)
        boot.position.set(side * 0.16, 0.08, 0.05)
        o.add(boot)
      }
      this.scene.add(o)
      this.officers.push(o)
      return o
    }

    // Front row faces the player; a staggered second row adds depth.
    const frontZ = [8.7, 9.9, 11.1, 12.3, 13.5, 14.7, 15.9, 17.1, 18.3, 19.5]
    frontZ.forEach((z, i) => {
      makeOfficer(this.lineX, z, i % 3 === 0 ? 1.03 : 0.98)
      sharedColliders.push({
        minX: this.lineX - 0.42, maxX: this.lineX + 0.42,
        minZ: z - 0.32, maxZ: z + 0.32
      })
    })
    for (const z of [9.4, 12.0, 14.6, 17.2, 19.0]) {
      makeOfficer(this.lineX - 1.35, z, 0.94)
      sharedColliders.push({
        minX: this.lineX - 1.72, maxX: this.lineX - 0.98,
        minZ: z - 0.3, maxZ: z + 0.3
      })
    }

    // Continuous physical barrier closes the street without invisible walls.
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 12.2), barrierMat)
    base.position.set(this.lineX + 0.62, 0.34, this.streetZ)
    base.castShadow = true
    this.scene.add(base)
    for (let i = 0; i < 10; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.72), i % 2 ? red : barrierMat)
      stripe.position.set(this.lineX + 0.62, 0.58, this.streetZ - 5.4 + i * 1.2)
      this.scene.add(stripe)
    }
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 12.8), dark)
    foot.position.set(this.lineX + 0.62, 0.06, this.streetZ)
    this.scene.add(foot)

    // Small red/blue warning beacons, not police-car models.
    for (const [z, color] of [[8.0, 0xff3030], [20.0, 0x315bff]] as const) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.16, 0.22),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 })
      )
      mesh.position.set(this.lineX + 0.62, 0.78, z)
      this.scene.add(mesh)
      this.sirenMeshes.push(mesh)
      const light = new THREE.PointLight(color, 0, 7, 2)
      light.position.copy(mesh.position)
      this.scene.add(light)
      this.sirenLights.push(light)
    }

    // Solid collision band across the full street opening.
    sharedColliders.push({
      minX: this.lineX - 0.8,
      maxX: this.lineX + 0.9,
      minZ: 7.5,
      maxZ: 20.5
    })
    this.ready = true
  }

  getSirenMeshes() { return this.sirenMeshes }
  getSirenLights() { return this.sirenLights }

  update(
    t: number,
    dt: number,
    playerPos: THREE.Vector3,
    onWarn: (msg: string) => void,
    onClear: () => void
  ): boolean {
    if (!this.ready || this.failed) return false
    const pulse = (Math.sin(t * 10) + 1) * 0.5
    this.sirenLights.forEach((light, i) => {
      light.intensity = i % 2 === 0 ? pulse * 2.2 : (1 - pulse) * 2.2
    })
    this.sirenMeshes.forEach((mesh, i) => {
      const mat = mesh.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = i % 2 === 0 ? 0.5 + pulse : 0.5 + (1 - pulse)
    })

    const dist = Math.abs(playerPos.x - this.lineX)
    const inZ = playerPos.z > 7 && playerPos.z < 21
    if (inZ && dist < 5.5) {
      if (!this.warned) {
        this.warned = true
        onWarn('اینجا وایسا! مسیر بسته است!')
        audio.playPoliceWarn()
      }
      this.nearTime += dt
      if (this.nearTime > 2.2) {
        this.failed = true
        onClear()
        return true
      }
    } else {
      if (this.warned && dist > 7) {
        this.warned = false
        this.nearTime = 0
        onClear()
      }
      if (dist > 6) this.nearTime = Math.max(0, this.nearTime - dt * 0.5)
    }
    return false
  }
}
