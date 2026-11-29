import * as THREE from 'three'
import type { AABB } from './Collision'
import { audio } from '../core/AudioManager'
import { loadModel, MODELS, normalizeVehicle, groundToFloor } from './AssetLoader'
import { spawnCharacter } from './CharacterGLB'
// Police uniform tint (dark)

export class PoliceLine {
  private colliders: AABB[] = []
  private warned = false
  private nearTime = 0
  private failed = false
  private sirenMeshes: THREE.Mesh[] = []
  private sirenLights: THREE.PointLight[] = []
  private officers: THREE.Group[] = []
  private ready = false

  constructor(
    private scene: THREE.Scene,
    private lineX: number,
    _streetZ: number
  ) {}

  async build(sharedColliders: AABB[]) {
    const facePlayer = this.lineX < 0 ? -Math.PI * 0.5 : Math.PI * 0.5
    const zs = [8.8, 10.0, 11.2, 12.4, 13.6, 14.8, 16.0, 17.2, 18.4, 19.4]
    const zs2 = [9.5, 11.5, 13.5, 15.5, 17.5]

    // Front row officers
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i]
      const o = await spawnCharacter(this.scene, this.lineX, z, facePlayer + (i % 3 - 1) * 0.05, i, 1.78, 0x1a3d2e)
      if (o) {
        this.officers.push(o)
        const c = { minX: this.lineX - 0.4, maxX: this.lineX + 0.4, minZ: z - 0.35, maxZ: z + 0.35 }
        this.colliders.push(c)
        sharedColliders.push(c)
      }
    }
    // Second row
    for (let i = 0; i < zs2.length; i++) {
      const z = zs2[i]
      const x = this.lineX + (this.lineX < 0 ? -1.2 : 1.2)
      const o = await spawnCharacter(this.scene, x, z, facePlayer, i + 3, 1.78, 0x1a3d2e)
      if (o) {
        this.officers.push(o)
        const c = { minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.35, maxZ: z + 0.35 }
        this.colliders.push(c)
        sharedColliders.push(c)
      }
    }

    // Police cars GLB
    const carRot = this.lineX < 0 ? Math.PI * 0.5 : -Math.PI * 0.5
    const carXs = this.lineX + (this.lineX < 0 ? -0.8 : 0.8)
    for (const z of [8.0, 20.0]) {
      try {
        const car = await loadModel(MODELS.policeCar)
        normalizeVehicle(car, 4.5)
        car.rotation.y = carRot
        car.position.set(carXs, 0, z)
        groundToFloor(car)
        this.scene.add(car)
        const box = new THREE.Box3().setFromObject(car)
        sharedColliders.push({
          minX: box.min.x - 0.1,
          maxX: box.max.x + 0.1,
          minZ: box.min.z - 0.1,
          maxZ: box.max.z + 0.1
        })
        // Roof siren lights from bounds
        const s = this.makeSiren(
          (box.min.x + box.max.x) / 2,
          box.max.y + 0.05,
          (box.min.z + box.max.z) / 2
        )
        this.sirenMeshes.push(...s.meshes)
        this.sirenLights.push(...s.lights)
      } catch (e) {
        console.warn('Police car GLB failed', e)
      }
    }

    // Line collision band
    sharedColliders.push({
      minX: this.lineX - 0.6,
      maxX: this.lineX + (this.lineX < 0 ? -0.2 : 1.6),
      minZ: 7.5,
      maxZ: 20.5
    })
    this.ready = true
  }

  private makeSiren(x: number, y: number, z: number) {
    const meshes: THREE.Mesh[] = []
    const lights: THREE.PointLight[] = []
    const colors = [0xff2222, 0x2244ff]
    colors.forEach((col, i) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 0.12, 0.18),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.8 })
      )
      m.position.set(x + (i - 0.5) * 0.3, y, z)
      this.scene.add(m)
      meshes.push(m)
      const l = new THREE.PointLight(col, 0, 8, 2)
      l.position.copy(m.position)
      this.scene.add(l)
      lights.push(l)
    })
    return { meshes, lights }
  }

  getSirenMeshes() { return this.sirenMeshes }
  getSirenLights() { return this.sirenLights }

  update(
    t: number,
    dt: number,
    playerPos: THREE.Vector3,
    onWarn: (msg: string) => void,
    onClear: () => void
  ): boolean {
    if (!this.ready || this.failed) return false
    // Animate sirens
    const pulse = (Math.sin(t * 10) + 1) * 0.5
    this.sirenLights.forEach((l, i) => {
      l.intensity = i % 2 === 0 ? pulse * 2.5 : (1 - pulse) * 2.5
    })
    this.sirenMeshes.forEach((m, i) => {
      const mat = m.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = i % 2 === 0 ? 0.4 + pulse * 1.2 : 0.4 + (1 - pulse) * 1.2
    })

    const dx = playerPos.x - this.lineX
    const dist = Math.abs(dx)
    const inZ = playerPos.z > 7 && playerPos.z < 21
    if (inZ && dist < 5.5) {
      if (!this.warned) {
        this.warned = true
        onWarn('اینجا وایسا! جلوتر نیا!')
        audio.playPoliceWarn()
      }
      this.nearTime += dt
      if (this.nearTime > 3) {
        this.failed = true
        onClear()
        return true
      }
    } else {
      if (this.warned && dist > 7) {
        this.warned = false
        this.nearTime = 0
        onClear()
      }
      if (dist > 6) this.nearTime = Math.max(0, this.nearTime - dt * 0.5)
    }
    return false
  }
}
