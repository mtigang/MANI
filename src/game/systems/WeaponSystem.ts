import * as THREE from 'three'
import { audio } from '../core/AudioManager'

/** Build a dark metallic Glock-style pistol (no toy colors). */
export function createGlockModel(): THREE.Group {
  const g = new THREE.Group()
  const metal = new THREE.MeshStandardMaterial({
    color: 0x1a1a1c, metalness: 0.85, roughness: 0.32
  })
  const dark = new THREE.MeshStandardMaterial({
    color: 0x0c0c0e, metalness: 0.7, roughness: 0.4
  })
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x151518, metalness: 0.25, roughness: 0.72
  })

  // Slide
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.085, 0.055), metal)
  slide.position.set(0.02, 0.04, 0)
  g.add(slide)
  // Barrel
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.12, 10), dark)
  barrel.rotation.z = Math.PI / 2
  barrel.position.set(0.14, 0.04, 0)
  g.add(barrel)
  // Frame
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.048), metal)
  frame.position.set(-0.02, -0.01, 0)
  g.add(frame)
  // Grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 0.042), gripMat)
  grip.position.set(-0.05, -0.08, 0)
  grip.rotation.z = 0.12
  g.add(grip)
  // Trigger guard
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 6, 12, Math.PI), dark)
  guard.rotation.y = Math.PI / 2
  guard.position.set(0.0, -0.02, 0)
  g.add(guard)
  // Sight
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.008), dark)
  sight.position.set(-0.06, 0.09, 0)
  g.add(sight)
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.006), dark)
  frontSight.position.set(0.1, 0.09, 0)
  g.add(frontSight)

  g.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = true
    }
  })
  return g
}

export class WeaponSystem {
  private worldProp: THREE.Group | null = null
  private viewModel: THREE.Group | null = null
  private muzzleFlash: THREE.PointLight | null = null
  private flashMesh: THREE.Mesh | null = null
  private hasWeapon = false
  private equipped = false
  private cooldown = 0
  private recoil = 0
  private readonly raycaster = new THREE.Raycaster()
  private readonly ndc = new THREE.Vector2(0, 0)

  get owned() { return this.hasWeapon }
  get isEquipped() { return this.equipped }

  async placeInWardrobe(wardrobe: THREE.Group) {
    const prop = createGlockModel()
    prop.scale.setScalar(1.15)
    prop.position.set(0.05, 0.95, 0.12)
    prop.rotation.set(0.2, Math.PI / 2, 0.05)
    wardrobe.add(prop)
    this.worldProp = prop
    prop.userData.isWardrobeGun = true
  }

  canPickup(player: THREE.Vector3, wardrobe: THREE.Group | null) {
    if (this.hasWeapon || !wardrobe || !this.worldProp) return false
    if (!wardrobe.userData.wardrobeOpen) return false
    return player.distanceTo(wardrobe.position) < 2.35
  }

  pickup(wardrobe: THREE.Group) {
    if (this.hasWeapon || !this.worldProp) return false
    wardrobe.remove(this.worldProp)
    this.worldProp = null
    this.hasWeapon = true
    this.equipped = true
    audio.playClick()
    return true
  }

  ensureViewModel(camera: THREE.PerspectiveCamera) {
    if (!this.hasWeapon || this.viewModel) return
    const gun = createGlockModel()
    gun.scale.setScalar(1.05)
    gun.position.set(0.22, -0.18, -0.42)
    gun.rotation.set(0.05, Math.PI, 0.08)
    camera.add(gun)
    this.viewModel = gun

    const flash = new THREE.PointLight(0xffcc88, 0, 3.5, 2)
    flash.position.set(0.16, 0.04, 0)
    gun.add(flash)
    this.muzzleFlash = flash

    const fm = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0, depthWrite: false })
    )
    fm.position.copy(flash.position)
    gun.add(fm)
    this.flashMesh = fm
  }

  update(dt: number) {
    if (this.cooldown > 0) this.cooldown -= dt
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 10)
      if (this.viewModel) {
        this.viewModel.rotation.x = 0.05 - this.recoil * 0.22
        this.viewModel.position.z = -0.42 + this.recoil * 0.05
      }
    }
    if (this.muzzleFlash) this.muzzleFlash.intensity = Math.max(0, this.muzzleFlash.intensity - dt * 45)
    if (this.flashMesh) {
      const mat = this.flashMesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(0, mat.opacity - dt * 14)
    }
  }

  tryFire(
    camera: THREE.PerspectiveCamera,
    targets: THREE.Object3D[],
    blockers: THREE.Object3D[]
  ): { point: THREE.Vector3; object: THREE.Object3D | null; distance: number; kind: 'officer' | 'world' | 'miss' } | null {
    if (!this.equipped || this.cooldown > 0) return null
    this.cooldown = 0.32
    this.recoil = 1
    if (this.muzzleFlash) this.muzzleFlash.intensity = 10
    if (this.flashMesh) (this.flashMesh.material as THREE.MeshBasicMaterial).opacity = 1
    audio.playGunshot?.()
    audio.playPoliceWarn()

    this.raycaster.setFromCamera(this.ndc, camera)
    this.raycaster.far = 70
    const all = [...targets, ...blockers]
    const hits = this.raycaster.intersectObjects(all, true)
    if (!hits.length) {
      const origin = camera.getWorldPosition(new THREE.Vector3())
      const dir = new THREE.Vector3()
      camera.getWorldDirection(dir)
      return { point: origin.clone().add(dir.multiplyScalar(40)), object: null, distance: 40, kind: 'miss' }
    }
    const h = hits[0]
    let obj: THREE.Object3D = h.object
    let root: THREE.Object3D | null = obj
    while (root && !root.userData.isPoliceOfficer) root = root.parent
    if (root && root.userData.isPoliceOfficer && root.userData.alive) {
      return { point: h.point.clone(), object: root, distance: h.distance, kind: 'officer' }
    }
    return { point: h.point.clone(), object: h.object, distance: h.distance, kind: 'world' }
  }

  spawnImpact(scene: THREE.Scene, point: THREE.Vector3, normal?: THREE.Vector3) {
    const mark = new THREE.Mesh(
      new THREE.CircleGeometry(0.06, 10),
      new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    )
    mark.position.copy(point)
    if (normal) mark.lookAt(point.clone().add(normal))
    else mark.lookAt(point.clone().add(new THREE.Vector3(0, 0, 1)))
    mark.position.add((normal || new THREE.Vector3(0, 0, 0.02)).clone().multiplyScalar(0.02))
    scene.add(mark)
    const spark = new THREE.PointLight(0xffaa66, 2.5, 2.5, 2)
    spark.position.copy(point)
    scene.add(spark)
    const t0 = performance.now()
    const tick = () => {
      const u = (performance.now() - t0) / 400
      if (u >= 1) {
        scene.remove(spark)
        return
      }
      spark.intensity = 2.5 * (1 - u)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    setTimeout(() => scene.remove(mark), 8000)
  }

  spawnTracer(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3) {
    const dir = new THREE.Vector3().subVectors(to, from)
    const len = Math.max(0.01, dir.length())
    const mid = from.clone().add(to).multiplyScalar(0.5)
    const geo = new THREE.CylinderGeometry(0.006, 0.006, len, 4)
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe8a0, transparent: true, opacity: 0.7, depthWrite: false })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.copy(mid)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
    scene.add(mesh)
    const start = performance.now()
    const tick = () => {
      const t = (performance.now() - start) / 100
      if (t >= 1) {
        scene.remove(mesh)
        geo.dispose()
        mat.dispose()
        return
      }
      mat.opacity = 0.7 * (1 - t)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
}
