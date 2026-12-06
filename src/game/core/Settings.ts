import { detectDevice } from './Device'

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra'
export type SubtitleSize = 'small' | 'medium' | 'large'

export interface GameSettings {
  masterVolume: number
  musicVolume: number
  sfxVolume: number
  graphicsQuality: GraphicsQuality
  mouseSensitivity: number
  touchSensitivity: number
  fullscreen: boolean
  subtitleSize: SubtitleSize
  subtitlesEnabled: boolean
  highContrast: boolean
}

const DEFAULTS: GameSettings = {
  masterVolume: 0.8,
  musicVolume: 0.6,
  sfxVolume: 0.8,
  graphicsQuality: 'high',
  mouseSensitivity: 1.0,
  touchSensitivity: 1.0,
  fullscreen: false,
  subtitleSize: 'medium',
  subtitlesEnabled: true,
  highContrast: false
}

const STORAGE_KEY = 'mani-settings-v1'

export class SettingsManager {
  private settings: GameSettings
  private listeners: Array<(s: GameSettings) => void> = []

  constructor() {
    this.settings = this.load()
  }

  private load(): GameSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) {
        return { ...DEFAULTS, graphicsQuality: detectDevice() === 'mobile' ? 'low' : 'medium' }
      }
      const parsed = JSON.parse(raw) as Partial<GameSettings>
      const quality: GraphicsQuality[] = ['low', 'medium', 'high', 'ultra']
      const numberInRange = (value: unknown, fallback: number, min: number, max: number) =>
        typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback
      return {
        ...DEFAULTS,
        masterVolume: numberInRange(parsed.masterVolume, DEFAULTS.masterVolume, 0, 1),
        musicVolume: numberInRange(parsed.musicVolume, DEFAULTS.musicVolume, 0, 1),
        sfxVolume: numberInRange(parsed.sfxVolume, DEFAULTS.sfxVolume, 0, 1),
        graphicsQuality: quality.includes(parsed.graphicsQuality as GraphicsQuality)
          ? parsed.graphicsQuality as GraphicsQuality
          : (detectDevice() === 'mobile' ? 'medium' : DEFAULTS.graphicsQuality),
        mouseSensitivity: numberInRange(parsed.mouseSensitivity, DEFAULTS.mouseSensitivity, 0.3, 2.5),
        touchSensitivity: numberInRange(parsed.touchSensitivity, DEFAULTS.touchSensitivity, 0.3, 2.5),
        fullscreen: typeof parsed.fullscreen === 'boolean' ? parsed.fullscreen : false,
        subtitleSize: (['small', 'medium', 'large'] as SubtitleSize[]).includes(parsed.subtitleSize as SubtitleSize)
          ? parsed.subtitleSize as SubtitleSize
          : DEFAULTS.subtitleSize,
        subtitlesEnabled: typeof parsed.subtitlesEnabled === 'boolean' ? parsed.subtitlesEnabled : DEFAULTS.subtitlesEnabled,
        highContrast: typeof parsed.highContrast === 'boolean' ? parsed.highContrast : DEFAULTS.highContrast
      }
    } catch {
      return { ...DEFAULTS, graphicsQuality: detectDevice() === 'mobile' ? 'low' : 'medium' }
    }
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings))
    } catch (e) {
      console.warn('Could not save settings', e)
    }
  }

  get(): GameSettings {
    return { ...this.settings }
  }

  set<K extends keyof GameSettings>(key: K, value: GameSettings[K]) {
    this.settings[key] = value
    this.save()
    this.notify()
  }

  update(partial: Partial<GameSettings>) {
    Object.assign(this.settings, partial)
    this.save()
    this.notify()
  }

  reset() {
    this.settings = { ...DEFAULTS, graphicsQuality: detectDevice() === 'mobile' ? 'low' : 'medium' }
    this.save()
    this.notify()
  }

  onChange(cb: (s: GameSettings) => void) {
    this.listeners.push(cb)
  }

  private notify() {
    const snap = this.get()
    this.listeners.forEach(l => l(snap))
  }

  /** Apply quality-aware render resolution and shadow settings. Lower render
   * resolution is especially important on high-DPI displays: GPU work scales
   * with the square of the pixel ratio. */
  applyToRenderer(renderer: import('three').WebGLRenderer) {
    const q = this.settings.graphicsQuality
    const dpr = window.devicePixelRatio || 1
    const mobile = detectDevice() === 'mobile'
    // Cap DPR so high-DPI screens stay above 80 FPS without visible quality loss
    const pixelRatioCaps = {
      low: mobile ? 0.6 : 0.7,
      medium: mobile ? 0.75 : 0.9,
      high: mobile ? 0.9 : 1.0,
      ultra: mobile ? 1.0 : 1.15
    } satisfies Record<GraphicsQuality, number>

    renderer.setPixelRatio(Math.min(dpr, pixelRatioCaps[q]))
    // Shadows: desktop medium+ . Soft PCF on high/ultra; Basic on medium for FPS.
    renderer.shadowMap.enabled = !mobile && (q === 'medium' || q === 'high' || q === 'ultra')
    // THREE.BasicShadowMap = 0, PCFShadowMap = 1, PCFSoftShadowMap = 2
    renderer.shadowMap.type = (q === 'high' || q === 'ultra') ? 2 : 1
    renderer.shadowMap.autoUpdate = true
    renderer.setSize(window.innerWidth, window.innerHeight, false)
  }

  /** Shadow map resolution for the main directional light. */
  shadowMapSize(): number {
    const q = this.settings.graphicsQuality
    if (q === 'ultra') return 2048
    if (q === 'high') return 1024
    if (q === 'medium') return 512
    return 256
  }
}

export const settings = new SettingsManager()
