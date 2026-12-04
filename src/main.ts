import './style.css'
import { Game } from './game/Game'

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement
const loading = document.getElementById('loading-screen') as HTMLDivElement
const fill = document.getElementById('load-fill') as HTMLDivElement
const glow = document.getElementById('load-glow') as HTMLDivElement
const statusEl = document.getElementById('load-status') as HTMLParagraphElement
const pctEl = document.getElementById('load-pct') as HTMLParagraphElement
const nodes = Array.from(document.querySelectorAll('.load-node')) as HTMLElement[]

/** Smooth boot bar: eases to target, never freezes, never snaps 30→99. */
let displayPct = 0
let targetPct = 0
let targetLabel = 'آغاز داستان…'
let lastTargetAt = performance.now()
let finished = false

function paint(p: number, label?: string) {
  const v = Math.max(0, Math.min(100, p))
  fill.style.width = `${v.toFixed(1)}%`
  glow.style.left = `${v.toFixed(1)}%`
  loading.querySelector('.load-timeline')?.setAttribute('aria-valuenow', String(Math.round(v)))
  pctEl.textContent = `${Math.round(v)}%`
  if (label) statusEl.textContent = label
  nodes.forEach((n) => {
    const at = Number(n.dataset.at || 0)
    n.classList.toggle('is-on', v >= at - 0.5)
  })
}

function frame() {
  if (finished && displayPct >= 99.9) {
    displayPct = 100
    paint(100, targetLabel)
    return
  }

  const now = performance.now()
  // Soft crawl while a long stage is running so the bar never "sticks"
  if (!finished && targetPct < 99 && now - lastTargetAt > 400) {
    const ceiling = Math.min(targetPct + 6, 97)
    if (displayPct < ceiling - 0.3) {
      targetPct = Math.max(targetPct, Math.min(ceiling, displayPct + 1.2))
    }
  }

  const diff = targetPct - displayPct
  if (Math.abs(diff) < 0.08) {
    displayPct = targetPct
  } else {
    // Fast ease — feels live, not stuck
    const step = Math.max(0.55, Math.abs(diff) * 0.14)
    displayPct += Math.sign(diff) * Math.min(step, Math.abs(diff))
  }
  paint(displayPct, targetLabel)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

function setBootProgress(pct: number, label?: string) {
  if (pct < 0) {
    if (label) {
      targetLabel = label
      statusEl.textContent = label
    }
    return
  }
  const next = Math.max(0, Math.min(100, pct))
  // Always allow forward motion; never lock at a plateau
  if (next >= targetPct) {
    targetPct = next
    lastTargetAt = performance.now()
  }
  if (label) targetLabel = label
}

;(window as unknown as { __maniBootProgress?: typeof setBootProgress }).__maniBootProgress = setBootProgress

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
  } catch { /* ignore */ }
}

function preloadTvFootage() {
  try {
    const base = import.meta.env.BASE_URL || '/'
    const v = document.createElement('video')
    v.preload = 'auto'
    v.muted = true
    v.playsInline = true
    v.src = `${base}assets/tv/television-footage.mp4`
    v.load()
    ;(window as unknown as { __maniTvPreload?: HTMLVideoElement }).__maniTvPreload = v
  } catch { /* ignore */ }
}

async function bootstrap() {
  try {
    setBootProgress(4, 'راه‌اندازی موتور…')
    preloadIntroVideo()
    preloadTvFootage()
    const game = new Game(canvas)
    setBootProgress(11, 'آماده‌سازی صحنه…')
    await game.init((p, label) => setBootProgress(p, label))
    finished = true
    setBootProgress(100, 'آماده')
    await new Promise<void>((resolve) => {
      const check = () => {
        if (displayPct >= 99.6) resolve()
        else requestAnimationFrame(check)
      }
      check()
    })
    loading.classList.add('is-done')
    setTimeout(() => loading.remove(), 600)
    game.start()
  } catch (err) {
    console.error('Failed to start MANI:', err)
    statusEl.textContent = 'خطا در بارگذاری بازی'
    statusEl.style.color = '#e63946'
    loading.innerHTML += `<pre style="color:#aaa;font-size:12px;max-width:90vw;overflow:auto;margin-top:12px">${String(err)}</pre>`
  }
}

bootstrap()
