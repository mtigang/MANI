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

  constructor(
    private scene: THREE.Scene,
    private lineX: number,
    private streetZ: number
  ) {}

  async build(sharedColliders: AABB[]) {
    const uniform = new THREE.MeshStandardMaterial({ color: 0x182b28, roughness: 0.82 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x101719, roughness: 0.9 })
    const skin = new THREE.MeshStandardMaterial({ color: 0xb88968, roughness: 0.92 })
    const helmet = new THREE.MeshStandardMaterial({ color: 0x202c2b, roughness: 0.55, metalness: 0.12 })
    const barrierMat = new THREE.MeshStandardMaterial({ color: 0xc9c5b8, roughness: 0.8 })
    const red = new THREE.MeshStandardMaterial({ color: 0xa92e32, roughness: 0.72 })

    const textureLoader = new THREE.TextureLoader()
    let emblemAspect = 1
    let rankAspect = 1
    const emblemTexture = textureLoader.load(
      `${import.meta.env.BASE_URL}assets/960px-NAJA.svg.png`,
      (texture) => {
        emblemAspect = texture.image.width / texture.image.height
        this.officers.forEach((officer) => officer.traverse((child) => {
          if (child.userData.najaEmblem) child.scale.set(0.19 * emblemAspect, 0.19, 1)
        }))
      }
    )
    emblemTexture.colorSpace = THREE.SRGBColorSpace
    emblemTexture.anisotropy = 4
    const emblemMaterial = new THREE.MeshBasicMaterial({
      map: emblemTexture,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    })

    const rankTexture = textureLoader.load(
      `${import.meta.env.BASE_URL}assets/10-Sotvan_2_-_Naja.png`,
      (texture) => {
        rankAspect = texture.image.width / texture.image.height
        this.officers.forEach((officer) => officer.traverse((child) => {
          if (child.userData.najaRank) {
            if (rankAspect >= 0.19 / 0.11) child.scale.set(0.19, 0.19 / rankAspect, 1)
            else child.scale.set(0.11 * rankAspect, 0.11, 1)
          }
        }))
      }
    )
    rankTexture.colorSpace = THREE.SRGBColorSpace
    rankTexture.anisotropy = 4
    const rankMaterial = new THREE.MeshBasicMaterial({
      map: rankTexture,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    })

    const makeOfficer = (x: number, z: number, scale = 1) => {
      const o = new THREE.Group()
      o.position.set(x, 0, z)
      // The local front (+Z) is rotated toward the player approaching from +X.
      o.rotation.y = Math.PI / 2
      o.scale.setScalar(scale)

      // Rounded uniform silhouette with a protective vest and helmet.
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.48, 5, 10), uniform)
      torso.position.y = 1.08
      torso.castShadow = true
      o.add(torso)
      const vest = new THREE.Mesh(new THREE.CapsuleGeometry(0.265, 0.34, 4, 10), dark)
      vest.position.set(0, 1.12, 0.035)
      o.add(vest)
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.075, 0.29), dark)
      belt.position.set(0, 0.82, 0.01)
      o.add(belt)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), skin)
      head.position.y = 1.62
      o.add(head)
      const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), helmet)
      helmetShell.position.y = 1.72
      o.add(helmetShell)
      const helmetRim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.045, 16), helmet)
      helmetRim.position.y = 1.68
      o.add(helmetRim)
      // Official NAJA emblem on the chest.
      const emblem = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), emblemMaterial)
      emblem.position.set(0.16, 1.19, 0.307)
      emblem.scale.set(0.19 * emblemAspect, 0.19, 1)
      emblem.userData.najaEmblem = true
      o.add(emblem)

      // Rank insignia on both shoulder epaulettes.
      for (const side of [-1, 1]) {
        const rankPatch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), rankMaterial)
        rankPatch.position.set(side * 0.25, 1.445, 0.015)
        rankPatch.rotation.x = -Math.PI / 2
        if (rankAspect >= 0.19 / 0.11) {
          rankPatch.scale.set(0.19, 0.19 / rankAspect, 1)
        } else {
          rankPatch.scale.set(0.11 * rankAspect, 0.11, 1)
        }
        rankPatch.userData.najaRank = true
        o.add(rankPatch)
      }

      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.43, 4, 8), uniform)
        arm.position.set(side * 0.34, 1.1, 0.015)
        arm.rotation.z = side * -0.12
        o.add(arm)
        const glove = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), dark)
        glove.position.set(side * 0.38, 0.78, 0.03)
        o.add(glove)
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.48, 4, 8), dark)
        leg.position.set(side * 0.14, 0.42, 0)
        o.add(leg)
        const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.2, 3, 8), dark)
        boot.position.set(side * 0.14, 0.12, 0.07)
        boot.rotation.x = Math.PI / 2
        o.add(boot)
      }
      o.userData.isPoliceOfficer = true
      o.userData.hp = 100
      o.userData.alive = true
      o.userData.aggro = false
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
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 18.2), barrierMat)
    base.position.set(this.lineX + 0.62, 0.34, this.streetZ)
    base.castShadow = true
    this.scene.add(base)
    for (let i = 0; i < 14; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.72), i % 2 ? red : barrierMat)
      stripe.position.set(this.lineX + 0.62, 0.58, this.streetZ - 8.4 + i * 1.25)
      this.scene.add(stripe)
    }
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 18.8), dark)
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
      minZ: 5.0,
      maxZ: 23.0
    })
    this.ready = true
  }


  /** Meshes used for weapon raycasts */
  getHitTargets(): THREE.Object3D[] {
    return this.officers.filter((o) => o.userData.alive)
  }

  /** Apply damage from player shot. Returns true if officer died. */
  applyHit(object: THREE.Object3D, damage = 100): boolean {
    let root: THREE.Object3D | null = object
    while (root && !root.userData.isPoliceOfficer) root = root.parent
    if (!root || !root.userData.alive) return false
    root.userData.hp = (root.userData.hp as number) - damage
    if (root.userData.hp > 0) {
      // flinch
      root.rotation.z = (Math.random() - 0.5) * 0.2
      return false
    }
    root.userData.alive = false
    root.userData.hp = 0
    // Death: collapse
    root.rotation.x = Math.PI / 2
    root.position.y = 0.15
    root.traverse((c) => {
      const m = c as THREE.Mesh
      if (m.isMesh) {
        const mat = m.material as THREE.MeshStandardMaterial
        if (mat && mat.color) mat.color.multiplyScalar(0.45)
      }
    })
    // Aggro remaining
    this.officers.forEach((o) => {
      if (o.userData.alive) o.userData.aggro = true
    })
    this.aggressive = true
    return true
  }

  private aggressive = false
  private attackTimer = 0

  isAggressive() {
    return this.aggressive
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

    // Combat: remaining officers rush the player after a kill
    if (this.aggressive) {
      let nearest = 999
      this.officers.forEach((o) => {
        if (!o.userData.alive) return
        const dx = playerPos.x - o.position.x
        const dz = playerPos.z - o.position.z
        const dist = Math.sqrt(dx * dx + dz * dz)
        nearest = Math.min(nearest, dist)
        if (dist > 0.4) {
          const speed = 2.8
          o.position.x += (dx / dist) * speed * dt
          o.position.z += (dz / dist) * speed * dt
          o.rotation.y = Math.atan2(dx, dz)
        }
      })
      this.attackTimer += dt
      if (nearest < 2.2 && this.attackTimer > 0.6) {
        this.failed = true
        onWarn('شلیک پلیس!')
        onClear()
        return true
      }
      if (nearest < 12 && this.attackTimer > 0.05) {
        // continuous pressure message once
        if (this.attackTimer < 0.1) onWarn('پلیس‌ها حمله کردند!')
      }
    }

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
      if (this.nearTime > 0.55) {
        // Officers advance as a group for a short cinematic pressure beat.
        this.officers.forEach((officer) => {
          officer.position.x = Math.min(officer.position.x + dt * 0.48, this.lineX + 1.6)
        })
      }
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
