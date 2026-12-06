import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js'
import type { GraphicsQuality } from '../core/Settings'
import { detectDevice } from '../core/Device'

/**
 * Optional post stack: RenderPass → Bloom (medium+) → FXAA.
 * Keep bloom modest so night scene stays readable and mobile stays >60 FPS.
 */
export class PostFX {
  private composer: EffectComposer | null = null
  private bloom: UnrealBloomPass | null = null
  private fxaa: ShaderPass | null = null
  private enabled = false

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera
  ) {}

  /** Rebuild passes for current quality. Call after resize / quality change. */
  rebuild(quality: GraphicsQuality) {
    const mobile = detectDevice() === 'mobile'
    // Low / mobile: skip composer (direct render is cheaper)
    if (quality === 'low' || (mobile && quality !== 'ultra')) {
      this.enabled = false
      this.composer = null
      this.bloom = null
      this.fxaa = null
      return
    }

    const w = window.innerWidth
    const h = window.innerHeight
    const dpr = this.renderer.getPixelRatio()

    const composer = new EffectComposer(this.renderer)
    composer.setPixelRatio(dpr)
    composer.setSize(w, h)
    composer.addPass(new RenderPass(this.scene, this.camera))

    // Bloom: soft glow on emissive bulbs / sirens / fire — not blown out
    const strength = quality === 'ultra' ? 0.28 : quality === 'high' ? 0.22 : 0.10
    const radius = quality === 'ultra' ? 0.55 : 0.4
    const threshold = 0.72
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), strength, radius, threshold)
    bloom.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5)) // half-res bloom = big FPS win
    composer.addPass(bloom)
    this.bloom = bloom

    // FXAA instead of MSAA — cheaper on high-DPI
    const fxaa = new ShaderPass(FXAAShader)
    fxaa.material.uniforms['resolution'].value.set(1 / (w * dpr), 1 / (h * dpr))
    composer.addPass(fxaa)
    this.fxaa = fxaa

    this.composer = composer
    this.enabled = true
  }

  resize() {
    if (!this.composer) return
    const w = window.innerWidth
    const h = window.innerHeight
    const dpr = this.renderer.getPixelRatio()
    this.composer.setPixelRatio(dpr)
    this.composer.setSize(w, h)
    if (this.bloom) this.bloom.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5))
    if (this.fxaa) this.fxaa.material.uniforms['resolution'].value.set(1 / (w * dpr), 1 / (h * dpr))
  }

  render() {
    if (this.enabled && this.composer) this.composer.render()
    else this.renderer.render(this.scene, this.camera as THREE.PerspectiveCamera)
  }

  get active() {
    return this.enabled
  }
}

/** Procedural asphalt albedo (no external file). Dark grain + subtle variation. */
export function makeAsphaltTexture(size = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#2a2a2e'
  ctx.fillRect(0, 0, size, size)
  const img = ctx.getImageData(0, 0, size, size)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 28
    d[i] = Math.max(0, Math.min(255, d[i] + n))
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.95))
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.9))
  }
  // Sparse lighter grit
  for (let k = 0; k < size * 4; k++) {
    const x = (Math.random() * size) | 0
    const y = (Math.random() * size) | 0
    const i = (y * size + x) * 4
    d[i] = d[i + 1] = d[i + 2] = 40 + Math.random() * 35
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(14, 6)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/** Procedural sidewalk concrete. */
export function makeSidewalkTexture(size = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#6a6660'
  ctx.fillRect(0, 0, size, size)
  const img = ctx.getImageData(0, 0, size, size)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 22
    d[i] = Math.max(0, Math.min(255, d[i] + n))
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n))
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.9))
  }
  // Tile lines
  ctx.putImageData(img, 0, 0)
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'
  ctx.lineWidth = 2
  for (let i = 0; i < size; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(20, 3)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/** Night gradient sky sphere (replaces flat background color). */
export function createNightSky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(75, 24, 12)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x0a0a1a) },
      midColor: { value: new THREE.Color(0x14182e) },
      bottomColor: { value: new THREE.Color(0x241830) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(bottomColor, midColor, smoothstep(-0.15, 0.25, h));
        col = mix(col, topColor, smoothstep(0.2, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return mesh
}
