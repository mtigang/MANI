import { settings, GraphicsQuality, SubtitleSize } from '../core/Settings'

export class SettingsPanel {
  private root: HTMLDivElement
  private onBack: () => void

  constructor(container: HTMLElement, onBack: () => void) {
    this.onBack = onBack
    this.root = document.createElement('div')
    this.root.className = 'mani-ui settings-panel hidden'
    this.root.innerHTML = `
      <div class="ui-vignette"></div>
      <div class="settings-card">
        <h2 class="settings-title">Settings</h2>

        <div class="setting-row">
          <label>Master Volume <span id="val-master">80%</span></label>
          <input type="range" id="master" min="0" max="100" value="80" />
        </div>

        <div class="setting-row">
          <label>Music Volume <span id="val-music">60%</span></label>
          <input type="range" id="music" min="0" max="100" value="60" />
        </div>

        <div class="setting-row">
          <label>Sound Effects <span id="val-sfx">80%</span></label>
          <input type="range" id="sfx" min="0" max="100" value="80" />
        </div>

        <div class="setting-row">
          <label>Graphics Quality</label>
          <select id="graphics">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="ultra">Ultra</option>
          </select>
        </div>

        <div class="setting-row">
          <label>Mouse Sensitivity <span id="val-mouse">1.0</span></label>
          <input type="range" id="mouse" min="20" max="200" value="100" />
        </div>

        <div class="setting-row">
          <label>Touch Sensitivity <span id="val-touch">1.0</span></label>
          <input type="range" id="touch" min="20" max="200" value="100" />
        </div>

        <div class="setting-row">
          <label for="subtitle-size">اندازه زیرنویس</label>
          <select id="subtitle-size">
            <option value="small">کوچک</option>
            <option value="medium">متوسط</option>
            <option value="large">بزرگ</option>
          </select>
        </div>

        <div class="setting-row toggle-row">
          <label>نمایش زیرنویس</label>
          <div class="toggle" id="subtitles-enabled" role="switch" aria-checked="true"></div>
        </div>

        <div class="setting-row toggle-row">
          <label>حالت کنتراست بالا</label>
          <div class="toggle" id="high-contrast" role="switch" aria-checked="false"></div>
        </div>

        <div class="setting-row toggle-row">
          <label>Fullscreen</label>
          <div class="toggle" id="fullscreen" role="switch" aria-checked="false"></div>
        </div>

        <div class="settings-actions">
          <button class="mani-btn" id="reset" type="button">Reset Settings</button>
          <button class="mani-btn primary" id="back" type="button">Back to Main Menu</button>
        </div>
      </div>
    `
    container.appendChild(this.root)
    this.bind()
    this.syncFromSettings()
  }

  private bind() {
    const master = this.root.querySelector('#master') as HTMLInputElement
    const music = this.root.querySelector('#music') as HTMLInputElement
    const sfx = this.root.querySelector('#sfx') as HTMLInputElement
    const graphics = this.root.querySelector('#graphics') as HTMLSelectElement
    const mouse = this.root.querySelector('#mouse') as HTMLInputElement
    const touch = this.root.querySelector('#touch') as HTMLInputElement
    const fullscreen = this.root.querySelector('#fullscreen') as HTMLDivElement
    const subtitleSize = this.root.querySelector('#subtitle-size') as HTMLSelectElement
    const subtitlesEnabled = this.root.querySelector('#subtitles-enabled') as HTMLDivElement
    const highContrast = this.root.querySelector('#high-contrast') as HTMLDivElement
    const resetBtn = this.root.querySelector('#reset') as HTMLButtonElement
    const backBtn = this.root.querySelector('#back') as HTMLButtonElement

    master.addEventListener('input', () => {
      const v = Number(master.value) / 100
      settings.set('masterVolume', v)
      this.root.querySelector('#val-master')!.textContent = `${master.value}%`
    })
    music.addEventListener('input', () => {
      const v = Number(music.value) / 100
      settings.set('musicVolume', v)
      this.root.querySelector('#val-music')!.textContent = `${music.value}%`
    })
    sfx.addEventListener('input', () => {
      const v = Number(sfx.value) / 100
      settings.set('sfxVolume', v)
      this.root.querySelector('#val-sfx')!.textContent = `${sfx.value}%`
    })
    graphics.addEventListener('change', () => {
      settings.set('graphicsQuality', graphics.value as GraphicsQuality)
    })
    mouse.addEventListener('input', () => {
      const v = Number(mouse.value) / 100
      settings.set('mouseSensitivity', v)
      this.root.querySelector('#val-mouse')!.textContent = v.toFixed(1)
    })
    touch.addEventListener('input', () => {
      const v = Number(touch.value) / 100
      settings.set('touchSensitivity', v)
      this.root.querySelector('#val-touch')!.textContent = v.toFixed(1)
    })
    subtitleSize.addEventListener('change', () => {
      settings.set('subtitleSize', subtitleSize.value as SubtitleSize)
      this.applyAccessibilitySettings()
    })
    subtitlesEnabled.addEventListener('click', () => {
      const next = !settings.get().subtitlesEnabled
      settings.set('subtitlesEnabled', next)
      subtitlesEnabled.classList.toggle('on', next)
      subtitlesEnabled.setAttribute('aria-checked', String(next))
      this.applyAccessibilitySettings()
    })
    highContrast.addEventListener('click', () => {
      const next = !settings.get().highContrast
      settings.set('highContrast', next)
      highContrast.classList.toggle('on', next)
      highContrast.setAttribute('aria-checked', String(next))
      this.applyAccessibilitySettings()
    })
    fullscreen.addEventListener('click', () => {
      const next = !settings.get().fullscreen
      settings.set('fullscreen', next)
      fullscreen.classList.toggle('on', next)
      fullscreen.setAttribute('aria-checked', String(next))
      this.applyFullscreen(next)
    })
    resetBtn.addEventListener('click', () => {
      settings.reset()
      this.syncFromSettings()
    })
    backBtn.addEventListener('click', () => this.onBack())
  }

  private applyFullscreen(on: boolean) {
    if (on) {
      document.documentElement.requestFullscreen?.().catch(() => {
        settings.set('fullscreen', false)
        this.syncFromSettings()
      })
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.()
    }
  }

  private syncFromSettings() {
    const s = settings.get()
    const master = this.root.querySelector('#master') as HTMLInputElement
    const music = this.root.querySelector('#music') as HTMLInputElement
    const sfx = this.root.querySelector('#sfx') as HTMLInputElement
    const graphics = this.root.querySelector('#graphics') as HTMLSelectElement
    const mouse = this.root.querySelector('#mouse') as HTMLInputElement
    const touch = this.root.querySelector('#touch') as HTMLInputElement
    const fullscreen = this.root.querySelector('#fullscreen') as HTMLDivElement
    const subtitleSize = this.root.querySelector('#subtitle-size') as HTMLSelectElement
    const subtitlesEnabled = this.root.querySelector('#subtitles-enabled') as HTMLDivElement
    const highContrast = this.root.querySelector('#high-contrast') as HTMLDivElement

    master.value = String(Math.round(s.masterVolume * 100))
    music.value = String(Math.round(s.musicVolume * 100))
    sfx.value = String(Math.round(s.sfxVolume * 100))
    graphics.value = s.graphicsQuality
    mouse.value = String(Math.round(s.mouseSensitivity * 100))
    touch.value = String(Math.round(s.touchSensitivity * 100))
    fullscreen.classList.toggle('on', s.fullscreen)
    fullscreen.setAttribute('aria-checked', String(s.fullscreen))
    subtitleSize.value = s.subtitleSize
    subtitlesEnabled.classList.toggle('on', s.subtitlesEnabled)
    subtitlesEnabled.setAttribute('aria-checked', String(s.subtitlesEnabled))
    highContrast.classList.toggle('on', s.highContrast)
    highContrast.setAttribute('aria-checked', String(s.highContrast))
    this.applyAccessibilitySettings()

    this.root.querySelector('#val-master')!.textContent = `${master.value}%`
    this.root.querySelector('#val-music')!.textContent = `${music.value}%`
    this.root.querySelector('#val-sfx')!.textContent = `${sfx.value}%`
    this.root.querySelector('#val-mouse')!.textContent = s.mouseSensitivity.toFixed(1)
    this.root.querySelector('#val-touch')!.textContent = s.touchSensitivity.toFixed(1)
  }

  private applyAccessibilitySettings() {
    const s = settings.get()
    const root = document.documentElement
    root.style.setProperty('--subtitle-font-size',
      s.subtitleSize === 'small' ? '0.85rem' : s.subtitleSize === 'large' ? '1.35rem' : '1.05rem')
    root.classList.toggle('subtitles-disabled', !s.subtitlesEnabled)
    root.classList.toggle('accessibility-high-contrast', s.highContrast)
  }

  show() {
    this.syncFromSettings()
    this.root.classList.remove('hidden')
  }

  hide() {
    this.root.classList.add('hidden')
  }

  destroy() {
    this.root.remove()
  }
}
