import './style.css'
import { Game } from './game/Game'

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement
const loading = document.getElementById('loading-screen') as HTMLDivElement
const fill = document.getElementById('load-fill') as HTMLDivElement
const glow = document.getElementById('load-glow') as HTMLDivElement
const statusEl = document.getElementById('load-status') as HTMLParagraphElement
const pctEl = document.getElementById('load-pct') as HTMLParagraphElement
const nodes = Array.from(document.querySelectorAll('.load-node')) as HTMLElement[]

/** Smooth displayed progress — never jumps; eases toward target. */
let displayPct = 0
let targetPct = 0
let targetLabel = 'آغاز داستان…'
let animating = false

function paintProgress(p: number, label?: string) {
  const v = Math.max(0, Math.min(100, Math.round(p)))
  fill.style.width = `${v}%`
  glow.style.left = `${v}%`
  loading.querySelector('.load-timeline')?.setAttribute('aria-valuenow', String(v))
  pctEl.textContent = `${v}%`
  if (label) statusEl.textContent = label
  nodes.forEach((n) => {
    const at = Number(n.dataset.at || 0)
    n.classList.toggle('is-on', v >= at)
  })
}

function tickProgress() {
  animating = true
  const diff = targetPct - displayPct
  if (Math.abs(diff) < 0.2) {
    displayPct = targetPct
    paintProgress(displayPct, targetLabel)
    if (displayPct >= 100) {
      animating = false
      return
    }
  } else {
    // Ease: faster when far, slower near target — feels like a real timeline
    const step = Math.max(0.4, Math.abs(diff) * 0.09)
    displayPct += Math.sign(diff) * step
    paintProgress(displayPct, targetLabel)
  }
  requestAnimationFrame(tickProgress)
}

function setBootProgress(pct: number, label?: string) {
  if (pct < 0) {
    if (label) {
      targetLabel = label
      statusEl.textContent = label
    }
    return
  }
  targetPct = Math.max(targetPct, Math.min(100, pct))
  if (label) targetLabel = label
  if (!animating) tickProgress()
}

;(window as unknown as { __maniBootProgress?: typeof setBootProgress }).__maniBootProgress = setBootProgress

/** Preload intro video early so Start is not stuck waiting. */
function preloadIntroVideo() {
  try {
    const base = import.meta.env.BASE_URL || '/'
    const v = document.createElement('video')
    v.preload = 'auto'
    v.muted = true
    v.playsInline = true
    v.src = `${base}assets/intro.mp4`
    v.load()
    ;(window as unknown as { __maniIntroPreload?: HTMLVideoElement }).__maniIntroPreload = v
  } catch {
    /* ignore */
  }
}

async function bootstrap() {
  try {
    setBootProgress(3, 'راه‌اندازی موتور…')
    preloadIntroVideo()
    const game = new Game(canvas)
    setBootProgress(10, 'آماده‌سازی صحنه…')
    await game.init((p, label) => setBootProgress(p, label))
    setBootProgress(100, 'آماده')
    // Wait until the bar visually reaches 100
    await new Promise<void>((resolve) => {
      const check = () => {
        if (displayPct >= 99.5) resolve()
        else requestAnimationFrame(check)
      }
      check()
    })
    loading.classList.add('is-done')
    setTimeout(() => loading.remove(), 750)
    game.start()
  } catch (err) {
    console.error('Failed to start MANI:', err)
    statusEl.textContent = 'خطا در بارگذاری بازی'
    statusEl.style.color = '#e63946'
    loading.innerHTML += `<pre style="color:#aaa;font-size:12px;max-width:90vw;overflow:auto;margin-top:12px">${String(err)}</pre>`
  }
}

bootstrap()
