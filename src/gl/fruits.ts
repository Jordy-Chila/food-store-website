import * as THREE from 'three'
import { FRONT_Z } from '../lib/motion'
import { premultiplied } from './cupMaterial'
import { createFruitGeometry } from './fruitShapes'
import { fruitFragment, fruitVertex } from './shaders/fruit'

/** x, y en fracción de pantalla desde el centro; z de 0 (fondo) a FRONT_Z (frente); tamaño. */
const SLOTS: [number, number, number, number][] = [
  [-0.31, 0.12, 0.3, 0.07],
  [-0.215, -0.13, 0.78, 0.115],
  [-0.42, -0.02, 0.6, 0.09],
  [0.25, 0.1, 0.22, 0.062],
  [0.375, -0.03, FRONT_Z, 0.135],
  [0.19, -0.2, 0.66, 0.08],
  [0.45, 0.2, 0.08, 0.05],
  [-0.14, 0.31, 0, 0.042],
  [-0.485, 0.3, 0.12, 0.055],
  [0.13, 0.35, 0.02, 0.036],
]

const random = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export function createFruits() {
  const { geometry, shapes } = createFruitGeometry()
  const material = new THREE.RawShaderMaterial({
    ...premultiplied,
    glslVersion: THREE.GLSL3,
    vertexShader: fruitVertex,
    fragmentShader: fruitFragment,
    side: THREE.DoubleSide,
    uniforms: {
      uView: { value: new THREE.Vector2(1, 1) },
      uShapes: { value: shapes },
      uTravel: { value: new THREE.Vector2() },
      uClock: { value: new THREE.Vector2() },
      uPointer: { value: new THREE.Vector2() },
      uBase: { value: 1 },
      uSpread: { value: 1 },
      uLift: { value: 0 },
      uBg: { value: new THREE.Vector3() },
      uGlow: { value: new THREE.Vector3() },
    },
  })

  const group = (inFront: boolean) => {
    const slot: number[] = []
    const seed: number[] = []
    SLOTS.forEach((values, i) => {
      if (values[2] > 0.5 !== inFront) return
      for (const entering of [0, 1]) {
        slot.push(...values)
        seed.push(random(i + 1), random(i + 41), i % 3 === 1 ? 1 : 0, entering)
      }
    })
    const instanced = geometry.clone() as THREE.InstancedBufferGeometry
    instanced.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(slot), 4))
    instanced.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4))
    instanced.instanceCount = slot.length / 4
    return instanced
  }

  return { material, back: group(false), front: group(true) }
}
