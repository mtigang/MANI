import * as THREE from 'three'
import type { AABB } from './Collision'
import { detectDevice } from '../core/Device'
import { settings } from '../core/Settings'

/** Shared geometries (created once) */
const GEO = {
  torso: new THREE.CapsuleGeometry(0.22, 0.46, 4, 8),
  arm: new THREE.CapsuleGeometry(0.065, 0.38, 3, 6),
  leg: new THREE.CapsuleGeometry(0.085, 0.44, 3, 6),
  neck: new THREE.CylinderGeometry(0.065, 0.08, 0.14, 8),
  head: new THREE.SphereGeometry(0.15, 12, 10),
  hair: new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  shoe: new THREE.BoxGeometry(0.12, 0.08, 0.24),
  thigh: new THREE.CapsuleGeometry(0.08, 0.22, 3, 6),
  shin: new THREE.CapsuleGeometry(0.07, 0.22, 3, 6),
  knee: new THREE.SphereGeometry(0.065, 6, 6),
  eye: new THREE.SphereGeometry(0.018, 6, 6),
  pupil: new THREE.SphereGeometry(0.01, 6, 6),
  mask: new THREE.SphereGeometry(0.1, 10, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.42),
  placard: new THREE.PlaneGeometry(0.35, 0.45),
  stick: new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6)
}

const SHIRT_COLS = [0x34495e, 0x7b4b3a, 0x596b52, 0x4b4d59, 0x9a8061, 0x354b46, 0x6a5366, 0x555555]
const PANT_COLS = [0x242b35, 0x35312e, 0x303b32, 0x45434a]
const SKIN_COLS = [0xb77e5c, 0xc28b68, 0x98694f, 0xd0a07c, 0xa9775e]
const MASK_COLS = [0xf2f2f0, 0xe8e4dc, 0xd0d0d0, 0x2a2a2a, 0x1a3a2a]
const HAIR_COLS = [0x1a1510, 0x2c1810, 0x3a2a20, 0x111111]

const matCache = new Map<string, THREE.MeshStandardMaterial>()
function mat(key: string, color: number, roughness = 0.86): THREE.MeshStandardMaterial {
  const k = `${key}_${color}`
  let m = matCache.get(k)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness })
    matCache.set(k, m)
  }
  return m
}

export type CrowdState = 'idle' | 'shuffle' | 'look' | 'gesture' | 'react'

export type CrowdMember = {
  group: THREE.Group
  homeX: number
  homeZ: number
  homeYaw: number
  state: CrowdState
  stateT: number
  stateDur: number
  phase: number
  scale: number
  armL: THREE.Object3D
  armR: THREE.Object3D
  legL: THREE.Object3D
  legR: THREE.Object3D
  head: THREE.Object3D
  shoulderL: THREE.Object3D
  shoulderR: THREE.Object3D
  hipL: THREE.Object3D
  hipR: THREE.Object3D
  placard?: THREE.Object3D
  collider: AABB
  colliderActive: boolean
  shuffleTx: number
  shuffleTz: number
  seed: number
}

/** Registry – filled by buildCrowd, consumed by update loop (no scene.traverse) */
export const crowdMembers: CrowdMember[] = []

let chantPhase = 0
let shotReactUntil = 0
let shotX = 0
let shotZ = 0

function shortestAngle(from: number, to: number): number {
  let d = to - from
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

function makePlacardTexture(seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 160
  const ctx = c.getContext('2d')!
  ctx.fillStyle = seed % 2 === 0 ? '#f5f0e6' : '#1a1a1a'
  ctx.fillRect(0, 0, 128, 160)
  ctx.fillStyle = seed % 2 === 0 ? '#c8102e' : '#f5f0e6'
  ctx.font = 'bold 28px Tahoma, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(seed % 3 === 0 ? 'آزادی' : seed % 3 === 1 ? 'عدالت' : 'حقوق', 64, 90)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createCrowdHumanoid(
  parent: THREE.Object3D,
  x: number,
  z: number,
  yaw: number,
  variant: number
): THREE.Group {
  const shirt = mat('shirt', SHIRT_COLS[variant % SHIRT_COLS.length])
  const pants = mat('pant', PANT_COLS[variant % PANT_COLS.length])
  const skin = mat('skin', SKIN_COLS[variant % SKIN_COLS.length], 0.7)
  const hairM = mat('hair', HAIR_COLS[variant % HAIR_COLS.length], 0.9)
  const shoeM = mat('shoe', 0x17191d, 0.7)
  const maskM = mat('mask', MASK_COLS[variant % MASK_COLS.length], 0.8)
  const eyeWhite = mat('eyew', 0xf0ebe3, 0.5)
  const eyeDark = mat('eyed', 0x1a1512, 0.4)

  const scale = 0.9 + (variant % 10) * 0.018
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  group.rotation.y = yaw
  group.scale.setScalar(scale)

  // Hips / shoulders as pivots
  const hipL = new THREE.Group(); hipL.position.set(-0.12, 0.72, 0); group.add(hipL)
  const hipR = new THREE.Group(); hipR.position.set(0.12, 0.72, 0); group.add(hipR)
  const shoulderL = new THREE.Group(); shoulderL.position.set(-0.28, 1.32, 0); group.add(shoulderL)
  const shoulderR = new THREE.Group(); shoulderR.position.set(0.28, 1.32, 0); group.add(shoulderR)

  const torso = new THREE.Mesh(GEO.torso, shirt)
  torso.position.set(0, 1.05, 0)
  torso.castShadow = false
  group.add(torso)

  const neck = new THREE.Mesh(GEO.neck, skin)
  neck.position.set(0, 1.4, 0)
  group.add(neck)

  const head = new THREE.Group()
  head.position.set(0, 1.58, 0)
  const skull = new THREE.Mesh(GEO.head, skin)
  skull.castShadow = false
  head.add(skull)
  const hair = new THREE.Mesh(GEO.hair, hairM)
  hair.position.y = 0.06
  hair.scale.set(1.05, 1.08, 1.05)
  head.add(hair)
  // Brows
  const browMat = mat('brow', 0x2a2018, 0.85)
  for (const sx of [-0.045, 0.045]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.008, 0.012), browMat)
    brow.position.set(sx, 0.055, 0.118)
    brow.rotation.z = sx > 0 ? -0.12 : 0.12
    head.add(brow)
  }
  // Eyes with lids
  for (const sx of [-0.042, 0.042]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), skin)
    socket.position.set(sx, 0.02, 0.11)
    socket.scale.set(1.1, 0.85, 0.7)
    head.add(socket)
    const ew = new THREE.Mesh(GEO.eye, eyeWhite)
    ew.position.set(sx, 0.02, 0.125)
    head.add(ew)
    const ep = new THREE.Mesh(GEO.pupil, eyeDark)
    ep.position.set(sx, 0.02, 0.138)
    head.add(ep)
  }
  // Nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.04, 6), skin)
  nose.position.set(0, -0.005, 0.13)
  nose.rotation.x = Math.PI / 2.4
  head.add(nose)
  // Mouth line
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.008, 0.01),
    mat('lip', 0x8a4a42, 0.7)
  )
  mouth.position.set(0, -0.045, 0.12)
  head.add(mouth)
  // Optional mask (not every NPC)
  if (variant % 3 !== 0) {
    const mask = new THREE.Mesh(GEO.mask, maskM)
    mask.position.set(0, -0.035, 0.07)
    mask.scale.set(1.05, 0.65, 1.0)
    head.add(mask)
  }
  group.add(head)

  const armL = new THREE.Mesh(GEO.arm, shirt)
  armL.position.set(0, -0.22, 0)
  armL.castShadow = false
  shoulderL.add(armL)
  const armR = new THREE.Mesh(GEO.arm, shirt)
  armR.position.set(0, -0.22, 0)
  armR.castShadow = false
  shoulderR.add(armR)

  // Thigh + knee + shin (feet stay on ground via shoe y)
  const legL = new THREE.Group()
  const thighL = new THREE.Mesh(GEO.thigh, pants); thighL.position.set(0, -0.12, 0); legL.add(thighL)
  const kneeL = new THREE.Mesh(GEO.knee, pants); kneeL.position.set(0, -0.26, 0.015); legL.add(kneeL)
  const shinL = new THREE.Mesh(GEO.shin, pants); shinL.position.set(0, -0.4, 0.01); legL.add(shinL)
  hipL.add(legL)
  const legR = new THREE.Group()
  const thighR = new THREE.Mesh(GEO.thigh, pants); thighR.position.set(0, -0.12, 0); legR.add(thighR)
  const kneeR = new THREE.Mesh(GEO.knee, pants); kneeR.position.set(0, -0.26, 0.015); legR.add(kneeR)
  const shinR = new THREE.Mesh(GEO.shin, pants); shinR.position.set(0, -0.4, 0.01); legR.add(shinR)
  hipR.add(legR)

  const shoeL = new THREE.Mesh(GEO.shoe, shoeM)
  shoeL.position.set(-0.12, 0.04, 0.05)
  group.add(shoeL)
  const shoeR = new THREE.Mesh(GEO.shoe, shoeM)
  shoeR.position.set(0.12, 0.04, 0.05)
  group.add(shoeR)

  let placard: THREE.Object3D | undefined
  if (variant % 5 === 0) {
    const stick = new THREE.Mesh(GEO.stick, mat('stick', 0x5a4030))
    stick.position.set(0.22, 0.95, 0.1)
    group.add(stick)
    const board = new THREE.Mesh(
      GEO.placard,
      new THREE.MeshBasicMaterial({ map: makePlacardTexture(variant), side: THREE.DoubleSide })
    )
    board.position.set(0.22, 1.55, 0.1)
    group.add(board)
    placard = board
  }

  parent.add(group)

  const r = 0.3
  const collider: AABB = { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r }
  const member: CrowdMember = {
    group, homeX: x, homeZ: z, homeYaw: yaw,
    state: 'idle', stateT: 0, stateDur: 2 + (variant % 5) * 0.4,
    phase: variant * 0.73, scale,
    armL, armR, legL, legR, head, shoulderL, shoulderR, hipL, hipR,
    placard, collider, colliderActive: true,
    shuffleTx: x, shuffleTz: z, seed: variant
  }
  crowdMembers.push(member)
  group.userData.crowdAnim = true // legacy flag
  group.userData.crowdMember = member
  return group
}

/** Backward-compatible single-entity update (rarely used now) */
export function updateCrowdHumanoid(group: THREE.Group, t: number) {
  const m = group.userData.crowdMember as CrowdMember | undefined
  if (!m) return
  // lightweight idle only (legacy path)
  const s = Math.sin(t * 1.6 + m.phase)
  m.group.position.y = 0
}

export function notifyCrowdShot(x: number, z: number) {
  shotX = x
  shotZ = z
  shotReactUntil = performance.now() / 1000 + 6
}

function pickState(m: CrowdMember, rnd: number): CrowdState {
  const r = (rnd + m.seed * 0.13) % 1
  if (r < 0.45) return 'idle'
  if (r < 0.65) return 'shuffle'
  if (r < 0.8) return 'look'
  return 'gesture'
}

export function updateAllCrowd(
  dt: number,
  t: number,
  playerX: number,
  playerZ: number,
  plazaCx: number,
  plazaCz: number
) {
  chantPhase += dt * 1.15
  const now = t
  const reacting = now < shotReactUntil

  for (let i = 0; i < crowdMembers.length; i++) {
    const m = crowdMembers[i]
    const dx = playerX - m.group.position.x
    const dz = playerZ - m.group.position.z
    const dist = Math.sqrt(dx * dx + dz * dz)

    // LOD: skip distant (cheaper than animating every limb)
    if (dist > 28) {
      m.colliderActive = false
      continue
    }
    // Beyond 16m: freeze pose, keep collider off
    if (dist > 16) {
      m.colliderActive = false
      continue
    }

    m.colliderActive = dist < 7
    m.stateT += dt

    // Shot reaction overrides
    if (reacting) {
      const sx = m.group.position.x - shotX
      const sz = m.group.position.z - shotZ
      const sd = Math.sqrt(sx * sx + sz * sz)
      if (sd < 15) {
        // duck + move away
        m.group.position.y = 0
        m.shoulderL.rotation.x = -1.2
        m.shoulderR.rotation.x = -1.2
        m.head.rotation.x = 0.35
        const away = sd > 0.1 ? 1 / sd : 1
        m.group.position.x += sx * away * 1.8 * dt
        m.group.position.z += sz * away * 1.8 * dt
        // stay in plaza soft bounds
        m.group.position.x = Math.max(plazaCx - 12, Math.min(plazaCx + 12, m.group.position.x))
        m.group.position.z = Math.max(plazaCz - 8, Math.min(plazaCz + 8, m.group.position.z))
        syncCollider(m)
        continue
      }
    } else {
      m.group.position.y = 0
    }

    if (m.stateT >= m.stateDur) {
      m.stateT = 0
      m.state = pickState(m, Math.sin(m.seed * 12.3 + t) * 0.5 + 0.5)
      m.stateDur = 1.8 + (m.seed % 7) * 0.35
      if (m.state === 'shuffle') {
        const a = m.seed * 1.7 + t
        m.shuffleTx = m.homeX + Math.cos(a) * (1 + (m.seed % 3) * 0.3)
        m.shuffleTz = m.homeZ + Math.sin(a) * (1 + (m.seed % 3) * 0.3)
        // plaza clamp
        m.shuffleTx = Math.max(plazaCx - 11, Math.min(plazaCx + 11, m.shuffleTx))
        m.shuffleTz = Math.max(plazaCz - 7, Math.min(plazaCz + 7, m.shuffleTz))
      }
    }

    // Chant wave: hand raise ripple
    const waveDist = Math.hypot(m.group.position.x - plazaCx, m.group.position.z - plazaCz)
    const wave = Math.sin(chantPhase - waveDist * 0.35)
    const waveUp = Math.max(0, wave)

    const breath = Math.sin(t * 1.5 + m.phase) * 0.015
    m.group.position.y = breath

    const walkCycle = Math.sin(t * 6 + m.phase)

    switch (m.state) {
      case 'idle': {
        m.shoulderL.rotation.x = -0.1 + Math.sin(t * 1.2 + m.phase) * 0.05 + waveUp * 0.9
        m.shoulderR.rotation.x = -0.1 + Math.sin(t * 1.3 + m.phase + 1) * 0.05 + waveUp * 0.7
        m.hipL.rotation.x = 0
        m.hipR.rotation.x = 0
        m.head.rotation.y = Math.sin(t * 0.4 + m.phase) * 0.15
        // drift home
        m.group.position.x += (m.homeX - m.group.position.x) * 0.4 * dt
        m.group.position.z += (m.homeZ - m.group.position.z) * 0.4 * dt
        break
      }
      case 'shuffle': {
        const tx = m.shuffleTx - m.group.position.x
        const tz = m.shuffleTz - m.group.position.z
        const td = Math.sqrt(tx * tx + tz * tz) || 1
        const spd = 0.55
        if (td > 0.15) {
          m.group.position.x += (tx / td) * spd * dt
          m.group.position.z += (tz / td) * spd * dt
          const face = Math.atan2(tx, tz)
          m.group.rotation.y += shortestAngle(m.group.rotation.y, face) * 0.08
          m.hipL.rotation.x = walkCycle * 0.45
          m.hipR.rotation.x = -walkCycle * 0.45
          m.shoulderL.rotation.x = -walkCycle * 0.35
          m.shoulderR.rotation.x = walkCycle * 0.35
        } else {
          m.state = 'idle'
          m.stateT = 0
        }
        break
      }
      case 'look': {
        const face = Math.atan2(dx, dz)
        m.group.rotation.y += shortestAngle(m.group.rotation.y, face) * 0.06
        m.head.rotation.y = shortestAngle(0, face - m.group.rotation.y) * 0.5
        m.shoulderL.rotation.x = -0.15
        m.shoulderR.rotation.x = -0.15
        break
      }
      case 'gesture': {
        const gtype = m.seed % 4
        if (gtype === 0) {
          m.shoulderR.rotation.x = -1.4 + Math.sin(t * 4) * 0.15
          m.shoulderL.rotation.x = -0.2
        } else if (gtype === 1) {
          m.shoulderL.rotation.x = -1.5
          m.shoulderR.rotation.x = -1.5
        } else if (gtype === 2) {
          m.shoulderR.rotation.x = -0.8
          m.head.rotation.x = -0.2
        } else {
          m.shoulderL.rotation.x = -0.5 + Math.sin(t * 8) * 0.3
          m.shoulderR.rotation.x = -0.5 + Math.sin(t * 8 + 1) * 0.3
        }
        if (m.placard) m.placard.rotation.z = Math.sin(t * 2 + m.phase) * 0.08
        break
      }
      default:
        break
    }

    // Soft separation
    for (let j = i + 1; j < crowdMembers.length; j++) {
      const o = crowdMembers[j]
      const ox = m.group.position.x - o.group.position.x
      const oz = m.group.position.z - o.group.position.z
      const od = ox * ox + oz * oz
      if (od < 0.55 * 0.55 && od > 0.0001) {
        const d = Math.sqrt(od)
        const push = (0.55 - d) * 0.5 * dt
        m.group.position.x += (ox / d) * push
        m.group.position.z += (oz / d) * push
      }
    }

    // Return yaw softly to home when idle far from player
    if (m.state === 'idle' && dist > 12) {
      m.group.rotation.y += shortestAngle(m.group.rotation.y, m.homeYaw) * 0.03
    }

    syncCollider(m)
  }
}

function syncCollider(m: CrowdMember) {
  const r = 0.3 * m.scale
  m.collider.minX = m.group.position.x - r
  m.collider.maxX = m.group.position.x + r
  m.collider.minZ = m.group.position.z - r
  m.collider.maxZ = m.group.position.z + r
}

/** Push active crowd colliders into array (no alloc of AABB objects) */
export function appendActiveCrowdColliders(out: AABB[]) {
  for (const m of crowdMembers) {
    if (m.colliderActive) out.push(m.collider)
  }
}

export function clearCrowdMembers() {
  crowdMembers.length = 0
}

export function recommendedCrowdCount(): number {
  const mobile = detectDevice() === 'mobile'
  const quality = settings.get().graphicsQuality
  // Fewer agents: each humanoid has multiple skinned transforms every frame.
  const desktop = { low: 12, medium: 18, high: 24, ultra: 32 }
  const handheld = { low: 8, medium: 12, high: 16, ultra: 18 }
  return mobile ? handheld[quality] : desktop[quality]
}

/** Clustered placement: groups of 3–8 with path to (samanX,samanZ) kept clear */
export function placeCrowdClustered(
  parent: THREE.Object3D,
  cx: number,
  cz: number,
  samanX: number,
  samanZ: number,
  rnd: () => number,
  count: number,
  colliders: AABB[]
) {
  clearCrowdMembers()
  let placed = 0
  let clusterId = 0
  while (placed < count) {
    const clusterSize = 3 + Math.floor(rnd() * 6)
    // Keep corridor toward Saman (along +X from west) open: avoid |z - samanZ| < 1.2 near path
    let ccx = cx + (rnd() - 0.5) * 12
    let ccz = cz + (rnd() - 0.5) * 8
    // Bias: most face police (west, -X) → yaw ≈ π/2 or -π/2 depending on coord; police at low x so face -X → yaw = π/2
    for (let j = 0; j < clusterSize && placed < count; j++) {
      const px = ccx + (rnd() - 0.5) * 2.2
      const pz = ccz + (rnd() - 0.5) * 2.2
      const dx = px - samanX
      const dz = pz - samanZ
      if (dx * dx + dz * dz < 2.5 * 2.5) continue
      // open path band along z≈samanZ from x=40..50
      if (Math.abs(pz - samanZ) < 1.15 && px > samanX - 8 && px < samanX + 2) continue
      // Face mostly toward police (negative X)
      let yaw = Math.PI / 2 + (rnd() - 0.5) * 0.5
      if (rnd() > 0.7) yaw = rnd() * Math.PI * 2
      createCrowdHumanoid(parent, px, pz, yaw, placed + clusterId * 3)
      placed++
    }
    clusterId++
    if (clusterId > 40) break
  }
  for (const m of crowdMembers) colliders.push(m.collider)
}
