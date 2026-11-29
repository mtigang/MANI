export type InputState = {
  forward: number
  right: number
  run: boolean
  jump: boolean
  interact: boolean
  pause: boolean
  inventory: boolean
  lookX: number
  lookY: number
}

/**
 * Mouse rules (desktop):
 * - ESC → unlock pointer, show system cursor
 * - Right-click → lock pointer, hide cursor, mouse moves look
 * - Phone / inventory UI → unlocked cursor until closed
 */
export class InputManager {
  state: InputState = {
    forward: 0, right: 0, run: false, jump: false,
    interact: false, pause: false, inventory: false, lookX: 0, lookY: 0
  }

  private keys = new Set<string>()
  private pointerLocked = false
  private isMobile = false
  private enabled = false
  private uiMode = false

  constructor(private canvas: HTMLCanvasElement) {
    this.isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0
    this.bindDesktop()
  }

  setEnabled(v: boolean) {
    this.enabled = v
    if (!v) {
      this.uiMode = false
      this.unlockPointer()
      this.keys.clear()
      this.state.lookX = 0
      this.state.lookY = 0
    }
  }

  /** Phone / inventory open – force visible mouse */
  setUiMode(v: boolean) {
    this.uiMode = v
    if (v) {
      this.unlockPointer()
      document.body.style.cursor = 'default'
      this.canvas.style.cursor = 'default'
    }
  }

  isUiMode() {
    return this.uiMode
  }

  lockPointer() {
    if (this.isMobile || !this.enabled || this.uiMode) return
    try {
      const req = this.canvas.requestPointerLock as (options?: { unadjustedMovement?: boolean }) => void
      req?.call(this.canvas, { unadjustedMovement: true })
    } catch {
      this.canvas.requestPointerLock?.()
    }
  }

  unlockPointer() {
    if (document.pointerLockElement) {
      document.exitPointerLock?.()
    }
    this.pointerLocked = false
    document.body.style.cursor = 'default'
    this.canvas.style.cursor = 'default'
  }

  isPointerLocked() {
    return this.pointerLocked
  }

  private bindDesktop() {
    window.addEventListener('keydown', e => {
      if (!this.enabled) return
      if (e.code === 'Space') e.preventDefault()
      this.keys.add(e.code)

      // ESC: always show mouse. Never pause from keyboard while playing.
      if (e.code === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        this.uiMode = false
        this.unlockPointer()
        return
      }
      if (e.code === 'KeyE') this.state.interact = true
      if (e.code === 'KeyI') this.state.inventory = true
    }, true)

    window.addEventListener('keyup', e => {
      this.keys.delete(e.code)
      if (e.code === 'KeyE') this.state.interact = false
      if (e.code === 'KeyI') this.state.inventory = false
    })

    // Right-click anywhere while playing → lock & look
    const onRightClick = (e: MouseEvent) => {
      if (!this.enabled || this.isMobile || this.uiMode) return
      e.preventDefault()
      e.stopPropagation()
      this.lockPointer()
    }
    this.canvas.addEventListener('contextmenu', onRightClick)
    document.addEventListener('contextmenu', (e) => {
      if (!this.enabled || this.uiMode) return
      // Allow right-click lock even if event hits UI root without blocking buttons
      const t = e.target as HTMLElement
      if (t.closest('button, a, input, .phone-overlay, #inventory-panel.open, .pause-overlay')) {
        return
      }
      onRightClick(e)
    }, true)

    // Do NOT auto-lock on left click – only right-click per design
    this.canvas.addEventListener('click', () => {
      // if already want look and unlocked, hint is right-click; no left-lock
    })

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas
      const cur = this.pointerLocked ? 'none' : 'default'
      this.canvas.style.cursor = cur
      document.body.style.cursor = cur
    })

    document.addEventListener('pointerlockerror', () => {
      console.warn('Pointer lock failed – try right-click again on the game view')
      this.pointerLocked = false
    })

    document.addEventListener('mousemove', e => {
      if (this.enabled && this.pointerLocked && !this.uiMode) {
        this.state.lookX += e.movementX
        this.state.lookY += e.movementY
      }
    }, { passive: true })
  }

  update() {
    if (!this.enabled) {
      this.state.forward = 0
      this.state.right = 0
      this.state.run = false
      this.state.jump = false
      return
    }
    this.state.forward = 0
    this.state.right = 0
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.state.forward += 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.state.forward -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.state.right += 1
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.state.right -= 1
    this.state.run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
    this.state.jump = this.keys.has('Space')
  }

  consumePause() {
    const p = this.state.pause
    this.state.pause = false
    return p
  }

  consumeInteract() {
    const i = this.state.interact
    this.state.interact = false
    return i
  }

  consumeInventory() {
    const i = this.state.inventory
    this.state.inventory = false
    return i
  }
}
