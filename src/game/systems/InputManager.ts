import { detectDevice } from '../core/Device'
import { settings } from '../core/Settings'

export type InputState = {
  forward: number
  right: number
  run: boolean
  jump: boolean
  interact: boolean
  pause: boolean
  inventory: boolean
  fire: boolean
  equipWeapon: boolean
  holsterWeapon: boolean
  crouch: boolean
  lookX: number
  lookY: number
}

/**
 * Desktop: WASD + mouse look (right-click locks the pointer).
 * Touch devices: virtual left joystick, right-side camera drag and action buttons.
 */
export class InputManager {
  state: InputState = {
    forward: 0, right: 0, run: false, jump: false,
    interact: false, pause: false, inventory: false, fire: false,
    equipWeapon: false, holsterWeapon: false, crouch: false,
    lookX: 0, lookY: 0
  }

  private keys = new Set<string>()
  private pointerLocked = false
  private isMobile = detectDevice() === 'mobile'
  private enabled = false
  private uiMode = false
  private touchRoot: HTMLDivElement | null = null
  private touchForward = 0
  private touchRight = 0
  private touchRun = false
  private touchJump = false
  private jumpPulse = 0
  private lookPointer: number | null = null
  private lastLookX = 0
  private lastLookY = 0
  private joystickPointer: number | null = null

  constructor(private canvas: HTMLCanvasElement) {
    this.bindDesktop()
    if (this.isMobile) this.createTouchControls()
  }

  setEnabled(v: boolean) {
    this.enabled = v
    if (!v) {
      this.uiMode = false
      this.unlockPointer()
      this.keys.clear()
      this.resetTouchState()
      this.state.lookX = 0
      this.state.lookY = 0
    }
    this.updateTouchVisibility()
  }

  /** Phone / inventory open – prevent gameplay controls from intercepting UI taps. */
  setUiMode(v: boolean) {
    this.uiMode = v
    if (v) {
      this.unlockPointer()
      document.body.style.cursor = 'default'
      this.canvas.style.cursor = 'default'
    }
    this.updateTouchVisibility()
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
    if (document.pointerLockElement) document.exitPointerLock?.()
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
      if (e.code === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        this.uiMode = false
        this.unlockPointer()
        return
      }
      if (e.code === 'KeyE') this.state.interact = true
      if (e.code === 'KeyI') this.state.inventory = true
      if (e.code === 'KeyF') this.state.fire = true
      if (e.code === 'Digit1' || e.code === 'Numpad1') this.state.equipWeapon = true
      if (e.code === 'Digit2' || e.code === 'Numpad2') this.state.holsterWeapon = true
      if (e.code === 'KeyC') this.state.crouch = true
    }, true)

    window.addEventListener('keyup', e => {
      this.keys.delete(e.code)
      if (e.code === 'KeyE') this.state.interact = false
      if (e.code === 'KeyI') this.state.inventory = false
    })

    const onRightClick = (e: MouseEvent) => {
      if (!this.enabled || this.isMobile || this.uiMode) return
      e.preventDefault()
      e.stopPropagation()
      this.lockPointer()
    }
    this.canvas.addEventListener('contextmenu', onRightClick)
    document.addEventListener('contextmenu', e => {
      if (!this.enabled || this.uiMode) return
      const target = e.target as HTMLElement
      if (target.closest('button, a, input, .phone-overlay, #inventory-panel.open, .pause-overlay')) return
      onRightClick(e)
    }, true)

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.uiMode) return
      if (e.button === 0 && this.pointerLocked) {
        this.state.fire = true
      }
    })
    // Mobile: fire button
    // left-click does not lock pointer (RMB only)


    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas
      const cursor = this.pointerLocked ? 'none' : 'default'
      this.canvas.style.cursor = cursor
      document.body.style.cursor = cursor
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

    window.addEventListener('blur', () => {
      this.state.fire = false
      this.keys.clear()
      this.state.interact = false
      this.state.inventory = false
      this.resetTouchState()
    })
  }

  private createTouchControls() {
    const root = document.createElement('div')
    root.id = 'mani-touch-controls'
    root.style.cssText = 'position:fixed;inset:0;z-index:120;pointer-events:none;display:none;touch-action:none;user-select:none;-webkit-user-select:none;'
    root.innerHTML = `
      <div id="mani-look-zone" aria-label="برای چرخاندن دید، بکشید" style="position:absolute;right:0;top:12%;width:56%;height:72%;pointer-events:auto;touch-action:none;"></div>
      <div id="mani-joystick" aria-label="دسته حرکت" style="position:absolute;left:5%;bottom:8%;width:136px;height:136px;border:2px solid rgba(255,255,255,.48);border-radius:50%;background:rgba(15,18,25,.28);pointer-events:auto;touch-action:none;">
        <div id="mani-joystick-knob" style="position:absolute;left:50%;top:50%;width:54px;height:54px;transform:translate(-50%,-50%);border-radius:50%;background:rgba(235,235,245,.72);border:1px solid rgba(255,255,255,.85);"></div>
      </div>
      <div style="position:absolute;right:5%;bottom:7%;display:flex;gap:12px;align-items:flex-end;pointer-events:none;">
        <button data-mani-control="run" aria-label="دویدن" style="pointer-events:auto;width:54px;height:54px;border-radius:50%;border:1px solid #ffffff88;background:#161923aa;color:white;font-size:12px;">دویدن</button>
        <button data-mani-control="interact" aria-label="تعامل" style="pointer-events:auto;width:58px;height:58px;border-radius:50%;border:1px solid #ffffff88;background:#26344aaa;color:white;font-size:13px;">تعامل</button>
        <button data-mani-control="jump" aria-label="پرش یا ایستادن" style="pointer-events:auto;width:58px;height:58px;border-radius:50%;border:1px solid #ffffff88;background:#26344aaa;color:white;font-size:12px;">پرش</button>
        <button data-mani-control="fire" aria-label="شلیک" style="pointer-events:auto;width:58px;height:58px;border-radius:50%;border:1px solid #ff886688;background:#4a2020aa;color:white;font-size:13px;">شلیک</button>
      </div>
    `
    document.body.appendChild(root)
    this.touchRoot = root

    const joystick = root.querySelector('#mani-joystick') as HTMLDivElement
    const knob = root.querySelector('#mani-joystick-knob') as HTMLDivElement
    const updateJoystick = (e: PointerEvent) => {
      const rect = joystick.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const max = rect.width * 0.34
      const dx = e.clientX - cx
      const dy = e.clientY - cy
      const len = Math.hypot(dx, dy)
      const scale = len > max ? max / len : 1
      const nx = dx * scale
      const ny = dy * scale
      knob.style.left = `calc(50% + ${nx}px)`
      knob.style.top = `calc(50% + ${ny}px)`
      this.touchRight = THREE_CLAMP(nx / max)
      this.touchForward = THREE_CLAMP(-ny / max)
    }
    joystick.addEventListener('pointerdown', e => {
      if (!this.enabled || this.uiMode) return
      e.preventDefault()
      this.joystickPointer = e.pointerId
      joystick.setPointerCapture(e.pointerId)
      updateJoystick(e)
    })
    joystick.addEventListener('pointermove', e => {
      if (e.pointerId === this.joystickPointer) updateJoystick(e)
    })
    const releaseJoystick = (e: PointerEvent) => {
      if (e.pointerId !== this.joystickPointer) return
      this.joystickPointer = null
      this.touchForward = 0
      this.touchRight = 0
      knob.style.left = '50%'
      knob.style.top = '50%'
    }
    joystick.addEventListener('pointerup', releaseJoystick)
    joystick.addEventListener('pointercancel', releaseJoystick)

    const look = root.querySelector('#mani-look-zone') as HTMLDivElement
    look.addEventListener('pointerdown', e => {
      if (!this.enabled || this.uiMode) return
      e.preventDefault()
      this.lookPointer = e.pointerId
      this.lastLookX = e.clientX
      this.lastLookY = e.clientY
      look.setPointerCapture(e.pointerId)
    })
    look.addEventListener('pointermove', e => {
      if (e.pointerId !== this.lookPointer || !this.enabled || this.uiMode) return
      e.preventDefault()
      const dx = e.clientX - this.lastLookX
      const dy = e.clientY - this.lastLookY
      this.lastLookX = e.clientX
      this.lastLookY = e.clientY
      const touchSensitivity = settings.get().touchSensitivity
      const mouseSensitivity = Math.max(0.3, settings.get().mouseSensitivity)
      const factor = touchSensitivity / mouseSensitivity
      this.state.lookX += dx * factor
      this.state.lookY += dy * factor
    })
    const releaseLook = (e: PointerEvent) => {
      if (e.pointerId === this.lookPointer) this.lookPointer = null
    }
    look.addEventListener('pointerup', releaseLook)
    look.addEventListener('pointercancel', releaseLook)

    root.querySelectorAll<HTMLButtonElement>('[data-mani-control]').forEach(button => {
      const control = button.dataset.maniControl
      const set = (down: boolean) => {
        if (control === 'run') this.touchRun = down
        if (control === 'jump') { this.touchJump = down; if (down) this.jumpPulse = 0.2 }
        if (control === 'interact') this.state.interact = down
        if (control === 'fire' && down) this.state.fire = true
      }
      button.addEventListener('pointerdown', e => {
        if (!this.enabled || this.uiMode) return
        e.preventDefault()
        e.stopPropagation()
        button.setPointerCapture(e.pointerId)
        set(true)
      })
      const release = (e: PointerEvent) => {
        e.preventDefault()
        set(false)
      }
      button.addEventListener('pointerup', release)
      button.addEventListener('pointercancel', release)
      button.addEventListener('lostpointercapture', () => set(false))
    })
  }

  private updateTouchVisibility() {
    if (!this.touchRoot) return
    this.touchRoot.style.display = this.enabled && !this.uiMode ? 'block' : 'none'
  }

  private resetTouchState() {
    this.touchForward = 0
    this.touchRight = 0
    this.touchRun = false
    this.touchJump = false
    this.joystickPointer = null
    this.lookPointer = null
    this.state.interact = false
  }

  update() {
    if (!this.enabled) {
      this.state.forward = 0
      this.state.right = 0
      this.state.run = false
      this.state.jump = false
      return
    }
    this.state.forward = this.touchForward
    this.state.right = this.touchRight
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.state.forward += 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.state.forward -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.state.right += 1
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.state.right -= 1
    this.state.forward = THREE_CLAMP(this.state.forward)
    this.state.right = THREE_CLAMP(this.state.right)
    this.state.run = this.touchRun || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
    if (this.jumpPulse > 0) this.jumpPulse -= 0.016
    this.state.jump = this.touchJump || this.jumpPulse > 0 || this.keys.has('Space')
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

  consumeFire() {
    const f = this.state.fire
    this.state.fire = false
    return f
  }

  consumeEquipWeapon() {
    const v = this.state.equipWeapon
    this.state.equipWeapon = false
    return v
  }

  consumeHolsterWeapon() {
    const v = this.state.holsterWeapon
    this.state.holsterWeapon = false
    return v
  }

  consumeCrouch() {
    const v = this.state.crouch
    this.state.crouch = false
    return v
  }


  destroy() {
    this.touchRoot?.remove()
    this.touchRoot = null
    this.resetTouchState()
    this.unlockPointer()
  }
}

function THREE_CLAMP(value: number) {
  return Math.max(-1, Math.min(1, value))
}
