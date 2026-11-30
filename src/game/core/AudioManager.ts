import { settings, GameSettings } from './Settings'

export type FootSurface = 'wood' | 'ceramic' | 'asphalt' | 'sidewalk' | 'concrete'

export class AudioManager {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private musicGain: GainNode | null = null
  private sfxGain: GainNode | null = null
  private ambientStarted = false
  private ambientNodes: AudioNode[] = []
  private footTimer = 0
  private lastFootVariant = 0
  private wasMoving = false
  private menuAudio: HTMLAudioElement | null = null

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
  }

  applyVolumes(s: GameSettings) {
    if (!this.master || !this.musicGain || !this.sfxGain) return
    this.master.gain.value = s.masterVolume
    this.musicGain.gain.value = s.musicVolume * 0.4
    this.sfxGain.gain.value = s.sfxVolume
  }

  private async resume() {
    this.ensure()
    if (this.ctx?.state === 'suspended') await this.ctx.resume()
  }

  /** Keep Web Audio's listener aligned with the first-person camera. */
  updateListener(x: number, y: number, z: number, yaw: number, pitch: number) {
    this.ensure()
    if (!this.ctx) return
    const listener = this.ctx.listener
    const t = this.ctx.currentTime
    const forwardX = -Math.sin(yaw) * Math.cos(pitch)
    const forwardY = Math.sin(pitch)
    const forwardZ = -Math.cos(yaw) * Math.cos(pitch)
    const set = (param: AudioParam, value: number) => param.setTargetAtTime(value, t, 0.035)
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


  /** Soft violin for intro/menu screens */

  private crowdNodes: { filter: BiquadFilterNode; gain: GainNode; osc: OscillatorNode[] } | null = null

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
      if (!this.menuAudio) {
        this.menuAudio = new Audio(`${import.meta.env.BASE_URL}assets/menu-music.mp3`)
        this.menuAudio.loop = true
        this.menuAudio.volume = 0.18
      }
      void this.menuAudio.play().catch(() => {})
    } catch { /* ignore */ }
  }

  stopMenuMusic() {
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
    const t = this.ctx.currentTime
    const makeOsc = (type: OscillatorType, freq: number, gain: number) => {
      const o = this.ctx!.createOscillator()
      o.type = type
      o.frequency.value = freq
      const g = this.ctx!.createGain()
      g.gain.value = gain
      o.connect(g)
      g.connect(this.musicGain!)
      o.start(t)
      this.ambientNodes.push(o, g)
      return g
    }
    makeOsc('sine', 55, 0.18)
    makeOsc('sine', 82.5, 0.1)
    makeOsc('triangle', 165, 0.035)
    const pad = makeOsc('sine', 220, 0.03)
    const lfo = this.ctx.createOscillator()
    lfo.frequency.value = 0.07
    const lfoG = this.ctx.createGain()
    lfoG.gain.value = 0.025
    lfo.connect(lfoG)
    lfoG.connect(pad.gain)
    lfo.start(t)
    this.ambientNodes.push(lfo, lfoG)
  }

  stopAmbient() {
    this.ambientNodes.forEach(n => {
      try {
        if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
          ;(n as OscillatorNode).stop()
        }
        n.disconnect()
      } catch { /* ignore */ }
    })
    this.ambientNodes = []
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

  /** Soft warning voice-like tone when approaching police */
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
    // Restart phase when starting to move so first step is immediate-ish
    if (!this.wasMoving) {
      this.footTimer = 0.08
      this.wasMoving = true
    }
    this.footTimer -= dt
    if (this.footTimer > 0) return
    // Interval depends on speed
    this.footTimer = running ? 0.28 : 0.42
    const volScale = running ? 1.2 : 1.0
    this.playFootstep(surface, volScale)
  }

  private playFootstep(surface: FootSurface, volScale: number) {
    this.ensure()
    if (!this.ctx || !this.sfxGain) return
    if (this.ctx.state === 'suspended') this.ctx.resume()
    const t = this.ctx.currentTime
    // Vary duration and filter per surface + variant
    this.lastFootVariant = (this.lastFootVariant + 1 + Math.floor(Math.random() * 2)) % 4
    const variant = this.lastFootVariant

    const cfg: Record<FootSurface, { dur: number; freq: number; q: number; type: BiquadFilterType; vol: number }> = {
      wood: { dur: 0.07, freq: 620 + variant * 35, q: 0.85, type: 'bandpass', vol: 0.27 },
      ceramic: { dur: 0.055, freq: 1050 + variant * 45, q: 1.0, type: 'bandpass', vol: 0.24 },
      asphalt: { dur: 0.085, freq: 250 + variant * 24, q: 0.55, type: 'lowpass', vol: 0.31 },
      sidewalk: { dur: 0.075, freq: 390 + variant * 28, q: 0.65, type: 'bandpass', vol: 0.27 },
      concrete: { dur: 0.08, freq: 310 + variant * 20, q: 0.5, type: 'lowpass', vol: 0.3 }
    }
    const c = cfg[surface]
    const bufferSize = Math.floor(this.ctx.sampleRate * c.dur)
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    // Layered noise envelope – less mechanical
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.exp(-i / (bufferSize * (0.18 + variant * 0.03)))
      const n = (Math.random() * 2 - 1) * 0.7 + Math.sin(i * (0.3 + variant * 0.05)) * 0.15
      data[i] = n * env
    }
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = c.type
    filter.frequency.value = c.freq
    filter.Q.value = c.q
    const g = this.ctx.createGain()
    const vol = c.vol * volScale * (0.85 + Math.random() * 0.3)
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + c.dur + 0.04)
    src.connect(filter)
    filter.connect(g)
    g.connect(this.sfxGain)
    src.start(t)

    // Low-frequency heel impact layered under the surface texture.
    const thump = this.ctx.createOscillator()
    thump.type = 'triangle'
    const thumpFreq: Record<FootSurface, number> = {
      wood: 112, ceramic: 155, asphalt: 88, sidewalk: 102, concrete: 94
    }
    thump.frequency.setValueAtTime(thumpFreq[surface] + variant * 3, t)
    const thumpGain = this.ctx.createGain()
    const impact = c.vol * volScale * 0.58
    thumpGain.gain.setValueAtTime(impact, t)
    thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11)
    thump.connect(thumpGain)
    thumpGain.connect(this.sfxGain)
    thump.start(t)
    thump.stop(t + 0.12)
  }

  private beep(freq: number, dur: number, vol: number, type: OscillatorType = 'sine') {
    this.ensure()
    if (!this.ctx || !this.sfxGain) return
    if (this.ctx.state === 'suspended') this.ctx.resume()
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

  private sirenOsc: OscillatorNode[] = []
  private sirenPanner: PannerNode | null = null
  private sirenInterval: number | null = null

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
    g.gain.value = 0.12
    const o1 = this.ctx.createOscillator()
    o1.type = 'sawtooth'
    o1.frequency.value = 680
    const o2 = this.ctx.createOscillator()
    o2.type = 'square'
    o2.frequency.value = 920
    o1.connect(g)
    o2.connect(g)
    g.connect(panner)
    panner.connect(this.sfxGain)
    o1.start()
    o2.start()
    this.sirenOsc = [o1, o2]
    this.sirenPanner = panner
    let up = true
    this.sirenInterval = window.setInterval(() => {
      if (!this.ctx) return
      const f = up ? 980 : 620
      up = !up
      try {
        o1.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08)
        o2.frequency.setTargetAtTime(f * 1.3, this.ctx.currentTime, 0.08)
      } catch { /* ignore */ }
      const pos = getPos()
      if (pos && this.sirenPanner) {
        this.sirenPanner.positionX.value = pos.x
        this.sirenPanner.positionY.value = pos.y + 1.5
        this.sirenPanner.positionZ.value = pos.z
      }
    }, 350) as unknown as number
  }

  stopSiren() {
    if (this.sirenInterval != null) {
      clearInterval(this.sirenInterval)
      this.sirenInterval = null
    }
    this.sirenOsc.forEach(o => { try { o.stop() } catch { /* */ } })
    this.sirenOsc = []
    this.sirenPanner = null
  }
}

export const audio = new AudioManager()
