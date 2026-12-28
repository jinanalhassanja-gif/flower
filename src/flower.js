// Decides which word goes where. A word stores only its place on a petal, leaf or stem
// (u = base to tip, v = side to side); the vertex shader works out the 3D surface.
import * as THREE from 'three'

export const KIND = { STEM: 0, LEAF: 1, PETAL: 2, LOOSE: 3 }
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

export const PETALS = 150
const PETAL = ['#3a0618', '#8c1231', '#d93a48', '#f56a55', '#ff9a76', '#ffcba4']
const HEART = ['#4a0a16', '#a81f35', '#e8563f', '#ffa04f', '#ffd587']
const LEAF = ['#0c3029', '#1f6650', '#57a27a', '#b7dcae']
const STEM = ['#0f3a2e', '#2a7558', '#6fae7f']

const { clamp } = THREE.MathUtils

function random(seed) {
  let s = seed
  return () => {
    s = (s + 0x9e3779b9) | 0
    let t = s ^ (s >>> 16)
    t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15
    t = Math.imul(t, 0x735a2d97)
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296
  }
}

const palette = (hex) => {
  const c = hex.map((h) => new THREE.Color(h))
  return (t) => {
    const f = clamp(t, 0, 1) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(f))
    return c[i].clone().lerp(c[i + 1], f - i)
  }
}

// Must match outline() in shaders.js.
const outline = (u) => 1.72 * Math.pow(u, 0.62) * Math.pow(1 - u, 0.5)

export function plantWords(words, { density = 1 } = {}) {
  const rnd = random(2026)
  const jitter = (a) => (rnd() - 0.5) * a
  const tones = { petal: palette(PETAL), heart: palette(HEART), leaf: palette(LEAF), stem: palette(STEM) }
  const out = []

  // Shuffle through all phrases before repeating any.
  let bag = []
  const pick = (maxAspect) => {
    if (bag.length < 30) bag = bag.concat(words.map((w) => [rnd(), w]).sort((a, b) => a[0] - b[0]).map((e) => e[1]))
    const i = bag.slice(0, 30).findIndex((w) => w.aspect <= maxAspect)
    return i < 0 ? null : bag.splice(i, 1)[0]
  }

  // Fill one blade-shaped surface (petal or leaf) with rows of words running base to tip.
  function fillBlade({ kind, L, W, rows, params, delay, color }) {
    const dv = 2 / rows
    for (let r = 0; r < rows; r++) {
      const v = -1 + dv * (r + 0.5)
      let u = 0.05 + rnd() * 0.05
      while (u < 0.985) {
        const h = dv * W * outline(Math.min(u + 0.03, 0.97))
        if (h < 0.011) { u += 0.02; continue }
        const word = pick(((0.99 - u) * L) / h)
        if (!word) break
        const du = (word.aspect * h) / L
        const uc = u + du / 2
        out.push({ word, kind, place: [uc, v, du, dv * 1.28], params, delay: delay(uc), color: color(uc, v) })
        u += du + (0.12 * h) / L
      }
    }
  }

  // Petals, spiralling from the heart outwards.
  for (let i = 0; i < PETALS; i++) {
    const k = i / (PETALS - 1)
    const L = (0.42 + 1.75 * Math.pow(k, 0.8)) * (1 + jitter(0.12))
    const W = (0.13 + 0.33 * Math.pow(k, 0.7)) * (1 + jitter(0.12))
    const shade = jitter(0.16)
    fillBlade({
      kind: KIND.PETAL, L, W,
      rows: Math.max(4, Math.round((5 + 11 * k) * Math.sqrt(density))),
      params: [i * GOLDEN_ANGLE + jitter(0.1), k, L, W],
      delay: (u) => 0.62 * (1 - k) + 0.25 * u + rnd() * 0.13,
      color: (u, v) => {
        const t = 0.02 + 0.92 * Math.pow(u, 1.05) + 0.12 * Math.abs(v) + shade + jitter(0.1)
        return tones.heart(t).lerp(tones.petal(t), clamp(k * 2.6, 0, 1))
      },
    })
  }

  // Leaves: params are azimuth, height on the stem, length, half-width.
  for (const [az, at, L, W] of [[2.75, 0.3, 2.3, 0.55], [0.35, 0.46, 2.0, 0.5], [4.3, 0.62, 1.4, 0.36]]) {
    fillBlade({
      kind: KIND.LEAF, L, W, rows: Math.round(15 * Math.sqrt(density)), params: [az, at, L, W],
      delay: (u) => u * 0.8 + rnd() * 0.2,
      color: (u, v) => tones.leaf(0.12 + 0.3 * u + 0.5 * Math.pow(Math.abs(v), 3) + (Math.abs(v) < 0.08 ? 0.45 : 0) + jitter(0.14)),
    })
  }

  // Stem: strands of words winding up a thin tube.
  const strands = 9
  for (let s = 0; s < strands; s++) {
    let t = rnd() * 0.01
    while (t < 0.985) {
      const h = 0.062
      const word = pick(9)
      const dt = (word.aspect * h) / 5.4
      if (t + dt > 1) break
      out.push({
        word, kind: KIND.STEM, place: [t + dt / 2, (s / strands) * Math.PI * 2, dt, h], params: [0, 0, 5.4, 0.09],
        delay: t, color: tones.stem(0.15 + 0.6 * rnd()),
      })
      t += dt + 0.002
    }
  }

  // Loose words that slip off the bloom and drift down to the water.
  for (let i = 0; i < 70; i++) {
    const word = pick(7)
    const h = 0.05 + rnd() * 0.045
    out.push({
      word, kind: KIND.LOOSE, place: [0, 0, word.aspect * h, h], params: [rnd() * Math.PI * 2, rnd(), rnd(), rnd()],
      delay: rnd(), color: tones.petal(0.5 + rnd() * 0.45),
    })
  }
  return out
}

export function toGeometry(items) {
  const quad = new THREE.PlaneGeometry(1, 1, 6, 1)
  const g = new THREE.InstancedBufferGeometry()
  g.index = quad.index
  g.setAttribute('position', quad.attributes.position)
  g.setAttribute('uv', quad.attributes.uv)
  const add = (name, size, get) => {
    const a = new Float32Array(items.length * size)
    items.forEach((it, i) => a.set(get(it), i * size))
    g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size))
  }
  const rnd = random(7)
  add('aRect', 4, (w) => w.word.uv)
  add('aPlace', 4, (w) => w.place)
  add('aParams', 4, (w) => w.params)
  add('aColor', 3, (w) => w.color.toArray())
  add('aLife', 3, (w) => [w.kind, w.delay, rnd()])
  g.instanceCount = items.length
  return g
}
