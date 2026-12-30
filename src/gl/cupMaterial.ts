import * as THREE from 'three'
import type { FlavorState, Rgb } from '../flavor/mix'
import { CUP_BOX, cupFragment, cupVertex } from './shaders/cup'

/** Mezcla con alfa premultiplicado: sirve igual para el color y para el buffer de velocidad. */
export const premultiplied = {
  transparent: true,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const

export function createCupGeometry() {
  const { left, right, bottom, top } = CUP_BOX
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([left, bottom, 0, right, bottom, 0, right, top, 0, left, top, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}

const COLOR_UNIFORMS = {
  uGlass: 'glass',
  uLabel: 'label',
  uLabelInk: 'labelInk',
  uSurface: 'surface',
  uLiquidTop: 'liquidTop',
  uLiquidMid: 'liquidMid',
  uLiquidBottom: 'liquidBottom',
} as const

export type CupPose = { x: number; y: number; size: number; lean: number; spin: number; slosh: number; fade: number }

export class CupMaterial extends THREE.RawShaderMaterial {
  private last: CupPose | null = null

  constructor(label: THREE.Texture) {
    super({
      ...premultiplied,
      glslVersion: THREE.GLSL3,
      vertexShader: cupVertex,
      fragmentShader: cupFragment,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uView: { value: new THREE.Vector2(1, 1) },
        uPose: { value: new THREE.Vector3() },
        uPrevPose: { value: new THREE.Vector3() },
        uLean: { value: new THREE.Vector2() },
        uLabelMap: { value: label },
        uTime: { value: 0 },
        uSpin: { value: 0 },
        uSpinVel: { value: 0 },
        uSlosh: { value: 0 },
        uFade: { value: 1 },
        uLayers: { value: new THREE.Vector4() },
        ...Object.fromEntries(Object.keys(COLOR_UNIFORMS).map((key) => [key, { value: new THREE.Vector3() }])),
      },
    })
  }

  /** Olvida la posición anterior: el siguiente fotograma no deja estela. */
  reset() {
    this.last = null
  }

  update(state: FlavorState, pose: CupPose, time: number, width: number, height: number) {
    const u = this.uniforms
    const last = this.last ?? pose
    u.uView.value.set(width, height)
    u.uPose.value.set(pose.x, pose.y, pose.size)
    u.uPrevPose.value.set(last.x, last.y, last.size)
    u.uLean.value.set(pose.lean, last.lean)
    u.uSpin.value = pose.spin
    u.uSpinVel.value = pose.spin - last.spin
    u.uSlosh.value = pose.slosh
    u.uFade.value = pose.fade
    u.uTime.value = time
    u.uLayers.value.fromArray(state.layers)
    for (const [uniform, key] of Object.entries(COLOR_UNIFORMS)) {
      u[uniform].value.fromArray(state.colors[key as (typeof COLOR_UNIFORMS)[keyof typeof COLOR_UNIFORMS]] as Rgb)
    }
    this.last = { ...pose }
  }
}
