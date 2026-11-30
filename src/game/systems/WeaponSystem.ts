import * as THREE from 'three'
import { loadModel, MODELS, groundToFloor } from './AssetLoader'
import { audio } from '../core/AudioManager'

/**
 * First-person firearm: pickup from wardrobe, visible in hands, free fire.
 */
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

  get owned() {
    return this.hasWeapon
  }

  get isEquipped() {
    return this.equipped
  }

  /** Place high-quality view-ready prop inside open wardrobe local space */
  async placeInWardrobe(wardrobe: THREE.Group) {
    try {
      const prop = await loadModel(MODELS.weapon)
      const box = new THREE.Box3().setFromObject(prop)
      const size = new THREE.Vector3()
      box.getSize(size)
      const maxDim = Math.max(size.x, size.y, size.z, 0.01)
      prop.scale.setScalar(0.55 / maxDim)
      prop.position.set(0.05, 0.95, 0.12)
      prop.rotation.set(0.15, Math.PI / 2, 0.1)
      wardrobe.add(prop)
      this.worldProp = prop
      prop.userData.isWardrobeGun = true
    } catch (e) {
      console.warn('Weapon prop failed', e)
    }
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

  async ensureViewModel(camera: THREE.PerspectiveCamera) {
    if (!this.hasWeapon || this.viewModel) return
    try {
      const gun = await loadModel(MODELS.weapon)
      const box = new THREE.Box3().setFromObject(gun)
      const size = new THREE.Vector3()
      box.getSize(size)
      const maxDim = Math.max(size.x, size.y, size.z, 0.01)
      // FP scale – readable, not huge
      gun.scale.setScalar(0.38 / maxDim)
      gun.position.set(0.28, -0.22, -0.55)
      gun.rotation.set(0.08, Math.PI, 0.12)
      camera.add(gun)
      this.viewModel = gun

      const flash = new THREE.PointLight(0xffcc88, 0, 4, 2)
      flash.position.set(0.05, 0.05, -0.35)
      gun.add(flash)
      this.muzzleFlash = flash

      const flashGeo = new THREE.SphereGeometry(0.04, 8, 8)
      const flashMat = new THREE.MeshBasicMaterial({
        color: 0xffe0a0,
        transparent: true,
        opacity: 0,
        depthWrite: false
      })
      const fm = new THREE.Mesh(flashGeo, flashMat)
      fm.position.copy(flash.position)
      gun.add(fm)
      this.flashMesh = fm
    } catch (e) {
      console.warn('FP weapon view model failed', e)
    }
  }

  update(dt: number) {
    if (this.cooldown > 0) this.cooldown -= dt
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 8)
      if (this.viewModel) {
        this.viewModel.rotation.x = 0.08 - this.recoil * 0.15
        this.viewModel.position.z = -0.55 + this.recoil * 0.04
      }
    }
    if (this.muzzleFlash && this.muzzleFlash.intensity > 0) {
      this.muzzleFlash.intensity = Math.max(0, this.muzzleFlash.intensity - dt * 40)
    }
    if (this.flashMesh) {
      const mat = this.flashMesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(0, mat.opacity - dt * 12)
    }
  }

  /**
   * Fire from camera center. Returns hit world point and distance, or null.
   */
  tryFire(
    camera: THREE.PerspectiveCamera,
    scene: THREE.Scene,
    targets: THREE.Object3D[]
  ): { point: THREE.Vector3; object: THREE.Object3D; distance: number } | null {
    if (!this.equipped || this.cooldown > 0) return null
    this.cooldown = 0.28
    this.recoil = 1
    if (this.muzzleFlash) this.muzzleFlash.intensity = 8
    if (this.flashMesh) {
      ;(this.flashMesh.material as THREE.MeshBasicMaterial).opacity = 1
    }
    audio.playPoliceWarn() // sharp report; dedicated gun SFX not present

    this.raycaster.setFromCamera(this.ndc, camera)
    this.raycaster.far = 80
    const hits = this.raycaster.intersectObjects(targets, true)
    if (hits.length === 0) return null
    const h = hits[0]
    // Climb to officer root if tagged
    let obj: THREE.Object3D = h.object
    while (obj.parent && !obj.userData.isPoliceOfficer) obj = obj.parent
    return { point: h.point.clone(), object: obj, distance: h.distance }
  }

  /** Simple tracer for feedback */
  spawnTracer(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3) {
    const dir = new THREE.Vector3().subVectors(to, from)
    const len = dir.length()
    const mid = from.clone().add(to).multiplyScalar(0.5)
    const geo = new THREE.CylinderGeometry(0.008, 0.008, len, 4)
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe8a0,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.copy(mid)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
    scene.add(mesh)
    const start = performance.now()
    const tick = () => {
      const t = (performance.now() - start) / 120
      if (t >= 1) {
        scene.remove(mesh)
        geo.dispose()
        mat.dispose()
        return
      }
      mat.opacity = 0.85 * (1 - t)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
}
