/**
 * bake.mjs: photographs the 3D scenes into the layers in art/.
 *
 * RUN   node scripts/bake.mjs hero|star|worlds|galaxy
 *       Needs Node 22+, Google Chrome, and the portfolio repo next to this one
 *       (or PORTFOLIO=/path/to/it), because the planet, the astronaut and the
 *       star are that site's own shaders, not copies of them.
 *
 * WHY BAKE AT ALL
 *   A README image cannot run a script, so nothing here can be WebGL. What an
 *   SVG in an <img> can do is move, fade and stack pictures. So each scene is
 *   photographed as separate layers, and scripts/build.mjs puts them back
 *   together and moves them.
 *
 * The output is committed. GitHub Actions never runs this file; it only runs
 * build.mjs, which has no dependencies.
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SITE = process.env.PORTFOLIO || path.resolve(ROOT, '../Portfolio')
const ART = path.join(ROOT, 'art')
const need = createRequire(path.join(SITE, 'package.json'))
const sharp = need('sharp')
const what = process.argv[2]
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ── a browser with one page in it ── */
async function browser(html, files = {}) {
  const server = http.createServer((q, s) => {
    const p = q.url.split('?')[0]
    if (p === '/') { s.setHeader('content-type', 'text/html'); return s.end(html) }
    if (files[p]) return s.end(fs.readFileSync(files[p]))
    s.statusCode = 404; s.end()
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = 9300 + Math.floor(Math.random() * 600)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-'))
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--ignore-gpu-blocklist', '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' })
  let tab
  for (let i = 0; i < 80 && !tab; i++) {
    await sleep(120)
    tab = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null)
  }
  if (!tab) throw new Error('Chrome did not start')
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((r) => { ws.onopen = r })
  let id = 0; const wait = new Map()
  ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m); wait.delete(m.id) }
  const ev = (expression) => new Promise((r) => {
    wait.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }))
  }).then((m) => { if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'page error'); return m.result.result.value })
  for (let i = 0; i < 80 && !(await ev("location.protocol==='http:'&&document.readyState==='complete'").catch(() => false)); i++) await sleep(50)
  return { ev, close: async () => { proc.kill(); server.close(); await sleep(250); fs.rmSync(dir, { recursive: true, force: true }) } }
}
const png = (u) => Buffer.from(u.split(',')[1], 'base64')
const kb = (f) => `${path.relative(ROOT, f)}  ${(fs.statSync(f).size / 1024).toFixed(0)}KB`

/**
 * Alpha from two photographs, one on black and one on white. Reading the
 * canvas's own alpha is wrong for anything drawn with additive blending (glare,
 * air, plumes): it adds light without covering what is behind it, and the
 * difference between the two pictures is the only place that is recorded.
 */
async function matte(black, white) {
  const b = await sharp(black).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const w = await sharp(white).removeAlpha().raw().toBuffer()
  const { width, height } = b.info, out = Buffer.alloc(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const d = Math.max(0, ((w[i * 3] - b.data[i * 3]) + (w[i * 3 + 1] - b.data[i * 3 + 1]) + (w[i * 3 + 2] - b.data[i * 3 + 2])) / 3)
    const a = Math.max(255 - d, b.data[i * 3], b.data[i * 3 + 1], b.data[i * 3 + 2])
    for (let c = 0; c < 3; c++) out[i * 4 + c] = a ? Math.min(255, Math.round(b.data[i * 3 + c] * 255 / a)) : 0
    out[i * 4 + 3] = a
  }
  return sharp(out, { raw: { width, height, channels: 4 } })
}

/* ══ hero: planet, moon, glare, astronaut, nebula, foreground dust ══ */
/* Nine degrees apart. At twenty, a cross-fade shows the edge of night twice. */
export const SUNS = [4, 14, 24, 33, 42, 51, 60, 69, 78, 88]
async function hero() {
  const entry = `
    import React, { useRef, Suspense } from 'react'
    import { createRoot } from 'react-dom/client'
    import { Canvas, useThree, advance } from '@react-three/fiber'
    import * as THREE from 'three'
    import { World } from '${SITE}/src/components/intro/World.jsx'
    import { SpaceSuit } from '${SITE}/src/components/SpaceSuit'
    const drive = { current: { scroll: 0, awake: false, risen: false, sun: 5, still: false } }
    let S = null
    function Grab() { const s = useThree(); S = s; return null }
    function Suit() { const sun = [0.82, 0.5, 0.28]
      return <>
        <directionalLight name="lamp" position={sun.map((n) => n * 12)} intensity={5} color="#fff1dd" />
        <hemisphereLight args={['#6cc3d0', '#b8683a', 1.0]} /><directionalLight position={[-3, 1, 5]} intensity={1} color="#9ad6e0" />
        <group name="tumble"><group rotation-z={-Math.PI / 2}><group rotation-x={Math.PI / 2}><SpaceSuit scale={0.58} /></group></group></group>
        <group name="ready" /></> }
    const mode = new URLSearchParams(location.search).get('m')
    window.mount = (mode, w, h, zoom) => new Promise((done) => {
      document.body.innerHTML = '<div id=r style="width:' + w + 'px;height:' + h + 'px"></div>'
      S = null
      createRoot(document.getElementById('r')).render(
        <Canvas camera={{ fov: 26, position: [0, 0, 12], near: 0.5, far: 60, zoom }} dpr={1} frameloop="never" gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}>
          <Grab /><Suspense fallback={null}>{mode === 'suit' ? <Suit /> : <World drive={drive} />}</Suspense></Canvas>)
      const t0 = Date.now(); const poll = () => {
        let n = 0; S && S.scene.traverse((o) => { if (o.isMesh) n++ })
        if (n > (mode === 'suit' ? 0 : 6)) return setTimeout(() => done(n), 250)
        Date.now() - t0 > 20000 ? done('timeout ' + n) : setTimeout(poll, 60) }
      poll() })
    const pair = () => ['#000000', '#ffffff'].map((c) => { S.scene.background = new THREE.Color(c); S.gl.toneMapping = S.gl.toneMapping; S.gl.render(S.scene, S.camera); return S.gl.domElement.toDataURL('image/png') })
    const only = (test) => S.scene.traverse((o) => { if (o.isMesh) o.visible = test(o) })
    const kind = (o) => { const f = o.material.fragmentShader || ''
      return f.includes('uRing;') ? 'planet' : f.includes('uSeed') ? 'moon' : f.includes('uPower') ? 'glare' : f.includes('uFire') ? 'jet' : f.includes('ringAt(r, fwidth') ? 'ring' : f.includes('float edge = pow(clamp') ? 'air' : 'suit' }
    window.planet = (sun) => { drive.current.sun = sun; advance(40); drive.current.sun = sun; advance(40)
      only((o) => ['planet', 'ring', 'air'].includes(kind(o))); return pair() }
    window.moon = () => { drive.current.sun = 74; advance(40); drive.current.sun = 74; advance(40)
      let m; S.scene.traverse((o) => { if (o.isMesh && kind(o) === 'moon' && !m) m = o }); only((o) => o === m)
      const p = new THREE.Vector3(); m.getWorldPosition(p); m.parent.remove(m); S.scene.add(m); m.position.set(0, 0, 0); m.scale.setScalar(1); m.updateMatrixWorld()
      const c = m.material.uniforms.uCentre.value; c.set(9, -9, -9); return pair() }
    window.glare = () => { drive.current.sun = 74; advance(40); let g; S.scene.traverse((o) => { if (o.isMesh && kind(o) === 'glare') g = o }); only((o) => o === g)
      g.position.set(0, 0, 0); g.scale.setScalar(5); g.updateMatrixWorld(); g.material.uniforms.uPower.value = 1; g.material.uniforms.uWarm.value = 0.35; return pair() }
    window.suit = (x, y, z) => { advance(1); S.scene.getObjectByName('tumble').rotation.set(x, y, z); S.scene.updateMatrixWorld(true); return pair() }
    window.up = true`
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-'))
  fs.writeFileSync(path.join(dir, 'e.jsx'), entry)
  const js = path.join(dir, 'out.js')
  need('esbuild').buildSync({
    entryPoints: [path.join(dir, 'e.jsx')], bundle: true, outfile: js, format: 'iife', jsx: 'automatic', loader: { '.js': 'jsx' },
    nodePaths: [path.join(SITE, 'node_modules')], define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' }, logLevel: 'error',
  })
  const open = async () => {
    const b = await browser('<body style="margin:0"><script src="/out.js"></script>', { '/out.js': js, '/spacesuit/scene-opt.glb': path.join(SITE, 'public/spacesuit/scene-opt.glb') })
    for (let i = 0; i < 50 && !(await b.ev('!!window.up')); i++) await sleep(80)
    return b
  }
  let b = await open()
  try {
    /* PLANET. 5 x 3 world units, so build.mjs can place it in planet radii. */
    const seen = 2 * 12 * Math.tan((26 * Math.PI) / 360)
    const W = 1000, H = 600
    console.log('world meshes', await b.ev(`mount('world',${W},${H},${seen / 3})`))
    for (const [i, s] of SUNS.entries()) {
      const [k, w] = await b.ev(`planet(${s})`)
      const f = path.join(ART, `planet-${i}.webp`)
      await (await matte(png(k), png(w))).webp({ quality: 48, alphaQuality: 75, effort: 6 }).toFile(f); console.log(kb(f))
    }
    for (const [name, z] of [['moon', 2.3], ['glare', 5]]) {
      await b.ev(`mount('world',${name === 'moon' ? 120 : 640},${name === 'moon' ? 120 : 640},${seen / z})`)
      const [k, w] = await b.ev(`${name}()`)
      const f = path.join(ART, `${name}.webp`)
      await (await matte(png(k), png(w))).webp({ quality: 60, alphaQuality: 80, effort: 6 }).toFile(f); console.log(kb(f))
    }
    /* ASTRONAUT. The site's own resting pose, then the two it flies in. In a
       fresh page: scenes mounted earlier stay alive in this one, and one of
       them answers for the suit and photographs nothing. */
    await b.close(); b = await open()
    console.log('suit meshes', await b.ev(`mount('suit',420,420,${seen / 1.5})`))
    for (const [name, r] of Object.entries({ home: [0.16, 0.42, 0.36], out: [0.3, 1.1, -0.2], back: [0.2, -0.55, 0.42] })) {
      const [k, w] = await b.ev(`suit(${r})`)
      const f = path.join(ART, `suit-${name}.webp`)
      await (await matte(png(k), png(w))).webp({ quality: 62, alphaQuality: 85, effort: 6 }).toFile(f); console.log(kb(f))
    }
  } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }) }

  /* NEBULA, and the near dust cut out of it with the site's own dust mask, so
     the letters can stand between the two. */
  const sky = path.join(SITE, 'public/images/hero-poster.webp'), mask = path.join(SITE, 'public/images/hero-dust.webp')
  let f = path.join(ART, 'nebula.webp')
  await sharp(sky).resize(1500).webp({ quality: 50, effort: 6 }).toFile(f); console.log(kb(f))
  const w = 1200, h = 750
  const rgb = await sharp(sky).resize(w, h).modulate({ brightness: 0.82 }).removeAlpha().raw().toBuffer()
  const m = await sharp(mask).resize(w, h).greyscale().raw().toBuffer()
  const out = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, low = Math.min(1, Math.max(0, (y / h - 0.56) / 0.22)), v = m[i * (m.length / (w * h))] / 255
    /* thick where the cloud is bright, or it is a grey veil and not a cloud */
    const lum = (rgb[i * 3] * 0.5 + rgb[i * 3 + 1] * 0.35 + rgb[i * 3 + 2] * 0.15) / 255, body = 0.10 + 0.90 * Math.min(1, Math.max(0, (lum - 0.10) / 0.22))
    for (let c = 0; c < 3; c++) out[i * 4 + c] = rgb[i * 3 + c]
    out[i * 4 + 3] = Math.round(255 * low * body * Math.min(1, Math.max(0, (v - 0.22) / 0.5)))
  }
  f = path.join(ART, 'dust.webp')
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).extract({ left: 0, top: Math.round(h * 0.54), width: w, height: Math.floor(h * 0.46) })
    .webp({ quality: 46, alphaQuality: 100, effort: 6 }).toFile(f); console.log(kb(f))
}

/* ══ star: the home page's sun, eight moments of it ══ */
async function star() {
  const b = await browser('<body style="margin:0;background:#000">')
  try {
    await b.ev(fs.readFileSync(path.join(SITE, 'public/blog/assets/star.js'), 'utf8') + ';0')
    const w = 1200, room = 15, rise = 0.215, h = Math.round(w * (room / 100 + rise))
    for (let i = 0; i < 7; i++) {
      const u = await b.ev(`(()=>{const d=document.createElement('div');d.style.cssText='position:relative;width:${w}px;height:${h}px;--k:1.18;--room:${room}cqw';document.body.append(d);
        const a=sdStar(d,{still:${26 + i * 1.6},scale:1});if(!a||!a.ready())return 'no star';const u=a.canvas.toDataURL('image/png');d.remove();return u})()`)
      if (!String(u).startsWith('data:image/png')) throw new Error(String(u))
      const f = path.join(ART, `star-${i}.webp`)
      await sharp(png(u)).flatten({ background: '#07070b' }).webp({ quality: 30, effort: 6 }).toFile(f); console.log(kb(f))
    }
  } finally { await b.close() }
}

/* ══ fullscreen-quad shaders: the six worlds' maps, and the galaxy's gas ══ */
const NOISE = `precision highp float; uniform vec2 uRes; uniform vec3 uA,uB; uniform float uK;
  float h3(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float fbm(vec3 p){p+=vec3(13.1,5.7,41.9);float a=0.5,s=0.0;for(int i=0;i<6;i++){s+=a*n3(p);p=p*2.07+11.3;a*=0.5;}return s;}
  float soft(vec3 p){p+=vec3(13.1,5.7,41.9);return n3(p)*0.62+n3(p*2.1+7.0)*0.27+n3(p*4.3+3.0)*0.11;} float h1(float x){return fract(sin(x*127.1)*43758.5453);} float n1(float x){float i=floor(x),f=fract(x);return mix(h1(i),h1(i+1.0),f*f*(3.0-2.0*f));}`
/* Each map wraps left to right, because longitude is walked round a circle in
   3D noise rather than along a line in 2D. That is what lets build.mjs slide
   it for ever. Latitude is already compressed the way a sphere seen from its
   equator compresses it. */
/* h3 gives the same answer with x and z swapped, and a circle of longitude is
   symmetric in exactly those two, so without the lopsided offset in fbm every
   map comes out as an ink blot. */
const WORLD = `${NOISE}
  void main(){ vec2 uv=gl_FragCoord.xy/uRes; float lon=uv.x*6.2831853, y=uv.y*2.0-1.0, c=sqrt(max(1.0-y*y,0.0));
    vec3 p=vec3(cos(lon)*c,y,sin(lon)*c); vec3 col;
    float a=fbm(p*2.2+uK*7.3), b=fbm(p*4.6+a*2.4+uK*3.1), fine=fbm(p*13.0+b*2.0);
    if(uK<0.5){ /* Cairn: bare rock, laid down in strata */
      float s=soft(p*1.7+3.0)*0.9+p.y*0.30+0.10*b; float layer=fract(s*11.0), id=floor(s*11.0);
      vec3 rock=mix(vec3(0.10,0.095,0.15),vec3(0.52,0.47,0.62),h1(id+4.0)*0.7+0.25*fine); col=mix(rock,uB*0.75,0.22*h1(id+9.0)); col*=0.60+0.5*smoothstep(0.0,0.45,layer)*(1.0-0.55*smoothstep(0.84,1.0,layer)); col*=0.55+0.95*fine; }
    else if(uK<1.5){ /* BagichaLink: seas, forest, weather */
      float land=smoothstep(0.50,0.535,b*0.62+a*0.42); vec3 sea=mix(vec3(0.012,0.09,0.13),vec3(0.03,0.27,0.31),fine);
      vec3 wood=mix(uA*0.30,vec3(0.45,0.60,0.24),smoothstep(0.35,0.75,fine)); col=mix(sea,wood,land); col=mix(col,vec3(0.85,0.95,0.93),smoothstep(0.90,1.02,abs(p.y)+0.12*fine));
      float w=fbm(p*vec3(3.0,6.5,3.0)+fbm(p*4.0+31.0)*2.2+50.0); col=mix(col,vec3(0.92,0.97,0.96),smoothstep(0.50,0.72,w)*0.86); }
    else if(uK<2.5){ /* MarkVault: ice, with something remembered underneath */
      float cr=abs(fbm(p*3.4+a*1.8)-0.5), cr2=abs(fbm(p*8.0+9.0+b)-0.5); col=mix(vec3(0.40,0.62,0.74),vec3(0.90,0.97,1.0),b*0.8+0.2*fine);
      col=mix(uB*0.62,col,smoothstep(0.0,0.045,cr)); col=mix(uB*0.8,col,0.45+0.55*smoothstep(0.0,0.03,cr2)); col*=0.72+0.45*fine; }
    else if(uK<3.5){ /* PlotAudit: a surveyed world, contours and all */
      float e=soft(p*2.3+vec3(5.0,0.0,2.0))+0.05*(b-0.5); col=mix(vec3(0.015,0.075,0.095),mix(uA*0.34,vec3(0.52,0.50,0.34),smoothstep(0.52,0.74,e)),smoothstep(0.435,0.450,e)); col*=0.55+0.85*fine;
      float l=abs(fract(e*26.0)-0.5)*2.0; col=mix(col,uB*1.15,smoothstep(0.78,0.95,l)*0.60*smoothstep(0.43,0.46,e)); }
    else if(uK<4.5){ /* Cupola: a dark world, lights on */
      float land=smoothstep(0.47,0.52,b*0.6+a*0.42); col=mix(vec3(0.012,0.028,0.030),vec3(0.055,0.085,0.075),land)*(0.6+0.9*fine);
      vec3 tp=p+vec3(1.7,0.3,4.9); float town=pow(n3(tp*58.0),8.0)*3.2*smoothstep(0.50,0.72,n3(tp*8.0))*land; float road=smoothstep(0.018,0.0,abs(fbm(p*6.0+17.0)-0.5))*land*0.42; col+=mix(uA,vec3(1.0,0.86,0.55),0.55)*(town*2.2+road); }
    else { /* DeliverVault: a gas giant that keeps its bands */
      float w=fbm(vec3(p.x*1.6,p.y*7.0,p.z*1.6)+uK), w2=fbm(vec3(p.x*3.6,p.y*16.0,p.z*3.6)+w*2.6); float lat=p.y+(w-0.5)*0.11+(w2-0.5)*0.07;
      float band=n1(lat*7.0+3.0)*0.55+n1(lat*17.0+9.0)*0.30+n1(lat*43.0)*0.15; col=mix(vec3(0.10,0.07,0.17),mix(uA,vec3(0.42,0.34,0.46),0.45)*0.8,smoothstep(0.18,0.46,band)); col=mix(col,mix(uB,vec3(0.95,0.84,0.80),0.68),smoothstep(0.46,0.78,band)); col*=0.55+0.85*w2; }
    gl_FragColor=vec4(pow(clamp(col,0.0,1.0),vec3(0.86)),1.0); }`
/* The gas of a two-armed spiral, face on; build.mjs tilts and turns it. The
   arms follow the same curve it plots the days along. */
const GALAXY = `${NOISE}
  void main(){ vec2 p=(gl_FragCoord.xy/uRes*2.0-1.0); float r=length(p), th=atan(p.y,p.x);
    vec2 w=vec2(fbm(vec3(p*3.0,1.0)),fbm(vec3(p*3.0,9.0)))-0.5; vec2 q=p+w*0.20; float rq=length(q)+1e-3, tq=atan(q.y,q.x);
    float ph=tq-uK*log(rq/0.07); float arm=0.5+0.5*cos(ph*2.0); float lane=0.5+0.5*cos(ph*2.0+0.95);
    float gas=fbm(vec3(q*7.0,3.0)), knot=fbm(vec3(q*22.0,5.0)); float fall=exp(-r*2.35)*smoothstep(1.0,0.70,r);
    float d=pow(arm,2.2)*(0.35+1.5*gas*gas*1.6)*fall*1.9; d*=1.0-0.62*pow(lane,5.0)*smoothstep(0.08,0.25,r)*(0.4+gas);
    vec3 warm=vec3(1.0,0.62,0.34), cool=vec3(0.30,0.60,0.80), rose=vec3(0.95,0.36,0.34);
    vec3 col=mix(warm,cool,smoothstep(0.10,0.62,r))*d; col+=rose*pow(knot,5.0)*9.0*pow(arm,3.0)*fall*smoothstep(0.12,0.3,r);
    col+=vec3(1.0,0.80,0.56)*(exp(-r*r*150.0)*1.1+exp(-r*13.0)*0.75); col+=vec3(0.45,0.30,0.24)*exp(-r*4.2)*0.20*smoothstep(1.0,0.6,r);
    col=1.0-exp(-col*1.35); float a=max(col.r,max(col.g,col.b)); gl_FragColor=vec4(col,a); }`
async function quad(jobs) {
  const b = await browser('<body>')
  try {
    await b.ev(`window.shoot=(frag,w,h,un)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('webgl',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
      const s=(t,x)=>{const o=g.createShader(t);g.shaderSource(o,x);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(o));return o};const p=g.createProgram();
      g.attachShader(p,s(g.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));g.attachShader(p,s(g.FRAGMENT_SHADER,frag));g.linkProgram(p);g.useProgram(p);
      g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.bindAttribLocation(p,0,'p');g.vertexAttribPointer(g.getAttribLocation(p,'p'),2,g.FLOAT,false,0,0);
      g.uniform2f(g.getUniformLocation(p,'uRes'),w,h);for(const k in un){const l=g.getUniformLocation(p,k),v=un[k];Array.isArray(v)?g.uniform3f(l,...v):g.uniform1f(l,v)}
      g.viewport(0,0,w,h);g.drawArrays(g.TRIANGLES,0,3);return c.toDataURL('image/png')};0`)
    for (const j of jobs) {
      const u = await b.ev(`shoot(${JSON.stringify(j.frag)},${j.w * 2},${j.h * 2},${JSON.stringify(j.un)})`)
      const f = path.join(ART, j.file)
      await sharp(png(u)).resize(j.w, j.h).webp({ quality: j.q, alphaQuality: 80, effort: 6 }).toFile(f); console.log(kb(f))
    }
  } finally { await b.close() }
}
const rgb = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 1.6)
const worlds = () => quad([['cairn', '#6366f1', '#a78bfa'], ['bagichalink', '#34d399', '#6ee7ff'], ['markvault', '#6ee7ff', '#8f78ea'], ['plotaudit', '#10b981', '#2dd4bf'], ['cupola', '#3dcb87', '#6bdb9f'], ['delivervault', '#a78bfa', '#f472b6']]
  .map(([k, a, c], i) => ({ file: `world-${k}.webp`, w: 760, h: 300, q: 52, frag: WORLD, un: { uA: rgb(a), uB: rgb(c), uK: i } })))
const galaxy = () => quad([{ file: 'galaxy.webp', w: 900, h: 900, q: 50, frag: GALAXY, un: { uK: 2.6 } }])

const jobs = { hero, star, worlds, galaxy }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!jobs[what]) { console.error('say which: hero, star, worlds or galaxy'); process.exit(1) }
  await jobs[what]()
}
