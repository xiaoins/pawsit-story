import * as THREE from 'three'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const q = (s) => document.querySelector(s)
const canvas = q('#gl')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace

const scene = new THREE.Scene()
scene.background = new THREE.Color('#060a16')

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 400)
camera.position.set(0, 0.45, 16)

const loadImg = (src) =>
  new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => rej(new Error('image failed: ' + src))
    img.src = src
  })

const [outBgI, outFrontI, roomBgI, roomMidI, kitBgI, kitMidI, homeBgI, homeMidI] = await Promise.all([
  loadImg('/assets/outside-bg.png'),
  loadImg('/assets/outside-front.png'),
  loadImg('/assets/room-bg.png'),
  loadImg('/assets/room-mid.png'),
  loadImg('/assets/kitchen-bg.png'),
  loadImg('/assets/kitchen-mid.png'),
  loadImg('/assets/home-bg.png'),
  loadImg('/assets/home-mid.png'),
])

function texOf(img) {
  const t = new THREE.CanvasTexture(img)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  return t
}

function keyWhite(img, { lo = 214, hi = 238, sat = 12, flum = 222, fchroma = 70 } = {}) {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0)
  const d = ctx.getImageData(0, 0, w, h)
  const p = d.data

  const luma = (i) => 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]
  const chroma = (i) => Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2])

  // 1) pure / neutral white anywhere (also catches enclosed pockets like a kettle handle loop)
  for (let i = 0; i < p.length; i += 4) {
    const mn = Math.min(p[i], p[i + 1], p[i + 2])
    const mx = Math.max(p[i], p[i + 1], p[i + 2])
    if (mx - mn < sat) {
      if (mn > hi) p[i + 3] = 0
      else if (mn > lo) p[i + 3] = Math.round(((hi - mn) / (hi - lo)) * 255)
    }
  }

  // 2) flood from the borders: removes the warm-white glow/haze connected to the page edge
  const bg = (i) => luma(i) > flum && chroma(i) < fchroma
  const seen = new Uint8Array(w * h)
  const stack = []
  for (let x = 0; x < w; x++) stack.push(x, 0, x, h - 1)
  for (let y = 0; y < h; y++) stack.push(0, y, w - 1, y)
  while (stack.length) {
    const y = stack.pop()
    const x = stack.pop()
    if (x < 0 || y < 0 || x >= w || y >= h) continue
    const k = y * w + x
    if (seen[k]) continue
    if (!bg(k * 4)) continue
    seen[k] = 1
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1)
  }

  // 3) feathered edge: unmarked bright pixels touching the cutout lose most of their alpha
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const k = y * w + x
      const i = k * 4
      if (seen[k] || p[i + 3] < 200) continue
      let n = 0
      if (seen[k - 1]) n++
      if (seen[k + 1]) n++
      if (seen[k - w]) n++
      if (seen[k + w]) n++
      if (n >= 2 && luma(i) > 232) p[i + 3] = Math.min(p[i + 3], 110)
    }
  }

  for (let k = 0; k < w * h; k++) if (seen[k]) p[k * 4 + 3] = 0

  ctx.putImageData(d, 0, 0)
  return c
}

function cropOf(src, [x0, y0, x1, y1]) {
  const sx = Math.round(x0 * src.width)
  const sy = Math.round(y0 * src.height)
  const sw = Math.round((x1 - x0) * src.width)
  const sh = Math.round((y1 - y0) * src.height)
  const c = document.createElement('canvas')
  c.width = sw
  c.height = sh
  c.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh)
  return c
}

function fadeBottom(src, frac = 0.1, right = 0) {
  const c = document.createElement('canvas')
  c.width = src.width
  c.height = src.height
  const x = c.getContext('2d')
  x.drawImage(src, 0, 0)
  x.globalCompositeOperation = 'destination-out'
  const g = x.createLinearGradient(0, c.height * (1 - frac), 0, c.height)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,1)')
  x.fillStyle = g
  x.fillRect(0, 0, c.width, c.height)
  if (right > 0) {
    const g2 = x.createLinearGradient(c.width * (1 - right), 0, c.width, 0)
    g2.addColorStop(0, 'rgba(0,0,0,0)')
    g2.addColorStop(1, 'rgba(0,0,0,1)')
    x.fillStyle = g2
    x.fillRect(0, 0, c.width, c.height)
  }
  return c
}

function makeRoom({ z, bg, front, dust }) {
  const g = new THREE.Group()
  g.position.z = z
  const fade = { v: 0 }
  const meshes = []

  function add(map, w, h, x = 0, y = 0, zz = 0, base = 1) {
    const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
    m.position.set(x, y, zz)
    m.userData.base = base
    g.add(m)
    meshes.push(m)
    return m
  }

  add(texOf(bg), 36, 20.25, 0, 0, -7)
  if (front) add(texOf(front), 40, 22.5, 0, 0, 2.2, 0.9)

  const n = 140
  const pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 30
    pos[i * 3 + 1] = (Math.random() - 0.5) * 15
    pos[i * 3 + 2] = -6 + Math.random() * 8
  }
  const pgeo = new THREE.BufferGeometry()
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const pmat = new THREE.PointsMaterial({ color: dust, size: 0.05, transparent: true, opacity: 0, depthWrite: false })
  const pts = new THREE.Points(pgeo, pmat)
  g.add(pts)

  scene.add(g)

  function sprite(cv, { h, x = 0, y = 0, z: zz = -3, base = 1 }) {
    const w = h * (cv.width / cv.height)
    return add(texOf(cv), w, h, x, y, zz, base)
  }

  return { fade, meshes, pmat, pts, sprite }
}

const outside = makeRoom({ z: 0, bg: outBgI, front: keyWhite(outFrontI, { lo: 205, hi: 232, sat: 10 }), dust: 0xdfe8ff })
const room = makeRoom({ z: -22, bg: roomBgI, dust: 0xffd9a0 })
const kitchen = makeRoom({ z: -44, bg: kitBgI, dust: 0xffcf95 })
const home = makeRoom({ z: -62, bg: homeBgI, dust: 0xffd0a0 })

room.sprite(fadeBottom(cropOf(keyWhite(roomMidI, { lo: 218, hi: 240, sat: 12 }), [0.3, 0.06, 0.76, 0.862]), 0.08), {
  h: 5.6,
  x: -5.7,
  y: 0.45,
  z: -3.1,
})

kitchen.sprite(fadeBottom(cropOf(keyWhite(kitMidI, { lo: 212, hi: 236, sat: 12 }), [0.14, 0.02, 0.87, 0.865]), 0.14, 0.1), {
  h: 8.4,
  x: 0.9,
  y: 1.6,
  z: -3.0,
})

home.sprite(fadeBottom(cropOf(keyWhite(homeMidI, { lo: 216, hi: 240, sat: 12 }), [0.06, 0.14, 0.95, 0.9]), 0.2), {
  h: 8.8,
  x: 0.4,
  y: 0.55,
  z: -2.8,
})

outside.fade.v = 1
const rooms = [outside, room, kitchen, home]

const cam = { z: 16, x: 0, y: 0.45 }
const KEYS = [
  [0.0, 16.0, 0, 0.45],
  [0.12, 7.0, 0, 0.45],
  [0.18, 3.4, 0, 0.4],
  [0.22, 1.0, 0, 0.35],
  [0.26, -7.0, 0, 0.3],
  [0.4, -13.5, -0.4, 0.3],
  [0.47, -19.5, -0.2, 0.3],
  [0.53, -34.0, 0.4, 0.35],
  [0.68, -40.0, 0.1, 0.3],
  [0.72, -47.0, 0, 0.35],
  [0.88, -55.0, 0, 0.3],
  [1.0, -59.0, 0, 0.35],
]

const dots = [...document.querySelectorAll('.dots i')]

const tl = gsap.timeline({
  defaults: { ease: 'none' },
  scrollTrigger: {
    trigger: '#scroll',
    start: 'top top',
    end: 'bottom bottom',
    scrub: 0.6,
    onUpdate: (self) => {
      const p = self.progress
      let idx = 0
      for (const t of [0.21, 0.3, 0.52, 0.72]) if (p >= t) idx++
      dots.forEach((d, i) => d.classList.toggle('on', i === idx))
      q('#end').classList.toggle('on', p > 0.965)
    },
  },
})

for (let i = 1; i < KEYS.length; i++) {
  const [p0, , x0, y0] = KEYS[i - 1]
  const [p1, z1, x1, y1] = KEYS[i]
  tl.to(cam, { z: z1, x: x1, y: y1, duration: p1 - p0 }, p0)
}

const show = (sel, at, from = { y: 26 }, dur = 0.022) => {
  tl.fromTo(sel, { opacity: 0, ...from }, { opacity: 1, y: 0, x: 0, duration: dur, ease: 'power2.out' }, at)
}
const hide = (sel, at, dur = 0.02) => {
  tl.to(sel, { opacity: 0, y: -22, duration: dur, ease: 'power2.in' }, at)
}

tl.to('#hint', { opacity: 0, duration: 0.03 }, 0.02)

hide('#ch0', 0.095)
show('#ch1', 0.13)
hide('#ch1', 0.178)
show('#ch2', 0.3)
hide('#ch2', 0.415)
show('#ch3', 0.545)
hide('#ch3', 0.655)
show('#ch4', 0.765)
hide('#ch4', 0.885)

show('#card-profile', 0.325, { x: 44 })
hide('#card-profile', 0.43)
show('#card-checkin', 0.55, { x: -44 })
hide('#card-checkin', 0.645)
show('#card-record', 0.585, { x: 44 })
hide('#card-record', 0.658)
show('#card-review', 0.78, { x: -44 })
hide('#card-review', 0.88)

tl.fromTo('#iris', { '--d': '320vmax' }, { '--d': '46px', duration: 0.036, ease: 'power2.in' }, 0.164)
tl.to('#iris', { '--d': '320vmax', duration: 0.055, ease: 'power2.out' }, 0.222)

tl.to('#glow', { opacity: 0.95, duration: 0.018, ease: 'power1.in' }, 0.442)
tl.to('#glow', { opacity: 0, duration: 0.05, ease: 'power1.out' }, 0.46)
tl.to('#glow', { opacity: 0.95, duration: 0.018, ease: 'power1.in' }, 0.668)
tl.to('#glow', { opacity: 0, duration: 0.05, ease: 'power1.out' }, 0.686)

tl.to(outside.fade, { v: 0, duration: 0.045, ease: 'power2.in' }, 0.185)
tl.to(room.fade, { v: 1, duration: 0.06, ease: 'power2.out' }, 0.205)
tl.to(room.fade, { v: 0, duration: 0.045, ease: 'power2.in' }, 0.44)
tl.to(kitchen.fade, { v: 1, duration: 0.05, ease: 'power2.out' }, 0.475)
tl.to(kitchen.fade, { v: 0, duration: 0.03, ease: 'power2.in' }, 0.66)
tl.to(home.fade, { v: 1, duration: 0.05, ease: 'power2.out' }, 0.69)

tl.to('#endbg', { opacity: 1, duration: 0.05, ease: 'power1.inOut' }, 0.895)
tl.to('.topbar', { opacity: 0, duration: 0.03 }, 0.9)
tl.fromTo('#end', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.045, ease: 'power2.out' }, 0.93)

q('#enter-app').addEventListener('click', () => {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
})

const appBase = (import.meta.env.VITE_APP_URL
  || (import.meta.env.DEV ? 'http://localhost:5180' : 'https://pawsitapp.xiaoins.top')
).replace(/\/$/, '')
const appRoutes = {
  owner: `${appBase}/#/home`,
  sitter: `${appBase}/#/sitter`,
}

document.querySelectorAll('.end .btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const url = appRoutes[btn.dataset.role]
    if (url) window.location.href = url
  })
})

const clock = new THREE.Clock()
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// 结尾页互动：空白处踩爪印 / 动物身上撸毛 / 花丛随风摆动
const endScreen = q('#end')
const fxStage = q('#endbg-stage')
const fxFlowers = q('#endbg-flowers')
const fxCanvas = q('#endbg-fx')
const fx = fxCanvas.getContext('2d')

const PET_ZONES = [
  { x: 0.27, y: 0.585, rx: 0.16, ry: 0.33 },
  { x: 0.5, y: 0.63, rx: 0.125, ry: 0.3 },
  { x: 0.76, y: 0.58, rx: 0.19, ry: 0.36 },
]
const fxZone = (u, v) => {
  for (const z of PET_ZONES) {
    const dx = (u - z.x) / z.rx
    const dy = (v - z.y) / z.ry
    if (dx * dx + dy * dy <= 1) return 'pet'
  }
  if (u > 0.58 && v < 0.62) return 'flower'
  return 'blank'
}

let fxW = 0
let fxH = 0
let fxDpr = 1
function sizeFx() {
  const r = fxStage.getBoundingClientRect()
  if (!r.width) return
  fxDpr = Math.min(window.devicePixelRatio || 1, 2)
  fxW = r.width
  fxH = r.height
  fxCanvas.width = Math.round(fxW * fxDpr)
  fxCanvas.height = Math.round(fxH * fxDpr)
}
new ResizeObserver(sizeFx).observe(fxStage)
sizeFx()

const pointer = { on: false, zone: 'blank', x: 0, y: 0, vx: 0, vy: 0, speed: 0 }
const paws = []
const petals = []
let lastMoveT = 0
let lastPawX = -999
let lastPawY = -999
let pawSide = 1
let lastPetalT = 0

function emitFx(now) {
  if (reduce) return
  if (pointer.zone === 'blank') {
    if (Math.hypot(pointer.x - lastPawX, pointer.y - lastPawY) > 32) {
      lastPawX = pointer.x
      lastPawY = pointer.y
      pawSide *= -1
      const dir = Math.atan2(pointer.vy, pointer.vx)
      const side = dir + Math.PI / 2
      paws.push({
        x: pointer.x + Math.cos(side) * 9 * pawSide,
        y: pointer.y + Math.sin(side) * 9 * pawSide,
        rot: dir + Math.PI / 2 + (Math.random() - 0.5) * 0.35,
        size: 19 + Math.random() * 5,
        t0: now,
        life: 1500 + Math.random() * 400,
      })
      if (paws.length > 26) paws.shift()
    }
  } else if (pointer.zone === 'flower' && now - lastPetalT > 95) {
    lastPetalT = now
    petals.push({
      x: pointer.x + (Math.random() - 0.5) * 40,
      y: pointer.y + (Math.random() - 0.5) * 40,
      vx: 34 + Math.random() * 46,
      vy: 10 + Math.random() * 22,
      rot: Math.random() * 6.28,
      spin: (Math.random() - 0.5) * 4,
      size: 2.6 + Math.random() * 3,
      t0: now,
      life: 1100 + Math.random() * 700,
    })
    if (petals.length > 40) petals.shift()
  }
}

window.addEventListener('pointermove', (e) => {
  if (!endScreen.classList.contains('on')) {
    pointer.on = false
    return
  }
  const r = fxStage.getBoundingClientRect()
  const u = (e.clientX - r.left) / r.width
  const v = (e.clientY - r.top) / r.height
  const overUi = e.target instanceof Element && !!e.target.closest('button')
  if (u < 0 || u > 1 || v < 0 || v > 1 || overUi) {
    pointer.on = false
    return
  }
  const now = performance.now()
  const dt = Math.max(10, now - lastMoveT) / 1000
  lastMoveT = now
  const x = u * fxW
  const y = v * fxH
  if (pointer.on) {
    pointer.vx = (x - pointer.x) / dt
    pointer.vy = (y - pointer.y) / dt
    pointer.speed = Math.hypot(pointer.vx, pointer.vy)
  } else {
    pointer.vx = pointer.vy = pointer.speed = 0
  }
  pointer.x = x
  pointer.y = y
  pointer.on = true
  pointer.zone = fxZone(u, v)
  emitFx(now)
})
document.documentElement.addEventListener('pointerleave', () => {
  pointer.on = false
})

function drawPaw(c, p, alpha) {
  c.save()
  c.translate(p.x, p.y)
  c.rotate(p.rot)
  c.fillStyle = `rgba(173, 133, 96, ${alpha})`
  const s = p.size
  c.beginPath()
  c.ellipse(0, s * 0.22, s * 0.34, s * 0.27, 0, 0, Math.PI * 2)
  c.fill()
  const toes = [
    [-0.3, -0.12, -0.35],
    [-0.1, -0.3, -0.08],
    [0.12, -0.3, 0.08],
    [0.31, -0.12, 0.35],
  ]
  for (const [tx, ty, tr] of toes) {
    c.beginPath()
    c.ellipse(tx * s, ty * s, s * 0.115, s * 0.145, tr, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

let flowerTilt = 0
let lastFxFrame = 0

function fxFrame(now) {
  requestAnimationFrame(fxFrame)
  if (!fxW) return
  const active = endScreen.classList.contains('on')
  if (!active) {
    fx.setTransform(1, 0, 0, 1, 0, 0)
    fx.clearRect(0, 0, fxCanvas.width, fxCanvas.height)
    paws.length = 0
    petals.length = 0
    flowerTilt *= 0.85
    if (Math.abs(flowerTilt) < 0.01) flowerTilt = 0
    fxFlowers.style.transform = flowerTilt ? `rotate(${flowerTilt.toFixed(3)}deg)` : ''
    return
  }

  let target = Math.sin(now * 0.0008) * 0.35
  if (pointer.on && pointer.zone === 'flower') {
    target = Math.max(-1.8, Math.min(1.8, ((pointer.x / fxW) - 0.8) * 10))
    if (reduce) target = 0
  }
  flowerTilt += (target - flowerTilt) * 0.07
  fxFlowers.style.transform = `rotate(${flowerTilt.toFixed(3)}deg)`

  fx.setTransform(1, 0, 0, 1, 0, 0)
  fx.clearRect(0, 0, fxCanvas.width, fxCanvas.height)
  fx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0)

  if (pointer.on && pointer.zone === 'pet') {
    const R = Math.min(fxW, fxH) * 0.14
    const g = fx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, R)
    g.addColorStop(0, 'rgba(255, 247, 228, 0.55)')
    g.addColorStop(0.45, 'rgba(255, 243, 216, 0.22)')
    g.addColorStop(1, 'rgba(255, 243, 216, 0)')
    fx.fillStyle = g
    fx.beginPath()
    fx.arc(pointer.x, pointer.y, R, 0, Math.PI * 2)
    fx.fill()
  }

  for (let i = paws.length - 1; i >= 0; i--) {
    const p = paws[i]
    const k = (now - p.t0) / p.life
    if (k >= 1) {
      paws.splice(i, 1)
      continue
    }
    const alpha = (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88) * 0.55
    drawPaw(fx, p, alpha)
  }

  const dtp = Math.min(0.05, (now - lastFxFrame) / 1000) || 0.016
  lastFxFrame = now
  for (let i = petals.length - 1; i >= 0; i--) {
    const p = petals[i]
    const k = (now - p.t0) / p.life
    if (k >= 1) {
      petals.splice(i, 1)
      continue
    }
    p.x += p.vx * dtp
    p.y += p.vy * dtp
    p.rot += p.spin * dtp
    fx.save()
    fx.translate(p.x, p.y)
    fx.rotate(p.rot)
    fx.fillStyle = `rgba(219, 199, 158, ${(1 - k) * 0.6})`
    fx.beginPath()
    fx.ellipse(0, 0, p.size * 1.6, p.size * 0.8, 0, 0, Math.PI * 2)
    fx.fill()
    fx.restore()
  }
}
requestAnimationFrame(fxFrame)

function frame() {
  const t = clock.getElapsedTime()
  const sway = reduce ? 0 : Math.sin(t * 0.5) * 0.07
  camera.position.set(cam.x + sway, cam.y + (reduce ? 0 : Math.sin(t * 0.7) * 0.04), cam.z)
  camera.lookAt(0, cam.y * 0.4, cam.z - 12)

  for (const r of rooms) {
    const v = r.fade.v
    for (const m of r.meshes) m.material.opacity = v * (m.userData.base ?? 1)
    r.pmat.opacity = v * 0.5
    if (!reduce) r.pts.rotation.y = t * 0.02
  }

  renderer.render(scene, camera)
  if (!booted) {
    booted = true
    requestAnimationFrame(() => {
      document.body.classList.add('ready')
      window.__ready = true
    })
  }
  requestAnimationFrame(frame)
}

let booted = false
frame()

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)
})