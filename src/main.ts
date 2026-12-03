import './style.css'
import { Game } from './game/Game'

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement
const loading = document.getElementById('loading-screen') as HTMLDivElement
const fill = document.getElementById('load-fill') as HTMLDivElement
const glow = document.getElementById('load-glow') as HTMLDivElement
const statusEl = document.getElementById('load-status') as HTMLParagraphElement
const pctEl = document.getElementById('load-pct') as HTMLParagraphElement
const nodes = Array.from(document.querySelectorAll('.load-node')) as HTMLElement[]

function setBootProgress(pct: number, label?: string) {
  const p = Math.max(0, Math.min(100, Math.round(pct)))
  fill.style.width = `${p}%`
  glow.style.left = `${p}%`
  loading.querySelector('.load-timeline')?.setAttribute('aria-valuenow', String(p))
  pctEl.textContent = `${p}%`
  if (label) statusEl.textContent = label
  nodes.forEach((n) => {
    const at = Number(n.dataset.at || 0)
    n.classList.toggle('is-on', p >= at)
  })
}

;(window as unknown as { __maniBootProgress?: typeof setBootProgress }).__maniBootProgress = setBootProgress

async function bootstrap() {
  try {
    setBootProgress(4, 'راه‌اندازی موتور…')
    const game = new Game(canvas)
    setBootProgress(12, 'آماده‌سازی صحنه…')
    await game.init((p, label) => setBootProgress(p, label))
    setBootProgress(100, 'آماده')
    loading.classList.add('is-done')
    setTimeout(() => loading.remove(), 700)
    game.start()
  } catch (err) {
    console.error('Failed to start MANI:', err)
    statusEl.textContent = 'خطا در بارگذاری بازی'
    statusEl.style.color = '#e63946'
    loading.innerHTML += `<pre style="color:#aaa;font-size:12px;max-width:90vw;overflow:auto;margin-top:12px">${String(err)}</pre>`
  }
}

bootstrap()
