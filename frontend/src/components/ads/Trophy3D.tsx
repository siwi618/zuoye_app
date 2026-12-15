import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// The champion's trophy, turned on a lathe: one outline spun round its axis (LatheGeometry), in
// polished platinum lit by a soft studio room, with two handles. Tilted, it turns once in 10 s;
// with reduced motion it stands still. Loaded only when a champion ad is showing (lazy).

const v = (pts: number[][]) => pts.map(([x, y]) => new THREE.Vector2(x, y))
const BASE = v([[0, 0], [0.6, 0], [0.62, 0.03], [0.62, 0.1], [0.58, 0.13], [0.46, 0.15], [0, 0.15]])
const CUP = v([
  [0, 0.15], [0.44, 0.15], [0.44, 0.2], [0.36, 0.22], [0.2, 0.25], [0.12, 0.3], [0.09, 0.42],
  [0.09, 0.5], [0.14, 0.55], [0.2, 0.58], [0.14, 0.62], [0.1, 0.66], [0.14, 0.72], [0.3, 0.78],
  [0.44, 0.88], [0.52, 1.0], [0.56, 1.15], [0.58, 1.3], [0.61, 1.36], [0.57, 1.37], [0.54, 1.3],
  [0.51, 1.16], [0.46, 1.03], [0.31, 0.91], [0, 0.87],
])

export default function Trophy3D({ onFail }: { onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const slot = box.current
    if (!slot) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
    } catch {
      onFail()
      return
    }
    slot.append(renderer.domElement)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    scene.environment = pmrem.fromScene(room, 0.04).texture
    const light = new THREE.DirectionalLight(0xffffff, 1.6)
    light.position.set(2, 3, 4)
    scene.add(light)
    const platinum = new THREE.MeshStandardMaterial({
      color: 0xe9ecef,
      metalness: 1,
      roughness: 0.14,
      side: THREE.DoubleSide,
    })
    const ebony = new THREE.MeshStandardMaterial({ color: 0x1c1e23, metalness: 0.4, roughness: 0.3 })
    const spin = new THREE.Group()
    spin.add(new THREE.Mesh(new THREE.LatheGeometry(BASE, 64), ebony))
    spin.add(new THREE.Mesh(new THREE.LatheGeometry(CUP, 64), platinum))
    for (const s of [-1, 1]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 16, 48, Math.PI), platinum)
      handle.position.set(s * 0.55, 1.1, 0)
      handle.rotation.z = (-s * Math.PI) / 2
      spin.add(handle)
    }
    spin.position.y = -0.68
    const tilt = new THREE.Group()
    tilt.rotation.set(0.14, 0, -0.26)
    tilt.add(spin)
    scene.add(tilt)
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20)
    camera.position.set(0, 0, 5.3)

    const size = () => {
      const w = slot.clientWidth
      const h = slot.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    size()
    const resize = new ResizeObserver(size)
    resize.observe(slot)

    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const t0 = performance.now()
    let raf = 0
    const frame = (now: number) => {
      spin.rotation.y = still.matches ? -0.5 : ((now - t0) / 10000) * Math.PI * 2
      renderer.render(scene, camera)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      resize.disconnect()
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose()
      })
      platinum.dispose()
      ebony.dispose()
      scene.environment?.dispose()
      pmrem.dispose()
      room.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [onFail])

  return <div ref={box} className="absolute inset-0" />
}
