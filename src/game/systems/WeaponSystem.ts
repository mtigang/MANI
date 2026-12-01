import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { audio } from '../core/AudioManager'

/** Muzzle position in the pistol's local space (barrel points toward -Z). */
const MUZZLE_LOCAL = new THREE.Vector3(0, 0.048, -0.194)
/** Lower-right first-person hold – sits in the grip hand, barrel toward screen center. */
const VIEW_POS = new THREE.Vector3(0.22, -0.26, -0.42)
const VIEW_YAW = 0.12
const VIEW_PITCH = 0.06
const VIEW_ROLL = -0.08
const VIEW_SCALE = 2.55
const SLIDE_TRAVEL = 0.022
const SLIDE_TIME = 0.11

function part(
  w: number, h: number, d: number, mat: THREE.Material,
  x: number, y: number, z: number, r = 0.003
): THREE.Mesh {
  const radius = Math.min(r, w / 2, h / 2, d / 2) * 0.95
  const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d)
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  return m
}

/** Detailed Glock-style pistol. Barrel points toward -Z. */
export function createGlockModel(): THREE.Group {
  const g = new THREE.Group()
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.72, roughness: 0.28 })
  const polymer = new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.18, roughness: 0.55 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.45, roughness: 0.42 })
  const dot = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0x333333, emissiveIntensity: 0.2 })

  // Slide (moves back on every shot)
  const slide = new THREE.Group()
  slide.add(part(0.030, 0.034, 0.188, steel, 0, 0.048, -0.094))
  slide.add(part(0.020, 0.004, 0.186, steel, 0, 0.0655, -0.094, 0.0015))
  for (let i = 0; i < 6; i++) {
    for (const s of [-1, 1]) {
      slide.add(part(0.0012, 0.026, 0.0022, dark, s * 0.0153, 0.048, -0.014 - i * 0.005, 0))
    }
  }
  for (let i = 0; i < 3; i++) {
    for (const s of [-1, 1]) {
      slide.add(part(0.0012, 0.026, 0.0022, dark, s * 0.0153, 0.048, -0.150 - i * 0.005, 0))
    }
  }
  slide.add(part(0.0012, 0.014, 0.042, dark, 0.0153, 0.052, -0.092, 0)) // ejection port
  // Sights
  slide.add(part(0.005, 0.006, 0.008, dark, -0.0045, 0.0705, -0.014, 0))
  slide.add(part(0.005, 0.006, 0.008, dark, 0.0045, 0.0705, -0.014, 0))
  slide.add(part(0.004, 0.007, 0.006, dark, 0, 0.0705, -0.178, 0))
  slide.add(part(0.0022, 0.0022, 0.0004, dot, 0, 0.0716, -0.1752, 0))
  // Muzzle
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0058, 0.006, 12), steel)
  tip.rotation.x = Math.PI / 2
  tip.position.set(0, 0.048, -0.190)
  slide.add(tip)
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.001, 10), dark)
  hole.rotation.x = Math.PI / 2
  hole.position.set(0, 0.048, -0.1935)
  slide.add(hole)
  g.add(slide)

  // Frame
  g.add(part(0.027, 0.022, 0.150, polymer, 0, 0.020, -0.100))
  g.add(part(0.028, 0.020, 0.030, polymer, 0, 0.022, -0.018))
  g.add(part(0.022, 0.004, 0.035, dark, 0, 0.007, -0.150, 0.001))
  for (const z of [-0.140, -0.158]) g.add(part(0.024, 0.002, 0.003, dark, 0, 0.0055, z, 0))
  // Trigger guard + trigger
  g.add(part(0.010, 0.020, 0.004, polymer, 0, -0.002, -0.088))
  g.add(part(0.010, 0.004, 0.040, polymer, 0, -0.012, -0.070))
  const trigger = part(0.005, 0.016, 0.004, dark, 0, 0.001, -0.058, 0.001)
  g.add(trigger)

  // Grip (raked backwards)
  const grip = new THREE.Group()
  grip.position.set(0, 0.011, -0.030)
  grip.rotation.x = -0.34
  grip.add(part(0.030, 0.090, 0.040, polymer, 0, -0.045, 0, 0.006))
  grip.add(part(0.033, 0.006, 0.045, dark, 0, -0.092, 0.002, 0.002))
  for (let i = 0; i < 5; i++) {
    for (const s of [-1, 1]) {
      grip.add(part(0.0012, 0.0016, 0.032, dark, s * 0.0152, -0.016 - i * 0.014, 0, 0))
    }
  }
  for (let i = 0; i < 3; i++) grip.add(part(0.026, 0.0035, 0.002, dark, 0, -0.028 - i * 0.018, -0.0205, 0))
  // Magazine base
  grip.add(part(0.026, 0.018, 0.034, dark, 0, -0.098, 0.002, 0.002))
  g.add(grip)

  // Rear sight rail detail
  g.add(part(0.018, 0.003, 0.012, dark, 0, 0.068, -0.020, 0.001))

  g.userData.slide = slide
  g.userData.trigger = trigger
  g.userData.triggerRest = trigger.position.z
  g.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) { m.castShadow = true; m.receiveShadow = true }
  })
  return g
}


/** Simple gripping right hand attached under the pistol grip for FPS view. */
function createGripHand(): THREE.Group {
  const hand = new THREE.Group()
  const skin = new THREE.MeshStandardMaterial({ color: 0xc4a07a, roughness: 0.62, metalness: 0.02 })
  const nail = new THREE.MeshStandardMaterial({ color: 0xb89078, roughness: 0.55 })
  // Palm wrapped around grip
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.09), skin)
  palm.position.set(0.02, -0.05, -0.02)
  palm.rotation.z = 0.35
  hand.add(palm)
  // Fingers around front of grip
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.034, 3, 6), skin)
    f.position.set(0.038, -0.02 - i * 0.016, -0.04)
    f.rotation.x = 0.9 + i * 0.05
    f.rotation.z = 0.15
    hand.add(f)
  }
  // Thumb along left of frame
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.028, 3, 6), skin)
  thumb.position.set(-0.018, 0.0, -0.01)
  thumb.rotation.z = -0.9
  thumb.rotation.x = 0.35
  hand.add(thumb)
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), nail)
  tip.position.set(-0.028, 0.012, 0.0)
  hand.add(tip)
  hand.position.set(0.01, -0.02, -0.02)
  return hand
}

function makeFlashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  if (ctx) {
    const grd = ctx.createRadialGradient(64, 64, 2, 64, 64, 60)
    grd.addColorStop(0, 'rgba(255,250,220,1)')
    grd.addColorStop(0.25, 'rgba(255,200,110,0.85)')
    grd.addColorStop(1, 'rgba(255,120,30,0)')
    ctx.fillStyle = grd
    ctx.fillRect(0, 0, 128, 128)
    ctx.translate(64, 64)
    ctx.fillStyle = 'rgba(255,225,160,0.9)'
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3)
      ctx.beginPath()
      ctx.moveTo(0, -5)
      ctx.lineTo(62, 0)
      ctx.lineTo(0, 5)
      ctx.closePath()
      ctx.fill()
    }
  }
  return new THREE.CanvasTexture(c)
}

export class WeaponSystem {
  private worldProp: THREE.Group | null = null
  private viewModel: THREE.Group | null = null
  private camera: THREE.PerspectiveCamera | null = null
  private muzzleFlash: THREE.PointLight | null = null
  private flashSprite: THREE.Sprite | null = null
  private hasWeapon = false
  private equipped = false
  private cooldown = 0
  private recoilPos = 0
  private recoilVel = 0
  private slideClock = SLIDE_TIME
  private fovKick = 0
  private baseFov = 0
  private lastNormal: THREE.Vector3 | null = null
  private readonly raycaster = new THREE.Raycaster()
  private readonly ndc = new THREE.Vector2(0, 0)

  get owned() { return this.hasWeapon }
  get isEquipped() { return this.equipped }

  async placeInWardrobe(wardrobe: THREE.Group) {
    const prop = createGlockModel()
    prop.scale.setScalar(1.3)
    prop.position.set(0.05, 0.91, 0.12)
    prop.rotation.set(0, Math.PI / 2, 0)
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

  /** 1 = draw if owned */
  equip(camera: THREE.PerspectiveCamera) {
    if (!this.hasWeapon) return false
    this.equipped = true
    this.ensureViewModel(camera)
    if (this.viewModel) this.viewModel.visible = true
    audio.playClick()
    return true
  }

  /** 2 = holster, empty hands */
  holster() {
    if (!this.hasWeapon) return false
    this.equipped = false
    if (this.viewModel) this.viewModel.visible = false
    audio.playClick()
    return true
  }

  ensureViewModel(camera: THREE.PerspectiveCamera) {
    this.camera = camera
    if (!this.hasWeapon || this.viewModel) return
    const gun = createGlockModel()
    gun.scale.setScalar(VIEW_SCALE)
    gun.position.copy(VIEW_POS)
    gun.rotation.set(VIEW_PITCH, VIEW_YAW, VIEW_ROLL)
    gun.frustumCulled = false
    gun.renderOrder = 20
    gun.add(createGripHand())
    gun.traverse((o) => {
      o.frustumCulled = false
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.renderOrder = 20
        m.castShadow = false
        m.receiveShadow = false
      }
    })
    camera.add(gun)
    this.viewModel = gun

    const flash = new THREE.PointLight(0xffcc88, 0, 3.5, 2)
    flash.position.copy(MUZZLE_LOCAL)
    gun.add(flash)
    this.muzzleFlash = flash

    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeFlashTexture(), blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, opacity: 0
    }))
    sprite.position.set(MUZZLE_LOCAL.x, MUZZLE_LOCAL.y, MUZZLE_LOCAL.z - 0.012)
    sprite.scale.set(0.16, 0.16, 1)
    gun.add(sprite)
    this.flashSprite = sprite
  }

  update(dt: number) {
    if (this.cooldown > 0) this.cooldown -= dt

    // Spring recoil (whole gun kicks back and the muzzle rises)
    if (this.recoilPos !== 0 || this.recoilVel !== 0) {
      this.recoilVel += (-190 * this.recoilPos - 19 * this.recoilVel) * dt
      this.recoilPos += this.recoilVel * dt
      if (Math.abs(this.recoilPos) < 0.0005 && Math.abs(this.recoilVel) < 0.01) {
        this.recoilPos = 0
        this.recoilVel = 0
      }
    }
    const gun = this.viewModel
    if (gun) {
      const rec = this.recoilPos
      gun.position.set(VIEW_POS.x, VIEW_POS.y + rec * 0.006, VIEW_POS.z + rec * 0.05)
      gun.rotation.set(VIEW_PITCH + rec * 0.22, VIEW_YAW, VIEW_ROLL)

      // Slide cycles back and forward; trigger is pulled briefly
      const slide = gun.userData.slide as THREE.Object3D | undefined
      const trigger = gun.userData.trigger as THREE.Object3D | undefined
      if (slide && this.slideClock < SLIDE_TIME) {
        this.slideClock += dt
        const u = Math.min(1, this.slideClock / SLIDE_TIME)
        const shape = u < 0.28
          ? 1 - Math.pow(1 - u / 0.28, 2)
          : 1 - (() => { const k = (u - 0.28) / 0.72; return k * k * (3 - 2 * k) })()
        slide.position.z = SLIDE_TRAVEL * shape
        if (trigger) {
          trigger.position.z = (gun.userData.triggerRest as number) + (this.slideClock < 0.09 ? 0.004 : 0)
        }
      } else if (slide && slide.position.z !== 0) {
        slide.position.z = 0
        if (trigger) trigger.position.z = gun.userData.triggerRest as number
      }
    }

    if (this.muzzleFlash) this.muzzleFlash.intensity = Math.max(0, this.muzzleFlash.intensity - dt * 60)
    if (this.flashSprite) {
      const mat = this.flashSprite.material as THREE.SpriteMaterial
      mat.opacity = Math.max(0, mat.opacity - dt * 22)
    }

    // Small FOV punch on each shot
    if (this.camera && this.fovKick > 0) {
      this.fovKick = Math.max(0, this.fovKick - dt * 9)
      this.camera.fov = this.fovKick > 0 ? this.baseFov - this.fovKick * 1.2 : this.baseFov
      this.camera.updateProjectionMatrix()
    }
  }

  tryFire(
    camera: THREE.PerspectiveCamera,
    targets: THREE.Object3D[],
    blockers: THREE.Object3D[]
  ): { point: THREE.Vector3; object: THREE.Object3D | null; distance: number; kind: 'officer' | 'world' | 'miss' } | null {
    if (!this.equipped || this.cooldown > 0) return null
    this.cooldown = 0.32

    // Animation + effects
    this.recoilVel += 21
    this.slideClock = 0
    if (this.muzzleFlash) this.muzzleFlash.intensity = 10
    if (this.flashSprite) {
      const mat = this.flashSprite.material as THREE.SpriteMaterial
      mat.opacity = 1
      mat.rotation = Math.random() * Math.PI * 2
      const s = 0.13 + Math.random() * 0.06
      this.flashSprite.scale.set(s, s, 1)
    }
    if (this.fovKick <= 0.001) this.baseFov = camera.fov
    this.fovKick = 1
    audio.playPistolShot()

    this.raycaster.setFromCamera(this.ndc, camera)
    this.raycaster.far = 70
    const all = [...targets, ...blockers]
    const hits = this.raycaster.intersectObjects(all, true)
    if (!hits.length) {
      this.lastNormal = null
      const origin = camera.getWorldPosition(new THREE.Vector3())
      const dir = new THREE.Vector3()
      camera.getWorldDirection(dir)
      return { point: origin.clone().add(dir.multiplyScalar(40)), object: null, distance: 40, kind: 'miss' }
    }
    const h = hits[0]
    if (h.face) {
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld)
      if (n.dot(this.raycaster.ray.direction) > 0) n.negate()
      this.lastNormal = n
    } else {
      this.lastNormal = null
    }
    const obj: THREE.Object3D = h.object
    let root: THREE.Object3D | null = obj
    while (root && !root.userData.isPoliceOfficer) root = root.parent
    if (root && root.userData.isPoliceOfficer && root.userData.alive) {
      return { point: h.point.clone(), object: root, distance: h.distance, kind: 'officer' }
    }
    return { point: h.point.clone(), object: h.object, distance: h.distance, kind: 'world' }
  }

  spawnImpact(
    scene: THREE.Scene,
    point: THREE.Vector3,
    normal?: THREE.Vector3,
    opts?: { kind?: 'flesh' | 'glass' | 'world'; attachTo?: THREE.Object3D | null }
  ) {
    const kind = opts?.kind ?? 'world'
    const n = (normal ?? this.lastNormal ?? new THREE.Vector3(0, 1, 0)).clone().normalize()
    const attach = opts?.attachTo ?? null

    if (kind === 'flesh') {
      this.spawnBlood(scene, point, n, attach)
      return
    }
    if (kind === 'glass') {
      this.spawnGlassShatter(scene, point, n, attach)
      return
    }

    const markGeo = new THREE.CircleGeometry(0.05 + Math.random() * 0.03, 12)
    const markMat = new THREE.MeshBasicMaterial({
      color: 0x121212, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false
    })
    const mark = new THREE.Mesh(markGeo, markMat)
    this.placeOnSurface(mark, point, n, attach)
    if (attach) attach.add(mark)
    else scene.add(mark)

    for (let i = 0; i < 7; i++) {
      const chip = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.01, 0.012),
        new THREE.MeshBasicMaterial({ color: 0xb8a888, transparent: true, opacity: 0.95 })
      )
      chip.position.copy(point).addScaledVector(n, 0.04)
      const vx = (Math.random() - 0.5) * 2 + n.x * 0.8
      const vy = 0.9 + Math.random() * 1.5
      const vz = (Math.random() - 0.5) * 2 + n.z * 0.8
      scene.add(chip)
      const t0 = performance.now()
      const tickChip = () => {
        const u = (performance.now() - t0) / 500
        if (u >= 1) {
          scene.remove(chip)
          ;(chip.geometry as THREE.BufferGeometry).dispose()
          ;(chip.material as THREE.Material).dispose()
          return
        }
        chip.position.x += vx * 0.016
        chip.position.y += (vy - u * 5) * 0.016
        chip.position.z += vz * 0.016
        ;(chip.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - u)
        requestAnimationFrame(tickChip)
      }
      requestAnimationFrame(tickChip)
    }

    const spark = new THREE.PointLight(0xffcc88, 3.2, 2.8, 2)
    spark.position.copy(point).addScaledVector(n, 0.06)
    scene.add(spark)
    const t0 = performance.now()
    const tick = () => {
      const u = (performance.now() - t0) / 280
      if (u >= 1) { scene.remove(spark); return }
      spark.intensity = 3.2 * (1 - u)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  private placeOnSurface(
    mark: THREE.Object3D,
    point: THREE.Vector3,
    n: THREE.Vector3,
    attach: THREE.Object3D | null
  ) {
    if (attach) {
      attach.updateWorldMatrix(true, false)
      const local = attach.worldToLocal(point.clone().addScaledVector(n, 0.02))
      mark.position.copy(local)
      const inv = new THREE.Matrix4().copy(attach.matrixWorld).invert()
      const localN = n.clone().transformDirection(inv)
      mark.lookAt(local.clone().add(localN))
    } else {
      mark.position.copy(point).addScaledVector(n, 0.016)
      mark.lookAt(point.clone().add(n))
    }
  }

  private spawnBlood(
    scene: THREE.Scene,
    point: THREE.Vector3,
    n: THREE.Vector3,
    attach: THREE.Object3D | null
  ) {
    const blot = new THREE.Mesh(
      new THREE.CircleGeometry(0.07 + Math.random() * 0.04, 10),
      new THREE.MeshBasicMaterial({
        color: 0x6b0f12, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
      })
    )
    this.placeOnSurface(blot, point, n, attach)
    if (attach) attach.add(blot)
    else scene.add(blot)

    for (let i = 0; i < 8; i++) {
      const drop = new THREE.Mesh(
        new THREE.SphereGeometry(0.012 + Math.random() * 0.01, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0x8b1518, transparent: true, opacity: 0.95 })
      )
      drop.position.copy(point).addScaledVector(n, 0.05)
      const vx = (Math.random() - 0.5) * 1.4 + n.x * 0.5
      const vy = 0.4 + Math.random() * 1.2
      const vz = (Math.random() - 0.5) * 1.4 + n.z * 0.5
      scene.add(drop)
      const t0 = performance.now()
      const tick = () => {
        const u = (performance.now() - t0) / 550
        if (u >= 1) {
          scene.remove(drop)
          drop.geometry.dispose()
          ;(drop.material as THREE.Material).dispose()
          return
        }
        drop.position.x += vx * 0.016
        drop.position.y += (vy - u * 6) * 0.016
        drop.position.z += vz * 0.016
        if (drop.position.y < 0.02) {
          const stain = new THREE.Mesh(
            new THREE.CircleGeometry(0.04, 8),
            new THREE.MeshBasicMaterial({
              color: 0x4a0a0c, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false
            })
          )
          stain.rotation.x = -Math.PI / 2
          stain.position.set(drop.position.x, 0.025, drop.position.z)
          scene.add(stain)
          scene.remove(drop)
          drop.geometry.dispose()
          ;(drop.material as THREE.Material).dispose()
          return
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }
  }

  private spawnGlassShatter(
    scene: THREE.Scene,
    point: THREE.Vector3,
    n: THREE.Vector3,
    attach: THREE.Object3D | null
  ) {
    if (attach) {
      const mesh = attach as THREE.Mesh
      if (mesh.isMesh) {
        mesh.visible = false
      }
      let p: THREE.Object3D | null = attach
      while (p) {
        if (p.userData.tvScreen) {
          const screen = p.userData.tvScreen as THREE.Mesh
          screen.visible = false
        }
        if (p.userData.isGlass) {
          const g = p as THREE.Mesh
          if (g.isMesh) g.visible = false
        }
        p = p.parent
      }
    }

    for (let i = 0; i < 12; i++) {
      const shard = new THREE.Mesh(
        new THREE.PlaneGeometry(0.04 + Math.random() * 0.06, 0.03 + Math.random() * 0.05),
        new THREE.MeshStandardMaterial({
          color: 0xcfe8ff, transparent: true, opacity: 0.75, metalness: 0.4, roughness: 0.15,
          side: THREE.DoubleSide, emissive: 0x88aacc, emissiveIntensity: 0.15
        })
      )
      shard.position.copy(point).addScaledVector(n, 0.05)
      shard.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3)
      const vx = (Math.random() - 0.5) * 2.5 + n.x * 1.2
      const vy = 0.6 + Math.random() * 2
      const vz = (Math.random() - 0.5) * 2.5 + n.z * 1.2
      scene.add(shard)
      const t0 = performance.now()
      const tick = () => {
        const u = (performance.now() - t0) / 700
        if (u >= 1) {
          scene.remove(shard)
          shard.geometry.dispose()
          ;(shard.material as THREE.Material).dispose()
          return
        }
        shard.position.x += vx * 0.016
        shard.position.y += (vy - u * 7) * 0.016
        shard.position.z += vz * 0.016
        shard.rotation.x += 0.2
        shard.rotation.z += 0.15
        ;(shard.material as THREE.MeshStandardMaterial).opacity = 0.75 * (1 - u)
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }

    const spark = new THREE.PointLight(0xd0e8ff, 4, 3, 2)
    spark.position.copy(point)
    scene.add(spark)
    setTimeout(() => scene.remove(spark), 120)
  }

  /** Brass casing settles on the floor and stays visible. */
  spawnCasing(scene: THREE.Scene) {
    if (!this.viewModel || !this.camera) return
    this.viewModel.updateWorldMatrix(true, false)
    const local = new THREE.Vector3(0.04, 0.055, -0.06)
    const origin = this.viewModel.localToWorld(local.clone())
    const casing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, 0.022, 10),
      new THREE.MeshStandardMaterial({
        color: 0xd4a84a, metalness: 0.9, roughness: 0.22, emissive: 0x3a2a10, emissiveIntensity: 0.15
      })
    )
    casing.position.copy(origin)
    casing.rotation.z = Math.PI / 2
    casing.castShadow = true
    scene.add(casing)

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion)
    const up = new THREE.Vector3(0, 1, 0)
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(this.camera.quaternion)
    const vel = right.multiplyScalar(1.8 + Math.random() * 0.7)
      .addScaledVector(up, 1.3 + Math.random() * 0.5)
      .addScaledVector(back, 0.2 + Math.random() * 0.25)
    let spin = 14 + Math.random() * 10
    const t0 = performance.now()
    const gravity = 11
    let settled = false
    const tick = () => {
      if (settled) return
      const elapsed = (performance.now() - t0) / 1000
      if (elapsed > 2.5) {
        casing.position.y = 0.012
        casing.rotation.x = Math.PI / 2
        casing.rotation.z = Math.random() * Math.PI
        settled = true
        return
      }
      const dt = 1 / 60
      vel.y -= gravity * dt
      casing.position.addScaledVector(vel, dt)
      casing.rotation.x += spin * dt
      casing.rotation.y += spin * 0.35 * dt
      if (casing.position.y <= 0.012) {
        casing.position.y = 0.012
        if (Math.abs(vel.y) < 1.2 && Math.hypot(vel.x, vel.z) < 0.8) {
          casing.rotation.x = Math.PI / 2
          casing.rotation.z = Math.random() * Math.PI
          settled = true
          return
        }
        vel.y *= -0.35
        vel.x *= 0.55
        vel.z *= 0.55
        spin *= 0.45
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  spawnTracer(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3) {
    let start = from
    if (this.viewModel) {
      this.viewModel.updateWorldMatrix(true, false)
      start = this.viewModel.localToWorld(MUZZLE_LOCAL.clone())
    }
    const dir = new THREE.Vector3().subVectors(to, start)
    const len = Math.max(0.01, dir.length())
    const mid = start.clone().add(to).multiplyScalar(0.5)
    const geo = new THREE.CylinderGeometry(0.006, 0.006, len, 4)
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe8a0, transparent: true, opacity: 0.7, depthWrite: false })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.copy(mid)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
    scene.add(mesh)
    const t0 = performance.now()
    const tick = () => {
      const u = (performance.now() - t0) / 100
      if (u >= 1) {
        scene.remove(mesh)
        geo.dispose()
        mat.dispose()
        return
      }
      mat.opacity = 0.7 * (1 - u)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

}
