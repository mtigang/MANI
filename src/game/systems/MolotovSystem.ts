import * as THREE from 'three'
import { audio } from '../core/AudioManager'

/** Procedural molotov + throw + station fire (no external GLB dependency). */
export class MolotovSystem {
  private owned = false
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
  private _camera: THREE.PerspectiveCamera | null = null

  get hasMolotov() { return this.owned }
  get isEquipped() { return this.equipped }

  /** Build a simple bottle + rag + flame. */
  static createModel(lit = false): THREE.Group {
    const g = new THREE.Group()
    const glass = new THREE.MeshStandardMaterial({
      color: 0x2a5a3a, transparent: true, opacity: 0.72, roughness: 0.25, metalness: 0.15
    })
    const liquid = new THREE.MeshStandardMaterial({
      color: 0xc4a020, roughness: 0.55, emissive: 0x3a2808, emissiveIntensity: 0.15
    })
    const cloth = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.9 })
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.22, 12), glass)
    bottle.position.y = 0.11
    g.add(bottle)
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.14, 10), liquid)
    fill.position.y = 0.09
    g.add(fill)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.06, 10), glass)
    neck.position.y = 0.25
    g.add(neck)
    const rag = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.1, 6), cloth)
    rag.position.y = 0.32
    rag.rotation.z = 0.25
    g.add(rag)
    if (lit) {
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.03, 0.1, 6),
        new THREE.MeshBasicMaterial({ color: 0xff6a20, transparent: true, opacity: 0.9 })
      )
      flame.position.y = 0.4
      g.add(flame)
      const glow = new THREE.PointLight(0xff8020, 1.2, 4, 2)
      glow.position.y = 0.4
      g.add(glow)
    }
    return g
  }

  giveToPlayer(camera: THREE.PerspectiveCamera) {
    this.owned = true
    this.equipped = true
    this._camera = camera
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
    m.scale.setScalar(1.8)
    m.position.set(0.22, -0.2, -0.35)
    m.rotation.set(0.15, 0.4, -0.2)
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
    mesh.scale.setScalar(1.15)
    const origin = camera.getWorldPosition(new THREE.Vector3())
    const dir = new THREE.Vector3()
    camera.getWorldDirection(dir)
    mesh.position.copy(origin).addScaledVector(dir, 0.4)
    scene.add(mesh)
    const speed = 14
    this.inFlight = {
      mesh,
      vel: dir.multiplyScalar(speed).add(new THREE.Vector3(0, 2.2, 0)),
      age: 0
    }
    audio.playClick()
    return true
  }

  update(dt: number, scene: THREE.Scene, stationBox: THREE.Box3 | null): 'hit' | null {
    if (this.cooldown > 0) this.cooldown -= dt
    if (this.viewModel) {
      const flame = this.viewModel.children.find(
        (c) => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry?.type === 'ConeGeometry'
      ) as THREE.Mesh | undefined
      if (flame) flame.scale.y = 0.9 + Math.sin(performance.now() * 0.02) * 0.15
    }
    if (this.inFlight) {
      const f = this.inFlight
      f.age += dt
      f.vel.y -= 12 * dt
      f.mesh.position.addScaledVector(f.vel, dt)
      f.mesh.rotation.x += dt * 6
      f.mesh.rotation.z += dt * 4
      let hit = false
      if (stationBox && stationBox.containsPoint(f.mesh.position)) hit = true
      if (f.mesh.position.y < 0.05 || f.age > 3.5) hit = true
      if (hit) {
        const pos = f.mesh.position.clone()
        scene.remove(f.mesh)
        this.inFlight = null
        this.spawnFire(scene, pos)
        return 'hit'
      }
    }
    if (this.fireFx) {
      this.fireT += dt
      this.fireFx.children.forEach((c, i) => {
        c.position.y += dt * (0.4 + (i % 3) * 0.2)
        c.scale.multiplyScalar(1 + dt * 0.3)
        const m = c as THREE.Mesh
        if (m.material && (m.material as THREE.MeshBasicMaterial).opacity !== undefined) {
          ;(m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - this.fireT * 0.25)
        }
      })
      if (this.fireT > 8) {
        scene.remove(this.fireFx)
        this.fireFx = null
      }
    }
    return null
  }

  private spawnFire(scene: THREE.Scene, pos: THREE.Vector3) {
    const g = new THREE.Group()
    g.position.copy(pos)
    g.position.y = Math.max(0.1, pos.y)
    for (let i = 0; i < 14; i++) {
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.25 + Math.random() * 0.35, 0.8 + Math.random() * 1.4, 5),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xff5a10 : 0xffc030,
          transparent: true,
          opacity: 0.85,
          depthWrite: false
        })
      )
      flame.position.set((Math.random() - 0.5) * 2.2, Math.random() * 0.4, (Math.random() - 0.5) * 1.5)
      g.add(flame)
    }
    const light = new THREE.PointLight(0xff6010, 4.5, 18, 1.4)
    light.position.y = 1.2
    g.add(light)
    scene.add(g)
    this.fireFx = g
    this.fireT = 0
  }
}
