import * as THREE from 'three'

/** Bed with more detail */
export function createRealisticBed(scene: THREE.Scene, x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY

  const wood = new THREE.MeshStandardMaterial({ color: 0x5c4030, roughness: 0.5, metalness: 0.05 })
  const sheet = new THREE.MeshStandardMaterial({ color: 0xe8e0d4, roughness: 0.88 })
  const blanket = new THREE.MeshStandardMaterial({ color: 0x6a7a8a, roughness: 0.82 })
  const pillowM = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.8 })

  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.32, 1.55), wood)
  frame.position.y = 0.28
  frame.castShadow = true
  g.add(frame)
  for (const [lx, lz] of [[-0.95, -0.6], [-0.95, 0.6], [0.95, -0.6], [0.95, 0.6]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.12), wood)
    leg.position.set(lx, 0.14, lz)
    g.add(leg)
  }
  const mat = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.2, 1.4), sheet)
  mat.position.y = 0.54
  mat.castShadow = true
  g.add(mat)
  // Messy blanket
  const bl = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 1.35), blanket)
  bl.position.set(0.35, 0.68, 0.02)
  bl.rotation.z = -0.04
  g.add(bl)
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.7), pillowM)
  pillow.position.set(-0.75, 0.72, 0)
  g.add(pillow)
  const pillow2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.65), pillowM)
  pillow2.position.set(-0.7, 0.7, 0.35)
  pillow2.rotation.z = 0.1
  g.add(pillow2)
  const hb = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.0, 0.12), wood)
  hb.position.set(0, 0.85, -0.72)
  hb.castShadow = true
  g.add(hb)
  // Headboard slats
  for (let i = -2; i <= 2; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.04), wood)
    s.position.set(i * 0.4, 0.85, -0.65)
    g.add(s)
  }

  scene.add(g)
  return g
}

/** Sofa – back faces -Z by default; rotY to orient toward table */
export function createRealisticSofa(scene: THREE.Scene, x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY

  const fabric = new THREE.MeshStandardMaterial({ color: 0x3d4f5f, roughness: 0.75, metalness: 0.02 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a3540, roughness: 0.7 })
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.35, 0.9), fabric)
  seat.position.set(0, 0.35, 0.05)
  seat.castShadow = true
  g.add(seat)
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 0.22), fabric)
  back.position.set(0, 0.75, -0.38)
  back.castShadow = true
  g.add(back)
  for (const sx of [-1.05, 1.05]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 0.95), dark)
    arm.position.set(sx, 0.52, 0)
    g.add(arm)
  }
  for (const cx of [-0.5, 0.5]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.72), fabric)
    c.position.set(cx, 0.6, 0.08)
    g.add(c)
  }
  // Legs
  for (const [lx, lz] of [[-0.9, -0.35], [-0.9, 0.35], [0.9, -0.35], [0.9, 0.35]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 8), dark)
    leg.position.set(lx, 0.09, lz)
    g.add(leg)
  }

  scene.add(g)
  return g
}

export function createRealisticTV(scene: THREE.Scene, x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY

  const black = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.35, metalness: 0.35 })
  // Wall mount plate
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.04), black)
  plate.position.set(0, 1.35, 0)
  g.add(plate)
  // Frame
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.95, 0.08), black)
  frame.position.set(0, 1.35, 0.06)
  g.add(frame)
  // Screen with canvas texture
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 288
  const ctx = canvas.getContext('2d')!
  // Soft living image (gradient + abstract city night)
  const grd = ctx.createLinearGradient(0, 0, 0, 288)
  grd.addColorStop(0, '#0a1628')
  grd.addColorStop(0.5, '#1a3050')
  grd.addColorStop(1, '#0c1828')
  ctx.fillStyle = grd
  ctx.fillRect(0, 0, 512, 288)
  ctx.fillStyle = '#c41e3a'
  ctx.fillRect(0, 0, 512, 36)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 22px Tahoma, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('شبکه خبر', 256, 26)
  // Fake news tickers
  ctx.fillStyle = 'rgba(255,255,255,0.15)'
  ctx.fillRect(20, 60, 280, 140)
  ctx.fillStyle = 'rgba(100,140,180,0.3)'
  ctx.fillRect(320, 60, 170, 90)
  ctx.fillStyle = '#aabbcc'
  ctx.font = '14px Tahoma, sans-serif'
  ctx.fillText('گزارش ویژه · ۱۸ دی ۱۴۰۴', 256, 260)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const screenM = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: 0.55,
    roughness: 0.3
  })
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), screenM)
  screen.position.set(0, 1.35, 0.11)
  g.add(screen)

  scene.add(g)
  return g
}

export function createRealisticWardrobe(scene: THREE.Scene, x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.55 })
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.55), wood)
  body.position.y = 1.1
  body.castShadow = true
  g.add(body)
  // Doors seam
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.0, 0.02), new THREE.MeshStandardMaterial({ color: 0x3a2a20 }))
  seam.position.set(0, 1.1, 0.28)
  g.add(seam)
  for (const hx of [-0.35, 0.35]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.04), new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.6 }))
    h.position.set(hx, 1.1, 0.3)
    g.add(h)
  }
  scene.add(g)
  return g
}

export function createRealisticChair(scene: THREE.Scene, x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.55 })
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.45), wood)
  seat.position.y = 0.45
  g.add(seat)
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.06), wood)
  back.position.set(0, 0.72, -0.2)
  g.add(back)
  for (const [lx, lz] of [[-0.18, -0.18], [-0.18, 0.18], [0.18, -0.18], [0.18, 0.18]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 6), wood)
    leg.position.set(lx, 0.22, lz)
    g.add(leg)
  }
  scene.add(g)
  return g
}

/** Kitchen counter unit facing +Z by default */
export function createKitchenUnit(scene: THREE.Scene, x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  const cabinet = new THREE.MeshStandardMaterial({ color: 0x6b5344, roughness: 0.55 })
  const counter = new THREE.MeshStandardMaterial({ color: 0xe8e0d4, roughness: 0.45 })
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.7, roughness: 0.28 })

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.7), cabinet)
  base.position.y = 0.45
  base.castShadow = true
  g.add(base)
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.72), counter)
  top.position.y = 0.93
  g.add(top)
  // Upper cabinets
  const upper = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 0.4), cabinet)
  upper.position.set(0, 2.5, -0.12)
  g.add(upper)
  // Sink
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.42), steel)
  sink.position.set(-0.9, 0.96, 0.05)
  g.add(sink)
  const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 8), steel)
  faucet.position.set(-0.9, 1.15, -0.1)
  g.add(faucet)
  // Stove
  const stove = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.5), steel)
  stove.position.set(0.7, 0.97, 0.05)
  g.add(stove)
  for (const ox of [-0.14, 0.14]) {
    for (const oz of [-0.1, 0.1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10), new THREE.MeshStandardMaterial({ color: 0x222228 }))
      b.position.set(0.7 + ox, 1.0, 0.05 + oz)
      g.add(b)
    }
  }
  scene.add(g)
  return g
}

export function createFridge(scene: THREE.Scene, x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  const steel = new THREE.MeshStandardMaterial({ color: 0xc0c8d0, metalness: 0.65, roughness: 0.3 })
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.1, 0.75), steel)
  body.position.y = 1.05
  body.castShadow = true
  g.add(body)
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.04), new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.8 }))
  handle.position.set(0.38, 1.15, 0.38)
  g.add(handle)
  scene.add(g)
  return g
}
