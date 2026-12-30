import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import splashUrl from '../assets/salpicadura.png'
import { flavor, reducedMotion } from '../flavor/store'
import { clamp, flightAt, lerp, smoothstep } from '../lib/motion'
import { createCupGeometry, CupMaterial, premultiplied } from './cupMaterial'
import { bagPoint, director, heroCup, type Flight } from './director'
import { createFruits } from './fruits'
import { createGovernor, frameDelta } from './governor'
import { createLabelTexture } from './labelTexture'
import { heroLayout } from './layout'
import { MotionBlur } from './motionBlur'
import { splashFragment, splashVertex } from './shaders/splash'

const FLIGHT_SECONDS = 0.95
const MAX_FLIGHTS = 5
const LANDED_SIZE = 24

const createSplash = (map: THREE.Texture) =>
  new THREE.RawShaderMaterial({
    ...premultiplied,
    glslVersion: THREE.GLSL3,
    vertexShader: splashVertex,
    fragmentShader: splashFragment,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uView: { value: new THREE.Vector2(1, 1) },
      uPose: { value: new THREE.Vector4() },
      uPrevPose: { value: new THREE.Vector4() },
      uMap: { value: map },
      uTime: { value: 0 },
      uReach: { value: 0 },
      uDark: { value: new THREE.Vector3() },
      uMid: { value: new THREE.Vector3() },
      uLight: { value: new THREE.Vector3() },
    },
  })

export function Scene({ holder }: { holder: RefObject<HTMLDivElement> }) {
  const setDpr = useThree((three) => three.setDpr)
  const splashMap = useLoader(THREE.TextureLoader, splashUrl)

  const kit = useMemo(() => {
    splashMap.colorSpace = THREE.NoColorSpace
    splashMap.anisotropy = 4
    const label = createLabelTexture()
    const cupGeometry = createCupGeometry()
    const cup = new CupMaterial(label)
    const flights = Array.from({ length: MAX_FLIGHTS }, () => {
      const mesh = new THREE.Mesh(cupGeometry, new CupMaterial(label))
      mesh.frustumCulled = false
      mesh.renderOrder = 6
      mesh.visible = false
      return { mesh, job: null as Flight | null, start: 0, spin: 0 }
    })
    const tileMaterial = new CupMaterial(label)
    const tileMesh = new THREE.Mesh(cupGeometry, tileMaterial)
    tileMesh.frustumCulled = false
    const tileScene = new THREE.Scene()
    tileScene.add(tileMesh)
    const tileCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const plane = new THREE.PlaneGeometry(2, 2)
    return { label, cupGeometry, cup, flights, tileMaterial, tileScene, tileCamera, plane, splash: createSplash(splashMap), fruits: createFruits(), blur: new MotionBlur(2) }
  }, [splashMap])

  const heroGroup = useRef<THREE.Group>(null)
  const governor = useMemo(() => createGovernor(Math.min(devicePixelRatio || 1, innerWidth < 768 ? 1.75 : 2)), [])
  const memory = useRef({ time: 0, travel: flavor.state.travel, slosh: 0, sloshVel: 0, lean: 0, lastSpin: 0, pointerX: 0, pointerY: 0, heroLaunch: -10, splash: new THREE.Vector4(), started: false })

  useEffect(() => {
    setDpr(governor.dpr)
    director.ready = true
    return () => {
      director.ready = false
      kit.blur.dispose()
    }
  }, [governor, kit, setDpr])

  useFrame(({ gl, scene, camera, size, viewport }, rawDt) => {
    governor.sample(rawDt)
    if (viewport.dpr !== governor.dpr) setDpr(governor.dpr)
    director.quality = governor.dpr

    const dt = frameDelta(rawDt)
    const m = memory.current
    const state = flavor.state
    const { width, height } = size
    const previousTime = m.time
    m.time += reducedMotion ? 0 : dt
    const time = m.time
    if (!m.started) {
      m.started = true
      m.travel = state.travel
    }

    // Giro: arrastre con inercia más media vuelta por cada cambio de bebida.
    const { drag, pointer } = director
    if (!drag.held) {
      drag.angle += drag.velocity * dt
      drag.velocity *= Math.exp(-dt * 2.6)
    }
    const spin = drag.angle + state.travel * Math.PI
    const spinRate = (spin - m.lastSpin) / dt
    m.lastSpin = spin

    // El líquido se inclina con el giro y vuelve como un muelle.
    m.sloshVel += (clamp(-spinRate * 0.16, -1, 1) - m.slosh) * 60 * dt - m.sloshVel * 5 * dt
    m.slosh = reducedMotion ? 0 : m.slosh + m.sloshVel * dt
    m.pointerX = lerp(m.pointerX, pointer.x, 1 - Math.exp(-dt * 5))
    m.pointerY = lerp(m.pointerY, pointer.y, 1 - Math.exp(-dt * 5))
    m.lean = lerp(m.lean, clamp((m.travel - state.travel) * 1.6, -0.22, 0.22) - m.pointerX * 0.035, 1 - Math.exp(-dt * 7))

    renderTiles(gl, width, height, time)

    // Encargos de vuelo.
    while (director.queue.length) {
      const job = director.queue.shift()!
      const slot = kit.flights.find((item) => !item.job)
      if (!slot) {
        job.done()
        continue
      }
      slot.job = job
      slot.start = time
      slot.spin = job.hero ? spin : 0
      if (job.hero) m.heroLaunch = time
      ;(slot.mesh.material as CupMaterial).reset()
    }
    const flying = kit.flights.some((item) => item.job)
    const exit = Math.max(0, scrollY - height * 5)
    const heroOnScreen = exit < height
    const box = holder.current
    if (box) {
      const fixed = flying && exit > 0
      box.style.position = fixed ? 'fixed' : ''
      box.style.zIndex = fixed ? '25' : ''
    }
    if (!heroOnScreen && !flying) {
      m.travel = state.travel
      return
    }
    const lift = flying ? exit : 0
    if (heroGroup.current) heroGroup.current.visible = heroOnScreen

    if (heroOnScreen) {
      const layout = heroLayout(width, height)
      const returning = smoothstep(0.25, 0.8, time - m.heroLaunch)
      const pop = returning + 0.09 * Math.sin(returning * Math.PI)
      const bob = Math.sin(time * 1.1) * layout.unit * 0.008
      const cupX = m.pointerX * layout.unit * 0.014
      const cupY = layout.cupY + bob + lift
      heroCup.x = width / 2 + cupX
      heroCup.y = height / 2 - layout.cupY - bob
      heroCup.size = layout.unit
      kit.cup.update(state, { x: cupX, y: cupY, size: Math.max(layout.unit * pop, 1), lean: m.lean, spin, slosh: m.slosh, fade: smoothstep(0, 0.25, pop) }, time, width, height)

      // La salpicadura crece a mitad de cada cambio y se recoge al llegar.
      const burst = Math.sin(state.blend * Math.PI)
      const s = kit.splash.uniforms
      const splashSize = layout.unit * (layout.portrait ? 0.74 : 0.92) * (1 + 0.24 * burst)
      m.splash.set(cupX * 0.5, cupY + layout.unit * 0.05, splashSize, -0.12 + state.travel * 0.42)
      s.uPrevPose.value.copy(s.uPose.value.z ? s.uPose.value : m.splash)
      s.uPose.value.copy(m.splash)
      s.uView.value.set(width, height)
      s.uTime.value = time
      s.uReach.value = 0.5 + 0.5 * burst
      s.uDark.value.fromArray(state.colors.splashDark)
      s.uMid.value.fromArray(state.colors.splashMid)
      s.uLight.value.fromArray(state.colors.splashLight)

      const f = kit.fruits.material.uniforms
      f.uView.value.set(width, height)
      f.uTravel.value.set(state.travel, m.travel)
      f.uClock.value.set(time, previousTime)
      f.uPointer.value.set(-m.pointerX, m.pointerY)
      f.uBase.value = layout.portrait ? width * 1.25 : Math.min(width * 0.7, height)
      f.uSpread.value = layout.portrait ? 1.02 : 1
      f.uLift.value = lift + (layout.portrait ? height * 0.1 : 0)
      f.uBg.value.fromArray(state.colors.bg)
      f.uGlow.value.fromArray(state.colors.word)
    }

    // Vuelo parabólico hasta la bolsa.
    const bag = bagPoint()
    for (const slot of kit.flights) {
      slot.mesh.visible = Boolean(slot.job)
      if (!slot.job) continue
      const t = clamp((time - slot.start) / FLIGHT_SECONDS)
      const at = flightAt(slot.job.from, bag, t ** 1.25, Math.max(60, height * 0.16))
      const shrink = smoothstep(0, 1, t ** 0.8)
      ;(slot.mesh.material as CupMaterial).update(
        slot.job.state,
        {
          x: at.x - width / 2,
          y: height / 2 - at.y,
          size: lerp(slot.job.size, LANDED_SIZE, shrink),
          lean: -0.75 * Math.sin(t * Math.PI),
          spin: slot.spin + t * Math.PI * 2,
          slosh: Math.sin(t * 9) * 0.6,
          fade: 1 - smoothstep(0.93, 1, t),
        },
        time, width, height,
      )
      if (t >= 1) {
        slot.job.done()
        slot.job = null
      }
    }

    m.travel = state.travel
    const gain = reducedMotion ? 0 : viewport.dpr * (1 / 60 / dt) * 0.55
    const pixels = gl.getDrawingBufferSize(new THREE.Vector2())
    kit.blur.render(gl, scene, camera, pixels.x, pixels.y, gain)
  }, 1)

  /** Los vasos del menú y de los ingredientes son copias 2D del mismo shader con otro valor de sabor. */
  function renderTiles(gl: THREE.WebGLRenderer, width: number, height: number, time: number) {
    for (const tile of director.tiles) {
      if (!tile.visible) continue
      const { canvas } = tile
      const w = Math.min(canvas.clientWidth, width)
      const h = Math.min(canvas.clientHeight, height)
      if (!w || !h) continue
      const dpr = gl.getPixelRatio()
      const pw = Math.round(w * dpr)
      const ph = Math.round(h * dpr)
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw
        canvas.height = ph
      }
      const unit = h * tile.fill
      kit.tileMaterial.reset()
      kit.tileMaterial.update(tile.state(), { x: 0, y: -h / 2 + h * tile.floor + unit / 2, size: unit, lean: 0, spin: tile.spin(), slosh: 0, fade: 1 }, time, w, h)
      gl.setRenderTarget(null)
      gl.setViewport(0, 0, w, h)
      gl.setScissor(0, 0, w, h)
      gl.setScissorTest(true)
      gl.clear()
      gl.render(kit.tileScene, kit.tileCamera)
      gl.setScissorTest(false)
      gl.setViewport(0, 0, width, height)
      const ctx = canvas.getContext('2d')!
      ctx.clearRect(0, 0, pw, ph)
      ctx.drawImage(gl.domElement, 0, gl.domElement.height - ph, pw, ph, 0, 0, pw, ph)
    }
  }

  return (
    <>
      <group ref={heroGroup}>
        <mesh geometry={kit.plane} material={kit.splash} renderOrder={0} frustumCulled={false} />
        <mesh geometry={kit.fruits.back} material={kit.fruits.material} renderOrder={1} frustumCulled={false} />
        <mesh geometry={kit.cupGeometry} material={kit.cup} renderOrder={2} frustumCulled={false} />
        <mesh geometry={kit.fruits.front} material={kit.fruits.material} renderOrder={3} frustumCulled={false} />
      </group>
      {kit.flights.map((slot, i) => (
        <primitive key={i} object={slot.mesh} />
      ))}
    </>
  )
}
