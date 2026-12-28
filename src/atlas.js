// Draws every phrase once into a texture. The browser shapes the text, so joined
// Arabic, Devanagari conjuncts, Khmer, Nastaliq and the rest come out correct.
import * as THREE from 'three'
import phrases from './phrases.json'
import manifest from './fonts/manifest.json'

const files = import.meta.glob('./fonts/*.woff2', { eager: true, query: '?url', import: 'default' })
const ROW = 128, PAD = 14, WIDTH = 4096
const FALLBACK = '"Noto Sans","Segoe UI","Nirmala UI",serif'

async function loadStacks() {
  const stacks = {}
  for (const m of manifest) (stacks[m.key] ||= []).push(`"${m.family}"`)
  await Promise.all(manifest.map(async (m) => {
    try {
      const face = new FontFace(m.family, `url(${files[`./fonts/${m.file}`]})`, { weight: '600' })
      document.fonts.add(await face.load())
    } catch (e) {
      console.warn('Font did not load, using a system font:', m.family, e)
    }
  }))
  return (key) => [...(stacks[key] || []), FALLBACK].join(',')
}

export async function createAtlas() {
  const stack = await loadStacks()
  const canvas = document.createElement('canvas')
  const g = canvas.getContext('2d')
  const setFont = (p, px) => {
    g.font = `600 ${px}px ${stack(p.font)}`
    g.direction = p.rtl ? 'rtl' : 'ltr'
    g.textAlign = 'left'
  }

  // Scale each phrase so its ink fills the row, then pack rows left to right.
  let x = 0, row = 0
  const cells = phrases.map((p) => {
    setFont(p, 100)
    const m = g.measureText(p.text)
    const ink = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
    const px = Math.min(118, (100 * (ROW - PAD * 2)) / ink), k = px / 100
    const cell = {
      p, px, left: m.actualBoundingBoxLeft * k, up: m.actualBoundingBoxAscent * k, down: m.actualBoundingBoxDescent * k,
      w: Math.ceil((m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * k) + PAD * 2,
    }
    if (x + cell.w > WIDTH) { x = 0; row++ }
    cell.x = x; cell.y = row * ROW; x += cell.w
    return cell
  })

  canvas.width = WIDTH
  canvas.height = THREE.MathUtils.ceilPowerOfTwo((row + 1) * ROW)
  g.fillStyle = '#fff'
  for (const c of cells) {
    setFont(c.p, c.px)
    g.fillText(c.p.text, c.x + PAD + c.left, c.y + ROW / 2 + (c.up - c.down) / 2)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = 8
  const H = canvas.height
  return {
    texture,
    size: new THREE.Vector2(WIDTH, H),
    words: cells.map((c) => ({
      aspect: c.w / ROW,
      uv: [c.x / WIDTH, 1 - (c.y + ROW) / H, (c.x + c.w) / WIDTH, 1 - c.y / H],
    })),
  }
}
