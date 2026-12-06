import { settings, GameSettings } from './Settings'

export type FootSurface = 'wood' | 'ceramic' | 'asphalt' | 'sidewalk' | 'concrete'

/** Pre-built footstep noise buffers: surface -> variants */
type FootCache = Map<FootSurface, AudioBuffer[]>

export class AudioManager {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private musicGain: GainNode | null = null
  private sfxGain: GainNode | null = null
  private ambientStarted = false
  private ambientNodes: AudioNode[] = []
  private ambientBus: GainNode | null = null
  private footTimer = 0
  private lastFootVariant = 0
  private wasMoving = false
  private menuAudio: HTMLAudioElement | null = null
  private menuWanted = false

  /** Decoded one-shot SFX (pistol etc.) */
  private bufferCache = new Map<string, AudioBuffer>()
  private bufferLoading = new Map<string, Promise<AudioBuffer | null>>()
  private footCache: FootCache | null = null

  /** Throttle 3D listener updates (listener is expensive on some mobile browsers). */
  private listenerAccum = 0
  private lastListener = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }

  private crowdNodes: { filter: BiquadFilterNode; gain: GainNode; osc: OscillatorNode[] } | null = null
  private sirenOsc: OscillatorNode[] = []
  private sirenPanner: PannerNode | null = null
  private sirenInterval: number | null = null

  constructor() {
    settings.onChange(s => this.applyVolumes(s))
  }

  private ensure() {
    if (this.ctx) return
    const Ctx = window.AudioContext || (window as any).webkitAudioContext
    if (!Ctx) return
    this.ctx = new Ctx()
    this.master = this.ctx.createGain()
    this.musicGain = this.ctx.createGain()
    this.sfxGain = this.ctx.createGain()
    this.musicGain.connect(this.master)
    this.sfxGain.connect(this.master)
    this.master.connect(this.ctx.destination)
    this.applyVolumes(settings.get())
    // Warm common SFX without blocking the main thread
    void this.preloadBuffer('sfx/pistol-shot.mp3')
    void this.preloadBuffer('sfx/dialogue/saman_line1.mp3')
    void this.preloadBuffer('sfx/dialogue/saman_line2.mp3')
    void this.preloadBuffer('sfx/dialogue/mani_line1.mp3')
  }

  applyVolumes(s: GameSettings) {
    if (!this.master || !this.musicGain || !this.sfxGain) return
    this.master.gain.value = s.masterVolume
    this.musicGain.gain.value = s.musicVolume * 0.4
    this.sfxGain.gain.value = s.sfxVolume
    this.setMenuMusicVolume(s.musicVolume)
  }

  private async resume() {
    this.ensure()
    if (this.ctx?.state === 'suspended') await this.ctx.resume()
  }

  /** Decode once and cache. Safe to call many times. */
  private async preloadBuffer(relPath: string): Promise<AudioBuffer | null> {
    this.ensure()
    if (!this.ctx) return null
    if (this.bufferCache.has(relPath)) return this.bufferCache.get(relPath)!
    const pending = this.bufferLoading.get(relPath)
    if (pending) return pending
    const job = (async () => {
      try {
        const url = `${import.meta.env.BASE_URL}assets/${relPath}`
        const res = await fetch(url)
        if (!res.ok) return null
        const arr = await res.arrayBuffer()
        const buf = await this.ctx!.decodeAudioData(arr.slice(0))
        this.bufferCache.set(relPath, buf)
        return buf
      } catch {
        return null
      } finally {
        this.bufferLoading.delete(relPath)
      }
    })()
    this.bufferLoading.set(relPath, job)
    return job
  }

  /** Play a decoded buffer through the SFX bus. Overlap-safe (no cloneNode). */
  private playBuffer(buf: AudioBuffer, volume = 1, rate = 1) {
    if (!this.ctx || !this.sfxGain) return
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    const t = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = rate
    const g = this.ctx.createGain()
    const v = Math.max(0.001, volume)
    g.gain.setValueAtTime(v, t)
    src.connect(g)
    g.connect(this.sfxGain)
    src.start(t)
    // Drop nodes after end – no manual dispose needed for BufferSource
    src.onended = () => {
      try { src.disconnect(); g.disconnect() } catch { /* */ }
    }
  }

  /** Pistol one-shot from uploaded asset (pre-decoded). */
  playPistolShot() {
    this.ensure()
    if (this.ctx?.state === 'suspended') void this.ctx.resume()
    const cached = this.bufferCache.get('sfx/pistol-shot.mp3')
    if (cached) {
      // Slight rate variance so rapid fire does not sound robotic
      const rate = 0.96 + Math.random() * 0.08
      this.playBuffer(cached, 0.9, rate)
      return
    }
    void this.preloadBuffer('sfx/pistol-shot.mp3').then((buf) => {
      if (buf) this.playBuffer(buf, 0.9, 0.98 + Math.random() * 0.04)
    })
  }

  private dialogueSrc: AudioBufferSourceNode | null = null
  private dialogueGen = 0

  /** Play a pre-baked dialogue line (MP3 under assets/). Stops previous line.
   *  Resolves when the line fully finishes (or fails to load). */
  async playDialogue(relPath: string, volume = 1.0): Promise<void> {
    this.ensure()
    if (this.ctx?.state === 'suspended') await this.ctx.resume()
    // Stop previous without resolving its waiter via a generation counter
    const gen = (this.dialogueGen = (this.dialogueGen || 0) + 1)
    if (this.dialogueSrc) {
      try { this.dialogueSrc.onended = null } catch { /* */ }
      try { this.dialogueSrc.stop() } catch { /* */ }
      this.dialogueSrc = null
    }
    const buf = await this.preloadBuffer(relPath)
    if (!buf || !this.ctx || !this.sfxGain) {
      // Still wait a short beat so subtitle is readable if audio missing
      await new Promise((r) => setTimeout(r, 2500))
      return
    }
    if (gen !== this.dialogueGen) return // superseded
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    const g = this.ctx.createGain()
    // Dialogue slightly louder than general SFX so lines are clear
    g.gain.value = Math.min(1.5, volume * 1.25)
    src.connect(g)
    g.connect(this.sfxGain)
    src.start()
    this.dialogueSrc = src
    const durMs = Math.ceil(buf.duration * 1000) + 200 // pad so last syllable is heard
    await new Promise<void>((resolve) => {
      let done = false
      const finish = () => {
        if (done) return
        done = true
        if (this.dialogueSrc === src) this.dialogueSrc = null
        resolve()
      }
      src.onended = finish
      // Hard fallback in case onended never fires on some browsers
      setTimeout(finish, durMs + 400)
    })
  }

  stopDialogue() {
    if (this.dialogueSrc) {
      try { this.dialogueSrc.stop() } catch { /* */ }
      this.dialogueSrc = null
    }
  }

  /** Keep Web Audio's listener aligned with the first-person camera (throttled). */
  updateListener(x: number, y: number, z: number, yaw: number, pitch: number, dt = 0.016) {
    this.ensure()
    if (!this.ctx) return
    this.listenerAccum += dt
    const moved =
      Math.abs(x - this.lastListener.x) + Math.abs(z - this.lastListener.z) +
      Math.abs(yaw - this.lastListener.yaw) > 0.002
    if (this.listenerAccum < 0.05 && !moved) return
    this.listenerAccum = 0
    this.lastListener = { x, y, z, yaw, pitch }

    const listener = this.ctx.listener
    const t = this.ctx.currentTime
    const forwardX = -Math.sin(yaw) * Math.cos(pitch)
    const forwardY = Math.sin(pitch)
    const forwardZ = -Math.cos(yaw) * Math.cos(pitch)
    const set = (param: AudioParam, value: number) => param.setTargetAtTime(value, t, 0.04)
    set(listener.positionX, x)
    set(listener.positionY, y)
    set(listener.positionZ, z)
    set(listener.forwardX, forwardX)
    set(listener.forwardY, forwardY)
    set(listener.forwardZ, forwardZ)
    set(listener.upX, 0)
    set(listener.upY, 1)
    set(listener.upZ, 0)
  }

  /** Positional protest murmur – louder near plaza, lowpassed when far */
  updateCrowdAmbience(px: number, pz: number, cx: number, cz: number) {
    this.ensure()
    if (!this.ctx || !this.sfxGain) return
    const dist = Math.hypot(px - cx, pz - cz)
    const near = Math.max(0, 1 - dist / 42)
    if (!this.crowdNodes) {
      const filter = this.ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 800
      const gain = this.ctx.createGain()
      gain.gain.value = 0
      const oscs: OscillatorType[] = ['sawtooth', 'triangle', 'sine']
      const osc: OscillatorNode[] = []
      for (let i = 0; i < 3; i++) {
        const o = this.ctx.createOscillator()
        o.type = oscs[i]
        o.frequency.value = 90 + i * 40
        const g = this.ctx.createGain()
        g.gain.value = 0.04 + i * 0.02
        o.connect(g)
        g.connect(filter)
        o.start()
        osc.push(o)
      }
      filter.connect(gain)
      gain.connect(this.sfxGain)
      this.crowdNodes = { filter, gain, osc }
    }
    const t = this.ctx.currentTime
    this.crowdNodes.gain.gain.setTargetAtTime(near * 0.22 * (this.sfxGain.gain.value > 0 ? 1 : 0), t, 0.2)
    this.crowdNodes.filter.frequency.setTargetAtTime(400 + near * 1800, t, 0.25)
  }

  stopCrowdAmbience() {
    if (!this.crowdNodes) return
    try {
      this.crowdNodes.osc.forEach((o) => o.stop())
    } catch { /* */ }
    this.crowdNodes = null
  }

  playMenuMusic() {
    try {
      this.menuWanted = true
      if (!this.menuAudio) {
        this.menuAudio = new Audio(`${import.meta.env.BASE_URL}assets/menu-music.mp3`)
        this.menuAudio.loop = true
        this.menuAudio.preload = 'auto'
        this.menuAudio.load()
        this.setMenuMusicVolume(settings.get().musicVolume)
      }
      void this.menuAudio.play().then(() => {
        if (!this.menuWanted) {
          this.menuAudio?.pause()
        }
      }).catch(() => {})
    } catch { /* ignore */ }
  }

  stopMenuMusic() {
    this.menuWanted = false
    if (this.menuAudio) {
      this.menuAudio.pause()
      this.menuAudio.currentTime = 0
    }
  }

  setMenuMusicVolume(v: number) {
    if (this.menuAudio) this.menuAudio.volume = Math.max(0, Math.min(1, v * 0.22))
  }

  async startAmbient() {
    await this.resume()
    if (!this.ctx || !this.musicGain || this.ambientStarted) return
    this.ambientStarted = true
    this.ambientBus = this.ctx.createGain()
    this.ambientBus.gain.value = 1
    this.ambientBus.connect(this.musicGain)
    const t = this.ctx.currentTime
    const makeOsc = (type: OscillatorType, freq: number, gain: number) => {
      const o = this.ctx!.createOscillator()
      o.type = type
      o.frequency.value = freq
      const g = this.ctx!.createGain()
      g.gain.value = gain
      o.connect(g)
      g.connect(this.ambientBus!)
      o.start(t)
      this.ambientNodes.push(o, g)
      return g
    }
    makeOsc('sine', 55, 0.18)
    makeOsc('sine', 82.5, 0.1)
    makeOsc('triangle', 110, 0.06)
  }

  setAmbientVolume(v: number) {
    if (this.ambientBus) this.ambientBus.gain.value = Math.max(0, Math.min(1, v))
  }

  setCrowdVolume(v: number) {
    if (this.crowdNodes) {
      this.crowdNodes.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) * 0.22, this.ctx?.currentTime ?? 0, 0.05)
    }
  }

  /** Two low sine pulses — no asset file. */
  playHeartbeat() {
    void this.resume().then(() => {
      if (!this.ctx || !this.sfxGain) return
      const pulse = (at: number) => {
        const o = this.ctx!.createOscillator()
        o.type = 'sine'
        o.frequency.value = 60
        const g = this.ctx!.createGain()
        const t0 = this.ctx!.currentTime + at
        g.gain.setValueAtTime(0, t0)
        g.gain.linearRampToValueAtTime(0.35, t0 + 0.01)
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09)
        o.connect(g)
        g.connect(this.sfxGain!)
        o.start(t0)
        o.stop(t0 + 0.1)
      }
      pulse(0)
      pulse(0.45)
    })
  }

  stopAmbient() {
    for (const n of this.ambientNodes) {
      try {
        if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
          (n as OscillatorNode).stop()
        }
        n.disconnect()
      } catch { /* */ }
    }
    this.ambientNodes = []
    try { this.ambientBus?.disconnect() } catch { /* */ }
    this.ambientBus = null
    this.ambientStarted = false
  }

  playClick() { this.beep(660, 0.12, 0.12) }
  playDoor() {
    this.beep(180, 0.25, 0.18, 'triangle')
    setTimeout(() => this.beep(140, 0.2, 0.12, 'triangle'), 80)
  }
  playStand() {
    this.beep(220, 0.08, 0.1)
    setTimeout(() => this.beep(280, 0.1, 0.08), 60)
  }
  playJump() {
    this.beep(320, 0.08, 0.1, 'square')
    setTimeout(() => this.beep(420, 0.1, 0.07, 'square'), 50)
  }

  playPoliceWarn() {
    this.beep(340, 0.15, 0.14, 'sawtooth')
    setTimeout(() => this.beep(280, 0.2, 0.12, 'sawtooth'), 120)
    setTimeout(() => this.beep(300, 0.25, 0.1, 'triangle'), 280)
  }

  updateFootsteps(dt: number, moving: boolean, running: boolean, surface: FootSurface) {
    if (!moving) {
      this.footTimer = 0
      this.wasMoving = false
      return
    }
    if (!this.wasMoving) {
      this.footTimer = 0.08
      this.wasMoving = true
    }
    this.footTimer -= dt
    if (this.footTimer > 0) return
    this.footTimer = running ? 0.28 : 0.42
    const volScale = running ? 1.2 : 1.0
    this.playFootstep(surface, volScale)
  }

  /** Pre-generate surface-specific one-shots once; keep per-step work minimal. */
  private ensureFootCache() {
    if (this.footCache || !this.ctx) return
    const cfg: Record<FootSurface, { dur: number; tone: number; thump: number }> = {
      wood: { dur: 0.07, tone: 620, thump: 112 },
      ceramic: { dur: 0.055, tone: 1050, thump: 155 },
      asphalt: { dur: 0.085, tone: 250, thump: 88 },
      sidewalk: { dur: 0.075, tone: 390, thump: 102 },
      concrete: { dur: 0.08, tone: 310, thump: 94 }
    }
    this.footCache = new Map()
    for (const surface of Object.keys(cfg) as FootSurface[]) {
      const variants: AudioBuffer[] = []
      const c = cfg[surface]
      for (let variant = 0; variant < 4; variant++) {
        const length = Math.max(1, Math.floor(this.ctx.sampleRate * c.dur))
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate)
        const data = buffer.getChannelData(0)
        const tone = c.tone * (0.96 + variant * 0.025)
        const thump = c.thump * (0.97 + variant * 0.02)
        for (let i = 0; i < length; i++) {
          const t = i / this.ctx.sampleRate
          const env = Math.exp(-i / (length * (0.18 + variant * 0.03)))
          const noise = (Math.random() * 2 - 1) * 0.55
          data[i] = (noise
            + Math.sin(2 * Math.PI * tone * t) * 0.24
            + Math.sin(2 * Math.PI * thump * t) * 0.2) * env
        }
        variants.push(buffer)
      }
      this.footCache.set(surface, variants)
    }
  }

  private playFootstep(surface: FootSurface, volScale: number) {
    this.ensure()
    if (!this.ctx || !this.sfxGain) return
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    this.ensureFootCache()
    const variants = this.footCache?.get(surface)
    if (!variants?.length) return

    this.lastFootVariant = (this.lastFootVariant + 1 + Math.floor(Math.random() * 2)) % variants.length
    const src = this.ctx.createBufferSource()
    const gain = this.ctx.createGain()
    const volume: Record<FootSurface, number> = {
      wood: 0.27, ceramic: 0.24, asphalt: 0.31, sidewalk: 0.27, concrete: 0.3
    }
    const t = this.ctx.currentTime
    src.buffer = variants[this.lastFootVariant]
    gain.gain.setValueAtTime(volume[surface] * volScale * (0.85 + Math.random() * 0.3), t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + src.buffer.duration + 0.025)
    src.connect(gain)
    gain.connect(this.sfxGain)
    src.start(t)
    src.onended = () => {
      try { src.disconnect(); gain.disconnect() } catch { /* */ }
    }
  }

  private beep(freq: number, dur: number, vol: number, type: OscillatorType = 'sine') {
    this.ensure()
    if (!this.ctx || !this.sfxGain) return
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    const t = this.ctx.currentTime
    const o = this.ctx.createOscillator()
    o.type = type
    o.frequency.value = freq
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g)
    g.connect(this.sfxGain)
    o.start(t)
    o.stop(t + dur + 0.02)
  }

  async playSiren(getPos: () => { x: number; y: number; z: number }) {
    await this.resume()
    if (!this.ctx || !this.sfxGain) return
    this.stopSiren()
    const panner = this.ctx.createPanner()
    panner.panningModel = 'HRTF'
    panner.distanceModel = 'inverse'
    panner.refDistance = 4
    panner.maxDistance = 60
    panner.rolloffFactor = 1.2
    const g = this.ctx.createGain()
    g.gain.value = 0.28
    const o1 = this.ctx.createOscillator()
    o1.type = 'sawtooth'
    o1.frequency.value = 680
    const o2 = this.ctx.createOscillator()
    o2.type = 'sawtooth'
    o2.frequency.value = 860
    o1.connect(g)
    o2.connect(g)
    g.connect(panner)
    panner.connect(this.sfxGain)
    o1.start()
    o2.start()
    this.sirenOsc = [o1, o2]
    this.sirenPanner = panner
    let flip = false
    this.sirenInterval = window.setInterval(() => {
      if (!this.ctx || !this.sirenPanner) return
      flip = !flip
      o1.frequency.setTargetAtTime(flip ? 720 : 640, this.ctx.currentTime, 0.08)
      o2.frequency.setTargetAtTime(flip ? 900 : 800, this.ctx.currentTime, 0.08)
      const p = getPos()
      this.sirenPanner.positionX.setValueAtTime(p.x, this.ctx.currentTime)
      this.sirenPanner.positionY.setValueAtTime(p.y, this.ctx.currentTime)
      this.sirenPanner.positionZ.setValueAtTime(p.z, this.ctx.currentTime)
    }, 420)
  }

  stopSiren() {
    if (this.sirenInterval != null) {
      clearInterval(this.sirenInterval)
      this.sirenInterval = null
    }
    for (const o of this.sirenOsc) {
      try { o.stop(); o.disconnect() } catch { /* */ }
    }
    this.sirenOsc = []
    if (this.sirenPanner) {
      try { this.sirenPanner.disconnect() } catch { /* */ }
      this.sirenPanner = null
    }
  }
}

export const audio = new AudioManager()
