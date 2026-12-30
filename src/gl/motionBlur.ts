import * as THREE from 'three'
import { blurFragment, neighborFragment, passVertex, tileFragment, TILE } from './shaders/blur'

const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: passVertex,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  })

const smallTarget = () =>
  new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
  })

/** Dibuja la escena en color + velocidad y la desenfoca solo en la dirección en que se mueve cada cosa. */
export class MotionBlur {
  private target: THREE.WebGLRenderTarget
  private tiles = smallTarget()
  private neighbors = smallTarget()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private scene = new THREE.Scene()
  private quad: THREE.Mesh
  private tilePass = pass(tileFragment, { uVelocity: { value: null }, uGain: { value: 0 } })
  private neighborPass = pass(neighborFragment, { uTiles: { value: null } })
  private blurPass = pass(blurFragment, {
    uColor: { value: null },
    uVelocity: { value: null },
    uNeighbors: { value: null },
    uGain: { value: 0 },
    uSize: { value: new THREE.Vector2(1, 1) },
  })

  /** El vaso ya suaviza sus bordes en el shader; el multimuestreo es para las frutas. */
  constructor(samples: number) {
    this.target = new THREE.WebGLRenderTarget(1, 1, { count: 2, samples, depthBuffer: true })
    this.target.textures[1].type = THREE.HalfFloatType
    const triangle = new THREE.BufferGeometry()
    triangle.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.quad = new THREE.Mesh(triangle, this.blurPass)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  private resize(width: number, height: number) {
    if (this.target.width === width && this.target.height === height) return
    this.target.setSize(width, height)
    this.tiles.setSize(Math.ceil(width / TILE), Math.ceil(height / TILE))
    this.neighbors.setSize(this.tiles.width, this.tiles.height)
    this.blurPass.uniforms.uSize.value.set(width, height)
  }

  private run(gl: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material
    gl.setRenderTarget(target)
    gl.render(this.scene, this.camera)
  }

  /** `gain` convierte píxeles por fotograma en media longitud de estela. */
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, gain: number) {
    this.resize(width, height)
    gl.setRenderTarget(this.target)
    gl.render(scene, camera)

    this.tilePass.uniforms.uVelocity.value = this.target.textures[1]
    this.tilePass.uniforms.uGain.value = gain
    this.run(gl, this.tilePass, this.tiles)
    this.neighborPass.uniforms.uTiles.value = this.tiles.texture
    this.run(gl, this.neighborPass, this.neighbors)

    const u = this.blurPass.uniforms
    u.uColor.value = this.target.textures[0]
    u.uVelocity.value = this.target.textures[1]
    u.uNeighbors.value = this.neighbors.texture
    u.uGain.value = gain
    this.run(gl, this.blurPass, null)
  }

  dispose() {
    ;[this.target, this.tiles, this.neighbors, this.tilePass, this.neighborPass, this.blurPass].forEach((item) => item.dispose())
    this.quad.geometry.dispose()
  }
}
