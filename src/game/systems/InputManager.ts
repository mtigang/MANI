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

export class InputManager {
  state: InputState = {
    forward: 0, right: 0, run: false, jump: false,
    interact: false, pause: false, inventory: false, lookX: 0, lookY: 0
  }

  private keys = new Set<string>()
  private pointerLocked = false
  private isMobile = false
  private enabled = false
  /** When true, movement allowed but pointer not auto-locked (e.g. phone UI) */
  private uiMode = false

  constructor(private canvas: HTMLCanvasElement) {
    this.isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0
    this.bindDesktop()
  }

  setEnabled(v: boolean) {
    this.enabled = v
    if (!v) {
      this.unlockPointer()
      this.keys.clear()
    }
  }

  /** Show cursor for UI (phone, inventory). Does not disable WASD unless requested. */
  setUiMode(v: boolean) {
    this.uiMode = v
    if (v) this.unlockPointer()
  }

  lockPointer() {
    if (this.isMobile || !this.enabled || this.uiMode) return
    if (document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock?.()
    }
  }

  unlockPointer() {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.()
    }
  }

  isPointerLocked() {
    return this.pointerLocked
  }

  private bindDesktop() {
    window.addEventListener('keydown', e => {
      if (!this.enabled) return
      if (e.code === 'Space') e.preventDefault()
      this.keys.add(e.code)
      if (e.code === 'Escape') {
        e.preventDefault()
        // ESC shows mouse; second ESC can pause from Game if already unlocked
        if (this.pointerLocked) {
          this.unlockPointer()
        } else {
          this.state.pause = true
        }
      }
      if (e.code === 'KeyE') this.state.interact = true
      if (e.code === 'KeyI') this.state.inventory = true
    })
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code)
      if (e.code === 'KeyE') this.state.interact = false
      if (e.code === 'KeyI') this.state.inventory = false
    })
    // Right-click: lock pointer and enable look
    this.canvas.addEventListener('contextmenu', e => {
      e.preventDefault()
      if (this.enabled && !this.isMobile && !this.uiMode) this.lockPointer()
    })
    // Left click also locks when not in UI mode (fallback)
    this.canvas.addEventListener('click', e => {
      if (e.button === 0 && this.enabled && !this.isMobile && !this.uiMode) {
        this.lockPointer()
      }
    })
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas
      this.canvas.style.cursor = this.pointerLocked ? 'none' : 'default'
      document.body.style.cursor = this.pointerLocked ? 'none' : 'default'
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
