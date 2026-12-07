import * as THREE from 'three'
import { InputManager } from './systems/InputManager'
import { PlayerController } from './systems/PlayerController'
import { resolveAABB, AABB } from './systems/Collision'
import { Door } from './systems/Door'
import { createRealisticTV, updateRealisticTV, createInteractiveWardrobe, toggleInteractiveWardrobe, updateInteractiveWardrobe } from './systems/Furniture'
import { buildKitchen } from './systems/KitchenLayout'
import { loadModel, MODELS, groundToFloor } from './systems/AssetLoader'
import { addDetailedBuilding } from './systems/Buildings'
import { PoliceLine } from './systems/PoliceLine'
import { WorldStreamer } from './systems/WorldStreamer'
import { placeCrowdClustered, updateAllCrowd, appendActiveCrowdColliders, notifyCrowdShot, recommendedCrowdCount } from './systems/CrowdHumanoid'
import { SamanNPC, mulberry32 } from './systems/SamanNPC'
import { VehicleManager } from './systems/VehicleManager'
import { SAMAN_ENDING_LINES } from './core/StoryText'
import { FirstPersonBody } from './systems/FirstPersonBody'
import { WeaponSystem } from './systems/WeaponSystem'
import { MolotovSystem } from './systems/MolotovSystem'
import { PostFX, makeAsphaltTexture, makeSidewalkTexture, createNightSky } from './systems/PostFX'
import { settings } from './core/Settings'
import { detectDevice } from './core/Device'
import { audio, FootSurface } from './core/AudioManager'
import { saveSystem } from './core/SaveSystem'
import { story } from './core/StoryManager'
import { IntroScreen } from './ui/IntroScreen'
import { MainMenu } from './ui/MainMenu'
import { SettingsPanel } from './ui/SettingsPanel'
import { InGameHUD } from './ui/InGameHUD'
import { OrientationGate } from './ui/OrientationGate'
import { IntroVideo } from './ui/IntroVideo'
import { StoryUI } from './ui/StoryUI'
import './ui/ui.css'

type GameState = 'intro' | 'menu' | 'settings' | 'playing' | 'paused'

export class Game {
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private clock = new THREE.Clock()
  private running = false
  private state: GameState = 'intro'
  private input: InputManager
  private player: PlayerController

  private intro!: IntroScreen
  private menu!: MainMenu
  private settingsPanel!: SettingsPanel
  private hud!: InGameHUD
  private orientation!: OrientationGate
  private introVideo!: IntroVideo
  private uiRoot: HTMLElement
  private pauseOverlay: HTMLDivElement | null = null
  private interactHint: HTMLDivElement | null = null
  private standHint: HTMLDivElement | null = null

  private colliders: AABB[] = []
  private door!: Door
  private playerRadius = 0.38
  private device = detectDevice()

  private sirenLights: THREE.PointLight[] = []
  private sirenMeshes: THREE.Mesh[] = []
  private policeLine: PoliceLine | null = null
  private streamer: WorldStreamer | null = null
  private policeHint: HTMLDivElement | null = null
  private renderingPaused = false
  private leftHouseSaved = false
  private streetSaved = false
  private storyUI!: StoryUI
  private fpBody: FirstPersonBody | null = null
  private phonePos = new THREE.Vector3(-4.2, 0.72, -3.2)
  private chapterLocked = false
  private vehicles: { mesh: THREE.Group; speed: number; z: number }[] = []
  private samanPos = new THREE.Vector3(50, 0, 14)
  private crowdPlaza = { cx: 48, cz: 14 }
  private crowdColliderScratch: AABB[] = []
  private endingPlayed = false
  private camShake = 0
  private failCinematic: {
    t: number
    phase: number
    officer: THREE.Group | null
    startCamPos: THREE.Vector3
    startYaw: number
    startPitch: number
  } | null = null
  private saman: SamanNPC | null = null
  private samanSmsShown = false
  private proximityHintAt = 0
  private lastProximityKey = ''
  private ending: { t: number; phase: number } | null = null
  private endingFadeEl: HTMLDivElement | null = null
  private inventoryOpen = false
  private inventoryEl: HTMLDivElement | null = null
  private tvGroup: THREE.Group | null = null
  private tvVideo: HTMLVideoElement | null = null
  private tvWatched = false
  private tvCinematic: {
    elapsed: number
    startFov: number
    yaw: number
    pitch: number
    startCam: THREE.Vector3
    idealCam: THREE.Vector3
    startFeet: THREE.Vector3
    idealFeet: THREE.Vector3
  } | null = null
  private tvHintEl: HTMLDivElement | null = null
  private wardrobeGroup: THREE.Group | null = null
  private weaponSys = new WeaponSystem()
  private molotovSys = new MolotovSystem()
  private postFX: PostFX | null = null
  private winLight: THREE.PointLight | null = null
  private tvScreenLight: THREE.PointLight | null = null
  private lampLights: THREE.PointLight[] = []
  private lampPositions: THREE.Vector3[] = []
  private shownPoliceStage1 = false
  private shownPoliceStage2 = false
  private chapter2Active = false
  private stationBounds: THREE.Box3 | null = null
  private vehicleManager = new VehicleManager()
  private playerShadow: THREE.Mesh | null = null
  private raycastMeshes: THREE.Object3D[] = []
  private raycastMeshesDirty = true
  private fpsAccum = 0
  private fpsFrames = 0
  private bootProgress: ((pct: number, label?: string) => void) | null = null
  private tvUpdateAccum = 0
  private streamerAccum = 0
  private staticSceneFrozen = false

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      // MSAA off — FXAA via PostFX is cheaper especially on high-DPI / mobile
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
      alpha: false,
      logarithmicDepthBuffer: false
    })
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.15
    this.renderer.sortObjects = true
    this.renderer.info.autoReset = true

    this.scene = new THREE.Scene()
    // Linear fog starts past the house so the room stays clean (no indoor haze)
    this.scene.background = new THREE.Color(0x0c0c18)
    this.scene.fog = new THREE.Fog(0x1a1520, 16, 52)

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 70)
    // Viewmodels (arms, pistol) are children of the camera and only render if the camera is in the scene.
    this.scene.add(this.camera)

    this.input = new InputManager(canvas)
    this.player = new PlayerController(this.input)

    settings.applyToRenderer(this.renderer)
    settings.onChange(s => {
      settings.applyToRenderer(this.renderer)
      this.player.setSensitivity(s.mouseSensitivity)
      this.renderer.toneMappingExposure = s.graphicsQuality === 'low' ? 1.05 : 1.18
      this.postFX?.rebuild(s.graphicsQuality)
      this.postFX?.resize()
    })
    this.player.setSensitivity(settings.get().mouseSensitivity)

    this.uiRoot = document.getElementById('ui-overlay')!
    this.buildUI()
    window.addEventListener('resize', this.onResize)
  }

  private buildUI() {
    this.intro = new IntroScreen(this.uiRoot, () => this.goToMenu())
    this.menu = new MainMenu(this.uiRoot, {
      onContinue: () => this.continueGame(),
      onStart: () => this.startGame(),
      onSettings: () => this.goToSettings(),
      onExit: () => this.handleExit()
    })
    this.settingsPanel = new SettingsPanel(this.uiRoot, () => this.goToMenu())
    this.hud = new InGameHUD(this.uiRoot, () => this.togglePause())
    this.orientation = new OrientationGate(this.uiRoot)
    this.introVideo = new IntroVideo(this.uiRoot, () => this.afterIntroVideo(), () => { this.renderingPaused = true })
    this.storyUI = new StoryUI(this.uiRoot, () => this.onPhoneClosed(), () => this.goToMenu())
  }

  private goToMenu() {
    this.state = 'menu'
    audio.playMenuMusic()
    this.intro.hide()
    this.settingsPanel.hide()
    this.hud.hide()
    this.hidePauseOverlay()
    this.hideInteractHint()
    this.hideStandHint()
    this.menu.show()
    this.input.setEnabled(false)
  }

  private setLoadingText(text: string, pct?: number) {
    if (this.bootProgress) {
      if (pct !== undefined && pct >= 0) this.bootProgress(pct, text)
      else this.bootProgress(-1, text)
    }
    const el = document.getElementById('load-status')
    if (el) el.textContent = text
  }


  /** Heavy outdoor content. Does not block the loading screen. */
  private async loadOutdoor(): Promise<void> {
    try {
      this.setLoadingText('آسفالت و پیاده‌رو…', 68)
      await this.createStreet()
      this.setLoadingText('ایست بازرسی پلیس…', 74)
      await this.createPoliceBlockade()
      this.setLoadingText('شخصیت سامان…', 80)
      this.saman = new SamanNPC(this.samanPos.x, this.samanPos.z, Math.PI)
      await this.saman.loadGlb(this.scene)
      this.colliders.push({
        minX: this.samanPos.x - 0.4, maxX: this.samanPos.x + 0.4,
        minZ: this.samanPos.z - 0.4, maxZ: this.samanPos.z + 0.4
      })
      this.setLoadingText('پیش‌گرم کردن جهان…', 86)
      void this.streamer?.warm(this.player.position)
    } catch (e) {
      console.warn('Outdoor load failed', e)
    }
  }

  private goToSettings() {
    this.state = 'settings'
    this.menu.hide()
    this.settingsPanel.show()
  }

  private startGame() {
    audio.stopMenuMusic()
    if (this.orientation.isBlocking()) return
    this.tvWatched = false
    this.tvCinematic = null
    this.endingPlayed = false
    this.ending = null
    this.chapterLocked = false
    this.samanSmsShown = false
    this.chapter2Active = false
    this.failCinematic = null
    this.shownPoliceStage1 = false
    this.shownPoliceStage2 = false
    this.policeLine?.resetLine()
    this.menu.hide()
    this.settingsPanel.hide()
    this.intro.hide()
    this.hidePauseOverlay()
    this.input.setEnabled(false)
    // Play intro video then enter game
    this.introVideo.play()
  }

  private afterIntroVideo() {
    this.renderingPaused = false
    audio.stopAmbient()
    this.state = 'playing'
    this.hud.show()
    this.input.setEnabled(true)
    this.endingPlayed = false
    this.ending = null
    this.samanSmsShown = false
    this.chapter2Active = false
    this.failCinematic = null
    this.shownPoliceStage1 = false
    this.shownPoliceStage2 = false
    this.policeLine?.resetLine()
    this.player.sitAt(-4.15, -4.0, 0.35)
    this.player.setGroundY(0)
    this.showStandHint()
    this.showTVHint()
    story.startChapter()
    // Phone on nightstand – open after short delay once standing, or allow E near phone
    saveSystem.save({
      checkpoint: 'start',
      stage: story.stage,
      objective: story.objective,
      flags: { ...story.flags },
      position: { x: -3.8, y: 1.05, z: -3.7 },
      yaw: Math.PI * 0.15,
      completed: { introSeen: true, leftHouse: false, reachedStreet: false }
    })
  }

  private onPhoneClosed() {
    this.input.setUiMode(false)
    story.onPhoneOpened()
    // Weight of the message — short breath before the world continues
    this.camShake = Math.max(this.camShake, 1.4)
    audio.playHeartbeat()
    this.storyUI.showSubtitle('…باید برم.', 2200)
    setTimeout(() => {
      if (!story.flags.innerVoicePlayed) {
        story.onInnerVoice()
        this.storyUI.showSubtitle('کلیک راست: نگاه · ESC: ماوس', 2800)
      }
    }, 1800)
  }

  private continueGame() {
    if (this.orientation.isBlocking()) return
    audio.stopAmbient()
    const s = saveSystem.load()
    if (!s) {
      this.startGame()
      return
    }
    this.menu.hide()
    this.settingsPanel.hide()
    this.intro.hide()
    this.hidePauseOverlay()
    story.restore(s.stage, s.objective, s.flags)
    if (s.checkpoint === 'chapter1_end') {
      this.state = 'playing'
      this.chapterLocked = true
      this.endingPlayed = true
      this.input.setEnabled(false)
      this.storyUI.showChapterEnd()
      return
    }
    this.renderingPaused = false
    this.state = 'playing'
    this.hud.show()
    this.input.setEnabled(true)
    // Allow meeting Saman again unless chapter already finished
    this.endingPlayed = false
    this.ending = null
    this.samanSmsShown = false // re-show path SMS once per session if needed
    this.failCinematic = null
    this.shownPoliceStage1 = false
    this.shownPoliceStage2 = false
    this.policeLine?.resetLine()
    this.player.sitting = false
    this.player.position.set(s.position.x, s.position.y, s.position.z)
    this.player.yaw = s.yaw
    this.player.pitch = 0
    this.player.setGroundY(0)
    this.hideStandHint()
    this.leftHouseSaved = s.completed.leftHouse
    this.streetSaved = s.completed.reachedStreet
    if (s.completed.leftHouse) {
      if (!this.door.isOpened) this.door.toggle()
    }
  }

  private handleExit() {
    this.state = 'intro'
    this.menu.hide()
    this.settingsPanel.hide()
    this.hud.hide()
    this.hidePauseOverlay()
    this.hideInteractHint()
    this.hideStandHint()
    this.intro.show()
    this.input.setEnabled(false)
  }

  private togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused'
      this.input.setEnabled(false)
      this.hideInteractHint()
      this.showPauseOverlay()
    } else if (this.state === 'paused') {
      this.state = 'playing'
      this.input.setEnabled(true)
      this.hidePauseOverlay()
    }
  }

  private showPauseOverlay() {
    if (this.pauseOverlay) return
    this.pauseOverlay = document.createElement('div')
    this.pauseOverlay.className = 'mani-ui'
    this.pauseOverlay.style.background = 'rgba(5,5,10,0.72)'
    this.pauseOverlay.innerHTML = `
      <div style="text-align:center;display:flex;flex-direction:column;gap:1rem;align-items:center">
        <h2 style="letter-spacing:0.25em;font-size:1.6rem;margin-bottom:0.5rem">PAUSED</h2>
        <button class="mani-btn primary" id="resume-btn" type="button">ادامه بازی</button>
        <button class="mani-btn" id="to-menu-btn" type="button">منوی اصلی</button>
      </div>
    `
    this.uiRoot.appendChild(this.pauseOverlay)
    this.pauseOverlay.querySelector('#resume-btn')!.addEventListener('click', () => this.togglePause())
    this.pauseOverlay.querySelector('#to-menu-btn')!.addEventListener('click', () => {
      this.hidePauseOverlay()
      this.goToMenu()
    })
  }

  private hidePauseOverlay() {
    if (this.pauseOverlay) {
      this.pauseOverlay.remove()
      this.pauseOverlay = null
    }
  }

  private showInteractHint(text: string) {
    if (!this.interactHint) {
      this.interactHint = document.createElement('div')
      this.interactHint.className = 'interact-hint-soft'
      this.uiRoot.appendChild(this.interactHint)
    }
    this.interactHint.textContent = text
    this.interactHint.style.display = 'block'
  }

  private hideInteractHint() {
    if (this.interactHint) this.interactHint.style.display = 'none'
  }

  private showStandHint() {
    if (!this.standHint) {
      this.standHint = document.createElement('div')
      this.standHint.style.cssText = `
        position:absolute;bottom:18%;left:50%;transform:translateX(-50%);
        background:rgba(10,10,18,0.8);backdrop-filter:blur(12px);
        border:1px solid rgba(230,57,70,0.5);border-radius:12px;
        padding:14px 28px;color:#f0f0f5;font-size:1.05rem;
        letter-spacing:0.04em;pointer-events:none;z-index:165;
        text-align:center;
      `
      this.uiRoot.appendChild(this.standHint)
    }
    this.standHint.textContent = 'با Space بلند شوید'
    this.standHint.style.display = 'block'
  }

  private hideStandHint() {
    if (this.standHint) this.standHint.style.display = 'none'
  }

  private showTVHint() {
    if (!this.tvHintEl) {
      const style = document.createElement('style')
      style.textContent = '@keyframes mani-tv-pulse { 0%,100% { opacity:1; transform:translateY(-50%) scale(1) } 50% { opacity:.28; transform:translateY(-50%) scale(.985) } }'
      document.head.appendChild(style)
      this.tvHintEl = document.createElement('div')
      this.tvHintEl.textContent = 'تلویزیون را روشن کنید'
      this.tvHintEl.style.cssText = 'position:absolute;left:3.5%;top:48%;transform:translateY(-50%);padding:12px 18px;border-radius:10px;background:rgba(8,12,18,.78);border:1px solid rgba(220,225,235,.35);color:#fff;font:600 20px Tahoma,Arial,sans-serif;letter-spacing:0.02em;text-shadow:0 2px 12px rgba(0,0,0,.55);pointer-events:none;z-index:175;animation:mani-tv-pulse 1.15s ease-in-out infinite;'
      this.uiRoot.appendChild(this.tvHintEl)
    }
    this.tvHintEl.style.display = this.tvWatched ? 'none' : 'block'
  }

  private beginTVCinematic() {
    if (this.tvWatched || this.tvCinematic || !this.tvGroup) return
    this.input.setEnabled(false)
    this.player.velocity.set(0, 0, 0)
    this.hud.hide()
    this.hideInteractHint()

    // Screen center in world space
    const screen = this.tvGroup.userData.tvScreen as THREE.Object3D | undefined
    const target = new THREE.Vector3()
    if (screen) screen.getWorldPosition(target)
    else target.copy(this.tvGroup.position).add(new THREE.Vector3(0, 1.35, 0))

    // Ideal viewing distance: ~1.75m in front of the screen (into the room).
    // TV at wall faces roughly -X; use screen world normal if available.
    const idealDist = 1.75
    let viewDir = new THREE.Vector3(-1, 0, 0)
    if (screen) {
      // PlaneGeometry faces +Z in local space; transform that to world
      viewDir.set(0, 0, 1).transformDirection(screen.matrixWorld).normalize()
      // We want to stand on the side the screen faces (toward the room)
    }
    // Camera eye position locked at comfortable distance
    const idealCam = target.clone().addScaledVector(viewDir, idealDist)
    idealCam.y = Math.max(this.player.height * 0.92, target.y - 0.05)
    // Keep feet on floor under that camera
    const idealFeet = idealCam.clone()
    idealFeet.y = this.player.position.y // preserve standing height base

    // If player is already farther than ideal, still pull to ideal so framing is consistent
    const startCam = this.camera.position.clone()
    const startFeet = this.player.position.clone()

    this.tvCinematic = {
      elapsed: 0,
      startFov: this.camera.fov,
      yaw: this.player.yaw,
      pitch: this.player.pitch,
      startCam,
      idealCam,
      startFeet,
      idealFeet
    }
  }

  private updateTVCinematic(dt: number) {
    const scene = this.tvCinematic
    if (!scene || !this.tvGroup) return
    scene.elapsed += dt

    const screen = this.tvGroup.userData.tvScreen as THREE.Object3D | undefined
    const target = new THREE.Vector3()
    if (screen) screen.getWorldPosition(target)
    else target.copy(this.tvGroup.position).add(new THREE.Vector3(0, 1.35, 0))

    // First ~1.1s: ease camera from current (possibly too-close) to locked ideal distance
    const pull = THREE.MathUtils.smoothstep(scene.elapsed, 0, 1.1)
    this.camera.position.lerpVectors(scene.startCam, scene.idealCam, pull)
    this.player.position.lerpVectors(scene.startFeet, scene.idealFeet, pull)
    this.player.position.y = scene.idealFeet.y

    // Mild FOV tighten for a focused watch feel — not extreme
    const zoom = THREE.MathUtils.smoothstep(scene.elapsed, 0, 1.1)
    this.camera.fov = THREE.MathUtils.lerp(scene.startFov, 48, zoom)
    this.camera.updateProjectionMatrix()
    this.camera.lookAt(target)

    if (scene.elapsed >= 8) {
      this.tvWatched = true
      this.tvCinematic = null
      this.camera.fov = scene.startFov
      this.camera.updateProjectionMatrix()
      // Leave player at the locked viewing spot, facing the TV
      this.player.position.copy(scene.idealFeet)
      const dx = target.x - this.player.position.x
      const dz = target.z - this.player.position.z
      this.player.yaw = Math.atan2(-dx, -dz)
      this.player.pitch = 0.02
      this.player.applyToCamera(this.camera)
      this.input.setEnabled(true)
      this.hud.show()
      if (this.tvHintEl) this.tvHintEl.style.display = 'none'
      this.storyUI.showSubtitle('اسلحه را از کمد بردار', 3200)
      this.showInteractHint('E  ·  برو سراغ کمد و اسلحه را بردار')
    }
  }

  async init(onProgress?: (pct: number, label?: string) => void) {
    this.bootProgress = onProgress ?? null
    this.setLoadingText('نورپردازی صحنه…', 12)
    // Indoor-friendly base lighting (was too dark → black rooms)
    const ambient = new THREE.AmbientLight(0xb8c0d4, 1.15)
    this.scene.add(ambient)

    const dir = new THREE.DirectionalLight(0xe8eef8, 1.25)
    dir.position.set(10, 22, 8)
    const shadowOn = this.renderer.shadowMap.enabled
    dir.castShadow = shadowOn
    if (shadowOn) {
      const sm = settings.shadowMapSize()
      dir.shadow.mapSize.set(sm, sm)
      dir.shadow.camera.near = 1
      dir.shadow.camera.far = 45
      dir.shadow.camera.left = -18
      dir.shadow.camera.right = 18
      dir.shadow.camera.top = 18
      dir.shadow.camera.bottom = -18
      dir.shadow.bias = -0.00035
      dir.shadow.radius = 3
      // blurSamples only used with PCFSoftShadowMap
      ;(dir.shadow as THREE.LightShadow & { blurSamples?: number }).blurSamples = 8
    }
    this.scene.add(dir)

    const hemi = new THREE.HemisphereLight(0xc8d4e8, 0x6a5a48, 1.05)
    this.scene.add(hemi)

    // Soft fill so furniture/walls never read pure black
    const fill = new THREE.PointLight(0xfff0dd, 1.4, 22, 1.1)
    fill.position.set(0, 2.8, 0)
    this.scene.add(fill)

    this.renderer.toneMappingExposure = 1.35

    this.setLoadingText('ساخت دیوار و کف…', 22)
    await this.createRoom()
    this.setLoadingText('آسمان و مرز دنیا…', 48)
    this.scene.add(createNightSky())
    this.createStars()
    this.createWorldBounds()
    this.setupWorldStreaming()
    this.player.position.set(0, 1.6, 1.2)
    this.setLoadingText('پیش‌بارگذاری اسلحه…', 56)
    this.weaponSys.warmup(this.camera)
    this.weaponSys.onKick = (amt) => this.hud.kick(amt)
    this.setLoadingText('بارگذاری خیابان و کلانتری…', 62)
    // Await outdoor so timeline is real (not 29 → 100 jump)
    await this.loadOutdoor()
    this.raycastMeshesDirty = true
    this.rebuildRaycastMeshes()
    this.freezeStaticScene()
    // Post stack after world is ready (bloom + FXAA)
    this.postFX = new PostFX(this.renderer, this.scene, this.camera)
    this.postFX.rebuild(settings.get().graphicsQuality)
    this.setLoadingText('محیط بیرونی آماده', 90)
    // Preload fire truck so spawn is instant when player hits the street
    void this.vehicleManager.preload()
    this.setLoadingText('ورود به منو…', 96)
    if (import.meta.env.DEV) {
      ;(window as unknown as { __reach?: () => unknown }).__reach = () => this.devReachability()
    }
    this.input.setEnabled(false)
  }



  private async createRoom() {
    const roomSize = 12
    const half = roomSize / 2
    const texLoader = new THREE.TextureLoader()
    const base = import.meta.env.BASE_URL || '/'

    const loadTex = (name: string, repeat: number) => {
      const t = texLoader.load(`${base}assets/textures/${name}`)
      t.colorSpace = THREE.SRGBColorSpace
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(repeat, repeat)
      t.anisotropy = 4
      return t
    }

    const floorMap = loadTex('wood_floor.jpg', 4)
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorMap, color: 0xffffff, roughness: 0.55, metalness: 0.02
    })
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomSize, roomSize), floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0.01, 0)
    floor.receiveShadow = true
    this.scene.add(floor)

    // Soft area rug under living sofas — canvas pattern
    const rugCanvas = document.createElement('canvas')
    rugCanvas.width = rugCanvas.height = 256
    const rCtx = rugCanvas.getContext('2d')!
    rCtx.fillStyle = '#6b3a3a'; rCtx.fillRect(0, 0, 256, 256)
    rCtx.strokeStyle = 'rgba(200,160,100,0.35)'; rCtx.lineWidth = 6
    for (let i = 32; i < 256; i += 32) {
      rCtx.beginPath(); rCtx.moveTo(i, 0); rCtx.lineTo(i, 256); rCtx.stroke()
      rCtx.beginPath(); rCtx.moveTo(0, i); rCtx.lineTo(256, i); rCtx.stroke()
    }
    const rugTex = new THREE.CanvasTexture(rugCanvas)
    rugTex.wrapS = rugTex.wrapT = THREE.RepeatWrapping
    rugTex.repeat.set(3, 2.4)
    const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 })
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.2), rugMat)
    rug.rotation.x = -Math.PI / 2
    rug.position.set(0, 0.03, 0.2)
    rug.receiveShadow = true
    this.scene.add(rug)

    const ceilMap = loadTex('ceiling.jpg', 2)
    const ceilMat = new THREE.MeshStandardMaterial({ map: ceilMap, color: 0xf8f4ee, roughness: 0.92 })
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomSize + 0.2, roomSize + 0.2), ceilMat)
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.y = 4.2
    this.scene.add(ceiling)

    const wallMap = loadTex('wall_plaster.jpg', 2)
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallMap, color: 0xd8cfc4, roughness: 0.88, metalness: 0.0
    })
    const wallH = 4.2
    const wallT = 0.22

    this.addWall(0, wallH / 2, -half, roomSize + 0.3, wallH, wallT, wallMat)
    this.addWall(-half, wallH / 2, 0, wallT, wallH, roomSize + 0.3, wallMat)
    this.addWall(half, wallH / 2, 0, wallT, wallH, roomSize + 0.3, wallMat)
    this.addBox(-3.5, wallH / 2, half, 5.0, wallH, wallT, wallMat)
    this.addCollider(-3.5, half, 2.4, 0.14)
    this.addBox(3.5, wallH / 2, half, 5.0, wallH, wallT, wallMat)
    this.addCollider(3.5, half, 2.4, 0.14)

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x4a3224, roughness: 0.55 })
    this.addBox(-0.75, 1.25, half - 0.05, 0.18, 2.5, 0.22, frameMat)
    this.addBox(0.75, 1.25, half - 0.05, 0.18, 2.5, 0.22, frameMat)
    this.addBox(0, 2.55, half - 0.05, 1.7, 0.18, 0.22, frameMat)

    // Warm ambient fill so walls are not flat gray
    const ambient = new THREE.AmbientLight(0xfff0e0, 0.35)
    this.scene.add(ambient)
    const fill1 = new THREE.PointLight(0xffe8c8, this.device === 'mobile' ? 0.9 : 1.2, 12, 1.6)
    fill1.position.set(-3, 2.4, -2)
    this.scene.add(fill1)
    const fill2 = new THREE.PointLight(0xe8f0ff, this.device === 'mobile' ? 0.45 : 0.7, 10, 1.7)
    fill2.position.set(3.5, 2.2, 2)
    this.scene.add(fill2)

    await this.placeFurniture()

    // Nightstand near bed for phone
    const ns = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.5 })
    this.addBox(-4.9, 0.28, -2.6, 0.5, 0.55, 0.4, ns)
    this.addCollider(-4.9, -2.6, 0.3, 0.25)
    const phone = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.02, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x111114, emissive: 0x2244aa, emissiveIntensity: 0.55 })
    )
    phone.position.set(-4.9, 0.58, -2.6)
    this.scene.add(phone)
    this.phonePos.set(-4.9, 0.58, -2.6)

    this.tvVideo = document.createElement('video')
    const tvPre = (window as unknown as { __maniTvPreload?: HTMLVideoElement }).__maniTvPreload
    this.tvVideo.src = tvPre?.src || `${base}assets/tv/television-footage.mp4`
    this.tvVideo.crossOrigin = 'anonymous'
    this.tvVideo.preload = 'auto'
    this.tvVideo.loop = true
    this.tvVideo.playsInline = true
    this.tvVideo.muted = false
    this.tvVideo.volume = 0.9
    this.tvVideo.load()
    this.tvVideo.addEventListener('error', () => console.warn('TV footage failed to load'))
    this.tvGroup = createRealisticTV(this.scene, 5.7, -2.5, -Math.PI / 2)
    this.addCollider(5.7, -2.5, 0.35, 1.0)

    // Window with evening light
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x88aacc, roughness: 0.2, emissive: 0x334466, emissiveIntensity: 0.35,
      transparent: true, opacity: 0.55, metalness: 0.1
    })
    glassMat.userData.isGlass = true
    this.addBox(5.85, 2.2, 0, 0.08, 1.8, 2.4, glassMat)
    this.winLight = new THREE.PointLight(0x7a9bb8, 0.4, 10, 1.6)
    this.winLight.position.set(4.5, 2.2, 0)
    this.scene.add(this.winLight)

    this.createFlag()
    this.createDoor()
    await this.createCorridorAndStairs()

    // Ceiling fixture
    const fixture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.4, 0.12, 16),
      new THREE.MeshStandardMaterial({ color: 0xf5f0e6, emissive: 0xfff5e0, emissiveIntensity: 0.5, roughness: 0.4 })
    )
    fixture.position.set(0, 4.05, 0)
    this.scene.add(fixture)
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff8e8, emissive: 0xffe8b0, emissiveIntensity: 1.2 })
    )
    bulb.position.set(0, 3.85, 0)
    this.scene.add(bulb)
    const mainLight = new THREE.PointLight(0xfff4e4, 3.5, 22, 1.0)
    mainLight.position.set(0, 3.5, 0)
    // Never cast shadows from omni PointLights — shadow map fill freezes the main thread for seconds
    mainLight.castShadow = false
    this.scene.add(mainLight)
    // One secondary fill instead of three corner PointLights (each PointLight is a full extra pass)
    const corner = new THREE.PointLight(0xffe8c8, 1.1, 12, 1.2)
    corner.position.set(-2.8, 2.6, -2.4)
    this.scene.add(corner)
  }

  private async placeFurniture() {
    const load = async (
      key: keyof typeof MODELS,
      x: number,
      z: number,
      rotY = 0,
      targetH?: number
    ) => {
      try {
        const m = await loadModel(MODELS[key])
        m.rotation.y = rotY
        m.position.set(x, 0, z)
        groundToFloor(m, targetH)
        this.scene.add(m)
        return m
      } catch (e) {
        console.warn('Failed to load', key, e)
        return null
      }
    }
    this.setLoadingText('چیدمان مبلمان…', 30)
    this.wardrobeGroup = createInteractiveWardrobe(this.scene, -5.2, -0.65, Math.PI / 2)
    this.addCollider(-5.2, -0.65, 0.42, 0.55)
    await Promise.all([
      load('sofa', 0, 2.5, Math.PI, 1.05),
      load('sofa', 0, -1.8, 0, 1.05),
      load('sofa', 2.5, 0.3, -Math.PI / 2, 1.05),
      load('sofa', -2.5, 0.3, Math.PI / 2, 1.05),
    ])
    this.setLoadingText('میز، تخت و آشپزخانه…', 38)
    await Promise.all([
      load('coffeeTable', 0, 0.3, 0, 0.45),
      load('bed', -4.45, -4.35, Math.PI / 2, 1.35),
      load('chair', 4.2, 1.5, -Math.PI / 3, 1.0),
      load('floorLamp', 4.0, 3.0, 0, 1.7),
      this.weaponSys.placeInWardrobe(this.wardrobeGroup),
      buildKitchen(this.scene, this.colliders)
    ])
    const softSofa = (x: number, z: number, hw: number, hd: number) => {
      this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, soft: true })
    }
    softSofa(0, 2.5, 1.15, 0.5)
    softSofa(0, -1.8, 1.15, 0.5)
    softSofa(2.5, 0.3, 0.5, 1.15)
    softSofa(-2.5, 0.3, 0.5, 1.15)
    this.addCollider(0, 0.3, 0.65, 0.4)
    // Soft/small bed collider — spawn sits on the mattress; full-size AABB hard-locks movement
    this.colliders.push({
      minX: -5.2, maxX: -3.7,
      minZ: -5.1, maxZ: -4.0,
      soft: true
    })
    this.addCollider(4.2, 1.5, 0.35, 0.35)

  }

  private async createCorridorAndStairs() {
    // Short hallway only – does NOT extend into the street
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd8d0c4, roughness: 0.88 })
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 0.75 })
    // Short hall (room door at z=6 → exit ~z=8.5)
    const hall = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.2), floorMat)
    hall.rotation.x = -Math.PI / 2
    hall.position.set(0, 0.02, 7.4)
    this.scene.add(hall)
    this.addBox(-1.55, 1.5, 7.4, 0.15, 3.0, 3.2, wallMat)
    this.addCollider(-1.55, 7.4, 0.2, 1.7)
    this.addBox(1.55, 1.5, 7.4, 0.15, 3.0, 3.2, wallMat)
    this.addCollider(1.55, 7.4, 0.2, 1.7)
    // Neighbor door detail
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.6 })
    this.addBox(-1.5, 1.1, 7.0, 0.08, 2.1, 0.85, doorMat)
    // Ceiling light
    const cl = new THREE.PointLight(0xfff0d8, 0.85, 7, 1.5)
    cl.position.set(0, 2.8, 7.4)
    this.scene.add(cl)

    // Exactly TWO entrance steps in front of building (not a tunnel)
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x7a7065, roughness: 0.75 })
    this.addBox(0, 0.12, 9.0, 2.4, 0.22, 0.55, stepMat)
    this.addBox(0, 0.28, 9.45, 2.2, 0.18, 0.5, stepMat)

    // Small courtyard ground in front of house only
    const yard = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 4),
      new THREE.MeshStandardMaterial({ color: 0x5a5650, roughness: 0.9 })
    )
    yard.rotation.x = -Math.PI / 2
    yard.position.set(0, 0.01, 10.5)
    this.scene.add(yard)

    // Neighbor building to the RIGHT of house – off the street path
    await Promise.all([
      addDetailedBuilding(this.scene, this.colliders, 10.5, -1.5, 6, 7, 2, 2),
      addDetailedBuilding(this.scene, this.colliders, -10.5, -1.5, 6, 7, 3, 4)
    ])
    // Metal gate on side, not in street
    const metal = new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 0.6, roughness: 0.35 })
    this.addBox(6.2, 1.1, 4.5, 0.1, 2.2, 2.2, metal)
    // Trash
    this.addBox(4.2, 0.4, 8.8, 0.55, 0.75, 0.55, new THREE.MeshStandardMaterial({ color: 0x2a4a2a }))
  }

  private async createStreet() {
    // Continuous ground plane – no holes
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x3a3834, roughness: 0.95 })
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 60), groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.position.set(10, -0.02, 12)
    ground.receiveShadow = true
    this.scene.add(ground)

    // Wide asphalt street — procedural grain texture (no external asset)
    const asphaltMap = makeAsphaltTexture(256)
    const streetMat = new THREE.MeshStandardMaterial({
      map: asphaltMap, color: 0x9a9a9e, roughness: 0.94, metalness: 0.02
    })
    const street = new THREE.Mesh(new THREE.PlaneGeometry(110, 14), streetMat)
    street.rotation.x = -Math.PI / 2
    street.position.set(10, 0.01, 14)
    street.receiveShadow = true
    this.scene.add(street)

    // Wet asphalt reflection plane (subtle)
    const wetMat = new THREE.MeshStandardMaterial({
      color: 0x111118,
      roughness: 0.08,
      metalness: 0.92,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
    const wetPlane = new THREE.Mesh(new THREE.PlaneGeometry(110, 14), wetMat)
    wetPlane.rotation.x = -Math.PI / 2
    wetPlane.position.set(10, 0.015, 14)
    this.scene.add(wetPlane)

    // Sidewalks with concrete tile texture
    const sideMap = makeSidewalkTexture(256)
    const sideMat = new THREE.MeshStandardMaterial({
      map: sideMap, color: 0xb0aaa0, roughness: 0.88, metalness: 0.0
    })
    this.addBox(5, 0.07, 8.5, 90, 0.12, 3.2, sideMat)   // near house
    this.addBox(5, 0.07, 20.2, 90, 0.12, 3.0, sideMat)  // far side

    // Center road dashes
    const markMat = new THREE.MeshStandardMaterial({ color: 0xb0a870, roughness: 0.9 })
    for (let i = -6; i <= 8; i++) {
      this.addBox(i * 5, 0.04, 14, 2.2, 0.02, 0.28, markMat)
    }

    // Near buildings — tight spacing so facades touch (no street gaps)
    const nearJobs: Promise<void>[] = []
    for (let i = -3; i <= 3; i++) {
      const x = i * 4.35
      const floors = 3 + (Math.abs(i) % 4)
      nearJobs.push(addDetailedBuilding(this.scene, this.colliders, x, 21.8, 4.7, 5.6, floors, i + 3))
    }
    for (let i = -3; i <= 3; i++) {
      if (i >= -1 && i <= 1) continue
      const x = i * 4.35
      const floors = 2 + (Math.abs(i) % 3)
      nearJobs.push(addDetailedBuilding(this.scene, this.colliders, x, 6.9, 4.7, 5.0, floors, i + 5))
    }
    await Promise.all(nearJobs)

    // Short courtyard walls near house only – do not block street
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x8a7a68, roughness: 0.85 })
    this.addBox(-8.5, 1.2, 1.5, 0.25, 2.4, 4, wallMat)
    this.addCollider(-8.5, 1.5, 0.25, 2.2)
    this.addBox(8.5, 1.2, 1.5, 0.25, 2.4, 4, wallMat)
    this.addCollider(8.5, 1.5, 0.25, 2.2)
    // Small yard sheds behind house line
    this.addBox(-7.2, 0.9, 0.5, 2.0, 1.8, 2.2, wallMat)
    this.addCollider(-7.2, 0.5, 1.1, 1.2)
    this.addBox(7.2, 0.9, 0.5, 2.0, 1.8, 2.2, wallMat)
    this.addCollider(7.2, 0.5, 1.1, 1.2)

    // Street lamps both sidewalks (not blocking door at x≈0)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1a1a20, metalness: 0.5, roughness: 0.45 })
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe8b0, emissive: 0xffd080, emissiveIntensity: 2.0, roughness: 0.25
    })
    for (const x of [-20, -12, -6, 6, 12, 20, 28]) {
      for (const [z, side] of [[7.2, 1], [20.0, -1]] as const) {
        this.addBox(x, 2.5, z, 0.1, 5.0, 0.1, poleMat)
        this.addBox(x + side * 0.4, 4.9, z, 0.7, 0.06, 0.06, poleMat)
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), bulbMat)
        bulb.position.set(x + side * 0.65, 4.8, z)
        this.scene.add(bulb)
        // Pool positions — only 3 shared PointLights follow the nearest bulbs
        this.lampPositions.push(new THREE.Vector3(x + side * 0.65, 4.8, z))
      }
    }
    if (this.device !== 'mobile') {
      for (let i = 0; i < 3; i++) {
        const l = new THREE.PointLight(0xffe090, 0, 14, 1.6)
        this.scene.add(l)
        this.lampLights.push(l)
      }
    }

    // RIGHT path continues toward crowd (positive X open)
    // Crowd area is streamed via WorldStreamer – register only
  }

  private async createPoliceBlockade() {
    this.policeLine = new PoliceLine(this.scene, -17, 14)
    await this.policeLine.build(this.colliders)
    this.sirenMeshes = this.policeLine.getSirenMeshes()
    this.sirenLights = this.policeLine.getSirenLights()
  }


  private createStars() {
    const count = this.device === 'mobile' ? 120 : 220
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2
      const phi = Math.random() * Math.PI * 0.4
      const r = 55 + Math.random() * 40
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 35
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const mat = new THREE.PointsMaterial({
      color: 0xffffff, size: 0.22, sizeAttenuation: true,
      transparent: true, opacity: 0.9, depthWrite: false
    })
    this.scene.add(new THREE.Points(geo, mat))
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xe8e0c8 })
    )
    moon.position.set(-20, 45, -30)
    this.scene.add(moon)
  }





  private setupWorldStreaming() {
    this.streamer = new WorldStreamer(this.scene, this.colliders)
    const self = this

    this.streamer.register({
      id: 'east_street',
      cx: 22,
      cz: 14,
      radius: 14,
      build: async (group, chunkColliders) => {
        const jobs: Promise<void>[] = []
        for (let i = 4; i <= 9; i++) {
          const x = i * 4.35
          jobs.push(addDetailedBuilding(group, chunkColliders, x, 21.8, 4.7, 5.6, 3 + (i % 3), i))
          // Reserve the building slot nearest Saman for the police station.
          if (i !== 9) {
            jobs.push(addDetailedBuilding(group, chunkColliders, i * 4.35, 6.9, 4.7, 5.0, 2 + (i % 2), i + 2))
          }
        }
        await Promise.all(jobs)
      }
    })

    this.streamer.register({
      id: 'crowd_east',
      cx: 48,
      cz: 14,
      radius: 16,
      build: async (group, chunkColliders) => {
        await self.buildCrowdInto(group, 48, 14, chunkColliders)
      }
    })

    this.streamer.register({
      id: 'west_street',
      cx: -22,
      cz: 14,
      radius: 12,
      build: async (group, chunkColliders) => {
        const jobs: Promise<void>[] = []
        for (let i = -6; i <= -4; i++) {
          const x = i * 4.35
          jobs.push(addDetailedBuilding(group, chunkColliders, x, 21.8, 4.7, 5.6, 3, i + 10))
          jobs.push(addDetailedBuilding(group, chunkColliders, i * 4.35, 6.9, 4.7, 5.0, 2, i + 12))
        }
        await Promise.all(jobs)
      }
    })
  }

  private async buildCrowdInto(group: THREE.Group, cx: number, cz: number, chunkColliders: AABB[]) {
    const plaza = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 18),
      new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.88 })
    )
    plaza.rotation.x = -Math.PI / 2
    plaza.position.set(cx, 0.02, cz)
    plaza.receiveShadow = true
    group.add(plaza)

    if (this.device !== 'mobile') {
      const crowdFill = new THREE.PointLight(0xffaa44, 2.2, 20, 1.4)
      crowdFill.position.set(cx, 2.8, cz)
      crowdFill.userData.flickerBase = 2.2
      group.add(crowdFill)
      group.userData.crowdFillLight = crowdFill
    }

    // Soft haze volume (cheap)
    const haze = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 16),
      new THREE.MeshBasicMaterial({ color: 0xb8a890, transparent: true, opacity: 0.07, depthWrite: false })
    )
    haze.rotation.x = -Math.PI / 2
    haze.position.set(cx, 0.4, cz)
    group.add(haze)

    // Keep the side buildings; replace exactly one street-facing building slot
    // (the former x=52.2, z=6.9 building) with the precinct.
    const bJobs: Promise<void>[] = []
    bJobs.push(addDetailedBuilding(group, chunkColliders, cx - 10.5, cz - 14, 4.5, 4, 3, 7))
    bJobs.push(addDetailedBuilding(group, chunkColliders, cx + 10.5, cz - 14, 4.5, 4, 3, 9))
    await Promise.all(bJobs)
    try {
      const station = await loadModel('assets/models/outdoor/police-station.glb')
      const targetX = 52.2
      const targetZ = 6.9
      const initialBox = new THREE.Box3().setFromObject(station)
      const initialSize = new THREE.Vector3()
      initialBox.getSize(initialSize)
      // Match surrounding multi-storey massing (was 5.2 — read as a prop, not a precinct)
      const targetW = 12.5
      const scale = targetW / Math.max(0.01, initialSize.x)
      station.scale.setScalar(scale)
      station.rotation.y = Math.PI
      station.updateMatrixWorld(true)
      let stationBounds = new THREE.Box3().setFromObject(station)
      const stationCenter = new THREE.Vector3()
      stationBounds.getCenter(stationCenter)
      station.position.set(targetX - stationCenter.x, -stationBounds.min.y, targetZ - stationCenter.z)
      station.name = 'police_station_glb'
      group.add(station)
      station.updateMatrixWorld(true)

      stationBounds = new THREE.Box3().setFromObject(station)
      this.stationBounds = stationBounds.clone()
      chunkColliders.push({
        minX: stationBounds.min.x + 0.15, maxX: stationBounds.max.x - 0.15,
        minZ: stationBounds.min.z + 0.15, maxZ: stationBounds.max.z - 0.15
      })

      // Local bounds so NAJA + sign sit flush on the street facade (children of station)
      const inv = new THREE.Matrix4().copy(station.matrixWorld).invert()
      const localBox = stationBounds.clone().applyMatrix4(inv)
      const localSize = new THREE.Vector3()
      localBox.getSize(localSize)
      // After rotation.y = PI, street (+Z world toward plaza) is the local -Z face
      const facadeLocalZ = localBox.min.z - 0.02
      const signLocalY = localBox.min.y + localSize.y * 0.62
      const emblemLocalY = localBox.min.y + localSize.y * 0.78
      const signWidth = Math.min(localSize.x * 0.72, 8.5)

      const najaTex = new THREE.TextureLoader().load(
        `${import.meta.env.BASE_URL}assets/960px-NAJA.svg.png`
      )
      najaTex.colorSpace = THREE.SRGBColorSpace
      const emblem = new THREE.Mesh(
        new THREE.PlaneGeometry(1.35, 1.35),
        new THREE.MeshBasicMaterial({
          map: najaTex, transparent: true, side: THREE.DoubleSide, depthWrite: false,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        })
      )
      emblem.position.set(0, emblemLocalY, facadeLocalZ)
      // Face the street (+Z world): parent is rotated PI, so plane faces -localZ with rot 0
      emblem.rotation.set(0, 0, 0)
      station.add(emblem)

      // Physical sign plate: metal frame + embossed-looking plate (less "floating canvas")
      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 320
      const ctx = canvas.getContext('2d')!
      // Outer frame
      ctx.fillStyle = '#1a1c20'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      // Bevel
      ctx.fillStyle = '#3a3e46'
      ctx.fillRect(10, 10, canvas.width - 20, canvas.height - 20)
      // Plate
      const grd = ctx.createLinearGradient(0, 20, 0, canvas.height - 20)
      grd.addColorStop(0, '#1a3a28')
      grd.addColorStop(0.5, '#0f281c')
      grd.addColorStop(1, '#0a1c14')
      ctx.fillStyle = grd
      ctx.fillRect(22, 22, canvas.width - 44, canvas.height - 44)
      // Gold line accents
      ctx.strokeStyle = '#c9a227'
      ctx.lineWidth = 4
      ctx.strokeRect(34, 34, canvas.width - 68, canvas.height - 68)
      ctx.strokeStyle = 'rgba(201,162,39,0.45)'
      ctx.lineWidth = 2
      ctx.strokeRect(44, 44, canvas.width - 88, canvas.height - 88)
      // Title
      const precinctLabel = 'کلانتری خیابان سلسبیل'
      // Draw RTL text upright (no canvas flip — plane faces the street correctly)
      ctx.direction = 'rtl'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#f5e6b8'
      ctx.font = 'bold 72px Tahoma, "Segoe UI", Arial, sans-serif'
      ctx.shadowColor = 'rgba(0,0,0,0.55)'
      ctx.shadowBlur = 8
      ctx.shadowOffsetY = 3
      ctx.fillText(precinctLabel, canvas.width / 2, canvas.height / 2 - 8)
      ctx.shadowBlur = 0
      ctx.fillStyle = '#a8c4b0'
      ctx.font = '500 28px Tahoma, "Segoe UI", Arial, sans-serif'
      ctx.fillText('نیروی انتظامی جمهوری اسلامی ایران', canvas.width / 2, canvas.height / 2 + 58)
      const signTex = new THREE.CanvasTexture(canvas)
      signTex.colorSpace = THREE.SRGBColorSpace
      signTex.anisotropy = 4
      signTex.needsUpdate = true
      const signH = Math.max(1.05, signWidth * 0.22)
      // Back plate (gives depth)
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(signWidth + 0.12, signH + 0.12, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x2a2e34, metalness: 0.55, roughness: 0.4 })
      )
      plate.position.set(0, signLocalY, facadeLocalZ - 0.04)
      station.add(plate)
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(signWidth, signH),
        new THREE.MeshBasicMaterial({
          map: signTex, side: THREE.DoubleSide, transparent: true,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        })
      )
      sign.position.set(0, signLocalY, facadeLocalZ - 0.075)
      sign.rotation.set(0, 0, 0)
      station.add(sign)
    } catch (e) {
      console.warn('Police station GLB failed', e)
      // Keep the reserved footprint clear rather than spawning a duplicate house.
    }

    const rnd = mulberry32(1404)
    const n = recommendedCrowdCount()
    placeCrowdClustered(group, cx, cz, this.samanPos.x, this.samanPos.z, rnd, n, chunkColliders)
    this.crowdPlaza = { cx, cz }
  }

  private createWorldBounds() {
    // Soft outer limits – RIGHT open to crowd, LEFT blocked past police
    const walls: Array<[number, number, number, number]> = [
      [-28, 14, 2.0, 12],  // past police on left (soft stop)
      [68, 14, 2.0, 22],   // far past crowd on right
      [0, 32, 55, 1.5],    // behind north buildings
      [0, -10, 25, 1.5],   // behind house
    ]
    for (const [x, z, hw, hd] of walls) {
      this.addCollider(x, z, hw, hd)
    }
  }


  private createDoor() {
    this.door = new Door(this.scene, 0, 0, 6.0, 2.5)
  }

  private createFlag() {
    const loader = new THREE.TextureLoader()
    loader.load(
      `${import.meta.env.BASE_URL}assets/flag-lion-sun.png`,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        tex.minFilter = THREE.LinearFilter
        tex.magFilter = THREE.LinearFilter
        const flagMat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.75,
          metalness: 0.02,
          side: THREE.DoubleSide
        })
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), flagMat)
        flag.position.set(0, 2.5, -5.88)
        this.scene.add(flag)
        const rod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.02, 1.6, 8),
          new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.5 })
        )
        rod.rotation.z = Math.PI / 2
        rod.position.set(0, 3.05, -5.88)
        this.scene.add(rod)
      },
      undefined,
      () => console.warn('Flag texture failed')
    )
  }


  private showPoliceHint(msg: string) {
    if (!this.policeHint) {
      this.policeHint = document.createElement('div')
      this.policeHint.style.cssText = `
        position:absolute;bottom:22%;left:50%;transform:translateX(-50%);
        background:rgba(20,10,10,0.82);border:1px solid rgba(230,57,70,0.55);
        border-radius:10px;padding:12px 24px;color:#f0e0e0;font-size:1rem;
        letter-spacing:0.04em;pointer-events:none;z-index:170;text-align:center;
      `
      this.uiRoot.appendChild(this.policeHint)
    }
    this.policeHint.textContent = msg
    this.policeHint.style.transition = 'opacity 0.25s ease'
    this.policeHint.style.opacity = '1'
    this.policeHint.style.display = 'block'
  }

  private hidePoliceHint() {
    if (!this.policeHint) return
    this.policeHint.style.transition = 'opacity 0.45s ease'
    this.policeHint.style.opacity = '0'
    setTimeout(() => {
      if (this.policeHint) {
        this.policeHint.style.display = 'none'
        this.policeHint.style.opacity = '1'
      }
    }, 450)
  }


  private onPoliceFail() {
    if (this.failCinematic) return
    this.input.setEnabled(false)
    this.hidePoliceHint()
    // Pick nearest living officer for the close-up baton cinematic
    let officer: THREE.Group | null = null
    let best = 999
    const targets = this.policeLine?.getHitTargets() ?? []
    for (const o of targets) {
      const d = o.position.distanceTo(this.player.position)
      if (d < best) { best = d; officer = o as THREE.Group }
    }
    this.failCinematic = {
      t: 0,
      phase: 0,
      officer,
      startCamPos: this.camera.position.clone(),
      startYaw: this.player.yaw,
      startPitch: this.player.pitch
    }
    this.storyUI.showSubtitle('نزدیک نشو…', 1400)
  }

  /** Intimate baton kill-cam: officer centimeters away → baton into the camera eye → Mani falls */
  private updateFailCinematic(dt: number) {
    const fc = this.failCinematic
    if (!fc) return
    fc.t += dt
    const t = fc.t
    const officer = fc.officer

    // Phase 0 (0–0.55s): yank nearest officer to ~20cm in front of the lens
    if (t < 0.55) {
      if (officer) {
        const forward = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw))
        const goal = this.player.position.clone().addScaledVector(forward, 0.20)
        goal.y = 0
        officer.position.lerp(goal, Math.min(1, dt * 12))
        officer.position.y = 0
        officer.lookAt(this.player.position.x, 1.58, this.player.position.z)
        const arm = officer.userData.batonArm as THREE.Group | undefined
        if (arm) {
          // Wind-up: baton raised beside the face, not waving from distance
          arm.rotation.x = -0.2
          arm.rotation.z = 0.3
        }
        const dx = officer.position.x - this.player.position.x
        const dz = officer.position.z - this.player.position.z
        this.player.yaw = THREE.MathUtils.lerp(this.player.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 12))
        this.player.pitch = THREE.MathUtils.lerp(this.player.pitch, 0.1, Math.min(1, dt * 8))
      }
      this.player.applyToCamera(this.camera)
      if (t > 0.3 && fc.phase < 1) {
        fc.phase = 1
        this.storyUI.showSubtitle('باتوم!', 700)
      }
    }
    // Phase 1 (0.55–1.2s): baton smashes into the eye / camera center
    else if (t < 1.2) {
      if (officer) {
        const arm = officer.userData.batonArm as THREE.Group | undefined
        const u = Math.min(1, (t - 0.55) / 0.25)
        if (arm) {
          // Direct overhand into the lens (eye height)
          arm.rotation.x = -0.2 - u * 2.2
          arm.rotation.z = 0.3 + u * 1.15
          arm.rotation.y = u * 0.4
        }
        const forward = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw))
        const goal = this.player.position.clone().addScaledVector(forward, 0.14)
        goal.y = 0
        officer.position.lerp(goal, Math.min(1, dt * 7))
        officer.lookAt(this.player.position.x, 1.62, this.player.position.z)
      }
      this.player.pitch = THREE.MathUtils.lerp(this.player.pitch, 0.25, Math.min(1, dt * 5))
      this.player.applyToCamera(this.camera)
      if (t > 0.82 && fc.phase < 2) {
        fc.phase = 2
        this.camShake = 5.5
        const flash = document.createElement('div')
        flash.style.cssText = 'position:fixed;inset:0;background:radial-gradient(circle at 50% 42%,rgba(90,12,12,.97) 0%,rgba(4,4,6,.98) 60%);opacity:1;z-index:285;pointer-events:none;transition:opacity .35s'
        this.uiRoot.appendChild(flash)
        setTimeout(() => { flash.style.opacity = '0'; setTimeout(() => flash.remove(), 400) }, 80)
        this.storyUI.showSubtitle('ضربه باتوم به سر  ·  مانی از پا افتاد', 2800)
      }
      if (t > 0.82) {
        const fall = Math.min(1, (t - 0.82) / 0.3)
        this.player.pitch = THREE.MathUtils.lerp(0.25, 1.35, fall)
        this.player.position.y = THREE.MathUtils.lerp(this.player.height, 0.26, fall)
        this.player.applyToCamera(this.camera)
        this.camera.rotation.z = fall * 0.78
        if (this.camShake > 0) {
          this.camera.position.x += (Math.random() - 0.5) * this.camShake * 0.16
          this.camera.position.y += (Math.random() - 0.5) * this.camShake * 0.12
          this.camShake = Math.max(0, this.camShake - dt * 4.5)
        }
      }
    }
    // Phase 2 (1.2–2.1s): on the ground
    else if (t < 2.1) {
      this.player.pitch = 1.35
      this.player.position.y = 0.24
      this.player.applyToCamera(this.camera)
      this.camera.rotation.z = THREE.MathUtils.lerp(this.camera.rotation.z, 0.82, Math.min(1, dt * 2))
    }
    // Phase 3: fade + respawn
    else if (fc.phase < 3) {
      fc.phase = 3
      const overlay = document.createElement('div')
      overlay.style.cssText = 'position:fixed;inset:0;background:#050609;opacity:0;z-index:286;pointer-events:none;transition:opacity .55s ease'
      this.uiRoot.appendChild(overlay)
      requestAnimationFrame(() => { overlay.style.opacity = '1' })
      setTimeout(() => {
        this.player.position.set(-2.5, 1.6, -2.0)
        this.player.yaw = 0
        this.player.pitch = 0
        this.player.velocity.set(0, 0, 0)
        this.player.sitting = false
        this.player.applyToCamera(this.camera)
        this.camera.rotation.z = 0
        this.camShake = 0
        this.policeLine?.resetLine()
        this.failCinematic = null
        overlay.style.opacity = '0'
        setTimeout(() => overlay.remove(), 600)
        if (this.state === 'playing' && !this.chapterLocked) this.input.setEnabled(true)
      }, 700)
    }
  }



  private toggleTV() {
    if (!this.tvGroup || !this.tvVideo) return
    const powered = !Boolean(this.tvGroup.userData.tvPowered)
    this.tvGroup.userData.tvPowered = powered
    const screen = this.tvGroup.userData.tvScreen as THREE.Mesh | undefined
    if (screen) screen.visible = powered
    if (!this.tvScreenLight && this.device !== 'mobile') {
      this.tvScreenLight = new THREE.PointLight(0x8aaeff, 0, 5, 2)
      this.tvScreenLight.position.set(
        this.tvGroup.position.x - 1.0,
        this.tvGroup.position.y + 1.3,
        this.tvGroup.position.z
      )
      this.scene.add(this.tvScreenLight)
    }
    if (this.tvScreenLight) this.tvScreenLight.intensity = powered ? 0.35 : 0
    if (powered) {
      // User gesture (E key) — unlock audio
      this.tvVideo.muted = false
      this.tvVideo.volume = 0.92
      try { this.tvVideo.currentTime = 0 } catch { /* */ }
      void this.tvVideo.play().catch(() => {
        if (this.tvVideo) {
          // Retry once unmuted after resume
          this.tvVideo.muted = false
          void this.tvVideo.play().catch(() => console.warn('TV playback was blocked by the browser'))
        }
      })
    } else {
      this.tvVideo.pause()
    }
    if (powered && !this.tvWatched) this.beginTVCinematic()
    audio.playClick()
  }

  private toggleInventory() {
    this.inventoryOpen = !this.inventoryOpen
    if (this.inventoryOpen) {
      this.input.setUiMode(true)
      if (!this.inventoryEl) {
        this.inventoryEl = document.createElement('div')
        this.inventoryEl.id = 'inventory-panel'
        this.uiRoot.appendChild(this.inventoryEl)
      }
      const gun = this.weaponSys.owned
      const drawn = this.weaponSys.isEquipped
      this.inventoryEl.innerHTML = `
          <div class="inv-card">
            <h3>اینونتوری</h3>
            <div class="inv-slots">
              <div class="inv-slot ${gun ? 'filled' : ''}">
                <span class="inv-key">1</span>
                <span class="inv-item">${gun ? (drawn ? 'اسلحه (در دست)' : 'اسلحه') : 'خالی'}</span>
              </div>
              <div class="inv-slot ${!drawn ? 'filled' : ''}">
                <span class="inv-key">2</span>
                <span class="inv-item">دست خالی</span>
              </div>
            </div>
            <p class="inv-hint">۱: اسلحه در دست · ۲: غلاف · I بستن</p>
          </div>
        `
      this.inventoryEl.classList.add('open')
    } else {
      this.inventoryEl?.classList.remove('open')
      this.input.setUiMode(false)
    }
  }

  private playEnding() {
    if (this.ending) return // already in dialogue
    if (this.endingPlayed) return
    this.endingPlayed = true
    this.chapterLocked = true
    this.saman?.setDialogue(true)
    this.input.setEnabled(false)
    this.hideInteractHint()
    story.onMeetSaman()
    saveSystem.save({
      checkpoint: 'street',
      stage: story.stage,
      objective: story.objective,
      flags: { ...story.flags },
      position: { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z },
      yaw: this.player.yaw,
      completed: { introSeen: true, leftHouse: true, reachedStreet: true }
    })
    // Face Saman immediately on talk
    {
      const dx = this.samanPos.x - this.player.position.x
      const dz = this.samanPos.z - this.player.position.z
      this.player.yaw = Math.atan2(-dx, -dz)
      this.player.pitch = -0.05
      this.player.applyToCamera(this.camera)
    }
    this.ending = { t: 0, phase: 0 }
    if (!this.endingFadeEl) {
      this.endingFadeEl = document.createElement('div')
      this.endingFadeEl.className = 'ending-fade'
      this.uiRoot.appendChild(this.endingFadeEl)
    }
  }

  private updateEnding(dt: number) {
    if (!this.ending) return
    this.ending.t += dt
    const t = this.ending.t
    const target = this.samanPos

    // 0–1.5s: face Saman (yaw matches PlayerController forward = -sin/cos)
    if (t < 2.0) {
      const dx = target.x - this.player.position.x
      const dz = target.z - this.player.position.z
      // forward = (-sin(yaw), 0, -cos(yaw)) must point toward target
      const wantYaw = Math.atan2(-dx, -dz)
      const k = Math.min(1, dt * 3.5)
      this.player.yaw = THREE.MathUtils.lerp(this.player.yaw, wantYaw, k)
      this.player.pitch = THREE.MathUtils.lerp(this.player.pitch, -0.05, k)
      this.player.applyToCamera(this.camera)
    } else {
      // Keep facing Saman during dialogue
      const dx = target.x - this.player.position.x
      const dz = target.z - this.player.position.z
      this.player.yaw = Math.atan2(-dx, -dz)
      this.player.pitch = -0.05
      this.player.applyToCamera(this.camera)
    }

    // Dialogue driven by VO completion — never advance until current line ends.
    // Phase 1 starts after facing Saman; each next phase waits for playDialogue resolve.
    if (t >= 1.0 && this.ending.phase === 0) {
      this.ending.phase = 1
      // subtitle held longer than VO so text never vanishes mid-speech
      this.storyUI.showSubtitle(SAMAN_ENDING_LINES[0], 7000)
      void audio.playDialogue('sfx/dialogue/saman_line1.mp3', 1.0).then(() => {
        if (!this.ending || this.ending.phase !== 1) return
        this.ending.phase = 2
        this.ending.t = Math.max(this.ending.t, 1.0) // keep clock stable
        this.storyUI.showSubtitle(SAMAN_ENDING_LINES[1], 7500)
        return audio.playDialogue('sfx/dialogue/saman_line2.mp3', 1.0)
      }).then(() => {
        if (!this.ending || this.ending.phase !== 2) return
        this.ending.phase = 3
        this.storyUI.showSubtitle(SAMAN_ENDING_LINES[2], 5500)
        return audio.playDialogue('sfx/dialogue/mani_line1.mp3', 1.0)
      }).then(() => {
        if (!this.ending || this.ending.phase !== 3) return
        // short pad after last VO, then fade
        this.ending.phase = 4
        this.ending.t = 0 // reuse as post-dialogue timer
      }).catch(() => { /* ignore abort */ })
    }

    // After sequential VO chain finished (phase 4), fade + chapter end
    if (this.ending.phase === 4) {
      // t was reset when phase became 4; wait ~0.9s pad then fade
      if (t >= 0.9 && this.ending.phase === 4) {
        this.ending.phase = 5
        this.endingFadeEl?.classList.add('active')
      }
    }
    if (this.ending.phase === 5 && t >= 2.6) {
      this.ending.phase = 6
      story.endChapter()
      saveSystem.save({
        checkpoint: 'chapter1_end',
        position: { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z },
        yaw: this.player.yaw,
        completed: { introSeen: true, leftHouse: true, reachedStreet: true },
        stage: story.stage,
        objective: story.objective,
        flags: { ...story.flags }
      })
      this.ending = null
      // Black screen → chapter card → Chapter 2 molotov
      this.storyUI.showChapterEnd()
      setTimeout(() => this.beginChapter2(), 2400)
    }
  }

  /** Chapter 2 — Saman hands Mani a molotov to throw at the precinct. */
  private beginChapter2() {
    this.chapter2Active = true
    this.chapterLocked = false
    this.endingFadeEl?.classList.remove('active')
    // Hide end card if still open
    const endEl = document.getElementById('chapter-end')
    if (endEl) endEl.classList.add('hidden')
    this.input.setEnabled(true)
    this.hud.show()
    this.molotovSys.giveToPlayer(this.camera)
    this.weaponSys.holster()
    this.fpBody?.setArmed(false)
    this.storyUI.showSubtitle(
      'سامان: دیدی چی آوردن؟ ماشین‌های زرهی پشت کلانتری.', 4200)
    setTimeout(() => {
      this.storyUI.showSubtitle(
        'سامان: (آروم) اینو بگیر. وقتشه.', 3800)
      setTimeout(() => {
        this.storyUI.showSubtitle(
          'کلیک چپ: پرتاب کوکتل مولوتف به سمت کلانتری', 3500)
      }, 3600)
    }, 4000)
  }

  private endChapter2Sequence() {
    this.input.setEnabled(false)
    this.chapterLocked = true
    audio.setCrowdVolume(1.0)
    this.storyUI.showSubtitle('صدای جمعیت بلند شد…', 2800)
    setTimeout(() => {
      this.storyUI.showSubtitle('مانی (درونی): تموم شد…', 2500)
      setTimeout(() => {
        if (!this.endingFadeEl) {
          this.endingFadeEl = document.createElement('div')
          this.endingFadeEl.className = 'ending-fade'
          this.uiRoot.appendChild(this.endingFadeEl)
        }
        this.endingFadeEl.classList.add('active')
        setTimeout(() => {
          story.endChapter()
          saveSystem.save({
            checkpoint: 'chapter1_end',
            stage: story.stage,
            objective: story.objective,
            flags: { ...story.flags },
            position: {
              x: this.player.position.x,
              y: this.player.position.y,
              z: this.player.position.z
            },
            yaw: this.player.yaw,
            completed: { introSeen: true, leftHouse: true, reachedStreet: true }
          })
          this.storyUI.showChapterEnd()
          const dateEl = document.getElementById('chapter-end-date')
          if (dateEl) dateEl.textContent = 'جمعه ۱۹ دی ۱۴۰۴'
        }, 1800)
      }, 2400)
    }, 2600)
  }

  /** DEV-only path check from house exit toward Saman */
  private devReachability() {
    const step = 0.25
    const r = this.playerRadius
    const start = { x: 0, z: 9.5 }
    const goal = { x: this.samanPos.x, z: this.samanPos.z }
    const key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`
    const blocked = (x: number, z: number) => {
      for (const c of this.colliders) {
        if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true
      }
      return false
    }
    const q: Array<{ x: number; z: number; d: number }> = [{ ...start, d: 0 }]
    const seen = new Set<string>([key(start.x, start.z)])
    let reached = false
    let minWidth = 99
    while (q.length) {
      const cur = q.shift()!
      const dx = cur.x - goal.x
      const dz = cur.z - goal.z
      if (dx * dx + dz * dz < 2.6 * 2.6) { reached = true; break }
      for (const [ox, oz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const nx = cur.x + ox
        const nz = cur.z + oz
        const k = key(nx, nz)
        if (seen.has(k)) continue
        seen.add(k)
        if (blocked(nx, nz)) continue
        // rough free width sample
        let w = 0
        for (let s = step; s < 4; s += step) {
          if (blocked(nx + s, nz) || blocked(nx - s, nz)) break
          w = s * 2
        }
        if (w > 0) minWidth = Math.min(minWidth, w)
        q.push({ x: nx, z: nz, d: cur.d + step })
      }
    }
    const result = { reached, minWidth: minWidth === 99 ? 0 : minWidth, samples: seen.size }
    console.log('[__reach]', result)
    return result
  }

  private getFootSurface(): FootSurface {
    const { x, z } = this.player.position
    if (z < 6.5 && Math.abs(x) < 6.5) return 'ceramic'
    if (z > 6.8 && z < 10.2) return 'sidewalk'
    if (z > 18.5 && z < 22) return 'sidewalk'
    if (z >= 10.2 && z <= 18.5) return 'asphalt'
    return 'concrete'
  }

  private addWall(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) {
    this.addBox(x, y, z, w, h, d, mat)
    this.addCollider(x, z, w / 2 + 0.06, d / 2 + 0.06)
  }

  private addBox(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    this.scene.add(mesh)
    return mesh
  }

  private addCollider(x: number, z: number, halfW: number, halfD: number) {
    this.colliders.push({
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD
    })
  }

  start() {
    this.running = true
    // Boot timeline already finished → open main menu directly
    this.goToMenu()
    this.animate()
  }


  /** Mark static world meshes so Three.js skips matrix updates every frame. */

  /** Quiet inner lines near props — no VO, just subtitles. */
  private updateProximityThoughts() {
    if (this.state !== 'playing' || this.ending || this.failCinematic) return
    const now = performance.now() / 1000
    if (now - this.proximityHintAt < 6) return
    const p = this.player.position
    let key = ''
    let line = ''
    if (Math.abs(p.x - 5.2) < 1.4 && Math.abs(p.z) < 2.2) {
      key = 'window'
      line = 'هوا سرده. دی ماهه.'
    } else if (this.tvGroup && p.distanceTo(this.tvGroup.position) < 2.0 && !this.tvGroup.userData.tvPowered) {
      key = 'tv_off'
      line = 'باید خبرها را ببینم…'
    } else if (this.tvGroup && p.distanceTo(this.tvGroup.position) < 2.5 && this.tvGroup.userData.tvPowered) {
      key = 'tv_on'
      line = 'می‌گن آرومه… ولی آروم نیست.'
    } else if (this.wardrobeGroup && !this.weaponSys.owned && p.distanceTo(this.wardrobeGroup.position) < 2.0) {
      key = 'wardrobe'
      line = 'بابا این رو قایم کرده بود…'
    } else if (Math.hypot(p.x - 0, p.z - (-5.8)) < 2.0) {
      key = 'flag'
      line = 'یادم میاد کِی آویزونش کرد.'
    } else if (p.z > 5.0 && p.z < 6.5 && !story.flags.leftBuilding) {
      key = 'door_exit'
      line = 'نمی‌دونم چی اون بیرونه.'
    } else if (p.x < -3.5 && p.z < -2.5 && this.player.sitting) {
      key = 'bed'
      line = 'نمی‌تونم اینجا بمونم.'
    }
    if (key && key !== this.lastProximityKey) {
      this.lastProximityKey = key
      this.proximityHintAt = now
      this.storyUI.showSubtitle(line, 2600)
    }
  }

  private freezeStaticScene() {
    if (this.staticSceneFrozen) return
    this.staticSceneFrozen = true
    this.scene.traverse((o) => {
      // Keep animated / player-attached nodes live
      if (
        o === this.camera ||
        o.userData.crowdAnim ||
        o.userData.isPoliceOfficer ||
        o.userData.isWardrobeGun ||
        o.name === 'glock_slide' ||
        o.name === 'glock_trigger'
      ) return
      let p: THREE.Object3D | null = o
      while (p) {
        if (p === this.camera || p.userData.crowdAnim || p.userData.isPoliceOfficer) return
        p = p.parent
      }
      // Door hinge, Saman, vehicles, wardrobe doors animate — skip by userData flag if set
      if (o.userData.dynamic) return
      o.matrixAutoUpdate = false
      o.updateMatrix()
    })
    // Static world: stop per-frame shadow map rebuilds (huge FPS win, no visual change)
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.autoUpdate = false
      this.renderer.shadowMap.needsUpdate = true
    }
  }

  private rebuildRaycastMeshes() {
    this.raycastMeshes = []
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || !m.geometry || !m.visible) return
      // Skip disposed / detached (parent chain must reach scene)
      let p: THREE.Object3D | null = m
      let inScene = false
      while (p) {
        if (p === this.scene) { inScene = true; break }
        if (p.userData.isPoliceOfficer && !p.userData.alive) return
        if (p.userData.isWardrobeGun || p.userData.crowdAnim) return
        p = p.parent
      }
      if (!inScene) return
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
      if (m.geometry.boundingSphere && m.geometry.boundingSphere.radius < 0.05) return
      this.raycastMeshes.push(m)
    })
    this.raycastMeshesDirty = false
  }

  private animate = () => {
    if (!this.running) return
    requestAnimationFrame(this.animate)
    if (this.renderingPaused) return
    const dt = Math.min(this.clock.getDelta(), 0.05)
    this.fpsAccum += dt
    this.fpsFrames++
    if (this.fpsAccum >= 0.3) {
      this.hud.setFps(Math.round(this.fpsFrames / this.fpsAccum))
      this.fpsAccum = 0
      this.fpsFrames = 0
    }
    if (this.tvGroup?.userData.tvPowered) {
      // TV canvas blit is expensive — ~15 Hz is enough for news footage
      this.tvUpdateAccum += dt
      if (this.tvUpdateAccum >= 0.066) {
        this.tvUpdateAccum = 0
        updateRealisticTV(this.tvGroup, this.tvVideo)
      }
      if (this.tvVideo) {
        const d = this.player.position.distanceTo(this.tvGroup.position)
        const vol = Math.max(0, Math.min(1, 1 - (d - 2.2) / 12))
        this.tvVideo.volume = vol * 0.85
      }
    }
    updateInteractiveWardrobe(this.wardrobeGroup, dt)
    if (this.failCinematic) this.updateFailCinematic(dt)
    if (this.tvCinematic) this.updateTVCinematic(dt)
    if (this.ending) this.updateEnding(dt)
    this.hud.update(dt)
    const t = this.clock.elapsedTime

    // Siren animation — only when player is near the blockade (PointLight updates are costly)
    if (this.sirenLights.length >= 2) {
      const nearSiren = this.state === 'playing' && this.player.position.x < 5 && this.player.position.z > 6
      if (nearSiren) {
        const pulse = (Math.sin(t * 8) + 1) * 0.5
        for (let i = 0; i < this.sirenLights.length; i++) {
          this.sirenLights[i].intensity = 1.8 + ((i % 2 === 0) ? pulse : 1 - pulse) * 3.2
        }
        this.sirenMeshes.forEach((m, i) => {
          (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.0 + ((i % 2 === 0) ? pulse : 1 - pulse) * 1.6
        })
      } else {
        for (let i = 0; i < this.sirenLights.length; i++) this.sirenLights[i].intensity = 0
      }
    }

    // Moving vehicles
    for (const v of this.vehicles) {
      v.mesh.position.x += v.speed * dt
      if (v.mesh.position.x > 40) v.mesh.position.x = -40
      if (v.mesh.position.x < -45) v.mesh.position.x = 35
    }

    if (this.state === 'playing' && !this.orientation.isBlocking() && !this.chapterLocked && !this.failCinematic && !this.tvCinematic) {
      if (!this.storyUI.isPhoneOpen()) {
        this.player.update(dt)
        if (this.playerShadow) {
          this.playerShadow.position.set(
            this.player.position.x,
            this.player.position.y - this.player.height + 0.95,
            this.player.position.z
          )
          this.playerShadow.rotation.y = this.player.yaw
          this.playerShadow.visible = this.state === 'playing' && !this.player.sitting
        }
      }

      if (this.winLight) {
        this.winLight.intensity = 0.35 + Math.sin(t * 0.028) * 0.07
      }
      if (this.lampLights.length && this.lampPositions.length) {
        const pp = this.player.position
        const sorted = this.lampPositions
          .map((lp, i) => ({ p: lp, i, d: pp.distanceToSquared(lp) }))
          .sort((a, b) => a.d - b.d)
        for (let i = 0; i < this.lampLights.length; i++) {
          const s = sorted[i]
          if (!s) break
          this.lampLights[i].position.copy(s.p)
          this.lampLights[i].position.y = s.p.y + 0.1
          this.lampLights[i].intensity = s.d < 400 ? 1.8 : 0
        }
      }
      const cfl = this.streamer?.getGroup('crowd_east')?.userData.crowdFillLight as THREE.PointLight | undefined
      if (cfl) {
        const base = typeof cfl.userData.flickerBase === 'number' ? cfl.userData.flickerBase : 2.2
        cfl.intensity = base + Math.sin(t * 7.3) * 0.4
      }
      this.updateProximityThoughts()
      audio.updateListener(
        this.player.position.x, this.player.position.y, this.player.position.z,
        this.player.yaw, this.player.pitch, dt
      )
      const surface = this.getFootSurface()
      audio.updateFootsteps(dt, this.player.isMoving && !this.player.sitting, this.player.isRunning, surface)

      if (this.player.sitting) {
        if (this.input.state.jump) {
          this.player.standUp()
          this.hideStandHint()
          audio.playStand()
          // Free player from any soft prop AABB before first walk frame
          resolveAABB(this.player.position, this.playerRadius, this.colliders, 4)
          this.showTVHint()
        }
      } else {
        resolveAABB(this.player.position, this.playerRadius, this.colliders)
        const doorBox = this.door.getCollisionAABB()
        if (doorBox) resolveAABB(this.player.position, this.playerRadius, [doorBox])
        this.door.update(dt)

        // Interactions: phone / door / Saman
        const pd = this.player.position.distanceTo(this.phonePos)
        const tvd = this.tvGroup ? this.player.position.distanceTo(this.tvGroup.position) : 999
        const wardrobeDistance = this.wardrobeGroup ? this.player.position.distanceTo(this.wardrobeGroup.position) : 999
        const sd = this.saman ? this.player.position.distanceTo(this.saman.position) : 999
        if (!story.flags.phoneSeen && pd < 1.8) {
          this.showInteractHint('E  ·  دیدن پیام')
          if (this.input.consumeInteract()) {
              this.input.setUiMode(true)
              this.storyUI.showPhone()
            }
        } else if (this.door.canInteract(this.player.position) && !this.tvWatched) {
          this.showInteractHint('اول فیلم تلویزیون را تماشا کن')
        } else if (this.door.canInteract(this.player.position) && this.tvWatched) {
          const label = this.door.isOpened ? 'E  ·  بستن در' : 'E  ·  باز کردن در'
          this.showInteractHint(label)
          if (this.input.consumeInteract()) { this.door.toggle(); audio.playDoor() }
        } else if (this.tvGroup && tvd < 2.5) {
          this.showInteractHint(this.tvGroup.userData.tvPowered ? 'E  ·  خاموش کردن تلویزیون' : 'E  ·  روشن کردن تلویزیون')
          if (this.input.consumeInteract()) this.toggleTV()
        } else if (this.wardrobeGroup && wardrobeDistance < 2.3) {
          if (!this.tvWatched) {
            this.showInteractHint('اول تلویزیون را روشن کن و فیلم را ببین')
          } else if (this.weaponSys.canPickup(this.player.position, this.wardrobeGroup)) {
            this.showInteractHint('E  ·  برداشتن اسلحه')
            if (this.input.consumeInteract()) {
              // Pickup into inventory only — press 1 to draw (no equip hitch)
              this.weaponSys.warmup(this.camera)
              if (this.weaponSys.pickup(this.wardrobeGroup)) {
                this.weaponSys.holster()
                this.fpBody?.setArmed(false)
                this.hud.setCrosshairVisible(false)
                this.storyUI.showSubtitle('اسلحه در اینونتوری — کلید ۱: دست · کلید ۲: غلاف', 3200)
              }
            }
          } else {
            this.showInteractHint(this.wardrobeGroup.userData.wardrobeOpen ? 'E  ·  بستن کمد' : 'E  ·  باز کردن کمد')
            if (this.input.consumeInteract()) {
              toggleInteractiveWardrobe(this.wardrobeGroup)
              audio.playDoor()
            }
          }
        } else if (this.saman && !this.endingPlayed && sd < 2.6) {
          this.showInteractHint('E  ·  صحبت با سامان')
          if (this.input.consumeInteract()) this.playEnding()
        } else {
          this.hideInteractHint()
        }
      }

      // Story progression by position
      const pz = this.player.position.z
      const px = this.player.position.x
      if (pz > 6.5) story.onLeftRoom()
      if (pz > 16 && !story.flags.leftBuilding) {
        story.onLeftBuilding()
        audio.stopAmbient()
        this.storyUI.showSubtitle('…', 1200)
        this.camShake = Math.max(this.camShake, 0.35)
        setTimeout(() => {
          if (this.state !== 'playing') return
          void audio.startAmbient()
          let v = 0
          const ramp = setInterval(() => {
            v = Math.min(1, v + 0.08)
            audio.setAmbientVolume(v)
            if (v >= 1) clearInterval(ramp)
          }, 200)
        }, 2800)
      }
      if (pz > 10 && Math.abs(px) > 2) story.onEnteredStreet()
      if (px < -6 && !this.shownPoliceStage1) {
        this.shownPoliceStage1 = true
        this.storyUI.showSubtitle('راه رو بستن…', 2000)
      }
      if (px < -10 && !this.shownPoliceStage2) {
        this.shownPoliceStage2 = true
        story.onNearPolice()
        this.storyUI.showSubtitle('اینجا نمیشه رفت.', 2000)
      }
      if (px > 8) story.onGoRightPath()
      if (px > 22) story.onNearCrowd()

      // Second message from Saman on left path
      if (story.flags.samanMsgShown && story.stage === 'go_right') {
        // one-shot subtitle via stage flag reuse – handled once
      }
      if (px > 10 && story.flags.samanMsgShown && !this.samanSmsShown) {
        this.samanSmsShown = true
        this.storyUI.showSubtitle('سامان: من نزدیک کلانتری‌ام. رسیدی بهم خبر بده.', 4500)
      }

      // Police line AI
      this.streamerAccum += dt
      if (this.streamerAccum >= 0.35) {
        this.streamerAccum = 0
        void this.streamer?.update(this.player.position).then((changed) => {
          if (changed) this.raycastMeshesDirty = true
        })
      }
      this.saman?.update(this.player.position, dt)
      if (this.player.position.z > 8 || this.player.position.x > 5) {
        updateAllCrowd(dt, t, this.player.position.x, this.player.position.z, this.crowdPlaza.cx, this.crowdPlaza.cz)
      }
      // Active crowd colliders only
      this.crowdColliderScratch.length = 0
      appendActiveCrowdColliders(this.crowdColliderScratch)
      if (this.crowdColliderScratch.length) {
        resolveAABB(this.player.position, this.playerRadius, this.crowdColliderScratch)
      }
      audio.updateCrowdAmbience(this.player.position.x, this.player.position.z, this.crowdPlaza.cx, this.crowdPlaza.cz)
      void this.vehicleManager.trySpawn(this.player.position.z, this.scene)
      this.vehicleManager.update(dt, this.scene)
      if (this.policeLine) {
        const failed = this.policeLine.update(
          t,
          dt,
          this.player.position,
          (msg) => this.showPoliceHint(msg),
          () => this.hidePoliceHint()
        )
        if (failed) this.onPoliceFail()
      }

      // FP body
      if (!this.fpBody) this.fpBody = new FirstPersonBody(this.camera)
      if (!this.playerShadow && this.renderer.shadowMap.enabled) {
        const geo = new THREE.CapsuleGeometry(0.28, 0.95, 4, 8)
        const mat = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.95 })
        this.playerShadow = new THREE.Mesh(geo, mat)
        this.playerShadow.castShadow = true
        this.playerShadow.receiveShadow = false
        this.scene.add(this.playerShadow)
      }

      this.fpBody.update(dt, this.player.isMoving, this.player.isRunning)

      // Weapon draw / holster + crouch
      if (this.input.consumeEquipWeapon()) {
        if (this.weaponSys.owned) {
          this.weaponSys.equip(this.camera)
          this.fpBody.setArmed(true)
          this.hud.setCrosshairVisible(true)
          this.storyUI.showSubtitle('اسلحه در دست — کلیک چپ: شلیک', 1800)
        }
      }
      if (this.input.consumeHolsterWeapon()) {
        this.weaponSys.holster()
        this.fpBody.setArmed(false)
        this.hud.setCrosshairVisible(false)
        if (this.weaponSys.owned) this.storyUI.showSubtitle('اسلحه غلاف شد', 1400)
      }
      if (this.input.consumeCrouch()) {
        this.player.toggleCrouch()
      }

      this.fpBody.setArmed(this.weaponSys.isEquipped || this.molotovSys.isEquipped)
      this.weaponSys.ensureViewModel(this.camera)
      this.weaponSys.update(dt)
      // Chapter 2 molotov flight / fire
      const molotovHit = this.molotovSys.update(dt, this.scene, this.stationBounds)
      if (molotovHit === 'hit') {
        this.camShake = 1.8
        this.endChapter2Sequence()
      } else if (molotovHit === 'miss') {
        // Missed station — get another molotov from the scene
        this.molotovSys.giveToPlayer(this.camera)
        this.storyUI.showSubtitle('نخورد… دوباره از سامان بگیر و به کلانتری بزن', 3200)
      }
      // Free fire when armed + pointer locked (or mobile)
      if (this.chapter2Active && this.molotovSys.hasMolotov && (this.input.isPointerLocked() || this.device === 'mobile')) {
        if (this.input.consumeFire()) {
          this.molotovSys.tryThrow(this.camera, this.scene, null)
        }
      } else if (this.weaponSys.isEquipped && (this.input.isPointerLocked() || this.device === 'mobile')) {
        if (this.input.consumeFire()) {
          const targets = this.policeLine?.getHitTargets() ?? []
          if (this.raycastMeshesDirty) this.rebuildRaycastMeshes()
          const origin = this.camera.getWorldPosition(new THREE.Vector3())
          const hit = this.weaponSys.tryFire(this.camera, targets, this.raycastMeshes)
          if (hit) {
            notifyCrowdShot(origin.x, origin.z)
            this.weaponSys.spawnTracer(this.scene, origin, hit.point)
            this.weaponSys.spawnCasing(this.scene)
            if (hit.kind === 'officer' && hit.object) {
              const killed = this.policeLine?.applyHit(hit.object, 100)
              this.weaponSys.spawnImpact(this.scene, hit.point, undefined, {
                kind: 'flesh',
                attachTo: hit.object
              })
              if (killed) this.storyUI.showSubtitle('یک مأمور از پا درآمد… بقیه حمله می‌کنند!', 2500)
            } else if (hit.kind === 'world' && hit.object) {
              let glass: THREE.Object3D | null = hit.object
              let isGlass = false
              let walk: THREE.Object3D | null = hit.object
              while (walk) {
                if (walk.userData.isGlass || walk.userData.tvScreen) { isGlass = true; glass = walk; break }
                const matRaw = (walk as THREE.Mesh).material
                const mats = Array.isArray(matRaw) ? matRaw : matRaw ? [matRaw] : []
                for (const mat of mats) {
                  const sm = mat as THREE.MeshStandardMaterial
                  if (sm?.userData?.isGlass) { isGlass = true; glass = walk; break }
                  if (sm?.color && sm.color.b > sm.color.r * 1.1 && sm.color.b > sm.color.g * 0.9) {
                    isGlass = true; glass = walk; break
                  }
                }
                if (isGlass) break
                walk = walk.parent
              }
              if (isGlass) {
                this.weaponSys.spawnImpact(this.scene, hit.point, undefined, { kind: 'glass', attachTo: glass })
              } else {
                this.weaponSys.spawnImpact(this.scene, hit.point, undefined, {
                  kind: 'world',
                  attachTo: hit.object
                })
              }
            } else {
              this.weaponSys.spawnImpact(this.scene, hit.point)
            }
          }
        }
      }

      // Camera shake from shot
      this.player.applyToCamera(this.camera)
      if (this.camShake > 0) {
        this.camera.position.x += (Math.random() - 0.5) * this.camShake * 0.15
        this.camera.position.y += (Math.random() - 0.5) * this.camShake * 0.1
        this.camShake = Math.max(0, this.camShake - dt * 4)
      }

      // Saves
      if (!this.leftHouseSaved && pz > 7.0) {
        this.leftHouseSaved = true
        saveSystem.save({
          checkpoint: 'left_house',
      stage: story.stage,
      objective: story.objective,
      flags: { ...story.flags },
          position: { x: px, y: this.player.position.y, z: pz },
          yaw: this.player.yaw,
          completed: { introSeen: true, leftHouse: true, reachedStreet: false }
        })
      }
      if (!this.streetSaved && pz > 10.0) {
        this.streetSaved = true
        saveSystem.save({
          checkpoint: 'street',
      stage: story.stage,
      objective: story.objective,
      flags: { ...story.flags },
          position: { x: px, y: this.player.position.y, z: pz },
          yaw: this.player.yaw,
          completed: { introSeen: true, leftHouse: true, reachedStreet: true }
        })
      }

      if (this.input.consumeInventory()) this.toggleInventory()
      // Pause only via HUD menu button – ESC is reserved for showing mouse
    } else if (this.state === 'intro' || this.state === 'menu' || this.state === 'settings') {
      this.camera.position.set(
        Math.sin(t * 0.1) * 0.4,
        1.7 + Math.sin(t * 0.15) * 0.05,
        4.6
      )
      this.camera.lookAt(0, 1.25, 0)
    }

    if (this.postFX) this.postFX.render()
    else this.renderer.render(this.scene, this.camera)
  }

  private onResize = () => {
    const w = window.innerWidth
    const h = window.innerHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    settings.applyToRenderer(this.renderer)
    this.postFX?.resize()
    this.orientation.update()
  }

  dispose() {
    this.running = false
    window.removeEventListener('resize', this.onResize)
    this.intro.destroy()
    this.menu.destroy()
    this.settingsPanel.destroy()
    this.hud.destroy()
    this.orientation.destroy()
    this.storyUI?.destroy()
    this.introVideo.destroy()
    this.tvVideo?.pause()
    if (this.tvVideo) {
      const src = this.tvVideo.currentSrc || this.tvVideo.src
      this.tvVideo.removeAttribute('src')
      this.tvVideo.load()
      if (src && src.startsWith('blob:')) {
        try { URL.revokeObjectURL(src) } catch { /* */ }
      }
      this.tvVideo = null
    }
    this.input.destroy()
    this.streamer?.destroy()
    this.hidePauseOverlay()
    this.hideInteractHint()
    this.hideStandHint()
    audio.stopAmbient()
    this.weaponSys.cancelAllFX()
    this.renderer.dispose()
  }
}
