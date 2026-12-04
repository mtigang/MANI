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
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.04), black)
  plate.position.set(0, 1.35, 0)
  g.add(plate)
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.95, 0.08), black)
  frame.position.set(0, 1.35, 0.06)
  g.add(frame)

  // A 16:9 television composition: Persian title on the left and the
  // user's portrait 9:16 footage on the right.
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 576
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('TV canvas context unavailable')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const screenMaterial = new THREE.MeshStandardMaterial({
    map: texture, emissiveMap: texture, emissive: 0xffffff,
    emissiveIntensity: 0.75, roughness: 0.3
  })
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), screenMaterial)
  screen.position.set(0, 1.35, 0.11)
  screen.visible = false
  g.add(screen)

  g.userData.tvCanvas = canvas
  g.userData.tvContext = ctx
  g.userData.tvTexture = texture
  screen.userData.isGlass = true
  screen.userData.tvScreen = true
  g.userData.tvScreen = screen
  g.userData.tvPowered = false
  scene.add(g)
  return g
}

export function updateRealisticTV(tv: THREE.Group | null, video: HTMLVideoElement | null) {
  if (!tv || !tv.userData.tvPowered) return
  const ctx = tv.userData.tvContext as CanvasRenderingContext2D | undefined
  const canvas = tv.userData.tvCanvas as HTMLCanvasElement | undefined
  const texture = tv.userData.tvTexture as THREE.CanvasTexture | undefined
  if (!ctx || !canvas || !texture) return

  const w = canvas.width, h = canvas.height
  // Iran International news look: dark studio + red/blue brand bar
  ctx.fillStyle = '#0a0e14'
  ctx.fillRect(0, 0, w, h)
  // Top ticker bar
  ctx.fillStyle = '#0d1520'
  ctx.fillRect(0, 0, w, 52)
  ctx.fillStyle = '#e10600'
  ctx.fillRect(0, 52, w, 3)
  ctx.fillStyle = '#1091EC'
  ctx.fillRect(0, 55, w, 2)

  // Logo (loaded once onto userData)
  const logo = tv.userData.iiLogo as HTMLImageElement | undefined
  if (!logo) {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.src = `${import.meta.env.BASE_URL}assets/tv/iran-intl-logo.png`
    tv.userData.iiLogo = img
  } else if (logo.complete && logo.naturalWidth > 0) {
    const lw = 168, lh = 72
    ctx.drawImage(logo, 18, 8, lw * 0.55, lh * 0.55)
  } else {
    // fallback brand blocks matching real logo colors
    ctx.fillStyle = '#c8102e'
    ctx.fillRect(16, 12, 70, 28)
    ctx.fillStyle = '#1091EC'
    ctx.fillRect(86, 12, 70, 28)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 14px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('ایران', 51, 32)
    ctx.fillText('IRAN', 121, 32)
  }

  // LIVE + date 18 Dey 1404
  ctx.fillStyle = '#e10600'
  ctx.beginPath()
  ctx.arc(w - 118, 26, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 18px "Segoe UI", Tahoma, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('LIVE', w - 105, 32)
  ctx.fillStyle = '#9eb0c4'
  ctx.font = '15px "Segoe UI", Tahoma, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('پنجشنبه ۱۸ دی ۱۴۰۴  ·  تهران', w - 16, 48)

  // Left panel headline
  ctx.fillStyle = '#121a24'
  ctx.fillRect(0, 60, 420, h - 60)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 36px Tahoma, "Segoe UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('تصاویر اعتراضات', 210, 200)
  ctx.fillStyle = '#1091EC'
  ctx.font = '20px Tahoma, sans-serif'
  ctx.fillText('گزارش ویژه · ایران اینترنشنال', 210, 250)
  ctx.fillStyle = '#8a9bb0'
  ctx.font = '18px Tahoma, sans-serif'
  ctx.fillText('۱۸ دی ۱۴۰۴', 210, 290)

  // Divider
  ctx.fillStyle = '#1e2a38'
  ctx.fillRect(420, 60, 6, h - 60)

  const videoX = 430, videoW = w - 430, videoH = h - 60
  ctx.fillStyle = '#000'
  ctx.fillRect(videoX, 60, videoW, videoH)
  if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
    const sourceRatio = video.videoWidth / video.videoHeight
    const targetRatio = videoW / videoH
    let sx = 0, sy = 0, sw = video.videoWidth, sh = video.videoHeight
    if (sourceRatio > targetRatio) {
      sw = video.videoHeight * targetRatio
      sx = (video.videoWidth - sw) / 2
    } else {
      sh = video.videoWidth / targetRatio
      sy = (video.videoHeight - sh) / 2
    }
    ctx.drawImage(video, sx, sy, sw, sh, videoX, 60, videoW, videoH)
  } else {
    ctx.fillStyle = '#8a9bb0'
    ctx.font = '20px Tahoma, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('در حال بارگذاری ویدئو…', videoX + videoW / 2, 60 + videoH / 2)
  }
  // Bottom news bar
  ctx.fillStyle = '#e10600'
  ctx.fillRect(0, h - 36, w, 36)
  ctx.fillStyle = '#fff'
  ctx.font = '16px Tahoma, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('ایران اینترنشنال  ·  پوشش زنده اعتراضات سراسری', w - 20, h - 14)
  texture.needsUpdate = true
}

export function createInteractiveWardrobe(scene: THREE.Scene, x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  const wood = new THREE.MeshStandardMaterial({ color: 0x654832, roughness: 0.62 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x30231c, roughness: 0.85 })
  const brass = new THREE.MeshStandardMaterial({ color: 0xc49a45, metalness: 0.65, roughness: 0.3 })
  const width = 1.5, height = 2.35, depth = 0.72

  const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.06), dark)
  back.position.set(0, height / 2, -depth / 2)
  g.add(back)
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.07, height, depth), wood)
    panel.position.set(side * (width / 2 - 0.035), height / 2, 0)
    g.add(panel)
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, depth), wood)
  top.position.set(0, height - 0.035, 0)
  g.add(top)
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, depth), wood)
  bottom.position.set(0, 0.035, 0)
  g.add(bottom)
  for (const y of [0.78, 1.48]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, 0.045, depth - 0.12), wood)
    shelf.position.set(0, y, -0.015)
    g.add(shelf)
  }

  const doors: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group()
    hinge.position.set(side * (width / 2 - 0.035), 0, depth / 2 + 0.025)
    const door = new THREE.Mesh(new THREE.BoxGeometry(width / 2 - 0.035, height - 0.08, 0.055), wood)
    door.position.set(-side * (width / 4 - 0.02), height / 2, 0)
    door.castShadow = true
    hinge.add(door)
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.045), brass)
    handle.position.set(-side * 0.1, height / 2, 0.045)
    hinge.add(handle)
    g.add(hinge)
    doors.push(hinge)
  }

  g.userData.wardrobeDoors = doors
  g.userData.dynamic = true
  doors.forEach((d) => { d.userData.dynamic = true })
  g.userData.wardrobeOpen = false
  g.userData.wardrobeTarget = 0
  scene.add(g)
  return g
}

export function toggleInteractiveWardrobe(g: THREE.Group | null) {
  if (!g) return
  g.userData.wardrobeOpen = !g.userData.wardrobeOpen
  g.userData.wardrobeTarget = g.userData.wardrobeOpen ? 1.18 : 0
}

export function updateInteractiveWardrobe(g: THREE.Group | null, dt: number) {
  if (!g) return
  const doors = g.userData.wardrobeDoors as THREE.Group[] | undefined
  if (!doors) return
  const target = Number(g.userData.wardrobeTarget || 0)
  doors.forEach((door, index) => {
    const direction = index === 0 ? -1 : 1
    const desired = direction * target
    door.rotation.y = THREE.MathUtils.damp(door.rotation.y, desired, 7, dt)
  })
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
