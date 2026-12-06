import * as THREE from 'three'
import type { AABB } from './Collision'
import { audio } from '../core/AudioManager'
import { loadModel, normalizeVehicle, MODELS } from './AssetLoader'

/**
 * Stylized, fully procedural roadblock. Officers are deliberately low-detail
 * silhouettes built from primitive meshes; no real-world weapon props/models.
 */
export class PoliceLine {
  private warned = false
  private nearTime = 0
  private failed = false
  private strikePhase: 'none' | 'closing' | 'swing' | 'done' = 'none'
  private strikeT = 0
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
      // Baton in right hand
      const batonArm = new THREE.Group()
      batonArm.position.set(0.32, 1.05, 0.05)
      const baton = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.022, 0.55, 8),
        new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.55, metalness: 0.15 })
      )
      baton.rotation.z = 0.35
      baton.position.set(0.05, -0.15, 0.12)
      batonArm.add(baton)
      o.add(batonArm)
      o.userData.batonArm = batonArm
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), skin)
      head.position.y = 1.62
      o.add(head)
      // Face (simple but readable)
      const face = new THREE.Group()
      face.position.set(0, 1.62, 0.12)
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), dark)
      brow.position.set(0, 0.04, 0.06)
      face.add(brow)
      for (const sx of [-0.04, 0.04]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 }))
        eye.position.set(sx, 0.02, 0.08)
        face.add(eye)
        const white = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.6 }))
        white.position.set(sx, 0.02, 0.07)
        face.add(white)
      }
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.025), skin)
      nose.position.set(0, -0.02, 0.1)
      face.add(nose)
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.01, 0.01), dark)
      mouth.position.set(0, -0.05, 0.09)
      face.add(mouth)
      o.add(face)

      const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), helmet)
      helmetShell.position.y = 1.72
      o.add(helmetShell)
      const helmetRim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.045, 16), helmet)
      helmetRim.position.y = 1.68
      o.add(helmetRim)
      // Official NAJA emblem on the chest.
      const emblem = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), emblemMaterial)
      emblem.position.set(-0.14, 1.18, 0.30) // left chest
      emblem.scale.set(0.19 * emblemAspect, 0.19, 1)
      emblem.userData.najaEmblem = true
      o.add(emblem)

      // Rank insignia on both shoulder epaulettes.
      for (const side of [-1, 1]) {
        const rankPatch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), rankMaterial)
        rankPatch.position.set(side * 0.25, 1.445, 0.02)
        rankPatch.rotation.x = -Math.PI / 2
        rankPatch.rotation.z = Math.PI / 2 // 90° counter-clockwise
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
        // Articulated leg: thigh + knee + shin + boot, soles on ground (y=0)
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.28, 3, 8), dark)
        thigh.position.set(side * 0.13, 0.72, 0)
        o.add(thigh)
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), dark)
        knee.position.set(side * 0.13, 0.52, 0.02)
        o.add(knee)
        const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 3, 8), dark)
        shin.position.set(side * 0.13, 0.32, 0.01)
        o.add(shin)
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.26), dark)
        boot.position.set(side * 0.13, 0.05, 0.06)
        o.add(boot)
      }
      o.userData.isPoliceOfficer = true
      // Snapshot base colors at creation so resetLine never drifts
      o.traverse((c) => {
        const m = c as THREE.Mesh
        if (!m.isMesh || !m.material) return
        // Clone shared materials so death tint is per-officer
        if (Array.isArray(m.material)) {
          m.material = m.material.map((mat) => {
            const cl = mat.clone()
            if ((cl as THREE.MeshStandardMaterial).color) m.userData.baseColor = (cl as THREE.MeshStandardMaterial).color.getHex()
            return cl
          })
        } else {
          const cl = m.material.clone()
          m.material = cl
          if ((cl as THREE.MeshStandardMaterial).color) m.userData.baseColor = (cl as THREE.MeshStandardMaterial).color.getHex()
        }
      })
      o.userData.hp = 100
      o.userData.alive = true
      o.userData.dynamic = true
      o.userData.aggro = false
      o.userData.homeX = x
      o.userData.homeZ = z
      o.userData.homeRotY = o.rotation.y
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

    // Small red/blue warning beacons on the barrier
    for (const [z, color] of [[8.0, 0xff3030], [20.0, 0x315bff]] as const) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.16, 0.22),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 })
      )
      mesh.position.set(this.lineX + 0.62, 0.78, z)
      this.scene.add(mesh)
      this.sirenMeshes.push(mesh)
      const light = new THREE.PointLight(color, 0, 6, 2.2)
      light.position.copy(mesh.position)
      this.scene.add(light)
      this.sirenLights.push(light)
    }

    // Grab3D police car (CC0) parked behind the line with active roof siren
    try {
      const car = await loadModel(MODELS.policeCarGrab)
      normalizeVehicle(car, 5.4)
      // Behind officers (west of the blockade); angled to close the lane
      const carX = this.lineX - 4.2
      const carZ = this.streetZ + 0.4
      car.position.set(carX, 0, carZ)
      car.rotation.y = Math.PI / 2 + 0.42
      const bb = new THREE.Box3().setFromObject(car)
      car.position.y -= bb.min.y
      car.name = 'blockade_police_car'
      this.scene.add(car)

      // Roof light bar: red + blue flashing meshes parented to the car
      const roofY = 1.52
      for (const [ox, color] of [[-0.28, 0xff1a1a], [0.28, 0x1a4cff]] as const) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.14, 0.28),
          new THREE.MeshStandardMaterial({
            color, emissive: color, emissiveIntensity: 2.4, roughness: 0.35, metalness: 0.2
          })
        )
        mesh.position.set(ox, roofY, 0)
        car.add(mesh)
        this.sirenMeshes.push(mesh)
        const light = new THREE.PointLight(color, 0, 10, 1.8)
        light.position.set(ox, roofY + 0.05, 0)
        car.add(light)
        this.sirenLights.push(light)
      }
      // Roof bar meshes + car-local lights only (no extra street spill PointLights)

      const carBox = new THREE.Box3().setFromObject(car)
      sharedColliders.push({
        minX: carBox.min.x + 0.15,
        maxX: carBox.max.x - 0.15,
        minZ: carBox.min.z + 0.15,
        maxZ: carBox.max.z - 0.15
      })
    } catch (e) {
      console.warn('Grab3D police car failed', e)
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
    root.userData.dying = true
    root.userData.deathT = 0
    // Smooth fall — store start pose, animate in update()
    const side = Math.random() > 0.5 ? 1 : -1
    root.userData.deathFrom = {
      rx: root.rotation.x,
      rz: root.rotation.z,
      ry: root.rotation.y,
      y: root.position.y
    }
    root.userData.deathTo = {
      rx: 0.55 + Math.random() * 0.25,
      rz: side * (1.05 + Math.random() * 0.25),
      ry: root.rotation.y + side * 0.35,
      y: 0.08
    }
    root.userData.deathDur = 0.85
    root.matrixAutoUpdate = true
    root.traverse((c) => {
      const m = c as THREE.Mesh
      if (m.isMesh) {
        // Stuck blood uses MeshBasicMaterial — leave it alone so it stays on the body
        if (m.userData.stuckBlood) {
          m.matrixAutoUpdate = true
          return
        }
        let mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial
        if (mat && mat.color && !((mat as unknown) as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
          // Clone so shared uniform materials are not permanently darkened for all officers
          if (m.userData.baseColor == null) {
            m.userData.baseColor = mat.color.getHex()
            mat = mat.clone()
            m.material = mat
          }
          mat.color.offsetHSL(0, 0.05, -0.18)
          mat.needsUpdate = true
        }
      }
    })
    // Aggro remaining
    this.officers.forEach((o) => {
      if (o.userData.alive) o.userData.aggro = true
    })
    this.aggressive = true
    this.nearTime = 0
    this.strikePhase = 'none'
    this.strikeT = 0
    this.attackTimer = 0
    return true
  }

  private aggressive = false
  private attackTimer = 0

  isAggressive() {
    return this.aggressive
  }

  /** Restore officers after player fail / respawn */
  resetLine() {
    this.aggressive = false
    this.attackTimer = 0
    this.failed = false
    this.warned = false
    this.nearTime = 0
    this.strikePhase = 'none'
    this.strikeT = 0
    this.officers.forEach((o) => {
      o.userData.alive = true
      o.userData.hp = 100
      o.userData.aggro = false
      o.userData.dying = false
      o.position.set(o.userData.homeX, 0, o.userData.homeZ)
      o.rotation.set(0, o.userData.homeRotY, 0)
      o.traverse((c) => {
        const m = c as THREE.Mesh
        if (!m.isMesh || !m.material) return
        if (m.userData.stuckBlood) {
          // remove death blood from previous life
          m.parent?.remove(m)
          return
        }
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial
        if (mat?.color && m.userData.baseColor != null) {
          mat.color.setHex(m.userData.baseColor as number)
        }
      })
    })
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
    if (!this.ready) return false
    // Smooth death falls for killed officers
    this.officers.forEach((o) => {
      if (!o.userData.dying) return
      o.userData.deathT = (o.userData.deathT as number) + dt
      const dur = (o.userData.deathDur as number) || 0.85
      const u = Math.min(1, (o.userData.deathT as number) / dur)
      // ease-out cubic for natural collapse
      const e = 1 - Math.pow(1 - u, 3)
      const from = o.userData.deathFrom as { rx: number; rz: number; ry: number; y: number }
      const to = o.userData.deathTo as { rx: number; rz: number; ry: number; y: number }
      if (from && to) {
        o.rotation.x = from.rx + (to.rx - from.rx) * e
        o.rotation.z = from.rz + (to.rz - from.rz) * e
        o.rotation.y = from.ry + (to.ry - from.ry) * e
        o.position.y = from.y + (to.y - from.y) * e
      }
      // limp baton arm
      const arm = o.userData.batonArm as THREE.Group | undefined
      if (arm) {
        arm.rotation.x = -0.4 * e
        arm.rotation.z = 0.6 * e
      }
      if (u >= 1) {
        o.userData.dying = false
        o.updateMatrixWorld(true)
      }
    })
    if (this.failed) return false
    const pulse = (Math.sin(t * 10) + 1) * 0.5

    // Combat: officers SWARM in a circle — not a straight line charge
    if (this.aggressive) {
      let nearest = 999
      const alive = this.officers.filter((o) => o.userData.alive)
      alive.forEach((o, idx) => {
        const dx = playerPos.x - o.position.x
        const dz = playerPos.z - o.position.z
        const dist = Math.sqrt(dx * dx + dz * dz) || 0.001
        nearest = Math.min(nearest, dist)
        // Each officer aims for a unique angle around the player (circular surround)
        const ring = 0.55 + (idx % 3) * 0.22
        const angle = (idx / Math.max(1, alive.length)) * Math.PI * 2 + this.attackTimer * 0.35
        const tx = playerPos.x + Math.cos(angle) * ring
        const tz = playerPos.z + Math.sin(angle) * ring
        const tdx = tx - o.position.x
        const tdz = tz - o.position.z
        const td = Math.sqrt(tdx * tdx + tdz * tdz) || 0.001
        if (td > 0.12) {
          const speed = 3.8 + (idx % 2) * 0.6
          o.position.x += (tdx / td) * speed * dt
          o.position.z += (tdz / td) * speed * dt
          o.position.z = Math.max(7.5, Math.min(22, o.position.z))
          o.position.x = Math.max(this.lineX - 3.5, Math.min(6.5, o.position.x))
        }
        o.position.y = 0 // feet glued to ground
        o.rotation.y = Math.atan2(dx, dz)
        const arm = o.userData.batonArm as THREE.Group | undefined
        if (arm) {
          if (dist > 0.7) {
            arm.rotation.x = 0
            arm.rotation.z = 0
          } else {
            // wind-up only when close
            arm.rotation.x = -0.55
            arm.rotation.z = 0.25
          }
        }
      })
      this.attackTimer += dt
      if (this.attackTimer > 0.08 && this.attackTimer < 0.12) {
        onWarn('پُلیس‌ها حمله کردند!')
      }
      // Fail when any officer closes to intimate range
      if (nearest < 0.42 && this.attackTimer > 0.55) {
        this.failed = true
        onWarn('باتوم!')
        onClear()
        return true
      }
    }

    // Throttle siren material updates (every other frame-ish via pulse reuse)
    this.sirenLights.forEach((light, i) => {
      light.intensity = i % 2 === 0 ? pulse * 1.6 : (1 - pulse) * 1.6
    })
    this.sirenMeshes.forEach((mesh, i) => {
      const mat = mesh.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = i % 2 === 0 ? 0.45 + pulse * 0.55 : 0.45 + (1 - pulse) * 0.55
    })

    const dist = Math.abs(playerPos.x - this.lineX)
    const inZ = playerPos.z > 7 && playerPos.z < 21
    // When combat swarm is active, skip the pre-combat strike path (conflicting steering)
    if (this.aggressive) return false
    if (inZ && dist < 5.5) {
      if (!this.warned) {
        this.warned = true
        onWarn('ایست! نزدیک نشو — مسیر بسته است!')
        audio.playPoliceWarn()
      }
      this.nearTime += dt
      if (this.nearTime > 0.35 && this.strikePhase === 'none') {
        this.strikePhase = 'closing'
        onWarn('گفتم وایسا! یک قدم دیگه…')
      }
      // Charge until almost nose-to-nose (~30cm). Baton does NOT move until then.
      let nearest = 999
      if (this.strikePhase === 'closing' || this.strikePhase === 'none' || this.strikePhase === 'swing') {
        this.officers.forEach((officer) => {
          if (!officer.userData.alive) return
          const dx = playerPos.x - officer.position.x
          const dz = playerPos.z - officer.position.z
          const d = Math.sqrt(dx * dx + dz * dz) || 0.001
          nearest = Math.min(nearest, d)
          if (d > 0.28) {
            const spd = this.strikePhase === 'closing' ? 4.8 : 3.2
            officer.position.x += (dx / d) * spd * dt
            officer.position.z += (dz / d) * spd * dt
            officer.position.z = Math.max(8.5, Math.min(20.5, officer.position.z))
            officer.position.y = 0
            officer.rotation.y = Math.atan2(dx, dz)
          }
          const arm = officer.userData.batonArm as THREE.Group | undefined
          if (arm) {
            if (d > 0.5) {
              // Far / mid: baton idle at side — no ridiculous waving from 2m
              arm.rotation.x = 0
              arm.rotation.z = 0
            } else if (this.strikePhase !== 'swing') {
              // Wind-up only in the last half-meter
              arm.rotation.x = -0.4
              arm.rotation.z = 0.12
            }
          }
        })
      }
      // Swing only when officer is centimeters from the face (~35cm)
      if (nearest < 0.38 && this.strikePhase === 'closing') {
        this.strikePhase = 'swing'
        this.strikeT = 0
        onWarn('باتوم!')
      }
      if (this.strikePhase === 'swing') {
        this.strikeT += dt
        this.officers.forEach((officer) => {
          if (!officer.userData.alive) return
          const dx = playerPos.x - officer.position.x
          const dz = playerPos.z - officer.position.z
          const d = Math.sqrt(dx * dx + dz * dz) || 0.001
          // Keep pressing in during the short wind-up — nose-to-nose
          if (d > 0.22) {
            officer.position.x += (dx / d) * 2.8 * dt
            officer.position.z += (dz / d) * 2.8 * dt
            officer.rotation.y = Math.atan2(dx, dz)
          }
          const arm = officer.userData.batonArm as THREE.Group | undefined
          if (!arm) return
          const swing = Math.sin(Math.min(1, this.strikeT * 4.2) * Math.PI) * 1.55
          arm.rotation.x = -0.35 - swing
          arm.rotation.z = 0.1 + swing * 0.7
        })
        // Hand off to cinematic as soon as baton peaks near the lens
        if (this.strikeT > 0.22) {
          this.failed = true
          this.strikePhase = 'done'
          onClear()
          return true
        }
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
