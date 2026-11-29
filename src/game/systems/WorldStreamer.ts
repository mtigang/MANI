import * as THREE from 'three'

export type ChunkId = string

export interface ChunkDef {
  id: ChunkId
  /** Center of chunk in world XZ */
  cx: number
  cz: number
  /** Half-size for load radius */
  radius: number
  /** Build content into group; return objects to dispose later */
  build: (group: THREE.Group) => void | Promise<void>
}

/**
 * Simple distance-based world streaming.
 * Loads nearby chunks, unloads far ones, caches templates so assets aren't re-fetched.
 */
export class WorldStreamer {
  private chunks = new Map<ChunkId, {
    def: ChunkDef
    group: THREE.Group | null
    state: 'empty' | 'loading' | 'ready'
  }>()
  private loadMargin = 18
  private unloadMargin = 32

  constructor(private scene: THREE.Scene) {}

  register(def: ChunkDef) {
    this.chunks.set(def.id, { def, group: null, state: 'empty' })
  }

  async update(player: THREE.Vector3) {
    const jobs: Promise<void>[] = []
    for (const entry of this.chunks.values()) {
      const dx = player.x - entry.def.cx
      const dz = player.z - entry.def.cz
      const dist = Math.sqrt(dx * dx + dz * dz)
      if (dist < entry.def.radius + this.loadMargin && entry.state === 'empty') {
        jobs.push(this.load(entry))
      } else if (dist > entry.def.radius + this.unloadMargin && entry.state === 'ready') {
        this.unload(entry)
      }
    }
    if (jobs.length) await Promise.all(jobs)
  }

  /** Force-load chunks near a point (e.g. spawn) */
  async warm(player: THREE.Vector3) {
    await this.update(player)
  }

  private async load(entry: { def: ChunkDef; group: THREE.Group | null; state: string }) {
    entry.state = 'loading'
    const group = new THREE.Group()
    group.name = `chunk_${entry.def.id}`
    try {
      await entry.def.build(group)
      this.scene.add(group)
      entry.group = group
      entry.state = 'ready'
    } catch (e) {
      console.warn('Chunk load failed', entry.def.id, e)
      this.disposeObject(group)
      entry.group = null
      entry.state = 'empty'
    }
  }

  private unload(entry: { def: ChunkDef; group: THREE.Group | null; state: string }) {
    if (entry.group) {
      this.scene.remove(entry.group)
      this.disposeObject(entry.group)
      entry.group = null
    }
    entry.state = 'empty'
  }

  private disposeObject(obj: THREE.Object3D) {
    obj.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry?.dispose()
        const mat = m.material
        if (Array.isArray(mat)) mat.forEach((x) => this.disposeMat(x))
        else if (mat) this.disposeMat(mat)
      }
      const l = o as THREE.Light
      if ((l as any).isLight && (l as THREE.PointLight).dispose) {
        // PointLight has no dispose in r170 for all types; safe no-op
      }
    })
  }

  private disposeMat(mat: THREE.Material) {
    const m = mat as THREE.MeshStandardMaterial
    m.map?.dispose()
    m.normalMap?.dispose()
    m.emissiveMap?.dispose()
    mat.dispose()
  }

  destroy() {
    for (const entry of this.chunks.values()) this.unload(entry)
    this.chunks.clear()
  }
}
