import * as THREE from 'three'
import { loadModel, normalizeVehicle, MODELS } from './AssetLoader'
import { audio } from '../core/AudioManager'

/**
 * Emergency vehicle drive-by triggered right outside the house door.
 */
export class VehicleManager {
  private fireTruck: THREE.Group | null = null
  private template: THREE.Group | null = null
  private spawned = false
  private done = false
  private speed = -18
  private removeX = -52
  private loading: Promise<void> | null = null

  async preload() {
    if (this.template || this.loading) return this.loading ?? Promise.resolve()
    this.loading = (async () => {
      try {
        const m = await loadModel(MODELS.fireTruck)
        normalizeVehicle(m, 9.5)
        this.template = m
      } catch (e) {
        console.warn('Fire truck preload failed', e)
      }
    })()
    return this.loading
  }

  async ensureLoaded() {
    return this.preload()
  }

  /**
   * Trigger line sits just past the house entrance (~z 6.6).
   * Crossing it spawns the vehicle immediately on the street.
   */
  async trySpawn(playerZ: number, scene: THREE.Scene) {
    if (this.spawned || this.done) return
    if (playerZ <= 6.55) return
    this.spawned = true
    try {
      if (!this.template) await this.preload()
      if (!this.template) {
        this.done = true
        return
      }
      const m = this.template.clone(true)
      m.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh || !mesh.material) return
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((mat) => mat.clone())
          : mesh.material.clone()
      })
      // Start close on the right so it reaches the door area quickly
      m.position.set(22, 0, 14.0)
      m.rotation.y = -Math.PI / 2
      m.userData.dynamic = true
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
    if (this.fireTruck.position.x <= this.removeX) {
      scene.remove(this.fireTruck)
      this.fireTruck = null
      this.done = true
      audio.stopSiren()
    }
  }
}
