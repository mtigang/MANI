import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { audio } from '../core/AudioManager'

/** Muzzle position in the pistol's local space (barrel points toward -Z). */
const MUZZLE_LOCAL = new THREE.Vector3(0, 0.048, -0.194)
const VIEW_POS = new THREE.Vector3(0.24, -0.2, -0.48)
const VIEW_YAW = 0.05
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
  const steel = new THREE.MeshStandardMaterial({ color: 0x3b3f44, metalness: 0.6, roughness: 0.38 })
  const polymer = new THREE.MeshStandardMaterial({ color: 0x17181a, metalness: 0.1, roughness: 0.72 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x08080a, metalness: 0.4, roughness: 0.5 })
  const dot = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 })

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
  g.add(grip)

  g.userData.slide = slide
  g.userData.trigger = trigger
  g.userData.triggerRest = trigger.position.z
  g.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) { m.castShadow = true; m.receiveShadow = true }
  })
  return g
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
  private audioCtx: AudioContext | null = null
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

  ensureViewModel(camera: THREE.PerspectiveCamera) {
    this.camera = camera
    if (!this.hasWeapon || this.viewModel) return
    const gun = createGlockModel()
    gun.scale.setScalar(2.35)
    gun.position.copy(VIEW_POS)
    gun.rotation.set(0.02, VIEW_YAW, 0)
    gun.frustumCulled = false
    gun.renderOrder = 20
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
      gun.rotation.set(rec * 0.22, VIEW_YAW, 0)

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

  private playShot() {
    try {
      if (!this.audioCtx) this.audioCtx = new AudioContext()
      const ctx = this.audioCtx
      if (ctx.state === 'suspended') void ctx.resume()
      const now = ctx.currentTime

      const makeNoise = (seconds: number, power: number) => {
        const len = Math.floor(ctx.sampleRate * seconds)
        const buf = ctx.createBuffer(1, len, ctx.sampleRate)
        const d = buf.getChannelData(0)
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, power)
        const src = ctx.createBufferSource()
        src.buffer = buf
        return src
      }

      // Sharp crack
      const crack = makeNoise(0.3, 3)
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 900 + Math.random() * 400
      const cg = ctx.createGain()
      cg.gain.setValueAtTime(0.7, now)
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
      crack.connect(hp).connect(cg).connect(ctx.destination)

      // Low thump
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(170 + Math.random() * 20, now)
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.18)
      const og = ctx.createGain()
      og.gain.setValueAtTime(0.8, now)
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
      osc.connect(og).connect(ctx.destination)

      // Room tail
      const tail = makeNoise(0.7, 2)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 700
      const tg = ctx.createGain()
      tg.gain.setValueAtTime(0.25, now)
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.65)
      tail.connect(lp).connect(tg).connect(ctx.destination)

      crack.start(now)
      tail.start(now)
      osc.start(now)
      osc.stop(now + 0.25)
    } catch {
      // audio unavailable – ignore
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
    this.playShot()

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

  spawnImpact(scene: THREE.Scene, point: THREE.Vector3, normal?: THREE.Vector3) {
    const n = normal ?? this.lastNormal ?? new THREE.Vector3(0, 0, 1)
    const markGeo = new THREE.CircleGeometry(0.06, 10)
    const markMat = new THREE.MeshBasicMaterial({
      color: 0x1a1a1a, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    })
    const mark = new THREE.Mesh(markGeo, markMat)
    mark.position.copy(point).addScaledVector(n, 0.012)
    mark.lookAt(point.clone().add(n))
    scene.add(mark)

    const spark = new THREE.PointLight(0xffaa66, 2.5, 2.5, 2)
    spark.position.copy(point).addScaledVector(n, 0.05)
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
    setTimeout(() => {
      scene.remove(mark)
      markGeo.dispose()
      markMat.dispose()
    }, 8000)
  }

  spawnTracer(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3) {
    // Start the tracer at the real muzzle instead of the camera centre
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
      const t = (performance.now() - t0) / 100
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
