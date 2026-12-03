import * as THREE from 'three'
import { loadModel, normalizeVehicle, MODELS } from './AssetLoader'
import { audio } from '../core/AudioManager'

export class VehicleManager {
  private fireTruck: THREE.Group | null = null
  private spawned = false
  private done = false
  private speed = -22
  /** Keep driving past the blockade; fade begins after this X. */
  private fadeStartX = -36
  private removeX = -58

  async ensureLoaded() {}

  async trySpawn(playerZ: number, scene: THREE.Scene) {
    if (this.spawned || this.done) return
    if (playerZ <= 10) return
    this.spawned = true
    try {
      const m = await loadModel(MODELS.fireTruck)
      normalizeVehicle(m, 9.5)
      m.position.set(42, 0, 14.2)
      m.rotation.y = -Math.PI / 2
      scene.add(m)
      this.fireTruck = m
      void audio.playSiren(() => m.position)
    } catch (e) {
      console.warn('Fire truck GLB failed, skipping', e)
      this.done = true
    }
  }

  update(dt: number, scene: THREE.Scene) {
    if (!this.fireTruck || this.done) return
    this.fireTruck.position.x += this.speed * dt

    if (this.fireTruck.position.x <= this.fadeStartX) {
      const span = this.fadeStartX - this.removeX
      const u = THREE.MathUtils.clamp((this.fadeStartX - this.fireTruck.position.x) / span, 0, 1)
      this.fireTruck.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh || !m.material) return
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        for (const mat of mats) {
          const sm = mat as THREE.MeshStandardMaterial
          sm.transparent = true
          sm.opacity = 1 - u
          sm.depthWrite = u < 0.85
          sm.needsUpdate = true
        }
      })
    }

    if (this.fireTruck.position.x <= this.removeX) {
      scene.remove(this.fireTruck)
      this.fireTruck = null
      this.done = true
      audio.stopSiren()
    }
  }
}
