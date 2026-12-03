import * as THREE from 'three'
import { loadModel, normalizeVehicle, MODELS } from './AssetLoader'
import { audio } from '../core/AudioManager'

/**
 * Fire truck drive-by: preloaded, enters from the right when player hits the street,
 * crosses past the blockade at a steady pace, then leaves without a cheap opacity fade.
 */
export class VehicleManager {
  private fireTruck: THREE.Group | null = null
  private template: THREE.Group | null = null
  private spawned = false
  private done = false
  private speed = -16
  private removeX = -55
  private loading: Promise<void> | null = null

  /** Call during outdoor boot so spawn is hitch-free. */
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

  async trySpawn(playerZ: number, scene: THREE.Scene) {
    if (this.spawned || this.done) return
    // Trigger as soon as player leaves the house courtyard onto the street
    if (playerZ <= 8.5) return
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
      // Start just off-screen to the right so arrival feels prompt, not delayed
      m.position.set(38, 0, 14.2)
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

    // Leave cleanly once past the left side of the blockade — no opacity fade
    if (this.fireTruck.position.x <= this.removeX) {
      scene.remove(this.fireTruck)
      this.fireTruck = null
      this.done = true
      audio.stopSiren()
    }
  }
}
