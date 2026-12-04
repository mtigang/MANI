export class InGameHUD {
  private root: HTMLDivElement
  private fpsEl: HTMLSpanElement
  private crosshair: HTMLDivElement
  private bloom = 0

  constructor(container: HTMLElement, _onMenu?: () => void) {
    this.root = document.createElement('div')
    this.root.className = 'in-game-hud hidden'
    this.root.innerHTML = `
      <div class="crosshair" aria-hidden="true">
        <span class="ch-h"></span>
        <span class="ch-v"></span>
        <span class="ch-dot"></span>
      </div>
      <div class="hud-fps"><span data-fps>60</span> FPS</div>
    `
    container.appendChild(this.root)
    this.fpsEl = this.root.querySelector('[data-fps]') as HTMLSpanElement
    this.crosshair = this.root.querySelector('.crosshair') as HTMLDivElement

    if (!document.getElementById('mani-crosshair-style')) {
      const style = document.createElement('style')
      style.id = 'mani-crosshair-style'
      style.textContent = `
        .in-game-hud { position:absolute; inset:0; pointer-events:none; z-index:150; }
        .in-game-hud.hidden { display:none; }
        .hud-fps {
          position:absolute; top:12px; left:14px;
          font:600 13px/1 Tahoma,system-ui,sans-serif; color:rgba(240,240,245,.75);
          text-shadow:0 1px 4px rgba(0,0,0,.5);
        }
        .crosshair {
          position:absolute; left:50%; top:50%;
          width:22px; height:22px; transform:translate(-50%,-50%);
          opacity:.92; transition: opacity .15s ease;
        }
        .crosshair .ch-h, .crosshair .ch-v {
          position:absolute; background:rgba(245,245,250,.9);
          box-shadow:0 0 2px rgba(0,0,0,.55);
        }
        .crosshair .ch-h {
          left:50%; top:50%; width:14px; height:2px;
          transform:translate(-50%,-50%);
        }
        .crosshair .ch-v {
          left:50%; top:50%; width:2px; height:14px;
          transform:translate(-50%,-50%);
        }
        .crosshair .ch-dot {
          position:absolute; left:50%; top:50%;
          width:3px; height:3px; border-radius:50%;
          background:rgba(230,57,70,.95);
          transform:translate(-50%,-50%);
        }
        .interact-hint-soft {
          position:absolute; bottom:12%; left:50%; transform:translateX(-50%);
          background:rgba(8,10,16,.62); backdrop-filter:blur(12px);
          border:1px solid rgba(255,255,255,.12); border-radius:14px;
          padding:11px 26px; color:#f4f4f8;
          font:500 0.95rem/1.4 Tahoma,"Segoe UI",system-ui,sans-serif;
          letter-spacing:0.02em; pointer-events:none; z-index:160;
          box-shadow:0 8px 28px rgba(0,0,0,.28);
          transition: opacity .2s ease, transform .2s ease;
        }
      `
      document.head.appendChild(style)
    }
  }

  show() { this.root.classList.remove('hidden') }
  hide() { this.root.classList.add('hidden') }

  setFps(n: number) { this.fpsEl.textContent = String(n) }

  /** amount 0..1 — expands gap like a real FPS crosshair kick */
  kick(amount: number) {
    this.bloom = Math.min(1.4, this.bloom + amount)
  }

  update(dt: number) {
    if (this.bloom > 0) {
      this.bloom = Math.max(0, this.bloom - dt * 3.2)
    }
    const gap = 5 + this.bloom * 10
    const len = 7 + this.bloom * 2
    const h = this.crosshair.querySelector('.ch-h') as HTMLElement
    const v = this.crosshair.querySelector('.ch-v') as HTMLElement
    if (h) {
      h.style.width = `${len * 2 + gap}px`
      h.style.height = '2px'
    }
    if (v) {
      v.style.height = `${len * 2 + gap}px`
      v.style.width = '2px'
    }
  }

  setCrosshairVisible(v: boolean) {
    this.crosshair.style.opacity = v ? '0.92' : '0'
  }

  destroy() { this.root.remove() }
}
