/**
 * build.mjs: puts the layers in art/ together into the scenes the README shows.
 *
 * RUN   node scripts/build.mjs          everything
 *       node scripts/build.mjs --live   only what changes by itself: the galaxy
 *                                       and the list of posts (this is what the
 *                                       weekly workflow runs)
 *       Needs Node 20+. No dependencies.
 *
 * THE RULES A README IMAGE LIVES BY
 *   An <img> of an SVG runs no script and loads nothing from outside itself, so
 *   every picture and font is inlined and all movement is CSS. Reduced motion
 *   switches the movement off, and what is left has to be a finished picture,
 *   so the resting state of every element is its best one, not its first one.
 *
 * ONE LONG PICTURE, CUT INTO SLICES
 *   A README cannot have an image map, so each slice is its own link. They are
 *   the same ground colour at every cut, and the dotted flight path leaves one
 *   slice and enters the next at the same x. Each scene is drawn twice, wide
 *   and narrow, because a 1200px picture shrunk to a phone has 7px text.
 *
 * ONE SUN
 *   The star is at the bottom of the page, so the worlds above it are lit from
 *   below, and more warmly the closer they are.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const LOGIN = 'Soham-0047', FEED = 'https://sohamdev.com/blog/rss.xml'
const live = process.argv.includes('--live')

const GROUND = '#07070b', TEXT = '#f6efe7', SOFT = '#c3b8ad', SUN = '#ffb27a'
const cache = {}
const uri = (f) => (cache[f] ??= `data:${f.endsWith('woff2') ? 'font/woff2' : 'image/webp'};base64,${fs.readFileSync(path.join(ROOT, 'art', f)).toString('base64')}`)
const n = (x) => String(Math.round(x * 100) / 100)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const lerp = (a, b, t) => a + (b - a) * t
const step = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/* The same number for the same day on every run, or each build would move every star. */
const rand = (seed) => { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296 } }
/* As few lines as fit, then as even as they go: no single word on a line of its own. */
const wrap = (s, max) => { const l = fill(s, max); while (max > 8 && fill(s, max - 1).length === l.length && fill(s, max - 1).every((x) => x.length <= max - 1)) max--; return fill(s, max) }
const fill = (s, max) => s.split(' ').reduce((l, w) => ((l.at(-1) + ' ' + w).trim().length <= max ? l[l.length - 1] = (l.at(-1) + ' ' + w).trim() : l.push(w), l), [''])
const lines = (ls, x, y, gap, cls, extra = '') => ls.map((l, i) => `<text class="${cls}" x="${n(x)}" y="${n(y + i * gap)}" ${extra}>${esc(l)}</text>`).join('')

function scene(name, w, h, { css = '', body, round = '' }) {
  /* `slice`, so a slice rounded to whole pixels is cropped by a hair instead of
     letterboxed by one: a letterbox shows as a pale line across the picture. */
  /* Only the page's outer corners are rounded. Every other edge is drawn past
     the frame (O), because an edge that lands inside a pixel is blended with
     whatever is behind the picture, and on a white page that is a line across
     the sky at every cut. */
  const r = 26, O = 12, top = round === 'both' || round === 'top', end = round === 'both' || round === 'bottom'
  const corner = `${top ? `M0 ${r}Q0 0 ${r} 0H${w - r}Q${w} 0 ${w} ${r}` : `M${end ? 0 : -O} ${-O}H${end ? w : w + O}`}${end ? `V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}Z` : top ? `V${h + O}H0Z` : `V${h + O}H${-O}Z`}`
  const face = (f, file) => body.includes(`class="${f}`) || body.includes(` ${f}"`) ? `@font-face{font-family:${f};src:url(${uri(`fonts/${file}.woff2`)})}` : ''
  const out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"><style>${face('d', 'display')}${face('b', 'body')}.d{font-family:d,Archivo,Arial Black,sans-serif;font-weight:800;fill:${TEXT}}.b{font-family:b,Inter Tight,Helvetica,Arial,sans-serif;font-weight:500;fill:${SOFT}}${css}@media(prefers-reduced-motion:reduce){*{animation:none!important}.probe{display:none}}</style><clipPath id="edge"><path d="${corner}"/></clipPath><g clip-path="url(#edge)"><rect x="${-O}" y="${-O}" width="${w + 2 * O}" height="${h + 2 * O}" fill="${GROUND}"/>${body}</g></svg>`
  const f = path.join(ROOT, 'scenes', `${name}.svg`)
  fs.writeFileSync(f, out)
  console.log(`scenes/${name}.svg  ${(out.length / 1024).toFixed(0)}KB`)
}

/** Fixed stars. Three groups breathe at different rates; the rest hold still. */
function field(seed, w, h, count, keep = () => true) {
  const r = rand(seed), g = ['', '', '', '']
  for (let i = 0; i < count; i++) {
    const x = r() * w, y = r() * h, s = 0.5 + r() ** 3 * 1.5
    if (keep(x, y)) g[i % 4] += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(s)}" opacity="${n(0.25 + r() * 0.6)}"/>`
  }
  return `<g fill="#fff3e4">${g.map((c, i) => `<g class="tw${i}">${c}</g>`).join('')}</g>`
}
const TWINKLE = '@keyframes tw{50%{opacity:.35}}.tw1{animation:tw 5.3s ease-in-out infinite}.tw2{animation:tw 7.9s ease-in-out infinite -3s}.tw3{animation:tw 11.3s ease-in-out infinite -6s}'

/* ══ 1 · THE NEBULA ══════════════════════════════════════════════════════
   The hero of sohamdev.com/portfolio, taken apart and put back together. */
const SUNS = [4, 14, 24, 33, 42, 51, 60, 69, 78, 88]      /* degrees; bake.mjs photographed these */
const DAY = 46                                     /* seconds from one eclipse to the next */
/* When each photograph is fully in. Slow at both ends, like the site's damping. */
const UP = [1.4, 2.9, 4.2, 5.4, 6.6, 7.9, 9.3, 10.9, 12.8, 15.4], DOWN = UP.map((u) => DAY + 0.6 - u)
const pct = (t, T) => `${n((t / T) * 100)}%`

/** Each photograph fades in OVER the last, which stays solid until it is
 *  covered. Fading one out while the next fades in lets the sky through the
 *  planet halfway. */
function planetFrames() {
  let css = ''
  for (let i = 0; i < SUNS.length; i++) {
    const last = i === SUNS.length - 1, k = []
    if (i === 0) k.push([0, 1], [UP[1], 1], [UP[1] + 0.02, 0], [DOWN[1] - 0.02, 0], [DOWN[1], 1], [DAY, 1])
    else {
      k.push([0, 0], [UP[i - 1], 0], [UP[i], 1])
      if (last) k.push([DOWN[i], 1], [DOWN[i - 1], 0], [DAY, 0])
      else k.push([UP[i + 1], 1], [UP[i + 1] + 0.02, 0], [DOWN[i + 1] - 0.02, 0], [DOWN[i + 1], 1], [DOWN[i], 1], [DOWN[i - 1], 0], [DAY, 0])
    }
    css += `@keyframes p${i}{${k.map(([t, o]) => `${pct(t, DAY)}{opacity:${o}}`).join('')}}.p${i}{opacity:${i === 8 ? 1 : 0};animation:p${i} ${DAY}s linear infinite}`
  }
  return css
}
const sunAngle = (t) => {
  const seq = [[0, 4], ...UP.map((u, i) => [u, SUNS[i]]), ...DOWN.map((d, i) => [d, SUNS[i]]).reverse(), [DAY, 4]]
  const i = Math.max(1, seq.findIndex(([u]) => u >= t)), [a, x] = seq[i - 1], [b, y] = seq[i]
  return b === a ? y : lerp(x, y, (t - a) / (b - a))
}
/** World.jsx's own arithmetic for where the sun is and how much of it clears the limb. */
function sunAt(deg, R) {
  const a = (deg * Math.PI) / 180, bear = (31 * Math.PI) / 180, reach = Math.sin(a) * 3.15
  const clear = reach * 0.76, power = (step(clear, 0.94, 1.12) * 0.8 + Math.exp(-(((clear - 1.12) / 0.16) ** 2)) * 0.9) * step(Math.cos(a), -0.12, 0.12)
  return { x: reach * 0.8 * R * Math.cos(bear), y: -reach * 0.8 * R * Math.sin(bear), power }
}

/* The astronaut's round trip, the same ten points the site flies them through:
   x, y, z in planet radii, then size. */
const TRIP = [[-1.72, 0.98, 1.5, 1], [-1.62, 0.34, 1.95, 0.8], [-0.86, -0.24, 1.75, 0.5], [0.16, -0.42, 1.5, 0.34], [1.22, -0.06, 1.2, 0.29], [2.02, 0.46, 0.1, 0.25], [1.3, 0.62, -1.7, 0.21], [-0.3, 0.66, -2, 0.22], [-1.6, 0.98, -1.1, 0.32], [-2.14, 1.3, 0.4, 0.62]]
const LAP = 41, REST = 9
function tripAt(k) {
  const u = ((k + Math.sin(k * Math.PI * 2) * -0.115) % 1 + 1) % 1 * TRIP.length, i = Math.floor(u), f = u - i
  const p = [-1, 0, 1, 2].map((d) => TRIP[(i + d + TRIP.length) % TRIP.length])
  const c = (j) => 0.5 * (2 * p[1][j] + (p[2][j] - p[0][j]) * f + (2 * p[0][j] - 5 * p[1][j] + 4 * p[2][j] - p[3][j]) * f * f + (3 * p[1][j] - p[0][j] - 3 * p[2][j] + p[3][j]) * f ** 3)
  return { x: c(0), y: c(1), z: c(2), size: lerp(p[1][3], p[2][3], f * f * (3 - 2 * f)) }
}
function astronaut(R, big) {
  const at = (k) => { const q = tripAt(k), d = 12 / (12 - q.z); return { x: q.x * d * R, y: -q.y * d * R, z: q.z, s: q.size * d } }
  const N = 64, move = [], front = [], show = { home: [], out: [], back: [] }
  const frame = (t, k) => {
    const p = at(k), q = at(Math.min(1, k + 0.01)), o = at(Math.max(0, k - 0.01)), dx = (q.x - o.x) / R
    const flying = step(k, 0, 0.07) * (1 - step(k, 0.9, 1))
    move.push(`${pct(t, LAP)}{transform:translate(${n(p.x)}px,${n(p.y)}px) rotate(${n(flying * Math.max(-16, Math.min(16, dx * 90)))}deg) scale(${Math.round(p.s * 1000) / 1000})}`)
    front.push([t, p.z > -0.05 ? 1 : 0])
    const go = step(k, 0.02, 0.06) * (1 - step(k, 0.94, 0.985)), left = step(k, 0.50, 0.54)
    show.home.push([t, 1 - go]); show.out.push([t, go * (1 - left)]); show.back.push([t, go * left])
  }
  frame(0, 0)
  for (let i = 0; i <= N; i++) frame(REST + ((LAP - REST) * i) / N, i / N)
  const op = (l) => l.filter(([, o], i) => i === 0 || i === l.length - 1 || o !== l[i - 1][1] || o !== l[i + 1][1])
  /* In front or behind is a yes or no, so the switch is a hard one. */
  const cut = front.flatMap(([t, o], i) => (i && o !== front[i - 1][1] ? [[t - 0.01, front[i - 1][1]], [t, o]] : i === 0 || i === front.length - 1 ? [[t, o]] : []))
  const kf = (name, l, f = (o) => o) => `@keyframes ${name}{${l.map(([t, o]) => `${pct(t, LAP)}{opacity:${n(f(o))}}`).join('')}}`
  const home = at(0), box = 1.5 * R * big
  return {
    css: `@keyframes trip{${move.join('')}}.trip{transform:translate(${n(home.x)}px,${n(home.y)}px) scale(${n(home.s)});animation:trip ${LAP}s linear infinite}` +
      kf('near', cut) + kf('far', cut, (o) => 1 - o) + `.near{animation:near ${LAP}s linear infinite}.far{opacity:0;animation:far ${LAP}s linear infinite}` +
      Object.entries(show).map(([k, l]) => kf(`s-${k}`, op(l)) + `.s-${k}{opacity:${k === 'home' ? 1 : 0};animation:s-${k} ${LAP}s linear infinite}`).join('') +
      '@keyframes adrift{0%{transform:translate(0,0) rotate(-5deg)}50%{transform:translate(5px,-11px) rotate(6deg)}100%{transform:translate(0,0) rotate(-5deg)}}.adrift{animation:adrift 13s ease-in-out infinite}',
    defs: ['home', 'out', 'back'].map((k) => `<image id="suit-${k}" href="${uri(`suit-${k}.webp`)}" x="${n(-box / 2)}" y="${n(-box / 2)}" width="${n(box)}" height="${n(box)}"/>`).join(''),
    draw: (where) => `<g class="${where}"><g class="trip"><g class="adrift">${['home', 'out', 'back'].map((k) => `<use href="#suit-${k}" class="s-${k}"/>`).join('')}</g></g></g>`,
  }
}
/** A moon in the plane of the rings, which is tipped 17 degrees towards us and 15 over. */
function moon(R, radius, T, phase) {
  const tx = (17 * Math.PI) / 180, tz = (-15 * Math.PI) / 180, k = [], z = []
  for (let i = 0; i <= 40; i++) {
    const a = phase + (i / 40) * Math.PI * 2, X = Math.cos(a) * radius, Z = -Math.sin(a) * radius
    const x = X * Math.cos(tz), y0 = X * Math.sin(tz), y = y0 * Math.cos(tx) - Z * Math.sin(tx), d = y0 * Math.sin(tx) + Z * Math.cos(tx), p = 12 / (12 - d)
    k.push(`${n(i * 2.5)}%{transform:translate(${n(x * p * R)}px,${n(-y * p * R)}px) scale(${n(p)})}`); z.push(d > 0 ? 1 : 0)
  }
  const cut = z.flatMap((o, i) => (i && o !== z[i - 1] ? [[i * 2.5 - 0.02, z[i - 1]], [i * 2.5, o]] : i === 0 || i === 40 ? [[i * 2.5, o]] : []))
  const s = 0.16 * 2.3 * R
  return {
    css: `@keyframes moon{${k.join('')}}@keyframes mn{${cut.map(([p, o]) => `${n(p)}%{opacity:${o}}`).join('')}}@keyframes mf{${cut.map(([p, o]) => `${n(p)}%{opacity:${1 - o}}`).join('')}}.moon{transform:translate(${n(2.3 * R)}px,${n(0.2 * R)}px);animation:moon ${T}s linear infinite}.mn{animation:mn ${T}s linear infinite}.mf{opacity:0;animation:mf ${T}s linear infinite}`,
    defs: `<image id="moon" href="${uri('moon.webp')}" x="${n(-s / 2)}" y="${n(-s / 2)}" width="${n(s)}" height="${n(s)}"/>`,
    draw: (where) => `<g class="${where}"><use href="#moon" class="moon"/></g>`,
  }
}
function hero(name, L) {
  const { w, h, R, cx, cy } = L, suit = astronaut(R, L.big), m = moon(R, 2.78, 70, 0.62)
  const sunK = [], warmK = []
  for (let i = 0; i <= 92; i++) {
    const t = (DAY * i) / 92, s = sunAt(sunAngle(t), R)
    if (t > 15 && t < 30 && i % 8) continue
    sunK.push(`${pct(t, DAY)}{transform:translate(${n(s.x)}px,${n(s.y)}px);opacity:${n(Math.min(1, s.power))}}`)
    warmK.push(`${pct(t, DAY)}{opacity:${n(0.15 + 0.85 * step(sunAngle(t), 20, 70))}}`)
  }
  const rest = sunAt(78, R), G = 9.5 * 0.8 * R
  scene(name, w, h, {
    round: 'both',
    css: TWINKLE + planetFrames() + suit.css + m.css +
      `@keyframes sun{${sunK.join('')}}.sun{transform:translate(${n(rest.x)}px,${n(rest.y)}px);animation:sun ${DAY}s linear infinite}@keyframes warm{${warmK.join('')}}.warm{animation:warm ${DAY}s linear infinite}` +
      '@keyframes sky{from{transform:translate(-9px,3px) scale(1.01)}to{transform:translate(11px,-5px) scale(1.045)}}.sky{transform-origin:62% 40%;animation:sky 38s ease-in-out infinite alternate}' +
      '@keyframes dust{from{transform:translate(-34px,4px)}to{transform:translate(34px,-9px)}}.dust{animation:dust 29s ease-in-out infinite alternate}@keyframes dust2{from{transform:translate(48px,0)}to{transform:translate(-48px,8px)}}.dust2{animation:dust2 41s ease-in-out infinite alternate}' +
      `.name{font-size:${L.name}px;letter-spacing:-.02em}.role{font-size:${L.role}px;fill:${TEXT}}.say{font-size:${L.say}px}`,
    body: `<defs>${suit.defs}${m.defs}<image id="haze" href="${uri('dust.webp')}" width="1200" height="345"/>
<linearGradient id="fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${GROUND}" stop-opacity="0"/><stop offset=".62" stop-color="${GROUND}" stop-opacity=".55"/><stop offset="1" stop-color="${GROUND}"/></linearGradient>
<linearGradient id="ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf2"/><stop offset=".55" stop-color="#ffe3c4"/><stop offset="1" stop-color="#e58a4c"/></linearGradient>
<radialGradient id="hush"><stop offset="0" stop-color="${GROUND}" stop-opacity=".86"/><stop offset=".5" stop-color="${GROUND}" stop-opacity=".62"/><stop offset="1" stop-color="${GROUND}" stop-opacity="0"/></radialGradient>
<radialGradient id="lamp"><stop offset="0" stop-color="#ffcf9d" stop-opacity=".30"/><stop offset=".45" stop-color="#ff9a5c" stop-opacity=".09"/><stop offset="1" stop-color="#ff9a5c" stop-opacity="0"/></radialGradient></defs>
<image class="sky" href="${uri('nebula.webp')}" x="${L.sky[0]}" y="${L.sky[1]}" width="${L.sky[2]}" height="${n(L.sky[2] / 1.6)}" preserveAspectRatio="none"/>
${field('hero', w, h * 0.66, 90)}
<ellipse cx="${L.hush[0]}" cy="${L.hush[1]}" rx="${L.hush[2]}" ry="${L.hush[3]}" fill="url(#hush)"/>
<g transform="translate(${cx} ${cy})"><circle class="warm" cx="${n(rest.x)}" cy="${n(rest.y)}" r="${n(R * 3.4)}" fill="url(#lamp)"/>
<g class="sun"><image href="${uri('glare.webp')}" x="${n(-G / 2)}" y="${n(-G / 2)}" width="${n(G)}" height="${n(G)}"/></g>
${m.draw('mf')}${suit.draw('far')}
${SUNS.map((_, i) => `<image class="p${i}" href="${uri(`planet-${i}.webp`)}" x="${n(-2.5 * R)}" y="${n(-1.5 * R)}" width="${n(5 * R)}" height="${n(3 * R)}"/>`).join('')}
${m.draw('mn')}${suit.draw('near')}</g>
${L.words}
<g transform="translate(${L.dust[0]} ${L.dust[1]}) scale(${L.dust[2]})"><use href="#haze" class="dust"/></g>
<g transform="translate(${w + 90} ${n(L.dust[1] + 95 * L.dust[2])}) scale(${-L.dust[2] * 1.05} ${L.dust[2]})"><use href="#haze" class="dust2"/></g>
<rect y="${n(h * 0.80)}" width="${w}" height="${n(h * 0.2 + 1)}" fill="url(#fall)"/>`,
  })
}

/* ══ 2 · THE GALAXY ══════════════════════════════════════════════════════
   A year of contributions, one star a day. The weekly run redraws it. */
async function contributions() {
  const text = async (url, o = {}) => { const r = await fetch(url, { ...o, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`); return r }
  /* The public page first: it is the same graph, with the same total, that a
     visitor sees beside this README. The API is the understudy. */
  try {
    const h = await (await text(`https://github.com/users/${LOGIN}/contributions`)).text(), tip = {}
    for (const [, id, t] of h.matchAll(/<tool-tip[^>]*?for="([^"]+)"[^>]*>([^<]*)</g)) tip[id] = parseInt(t, 10) || 0
    const days = [...h.matchAll(/<td[^>]*data-date="([^"]+)"[^>]*>/g)].map(([td, date]) => ({ date, level: +(/data-level="(\d)"/.exec(td)?.[1] ?? 0), count: tip[/ id="([^"]+)"/.exec(td)?.[1]] ?? 0 }))
    if (days.length < 300) throw new Error(`only ${days.length} days on the page`)
    return days
  } catch (e) {
    if (!process.env.GITHUB_TOKEN) throw e
    console.log(`! contributions page: ${e.message}; asking the API instead`)
  }
  const q = `{user(login:"${LOGIN}"){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount contributionLevel}}}}}}`
  const j = await (await text('https://api.github.com/graphql', { method: 'POST', headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ query: q }) })).json()
  const L = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 }
  return j.data.user.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays).map((d) => ({ date: d.date, count: d.contributionCount, level: L[d.contributionLevel] }))
}
function galaxy(name, L, days) {
  const list = days.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 365), on = list.filter((d) => d.level > 0)
  const D = L.D, SPIRAL = 2.6, tint = ['', '#a9cdf0', '#d9ebff', '#fff0d6', '#ffd9a8'], size = [0, 2.5, 3.5, 4.7, 6.2]
  let halo = '', dots = ''
  list.forEach((d, i) => {
    if (!d.level) return
    /* The curve bake.mjs drew the gas along: angle grows with log radius. Weeks
       take the two arms in turn, so a busy month is bright on both sides. */
    const r = rand(d.date), t = i / 364, rad = lerp(0.075, 0.90, t ** 0.72), arm = Math.floor(i / 7) % 2
    const a = -(arm * Math.PI + SPIRAL * Math.log(rad / 0.07)) + (r() - 0.5) * 0.62, q = rad * (1 + (r() - 0.5) * 0.10) * D
    const x = n(Math.cos(a) * q), y = n(Math.sin(a) * q), s = size[d.level] * (0.85 + r() * 0.35)
    if (d.level > 1) halo += `<circle cx="${x}" cy="${y}" r="${n(s * 3.4)}" fill="${tint[d.level]}" opacity="${n(0.05 + d.level * 0.035)}"/>`
    dots += `<circle cx="${x}" cy="${y}" r="${n(s)}" fill="${tint[d.level]}"/>`
  })
  const total = on.reduce((s, d) => s + d.count, 0)
  scene(name, L.w, L.h, {
    round: 'top',
    css: TWINKLE + `@keyframes turn{to{transform:rotate(360deg)}}.turn{animation:turn 190s linear infinite}@keyframes beat{50%{opacity:.45;transform:scale(1.25)}}.beat{animation:beat 4.6s ease-in-out infinite}.h{font-size:${L.head}px;letter-spacing:-.015em}.t{font-size:${L.text}px}.k{font-size:${L.key}px;fill:${TEXT}}`,
    body: `<defs><radialGradient id="core"><stop offset="0" stop-color="#fff4df"/><stop offset=".18" stop-color="#ffd7a3" stop-opacity=".65"/><stop offset="1" stop-color="#ff9a5c" stop-opacity="0"/></radialGradient></defs>
${field(`g${L.w}`, L.w, L.h, 150, (a, b) => a > L.x + 470 || b > L.y + 170 || b < L.y - L.head)}
<g transform="translate(${L.cx} ${L.cy}) rotate(-17) scale(1 .46)"><g class="turn"><image href="${uri('galaxy.webp')}" x="${-D}" y="${-D}" width="${D * 2}" height="${D * 2}"/>${halo}${dots}</g></g>
<g transform="translate(${L.cx} ${L.cy})"><circle class="beat" r="${n(D * 0.075)}" fill="url(#core)"/></g>
<g stroke="${SUN}" stroke-opacity=".75" fill="none" stroke-width="1.5"><path d="${L.leadA}"/><path d="${L.leadB}"/></g>
<text class="k b" x="${L.a[0]}" y="${L.a[1]}" text-anchor="${L.a[2]}">this week</text><text class="k b" x="${L.b[0]}" y="${L.b[1]}" text-anchor="${L.b[2]}">a year ago</text>
${lines(L.title, L.x, L.y, L.head * 1.08, 'h d')}
${lines([...L.lead, `${on.length} days, ${total.toLocaleString('en-US')} contributions.`], L.x, L.y + L.head * 1.08 * (L.title.length - 1) + L.text * 1.9, L.text * 1.42, 't b')}
${L.exit}`,
  })
}

/* ══ 3 · THE WORLDS ══════════════════════════════════════════════════════ */
const WORLDS = [
  { key: 'cairn', name: 'Cairn', say: 'Builds a 12-week learning path from free tutorials, then reviews what you ship.', short: 'Builds a 12-week learning path from free tutorials.', at: 'cairn.sohamdev.com', glow: '#a78bfa', T: 95 },
  { key: 'bagichalink', name: 'BagichaLink', say: 'Identify any plant, then swap cuttings with people nearby.', at: 'Winner, DEV Weekend Challenge', glow: '#6ee7c8', T: 70 },
  { key: 'markvault', name: 'MarkVault', say: 'A markdown workspace that reads your notes back to you.', at: 'markvault.sohamdev.com', glow: '#9fdcff', T: 84 },
  { key: 'plotaudit', name: 'PlotAudit', say: 'Check land before you buy: any plot, from one pin on a map.', at: 'plotaudit.sohamdev.com', glow: '#2dd4bf', T: 78 },
  { key: 'cupola', name: 'Cupola', say: 'Turns a spare phone into a security camera nobody else can watch.', at: 'cupola.sohamdev.com', glow: '#6bdb9f', T: 90, night: true },
  { key: 'delivervault', name: 'DeliverVault', say: 'Drafts the client proposal, then watches the project for scope creep.', at: 'delivervault.netlify.app', glow: '#f4a3d0', T: 60, ring: true },
]
const dash = (len, T, delay = 0) => `@keyframes fly{to{stroke-dashoffset:-${len}}}.probe{stroke-dasharray:70 ${len - 70};animation:fly ${T}s linear infinite ${delay}s}@keyframes creep{to{stroke-dashoffset:-14}}.way{stroke-dasharray:1.5 12.5;animation:creep 1.6s linear infinite}`
function world(i, narrow) {
  const o = WORLDS[i], left = i % 2 === 0, w = narrow ? 640 : 1200, h = narrow ? 236 : 230, mid = w / 2
  const R = narrow ? 62 : 84, cx = narrow ? (left ? 96 : 544) : (left ? 210 : 990), cy = h / 2, W = (2 * R * 760) / 300
  const x = narrow ? (left ? 196 : 36) : (left ? 400 : 196), heat = i / (WORLDS.length - 1)
  /* towards the star: down, and in to the middle of the page */
  const lx = left ? 0.42 : -0.42, ly = 0.80
  const turn = R + (narrow ? 15 : 19), s = left ? 1 : -1, top = cy - turn, bot = cy + turn
  const way = `M${mid} 0C${mid} ${n(top * 1.2)} ${n(cx + s * turn * 2.1)} ${n(top)} ${cx} ${n(top)}A${turn} ${turn} 0 0 ${left ? 0 : 1} ${cx} ${n(bot)}C${n(cx + s * turn * 2.1)} ${n(bot)} ${mid} ${n(h - top * 1.2)} ${mid} ${h}`
  const len = 1500, say = wrap((narrow && o.short) || o.say, narrow ? 36 : 60)
  const tall = (narrow ? 40 : 46) + say.length * (narrow ? 30 : 33) + (narrow ? 32 : 36), y0 = cy - tall / 2 + (narrow ? 33 : 40)
  const rr = narrow ? 0.84 : 0.94, ring = (half) => `<g transform="rotate(${left ? -20 : 20}) scale(${rr} ${n(rr * 0.3)})" fill="none" stroke="#e9c9d8"><g clip-path="url(#${half})"><circle r="${n(R * 1.52)}" stroke-width="${n(R * 0.16)}" stroke-opacity=".55"/><circle r="${n(R * 1.74)}" stroke-width="${n(R * 0.13)}" stroke-opacity=".34"/><circle r="${n(R * 1.33)}" stroke-width="${n(R * 0.05)}" stroke-opacity=".28"/></g></g>`
  scene(`world-${o.key}${narrow ? '-narrow' : ''}`, w, h, {
    css: TWINKLE + dash(len, 9, -i * 1.7) + `@keyframes spin{to{transform:translateX(${n(-W)}px)}}.spin{animation:spin ${o.T}s linear infinite}.n{font-size:${narrow ? 38 : 46}px;letter-spacing:-.015em}.s{font-size:${narrow ? 23 : 25.5}px}.u{font-size:${narrow ? 21 : 21.5}px;fill:${o.glow}}`,
    body: `<defs><clipPath id="disc"><circle r="${R}"/></clipPath><clipPath id="backhalf"><rect x="-300" y="-300" width="600" height="300"/></clipPath><clipPath id="fronthalf"><rect x="-300" width="600" height="300"/></clipPath>
<radialGradient id="shade" gradientUnits="userSpaceOnUse" cx="${n(lx * R * 0.72)}" cy="${n(ly * R * 0.72)}" r="${n(R * 1.62)}"><stop offset="0" stop-color="#05050a" stop-opacity="0"/><stop offset=".42" stop-color="#05050a" stop-opacity="${o.night ? '.1' : '.22'}"/><stop offset=".72" stop-color="#05050a" stop-opacity="${o.night ? '.42' : '.78'}"/><stop offset="1" stop-color="#05050a" stop-opacity="${o.night ? '.74' : '.97'}"/></radialGradient>
<radialGradient id="limb"><stop offset=".80" stop-color="#05050a" stop-opacity="0"/><stop offset="1" stop-color="#05050a" stop-opacity=".62"/></radialGradient>
<radialGradient id="kiss" gradientUnits="userSpaceOnUse" cx="${n(lx * R * 1.1)}" cy="${n(ly * R * 1.1)}" r="${n(R * 0.95)}"><stop offset="0" stop-color="#ffb070" stop-opacity="${n(0.20 + heat * 0.38)}"/><stop offset="1" stop-color="#ff8a45" stop-opacity="0"/></radialGradient>
<radialGradient id="air" gradientUnits="userSpaceOnUse" cx="${n(lx * R * 0.13)}" cy="${n(ly * R * 0.13)}" r="${n(R * 1.2)}"><stop offset=".78" stop-color="${o.glow}" stop-opacity=".55"/><stop offset=".90" stop-color="${o.glow}" stop-opacity=".16"/><stop offset="1" stop-color="${o.glow}" stop-opacity="0"/></radialGradient></defs>
${field(`w${i}${w}`, w, h, narrow ? 26 : 46, (a, b) => a < x - 14 || a > x + (narrow ? 420 : 700) || b < 36 || b > h - 36)}
<g fill="none" stroke-linecap="round"><path class="way" d="${way}" stroke="#fff" stroke-opacity=".30" stroke-width="1.8"/><path class="probe" d="${way}" stroke="${SUN}" stroke-opacity=".85" stroke-width="2.4" stroke-dashoffset="${len}"/></g>
<g transform="translate(${cx} ${cy})">${o.ring ? ring('backhalf') : ''}<circle r="${n(R * 1.22)}" fill="url(#air)"/><circle r="${R}" fill="#05050a"/>
<g clip-path="url(#disc)"><g transform="rotate(${left ? -14 : 12})"><g class="spin">${[0, 1].map((k) => `<image href="${uri(`world-${o.key}.webp`)}" x="${n(-R + k * W - (k ? 0.5 : 0))}" y="${-R}" width="${n(W + 0.5)}" height="${2 * R}" preserveAspectRatio="none"/>`).join('')}</g></g><circle r="${R}" fill="url(#limb)"/><circle r="${n(R + 1)}" fill="url(#shade)"/><circle r="${R}" fill="url(#kiss)"/></g>${o.ring ? ring('fronthalf') : ''}</g>
<text class="n d" x="${x}" y="${n(y0)}">${o.name}</text>${lines(say, x, y0 + (narrow ? 34 : 39), narrow ? 29 : 33, 's b')}<text class="u b" x="${x}" y="${n(y0 + (narrow ? 34 : 39) + say.length * (narrow ? 29 : 33) + (narrow ? 4 : 5))}">${esc(o.at)}</text>`,
  })
}

/* ══ 4 · THE WAY OUT, AND THE STAR ═══════════════════════════════════════ */
const DOORS = ['Portfolio', 'Writing', 'LinkedIn', 'Email']
function door(i, narrow) {
  const w = narrow ? 160 : 300, h = narrow ? 104 : 136, pw = narrow ? 144 : 236, ph = narrow ? 58 : 66, x = (w - pw) / 2, y = (h - ph) / 2, r = ph / 2, len = 2 * (pw - ph) + Math.PI * ph
  scene(`door-${DOORS[i].toLowerCase()}${narrow ? '-narrow' : ''}`, w, h, {
    css: `@keyframes lap{to{stroke-dashoffset:-${n(len)}}}.lap{stroke-dasharray:${n(len * 0.16)} ${n(len * 0.84)};animation:lap 6s linear infinite ${-i * 1.5}s}.l{font-size:${narrow ? 25 : 27}px;fill:${TEXT}}`,
    body: `<rect x="${x}" y="${y}" width="${pw}" height="${ph}" rx="${r}" fill="#1a100b" stroke="#ffb27a" stroke-opacity=".32" stroke-width="1.5"/><rect class="lap" x="${x}" y="${y}" width="${pw}" height="${ph}" rx="${r}" fill="none" stroke="#ffc796" stroke-width="2.6" stroke-linecap="round"/><text class="l b" x="${w / 2}" y="${h / 2 + 9}" text-anchor="middle">${DOORS[i]}</text>`,
  })
}
function star(name, w, h, L) {
  const N = 7, S = 1.6, T = 2 * (N - 1) * S, X = (w - L.iw) / 2, H = (L.iw * 438) / 1200
  let css = ''
  /* There and back again, so the loop has no seam: plasma looks the same run backwards. */
  for (let i = 1; i < N; i++) css += `@keyframes f${i}{0%,${pct((i - 1) * S, T)}{opacity:0}${pct(i * S, T)},${pct(T - i * S, T)}{opacity:1}${pct(T - (i - 1) * S, T)},100%{opacity:0}}.f${i}{opacity:0;animation:f${i} ${T}s linear infinite}`
  const arc = (id, T2, y, r, delay) => { const k = []; for (let i = 0; i <= 12; i++) { const u = i / 12; k.push(`${n(u * 100)}%{transform:translate(${n(lerp(-40, w + 40, u))}px,${n(y + (2 * u - 1) ** 2 * L.sag)}px)}`) } css += `@keyframes ${id}{${k.join('')}}.${id}{transform:translate(${n(w * 0.7)}px,${n(y + 12)}px);animation:${id} ${T2}s linear infinite ${delay}s}`; return `<g class="${id}"><circle r="${n(r * 1.9)}" fill="#ff9a55" opacity=".10"/><circle r="${r}" fill="#140603"/><path d="M${-r} 0A${r} ${r} 0 0 0 ${r} 0" fill="none" stroke="#ffd2a0" stroke-width="1.6"/></g>` }
  const bodies = arc('ta', 64, L.crest - 34, 11, -14) + arc('tb', 41, L.crest + 30, 6, -30)
  scene(name, w, h, {
    round: 'bottom',
    css: TWINKLE + css + `.site{font-size:${L.site}px;letter-spacing:-.02em;fill:#3a0d02}`,
    body: `${[...Array(N).keys()].map((i) => `<image class="f${i}" href="${uri(`star-${i}.webp`)}" x="${n(X)}" y="${n(h - H + L.drop)}" width="${L.iw}" height="${n(H)}"/>`).join('')}${field(`s${w}`, w, L.crest * 0.62, 34)}${bodies}<text class="site d" x="${w / 2}" y="${L.ty}" text-anchor="middle" opacity=".88">sohamdev.com</text>`,
  })
}

/* ══ the README's own text ═══════════════════════════════════════════════ */
async function posts() {
  const r = await fetch(FEED, { signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`${r.status} from the feed`)
  const x = await r.text(), un = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()
  const items = [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 4).map(([, it]) => ({ t: un(/<title>([\s\S]*?)<\/title>/.exec(it)[1]), u: un(/<link>([\s\S]*?)<\/link>/.exec(it)[1]) })).filter((p) => /^https:\/\/sohamdev\.com\//.test(p.u))
  if (!items.length) throw new Error('no posts in the feed')
  const f = path.join(ROOT, 'README.md'), md = fs.readFileSync(f, 'utf8')
  const list = items.map((p) => `- [${p.t.replace(/[\[\]<>]/g, '')}](${p.u})`).join('\n')
  const out = md.replace(/(<!-- posts -->)[\s\S]*?(<!-- \/posts -->)/, (_, a, b) => `${a}\n${list}\n${b}`)
  if (out !== md) fs.writeFileSync(f, out)
  console.log(`README.md  ${items.length} posts`)
}

fs.mkdirSync(path.join(ROOT, 'scenes'), { recursive: true })
if (!live) {
  const role = 'Full Stack Developer', say = ['I build MERN products and ship', 'AI features into production.']
  hero('hero', { w: 1200, h: 720, R: 128, cx: 820, cy: 268, big: 1.3, name: 139, role: 34, say: 27, sky: [-50, -70, 1330], hush: [190, 80, 520, 260], dust: [-60, 446, 1.1],
    words: `<text class="role b" x="60" y="86">${role}</text>${lines(say, 60, 128, 37, 'say b')}<text class="name d" x="600" y="596" text-anchor="middle" style="fill:url(#ink)">SOHAM ROY</text>` })
  hero('hero-narrow', { w: 640, h: 860, R: 92, cx: 352, cy: 350, big: 1.35, name: 128, role: 33, say: 27, sky: [-575, -30, 1450], hush: [220, 60, 520, 230], dust: [-260, 600, 1],
    words: `<text class="role b" x="36" y="66">${role}</text>${lines(say, 36, 106, 36, 'say b')}<text class="name d" x="320" y="652" text-anchor="middle" style="fill:url(#ink)">SOHAM</text><text class="name d" x="320" y="764" text-anchor="middle" style="fill:url(#ink)">ROY</text>` })
  for (let i = 0; i < WORLDS.length; i++) { world(i, false); world(i, true) }
  for (let i = 0; i < DOORS.length; i++) { door(i, false); door(i, true) }
  star('star', 1200, 420, { iw: 1200, crest: 162, sag: 118, site: 92, ty: 356, drop: 0 })
  star('star-narrow', 640, 400, { iw: 1096, crest: 164, sag: 42, site: 61, ty: 330, drop: 0 })
}
/* Both of these fail soft: last week's sky is better than a broken image. */
try {
  const days = await contributions()
  const exit = (w, h) => `<path d="M${w / 2} ${h}V${h - 64}" stroke="#fff" stroke-opacity=".30" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="1.5 12.5"/>`
  galaxy('galaxy', { w: 1200, h: 610, D: 430, cx: 770, cy: 330, x: 60, y: 104, head: 50, text: 25, key: 21, title: ['My last year,', 'as a galaxy'], lead: ['Each star is a day I', 'contributed on GitHub:'],
    leadA: 'M770 330L842 112H862', a: [872, 119, 'start'], leadB: 'M1078 236L1104 170', b: [1104, 160, 'middle'], exit: exit(1200, 610) }, days)
  galaxy('galaxy-narrow', { w: 640, h: 750, D: 300, cx: 330, cy: 500, x: 36, y: 74, head: 46, text: 25, key: 22, title: ['My last year,', 'as a galaxy'], lead: ['Each star is a day I contributed on GitHub:'],
    leadA: 'M330 500L374 326H390', a: [398, 333, 'start'], leadB: 'M546 432L560 378', b: [560, 366, 'middle'], exit: exit(640, 750) }, days)
} catch (e) { console.log(`! galaxy: ${e.message}; keeping the one already here`) }
try { await posts() } catch (e) { console.log(`! posts: ${e.message}; keeping the list already here`) }
