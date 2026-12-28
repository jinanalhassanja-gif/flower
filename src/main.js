import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { createAtlas } from './atlas.js'
import { plantWords, toGeometry } from './flower.js'
import * as shaders from './shaders.js'

const END = 27 // seconds until the visitor takes over the camera

const query = new URLSearchParams(location.search)
const frozen = query.has('t') ? Number(query.get('t')) || 0 : null // ?t=14 shows one moment
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const ease = (t, from, to) => {
  const x = THREE.MathUtils.clamp((t - from) / (to - from), 0, 1)
  return x * x * x * (x * (x * 6 - 15) + 10)
}

// The whole growth as a function of time: seconds in, uniform values out.
function growAt(t, u) {
  u.uTime.value = t
  u.uGrow.value = 0.05 + 0.95 * ease(t, 0.5, 13)
  u.uGather.value = THREE.MathUtils.clamp((t - 0.4) / 15, 0, 1)
  u.uBud.value = 0.2 + 0.8 * ease(t, 1, 15)
  u.uLeaf.value = ease(t, 4.5, 15)
  u.uBloom.value = THREE.MathUtils.clamp((t - 10) / 12.5, 0, 1)
  u.uTilt.value = 0.1 + 0.62 * ease(t, 11, 22)
  u.uLoose.value = ease(t, 20, 26)
}

// Camera keys: time, distance, azimuth, elevation (degrees), look-at height (null = follow the bud),
// and the width that must stay in view, which moves the camera back on tall phone screens
const SHOTS = [
  [0, 4.4, -58, 10, null, 1.7],
  [9, 7.4, -30, 12, null, 2.8],
  [16, 8.6, 26, 24, null, 5],
  [21, 8.2, 8, 30, null, 5],
  [END, 22, -14, 6, 0.9, 5.6],
]

function cameraAt(t, camera, target) {
  let i = 0
  while (i < SHOTS.length - 2 && t > SHOTS[i + 1][0]) i++
  const a = SHOTS[i], b = SHOTS[i + 1], k = ease(t, a[0], b[0])
  const mix = (n) => THREE.MathUtils.lerp(a[n], b[n], k)
  const follow = 0.3 + 5.4 * (0.05 + 0.95 * ease(t, 0.5, 13)) + 0.35 * ease(t, 1, 15)
  target.set(0, THREE.MathUtils.lerp(a[4] ?? follow, b[4] ?? follow, k), 0)
  const viewWidth = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect // at distance 1
  const distance = Math.max(mix(1), mix(5) / viewWidth)
  const az = THREE.MathUtils.degToRad(mix(2)), el = THREE.MathUtils.degToRad(mix(3))
  camera.position.setFromSphericalCoords(distance, Math.PI / 2 - el, az).add(target)
  camera.position.y = Math.max(0.3, camera.position.y)
  camera.lookAt(target)
}

async function start() {
  const canvas = document.getElementById('scene')
  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  } catch (e) {
    canvas.style.display = 'none'
    document.getElementById('error').style.display = 'block'
    return
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25

  const small = Math.min(innerWidth, innerHeight) < 700
  const atlas = await createAtlas()
  const geometry = toGeometry(plantWords(atlas.words, { density: small ? 0.7 : 1 }))

  const u = {}
  for (const k of ['uTime', 'uGrow', 'uGather', 'uBud', 'uLeaf', 'uBloom', 'uTilt', 'uLoose']) u[k] = { value: 0 }
  Object.assign(u, { uMap: { value: atlas.texture }, uMapSize: { value: atlas.size } })

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#0b0610')
  const add = (object, order) => {
    object.frustumCulled = false
    object.renderOrder = order
    scene.add(object)
  }

  for (const mirror of [0, 1]) {
    add(new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: { ...u, uMirror: { value: mirror } },
      defines: { ATLAS_ASPECT: (atlas.size.x / atlas.size.y).toFixed(4) },
      vertexShader: shaders.wordVertex, fragmentShader: shaders.wordFragment,
      side: THREE.DoubleSide, alphaToCoverage: true,
    })), 0)
  }

  const water = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: shaders.waterVertex, fragmentShader: shaders.waterFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  water.rotation.x = -Math.PI / 2
  add(water, 1)

  const spots = new Float32Array(420 * 3), seeds = new Float32Array(420)
  for (let i = 0; i < 420; i++) {
    const a = Math.random() * Math.PI * 2, r = 1.5 + 11 * Math.random()
    spots.set([Math.cos(a) * r, Math.random() * 11, Math.sin(a) * r], i * 3)
    seeds[i] = Math.random()
  }
  const pollen = new THREE.BufferGeometry()
  pollen.setAttribute('position', new THREE.BufferAttribute(spots, 3))
  pollen.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
  const uScale = { value: 1 }
  add(new THREE.Points(pollen, new THREE.ShaderMaterial({
    uniforms: { ...u, uScale }, vertexShader: shaders.pollenVertex, fragmentShader: shaders.pollenFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })), 2)

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120)
  const controls = new OrbitControls(camera, canvas)
  Object.assign(controls, {
    enabled: false, enableDamping: true, enablePan: false, autoRotate: !calm, autoRotateSpeed: 0.4,
    minDistance: 2.5, maxDistance: 40, maxPolarAngle: Math.PI / 2 - 0.03,
  })

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }))
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.6, 0.62))
  composer.addPass(new OutputPass())

  let quality = 1 // lowered below if the device can't keep up
  function resize() {
    const ratio = Math.max(Math.min(1, devicePixelRatio), Math.min(devicePixelRatio, 2) * quality)
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight, false)
    composer.setPixelRatio(ratio)
    composer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    uScale.value = (innerHeight * ratio) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
  }
  addEventListener('resize', resize)
  resize()

  let t = frozen ?? (calm ? END : 0)
  const hint = document.getElementById('hint')
  const touch = matchMedia('(pointer: coarse)').matches
  let hintTimer
  const showHint = () => {
    hint.classList.add('on')
    hintTimer = setTimeout(() => hint.classList.remove('on'), 7000)
  }
  const replay = () => {
    t = 0
    controls.enabled = false
    clearTimeout(hintTimer)
    hint.classList.remove('on')
  }
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) replay() })

  // Double-click or double-tap. Phones report dblclick unreliably, so taps are timed here;
  // drags and pinches don't count.
  let down = null, lastTap = null
  canvas.addEventListener('pointerdown', (e) => {
    down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, at: e.timeStamp } : null
    if (!e.isPrimary) lastTap = null
  })
  canvas.addEventListener('pointerup', (e) => {
    const near = (p, limit) => p && Math.hypot(e.clientX - p.x, e.clientY - p.y) < limit
    if (!near(down, 12) || e.timeStamp - down.at > 300) { lastTap = null; return }
    if (near(lastTap, 40) && e.timeStamp - lastTap.at < 400) { lastTap = null; replay() }
    else lastTap = { x: e.clientX, y: e.clientY, at: e.timeStamp }
  })

  const draw = () => {
    growAt(t, u)
    if (!controls.enabled) {
      cameraAt(Math.min(t, END), camera, controls.target)
      if (t >= END && frozen === null) {
        controls.enabled = true
        if (touch) showHint()
      }
    }
    if (controls.enabled) {
      controls.update()
      // Zooming in drifts up to the bloom instead of closing in on the stem.
      const wide = THREE.MathUtils.smoothstep(camera.position.distanceTo(controls.target), 6, 20)
      const rise = THREE.MathUtils.lerp(5.8, SHOTS[SHOTS.length - 1][4], wide) - controls.target.y
      controls.target.y += rise
      camera.position.y += rise
    }
    composer.render()
  }

  if (frozen !== null) {
    draw()
    addEventListener('resize', draw)
    document.documentElement.dataset.ready = geometry.instanceCount
    return
  }
  let last = performance.now(), frames = 0, busy = 0
  renderer.setAnimationLoop((now) => {
    t += Math.min(0.05, Math.max(0, (now - last) / 1000))
    // Every 45 frames: if they averaged under about 38 a second, render fewer pixels.
    if (now - last < 250) { frames++; busy += now - last }
    last = now
    if (frames === 45) {
      if (busy / frames > 26 && quality > 0.5) { quality *= 0.82; resize() }
      frames = busy = 0
    }
    draw()
  })
}

start()
