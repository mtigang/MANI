import * as THREE from 'three'
import { clearCrowdMembers } from './CrowdHumanoid'
import type { AABB } from './Collision'

export type ChunkId = string

export interface ChunkDef {
  id: ChunkId
  cx: number
  cz: number
  radius: number
  build: (group: THREE.Group, colliders: AABB[]) => void | Promise<void>
}

type ChunkEntry = {
  def: ChunkDef
  group: THREE.Group | null
  colliders: AABB[]
  state: 'empty' | 'loading' | 'ready'
}

export class WorldStreamer {
  private chunks = new Map<ChunkId, ChunkEntry>()
  private loadMargin = 18
  private unloadMargin = 32

  constructor(private scene: THREE.Scene, private worldColliders: AABB[]) {}

  register(def: ChunkDef) {
    this.chunks.set(def.id, { def, group: null, colliders: [], state: 'empty' })
  }

  /** @returns true if any chunk loaded or unloaded (scene graph changed). */
  async update(player: THREE.Vector3): Promise<boolean> {
    const jobs: Promise<void>[] = []
    let changed = false
    for (const entry of this.chunks.values()) {
      const dist = Math.hypot(player.x - entry.def.cx, player.z - entry.def.cz)
      if (dist < entry.def.radius + this.loadMargin && entry.state === 'empty') {
        jobs.push(this.load(entry))
        changed = true
      } else if (dist > entry.def.radius + this.unloadMargin && entry.state === 'ready') {
        this.unload(entry)
        changed = true
      }
    }
    if (jobs.length) await Promise.all(jobs)
    return changed
  }

  async warm(player: THREE.Vector3) {
    await this.update(player)
  }

  private async load(entry: ChunkEntry) {
    entry.state = 'loading'
    const group = new THREE.Group()
    const colliders: AABB[] = []
    group.name = `chunk_${entry.def.id}`
    try {
      await entry.def.build(group, colliders)
      // Freeze static transforms in streamed chunk (same FPS win as main freezeStaticScene)
      group.traverse((o) => {
        if (o.userData.crowdAnim || o.userData.dynamic || o.userData.isPoliceOfficer) return
        o.matrixAutoUpdate = false
        o.updateMatrix()
      })
      this.scene.add(group)
      this.worldColliders.push(...colliders)
      entry.group = group
      entry.colliders = colliders
      entry.state = 'ready'
    } catch (e) {
      console.warn('Chunk load failed', entry.def.id, e)
      this.disposeObject(group)
      entry.group = null
      entry.colliders = []
      entry.state = 'empty'
    }
  }

  private unload(entry: ChunkEntry) {
    if (entry.group) {
      if (entry.def.id === 'crowd_east') clearCrowdMembers()
      this.scene.remove(entry.group)
      this.disposeObject(entry.group)
      const owned = new Set(entry.colliders)
      for (let i = this.worldColliders.length - 1; i >= 0; i--) {
        if (owned.has(this.worldColliders[i])) this.worldColliders.splice(i, 1)
      }
      entry.group = null
      entry.colliders = []
    }
    entry.state = 'empty'
  }

  private disposeObject(obj: THREE.Object3D) {
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.geometry?.dispose()
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      materials.forEach((material) => material?.dispose())
    })
  }

  destroy() {
    for (const entry of this.chunks.values()) this.unload(entry)
    this.chunks.clear()
  }
}
