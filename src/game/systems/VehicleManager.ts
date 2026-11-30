import * as THREE from 'three'
import { loadModel, normalizeVehicle, MODELS } from './AssetLoader'
import { audio } from '../core/AudioManager'

export class VehicleManager {
  private fireTruck: THREE.Group | null = null
  private spawned = false
  private done = false
  private speed = -12
  private stopX = -14.5

  async ensureLoaded() {}

  async trySpawn(playerZ: number, scene: THREE.Scene) {
    if (this.spawned || this.done) return
    if (playerZ <= 10) return
    this.spawned = true
    try {
      const m = await loadModel(MODELS.fireTruck)
      normalizeVehicle(m, 8)
      m.position.set(40, 0, 14.2)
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
    const next = this.fireTruck.position.x + this.speed * dt
    if (next <= this.stopX) {
      this.fireTruck.position.x = this.stopX
      this.speed = 0
      const truck = this.fireTruck
      setTimeout(() => {
        if (!truck || this.fireTruck !== truck) return
        scene.remove(truck)
        this.fireTruck = null
        this.done = true
        audio.stopSiren()
      }, 4000)
      return
    }
    this.fireTruck.position.x = next
  }
}
