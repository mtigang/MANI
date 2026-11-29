
import * as THREE from 'three'
import { loadModel, normalizeVehicle, MODELS } from './AssetLoader'
import { audio } from '../core/AudioManager'

export class VehicleManager {
  private fireTruck: THREE.Group | null = null
  private spawned = false
  private done = false
  private speed = -12

  async ensureLoaded() {
    // preload optional
  }

  async trySpawn(playerZ: number, scene: THREE.Scene) {
    if (this.spawned || this.done) return
    if (playerZ <= 10) return
    this.spawned = true
    try {
      const m = await loadModel(MODELS.fireTruck)
      normalizeVehicle(m, 8)
      m.position.set(40, 0, 17.5)
      m.rotation.y = Math.PI / 2 // face -X travel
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
    if (this.fireTruck.position.x < -45) {
      scene.remove(this.fireTruck)
      this.fireTruck.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (mesh.isMesh) {
          mesh.geometry?.dispose()
          const mat = mesh.material
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
          else mat?.dispose()
        }
      })
      this.fireTruck = null
      this.done = true
      audio.stopSiren()
    }
  }
}
