export class InGameHUD {
  private root: HTMLDivElement
  private onMenu: () => void
  private fpsEl: HTMLDivElement

  constructor(container: HTMLElement, onMenu: () => void) {
    this.onMenu = onMenu
    this.root = document.createElement('div')
    this.root.className = 'in-game-hud hidden'
    this.root.innerHTML = `
      <button class="hud-menu-btn" type="button" aria-label="Menu" title="منو">
        <span class="hud-menu-icon">
          <span></span><span></span><span></span>
        </span>
        <span class="hud-menu-label">منو</span>
      </button>
    `
    container.appendChild(this.root)

    this.fpsEl = document.createElement('div')
    this.fpsEl.className = 'hud-fps'
    this.fpsEl.textContent = '— FPS'
    this.fpsEl.style.cssText = [
      'position:fixed',
      'top:12px',
      'right:14px',
      'z-index:220',
      'pointer-events:none',
      'font:700 13px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
      'letter-spacing:0.04em',
      'color:#e8f6ff',
      'background:rgba(6,10,18,0.55)',
      'border:1px solid rgba(180,220,255,0.35)',
      'border-radius:8px',
      'padding:6px 10px',
      'text-shadow:0 1px 2px rgba(0,0,0,.8)',
      'backdrop-filter:blur(6px)'
    ].join(';')
    container.appendChild(this.fpsEl)

    const btn = this.root.querySelector('.hud-menu-btn') as HTMLButtonElement
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      this.onMenu()
    })
  }

  show() {
    this.root.classList.remove('hidden')
    this.fpsEl.style.display = 'block'
  }

  hide() {
    this.root.classList.add('hidden')
  }

  setFps(fps: number) {
    this.fpsEl.textContent = fps + ' FPS'
  }

  destroy() {
    this.root.remove()
    this.fpsEl.remove()
  }
}
