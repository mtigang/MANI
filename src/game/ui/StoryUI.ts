import { story, OBJECTIVE_TEXT, ObjectiveId } from '../core/StoryManager'
import { audio } from '../core/AudioManager'

export class StoryUI {
  private root: HTMLDivElement
  private phoneEl: HTMLDivElement
  private objectiveEl: HTMLDivElement
  private subtitleEl: HTMLDivElement
  private endEl: HTMLDivElement
  private onPhoneAck: () => void
  private onMainMenu: () => void
  private subtitleTimer: number | null = null
  private keyHandler: (event: KeyboardEvent) => void

  constructor(container: HTMLElement, onPhoneAck: () => void, onMainMenu: () => void = () => {}) {
    this.onPhoneAck = onPhoneAck
    this.onMainMenu = onMainMenu
    this.root = document.createElement('div')
    this.root.id = 'story-ui'
    this.root.innerHTML = `
      <div class="phone-overlay hidden" id="phone-overlay">
        <div class="phone-frame">
          <div class="phone-notch"></div>
          <div class="phone-screen">
            <div class="phone-status">۹:۱۲ &nbsp; ۱۸ دی ۱۴۰۴</div>
            <div class="phone-chat-header">علی</div>
            <div class="phone-bubble">
              سلام مانی<br/>
              امروز ساعت ۸ یادت نره<br/>
              خیابون سلسبیل بچه‌ها هم هستن
            </div>
            <button class="phone-close" type="button">بستن</button>
          </div>
        </div>
      </div>
      <div class="objective-toast hidden" id="objective-toast"></div>
      <div class="subtitle-line hidden" id="subtitle-line"></div>
      <div class="chapter-end hidden" id="chapter-end">
        <div class="chapter-end-inner">
          <p class="chapter-end-brand">MANI</p>
          <p class="chapter-end-date">پنج‌شنبه ۱۸ دی ۱۴۰۴</p>
          <p class="chapter-end-label">فصل اول تمام شد</p>
          <button type="button" class="chapter-end-menu" id="chapter-end-menu">منوی اصلی</button>
        </div>
      </div>
    `
    container.appendChild(this.root)
    this.phoneEl = this.root.querySelector('#phone-overlay')!
    this.objectiveEl = this.root.querySelector('#objective-toast')!
    this.subtitleEl = this.root.querySelector('#subtitle-line')!
    this.endEl = this.root.querySelector('#chapter-end')!

    const closePhone = () => {
      if (this.phoneEl.classList.contains('hidden')) return
      this.hidePhone()
      this.onPhoneAck()
    }
    this.root.querySelector('.phone-close')!.addEventListener('click', closePhone)
    this.keyHandler = (e: KeyboardEvent) => {
      if (this.phoneEl.classList.contains('hidden')) return
      if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') {
        e.preventDefault()
        closePhone()
      }
    }
    window.addEventListener('keydown', this.keyHandler)

    story.onChange((_s, obj) => this.refreshObjective(obj))
    this.root.querySelector('#chapter-end-menu')?.addEventListener('click', () => {
      this.endEl.classList.add('hidden')
      this.onMainMenu()
    })
  }

  showPhone() {
    this.phoneEl.classList.remove('hidden')
    audio.playClick()
  }

  hidePhone() {
    this.phoneEl.classList.add('hidden')
  }

  isPhoneOpen() {
    return !this.phoneEl.classList.contains('hidden')
  }

  private refreshObjective(obj: ObjectiveId) {
    if (!obj) {
      this.objectiveEl.classList.add('hidden')
      return
    }
    this.objectiveEl.textContent = OBJECTIVE_TEXT[obj]
    this.objectiveEl.classList.remove('hidden')
  }

  showSubtitle(text: string, ms = 3200) {
    if (this.subtitleTimer !== null) window.clearTimeout(this.subtitleTimer)
    this.subtitleEl.textContent = text
    this.subtitleEl.classList.remove('hidden')
    this.subtitleTimer = window.setTimeout(() => {
      this.subtitleEl.classList.add('hidden')
      this.subtitleTimer = null
    }, ms)
  }

  showChapterEnd() {
    this.endEl.classList.remove('hidden')
  }

  destroy() {
    if (this.subtitleTimer !== null) window.clearTimeout(this.subtitleTimer)
    window.removeEventListener('keydown', this.keyHandler)
    this.root.remove()
  }
}
