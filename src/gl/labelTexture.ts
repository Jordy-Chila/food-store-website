import * as THREE from 'three'

const W = 2048
const H = 640

/**
 * La única textura 2D del vaso. Cubre media vuelta y se repite en la otra media.
 * No lleva colores: R = tinta principal, G = tinta secundaria, B = zona de etiqueta.
 */
export function createLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const BLUE = '#0000ff'
  const MAIN = '#ff00ff'
  const SECOND = '#00ffff'

  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)

  // Banda con el borde superior ondulado: la misma onda que el líquido, congelada.
  const edge = (x: number) => {
    const a = (x / W) * Math.PI * 2
    return 44 + 16 * (0.42 * Math.sin(3 * a) + 0.24 * Math.sin(6 * a)) * 1.6
  }
  ctx.fillStyle = BLUE
  ctx.beginPath()
  ctx.moveTo(0, H - 34)
  for (let x = 0; x <= W; x += 8) ctx.lineTo(x, edge(x))
  ctx.lineTo(W, H - 34)
  ctx.closePath()
  ctx.fill()

  const text = (value: string, size: number, x: number, y: number, width: number, color: string, weight = 800) => {
    ctx.font = `${weight} ${size}px "Anybody Variable", system-ui, sans-serif`
    ctx.fillStyle = color
    ctx.textBaseline = 'alphabetic'
    const natural = ctx.measureText(value).width
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(width / natural, 1)
    ctx.fillText(value, 0, 0)
    ctx.restore()
  }

  // El frente queda centrado en u = 0.5.
  text('Shop', 222, 616, 268, 816, MAIN)
  text('Eat', 222, 616, 482, 816, MAIN)

  // Olas de separación entre frente y dorso.
  ctx.lineWidth = 13
  ctx.lineCap = 'round'
  ctx.strokeStyle = SECOND
  for (const left of [70, 1570]) {
    for (let row = 0; row < 7; row++) {
      ctx.beginPath()
      for (let x = 0; x <= 408; x += 6) {
        const y = 134 + row * 62 + 15 * Math.sin((x / 408) * Math.PI * 6 + row * 0.9)
        if (x) ctx.lineTo(left + x, y)
        else ctx.moveTo(left + x, y)
      }
      ctx.stroke()
    }
  }
  text('Bebida fría', 50, 616, 560, 392, SECOND, 700)
  text('400 ml', 50, 1212, 560, 220, SECOND, 700)

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.anisotropy = 8
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.colorSpace = THREE.NoColorSpace
  return texture
}
