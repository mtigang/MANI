import * as THREE from 'three'

export type AABB = {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  minY?: number
  maxY?: number
  /** Soft props (bed/sofa) — weaker push so spawn never hard-locks */
  soft?: boolean
}

export function resolveAABB(
  pos: THREE.Vector3,
  radius: number,
  boxes: AABB[],
  passes = 3
): void {
  if (!Number.isFinite(pos.x) || !Number.isFinite(pos.z)) {
    pos.x = 0
    pos.z = 0
    return
  }
  for (let pass = 0; pass < passes; pass++) {
    for (const b of boxes) {
      if (!Number.isFinite(b.minX) || !Number.isFinite(b.maxX)) continue
      if (b.maxX <= b.minX || b.maxZ <= b.minZ) continue
      const nearestX = Math.max(b.minX, Math.min(pos.x, b.maxX))
      const nearestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ))
      let dx = pos.x - nearestX
      let dz = pos.z - nearestZ
      let distSq = dx * dx + dz * dz
      const r = b.soft ? radius * 0.72 : radius
      if (distSq >= r * r) continue
      if (distSq < 1e-8) {
        // Centered inside – push out along shortest axis
        const left = pos.x - b.minX
        const right = b.maxX - pos.x
        const back = pos.z - b.minZ
        const front = b.maxZ - pos.z
        const m = Math.min(left, right, back, front)
        if (m === left) pos.x = b.minX - r
        else if (m === right) pos.x = b.maxX + r
        else if (m === back) pos.z = b.minZ - r
        else pos.z = b.maxZ + r
      } else {
        const dist = Math.sqrt(distSq)
        const push = (r - dist) / dist
        pos.x += dx * push
        pos.z += dz * push
      }
    }
  }
  // Final safety — never leave NaN in the sim
  if (!Number.isFinite(pos.x) || !Number.isFinite(pos.z)) {
    pos.set(0, pos.y, 0)
  }
}
