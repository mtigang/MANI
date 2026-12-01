import * as THREE from 'three'

/** First-person arms – sleeves + hands; right arm hides while pistol is equipped. */
export class FirstPersonBody {
  group = new THREE.Group()
  private leftArm: THREE.Group
  private rightArm: THREE.Group
  private bob = 0
  private armed = false

  constructor(camera: THREE.Camera) {
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 0.75 })
    const skin = new THREE.MeshStandardMaterial({ color: 0xc4a07a, roughness: 0.65 })

    const makeArm = (side: number) => {
      const g = new THREE.Group()
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.28, 4, 8), sleeve)
      upper.position.set(0, -0.14, 0)
      g.add(upper)
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.11), skin)
      hand.position.set(0, -0.34, 0.01)
      g.add(hand)
      if (side < 0) {
        const watch = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.03, 0.07),
          new THREE.MeshStandardMaterial({ color: 0x333338, metalness: 0.4, roughness: 0.4 })
        )
        watch.position.set(0, -0.26, 0.02)
        g.add(watch)
      }
      // Lower + outward so they sit under the view instead of filling the frame
      g.position.set(side * 0.32, -0.38, -0.52)
      g.rotation.x = 0.55
      g.rotation.z = side * 0.12
      g.scale.setScalar(0.85)
      return g
    }

    this.leftArm = makeArm(-1)
    this.rightArm = makeArm(1)
    this.group.add(this.leftArm, this.rightArm)
    this.group.frustumCulled = false
    camera.add(this.group)
  }

  /** Hide empty right hand while the pistol viewmodel is up. */
  setArmed(armed: boolean) {
    this.armed = armed
    this.rightArm.visible = !armed
    // Support hand slightly closer to center when holding the gun
    this.leftArm.position.x = armed ? -0.22 : -0.32
    this.leftArm.position.y = armed ? -0.32 : -0.38
    this.leftArm.rotation.x = armed ? 0.75 : 0.55
  }

  update(dt: number, moving: boolean, running: boolean) {
    if (moving) {
      this.bob += dt * (running ? 12 : 8)
      const a = Math.sin(this.bob) * (running ? 0.07 : 0.04)
      this.leftArm.rotation.x = (this.armed ? 0.75 : 0.55) + a
      if (!this.armed) this.rightArm.rotation.x = 0.55 - a
    } else {
      this.bob += dt * 2
      const a = Math.sin(this.bob) * 0.01
      this.leftArm.rotation.x = (this.armed ? 0.75 : 0.55) + a
      if (!this.armed) this.rightArm.rotation.x = 0.55 + a
    }
  }

  dispose(camera: THREE.Camera) {
    camera.remove(this.group)
  }
}
