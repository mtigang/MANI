import * as THREE from 'three'
import { audio } from '../core/AudioManager'

/** Procedural molotov + throw + station fire (no external GLB dependency). */
export class MolotovSystem {
  private owned = false
  private elapsed = 0
  private equipped = false
  private viewModel: THREE.Group | null = null
  private worldProp: THREE.Group | null = null
  private inFlight: {
    mesh: THREE.Group
    vel: THREE.Vector3
    age: number
  } | null = null
  private fireFx: THREE.Group | null = null
  private fireT = 0
  private cooldown = 0
  private fireLight: THREE.PointLight | null = null

  get hasMolotov() { return this.owned }
  get isEquipped() { return this.equipped }

  /** Higher-detail bottle + soaked rag + live flame. */
  static createModel(lit = false): THREE.Group {
    const g = new THREE.Group()
    const glass = new THREE.MeshStandardMaterial({
      color: 0x1e4a28,
      transparent: true,
      opacity: 0.55,
      roughness: 0.12,
      metalness: 0.35,
      envMapIntensity: 1.2
    })
    const liquid = new THREE.MeshStandardMaterial({
      color: 0xd4a010,
      roughness: 0.45,
      emissive: 0x4a2800,
      emissiveIntensity: 0.22
    })
    const cloth = new THREE.MeshStandardMaterial({ color: 0xc8b8a0, roughness: 0.95 })
    const cork = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 })
    const labelMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.8 })

    // Body
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.24, 16), glass)
    bottle.position.y = 0.12
    bottle.castShadow = true
    g.add(bottle)
    // Liquid fill
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.155, 14), liquid)
    fill.position.y = 0.095
    g.add(fill)
    // Shoulder / neck
    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.048, 0.04, 12), glass)
    shoulder.position.y = 0.26
    g.add(shoulder)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.07, 12), glass)
    neck.position.y = 0.31
    g.add(neck)
    // Paper label band
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.055, 0.07, 16, 1, true), labelMat)
    label.position.y = 0.13
    g.add(label)
    // Cork
    const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.03, 8), cork)
    stopper.position.y = 0.355
    g.add(stopper)
    // Rag stuffed in neck
    const rag = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.022, 0.12, 8), cloth)
    rag.position.y = 0.4
    rag.rotation.z = 0.2
    g.add(rag)
    const ragTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), cloth)
    ragTip.position.set(0.02, 0.46, 0)
    g.add(ragTip)

    if (lit) {
      // Multi-layer flame
      for (let i = 0; i < 3; i++) {
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.025 - i * 0.005, 0.09 + i * 0.04, 7),
          new THREE.MeshBasicMaterial({
            color: i === 0 ? 0xffee88 : i === 1 ? 0xff8020 : 0xff4010,
            transparent: true,
            opacity: 0.85 - i * 0.15,
            depthWrite: false
          })
        )
        flame.position.y = 0.48 + i * 0.02
        flame.userData.flameLayer = i
        g.add(flame)
      }
      const glow = new THREE.PointLight(0xff7010, 1.6, 5, 2)
      glow.position.y = 0.5
      g.add(glow)
    }
    return g
  }

  giveToPlayer(camera: THREE.PerspectiveCamera) {
    this.owned = true
    this.equipped = true
    this.ensureView(camera)
  }

  placeNearSaman(scene: THREE.Scene, x: number, z: number) {
    if (this.worldProp) return
    const m = MolotovSystem.createModel(false)
    m.position.set(x, 0.95, z)
    m.scale.setScalar(1.2)
    scene.add(m)
    this.worldProp = m
  }

  private ensureView(camera: THREE.PerspectiveCamera) {
    if (this.viewModel) return
    const m = MolotovSystem.createModel(true)
    m.scale.setScalar(2.0)
    m.position.set(0.24, -0.18, -0.38)
    m.rotation.set(0.2, 0.45, -0.15)
    m.frustumCulled = false
    camera.add(m)
    this.viewModel = m
  }

  tryThrow(
    camera: THREE.PerspectiveCamera,
    scene: THREE.Scene,
    _stationCenter: THREE.Vector3 | null
  ): boolean {
    if (!this.owned || !this.equipped || this.cooldown > 0 || this.inFlight) return false
    this.cooldown = 1.2
    this.owned = false
    this.equipped = false
    if (this.viewModel) {
      camera.remove(this.viewModel)
      this.viewModel = null
    }
    const mesh = MolotovSystem.createModel(true)
    mesh.scale.setScalar(1.25)
    const origin = camera.getWorldPosition(new THREE.Vector3())
    const dir = new THREE.Vector3()
    camera.getWorldDirection(dir)
    mesh.position.copy(origin).addScaledVector(dir, 0.45)
    scene.add(mesh)
    const speed = 15
    this.inFlight = {
      mesh,
      vel: dir.multiplyScalar(speed).add(new THREE.Vector3(0, 2.4, 0)),
      age: 0
    }
    audio.playClick()
    return true
  }

  update(dt: number, scene: THREE.Scene, stationBox: THREE.Box3 | null): 'hit' | 'miss' | null {
    this.elapsed += dt
    if (this.cooldown > 0) this.cooldown -= dt
    // Animate view-model flame layers
    if (this.viewModel) {
      this.viewModel.children.forEach((c) => {
        if (c.userData.flameLayer !== undefined) {
          const i = c.userData.flameLayer as number
          const wobble = 0.85 + Math.sin(this.elapsed * 18 + i) * 0.2
          c.scale.set(wobble, 0.9 + Math.sin(this.elapsed * 25 + i * 1.3) * 0.2, wobble)
        }
      })
    }
    if (this.inFlight) {
      const f = this.inFlight
      f.age += dt
      f.vel.y -= 13 * dt
      f.mesh.position.addScaledVector(f.vel, dt)
      f.mesh.rotation.x += dt * 7
      f.mesh.rotation.z += dt * 5
      const onStation = !!(stationBox && stationBox.clone().expandByScalar(0.85).containsPoint(f.mesh.position))
      const grounded = f.mesh.position.y < 0.08 || f.age > 3.5
      if (onStation) {
        const pos = f.mesh.position.clone()
        // Snap fire to station center so only the precinct burns
        if (stationBox) {
          const c = new THREE.Vector3()
          stationBox.getCenter(c)
          pos.x = c.x
          pos.z = c.z
          pos.y = Math.max(0.15, stationBox.min.y + 0.2)
        }
        scene.remove(f.mesh)
        this.inFlight = null
        this.spawnFire(scene, pos)
        return 'hit'
      }
      if (grounded) {
        scene.remove(f.mesh)
        this.inFlight = null
        // small dud spark only — no building fire
        return 'miss'
      }
    }
    if (this.fireFx) {
      this.fireT += dt
      // Flicker light
      if (this.fireLight) {
        this.fireLight.intensity = 5.5 + Math.sin(this.fireT * 14) * 1.8 + Math.random() * 0.8
      }
      this.fireFx.children.forEach((c, i) => {
        if ((c as THREE.PointLight).isLight) return
        const rise = 0.55 + (i % 4) * 0.18
        c.position.y += dt * rise
        // sway
        c.position.x += Math.sin(this.fireT * 3 + i) * dt * 0.15
        c.position.z += Math.cos(this.fireT * 2.5 + i * 0.7) * dt * 0.12
        const grow = 1 + dt * (0.35 + (i % 3) * 0.08)
        c.scale.multiplyScalar(grow)
        const m = c as THREE.Mesh
        if (m.material && (m.material as THREE.MeshBasicMaterial).opacity !== undefined) {
          const base = 1 - this.fireT * 0.12
          ;(m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, base * (0.7 + (i % 3) * 0.1))
        }
      })
      if (this.fireT > 12) {
        this.disposeFire(scene)
        this.fireLight = null
      }
    }
    return null
  }

  private disposeFire(scene: THREE.Scene) {
    if (!this.fireFx) return
    scene.remove(this.fireFx)
    this.fireFx.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry?.dispose()
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        mats.forEach((mat) => mat?.dispose())
      }
    })
    this.fireFx = null
    if (this.fireLight) {
      scene.remove(this.fireLight)
      this.fireLight = null
    }
  }

  private spawnFire(scene: THREE.Scene, pos: THREE.Vector3) {
    if (this.fireFx) this.disposeFire(scene)
    const g = new THREE.Group()
    g.position.copy(pos)
    g.position.y = Math.max(0.05, pos.y * 0.3)

    // Ground scorch
    const scorch = new THREE.Mesh(
      new THREE.CircleGeometry(1.8, 16),
      new THREE.MeshBasicMaterial({ color: 0x1a0800, transparent: true, opacity: 0.7, depthWrite: false })
    )
    scorch.rotation.x = -Math.PI / 2
    scorch.position.y = 0.02
    g.add(scorch)

    // Tall layered flames
    for (let i = 0; i < 22; i++) {
      const h = 1.1 + Math.random() * 2.2
      const r = 0.2 + Math.random() * 0.45
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 6),
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xfff0a0 : i % 3 === 1 ? 0xff7018 : 0xff3010,
          transparent: true,
          opacity: 0.75 + Math.random() * 0.2,
          depthWrite: false
        })
      )
      flame.position.set(
        (Math.random() - 0.5) * 2.8,
        h * 0.35 + Math.random() * 0.3,
        (Math.random() - 0.5) * 2.0
      )
      flame.rotation.y = Math.random() * Math.PI
      g.add(flame)
    }

    // Smoke wisps (dark semi-transparent cones rising slower)
    for (let i = 0; i < 8; i++) {
      const smoke = new THREE.Mesh(
        new THREE.ConeGeometry(0.35 + Math.random() * 0.4, 1.4 + Math.random(), 5),
        new THREE.MeshBasicMaterial({
          color: 0x2a2a2a,
          transparent: true,
          opacity: 0.28,
          depthWrite: false
        })
      )
      smoke.position.set((Math.random() - 0.5) * 1.5, 1.5 + Math.random(), (Math.random() - 0.5) * 1.2)
      g.add(smoke)
    }

    const light = new THREE.PointLight(0xff6010, 7, 22, 1.3)
    light.position.y = 1.6
    g.add(light)
    this.fireLight = light

    scene.add(g)
    this.fireFx = g
    this.fireT = 0
  }
}
