// Script checks of the pantry-symbol spec (meal-rotation-pantry-symbols-spec.md, section 9) over every
// src/assets/symbols/*.svg. Forms, marks and the root element are parsed from the spec, not retyped.
import { describe, expect, it } from 'vitest'
import spec from '../../meal-rotation-pantry-symbols-spec.md?raw'
import manifestRaw from '../assets/symbols/symbols.json?raw'

// ponytail: flip to true when every catalogue symbol is drawn; then "every ID has a file" is enforced.
const ALL_DRAWN = false

interface Entry { id: string; form: string | null; marks: string[]; draw: string }
const manifest: Entry[] = JSON.parse(manifestRaw)
const ids = new Set(manifest.map((e) => e.id))
const files = Object.entries(
  import.meta.glob('../assets/symbols/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>,
).map(([p, content]) => ({ id: p.replace(/^.*\//, '').replace(/\.svg$/, ''), content }))

// ---- spec parsing -------------------------------------------------------------------------------------------
const ROOT = spec.match(/starts with exactly this root element:\n\n```svg\n(<svg [^\n]+>)\n```/)![1]

const ELEMENT_RE = /<([a-z]+)((?:\s+[a-zA-Z:-]+="[^"]*")*)\s*\/>/g
interface El { tag: string; attrs: Record<string, string> }
function parseElements(markup: string): El[] {
  return [...markup.matchAll(ELEMENT_RE)].map((m) => ({
    tag: m[1],
    attrs: Object.fromEntries([...m[2].matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])),
  }))
}
const forms = new Map<string, El[]>()
for (const m of spec.matchAll(/^\| `([a-z-]+)` \| [^|]+\| [^|]+\| `(<(?:path|rect|ellipse)[^|]*)` \|$/gm)) {
  forms.set(m[1], parseElements(m[2]))
}

// ---- path parsing and bounds --------------------------------------------------------------------------------
type Seg = { cmd: string; args: number[] }
const ARGC: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }

function parsePath(d: string): Seg[] {
  const segs: Seg[] = []
  let i = 0
  const skip = () => { while (i < d.length && /[\s,]/.test(d[i])) i++ }
  const num = (flag: boolean): number => {
    skip()
    if (flag) { // arc flags are one character and may be written without separator
      const f = d[i++]
      if (f !== '0' && f !== '1') throw new Error(`bad arc flag at ${i - 1}`)
      return Number(f)
    }
    const m = /^[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/i.exec(d.slice(i))
    if (!m) throw new Error(`number expected at ${i}: "${d.slice(i, i + 8)}"`)
    i += m[0].length
    return Number(m[0])
  }
  skip()
  while (i < d.length) {
    const c = d[i]
    if (!/[MLHVCSQTAZmlhvcsqtaz]/.test(c)) throw new Error(`command expected at ${i}: "${c}"`)
    i++
    const n = ARGC[c.toUpperCase()]
    if (n === 0) { segs.push({ cmd: c, args: [] }); skip(); continue }
    let first = true
    for (;;) {
      skip()
      if (!first && !(i < d.length && /[-+.\d]/.test(d[i]))) break
      if (first && i >= d.length) throw new Error(`arguments missing for ${c}`)
      const args = Array.from({ length: n }, (_, k) => num(c.toUpperCase() === 'A' && (k === 3 || k === 4)))
      // implicit repeat of M is L (m is l)
      segs.push({ cmd: first ? c : c === 'M' ? 'L' : c === 'm' ? 'l' : c, args })
      first = false
    }
  }
  return segs
}

type Pt = [number, number]
function arcPoints(p0: Pt, rx: number, ry: number, phiDeg: number, fa: number, fs: number, p1: Pt): Pt[] {
  if (rx === 0 || ry === 0 || (p0[0] === p1[0] && p0[1] === p1[1])) return [p1]
  rx = Math.abs(rx); ry = Math.abs(ry)
  const phi = (phiDeg * Math.PI) / 180, cp = Math.cos(phi), sp = Math.sin(phi)
  const dx = (p0[0] - p1[0]) / 2, dy = (p0[1] - p1[1]) / 2
  const x1 = cp * dx + sp * dy, y1 = -sp * dx + cp * dy
  const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam) }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1
  const co = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num / den))
  const cxp = (co * rx * y1) / ry, cyp = (-co * ry * x1) / rx
  const cx = cp * cxp - sp * cyp + (p0[0] + p1[0]) / 2, cy = sp * cxp + cp * cyp + (p0[1] + p1[1]) / 2
  const ang = (ux: number, uy: number, vx: number, vy: number) =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const th1 = ang(1, 0, (x1 - cxp) / rx, (y1 - cyp) / ry)
  let dth = ang((x1 - cxp) / rx, (y1 - cyp) / ry, (-x1 - cxp) / rx, (-y1 - cyp) / ry)
  if (!fs && dth > 0) dth -= 2 * Math.PI
  if (fs && dth < 0) dth += 2 * Math.PI
  const N = 400
  return Array.from({ length: N }, (_, k) => {
    const t = th1 + (dth * (k + 1)) / N
    return [cx + rx * Math.cos(t) * cp - ry * Math.sin(t) * sp, cy + rx * Math.cos(t) * sp + ry * Math.sin(t) * cp] as Pt
  })
}

/** Every sampled point of a path (segments sampled densely: error far below 0.02). */
function pathPoints(d: string): Pt[] {
  const out: Pt[] = []
  let cur: Pt = [0, 0], start: Pt = [0, 0]
  let lastC: Pt | null = null, lastQ: Pt | null = null // for S and T reflection
  const N = 200
  const cubic = (a: Pt, b: Pt, c: Pt, e: Pt) => {
    for (let k = 1; k <= N; k++) {
      const t = k / N, u = 1 - t
      out.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * e[0],
        u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * e[1]])
    }
  }
  const quad = (a: Pt, b: Pt, e: Pt) => {
    for (let k = 1; k <= N; k++) {
      const t = k / N, u = 1 - t
      out.push([u * u * a[0] + 2 * u * t * b[0] + t * t * e[0], u * u * a[1] + 2 * u * t * b[1] + t * t * e[1]])
    }
  }
  for (const { cmd, args: a } of parsePath(d)) {
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase()
    const ox = rel ? cur[0] : 0, oy = rel ? cur[1] : 0
    let next: Pt = cur, nc: Pt | null = null, nq: Pt | null = null
    if (C === 'M') { next = [ox + a[0], oy + a[1]]; start = next; out.push(next) }
    else if (C === 'L') { next = [ox + a[0], oy + a[1]]; out.push(cur, next) }
    else if (C === 'H') { next = [ox + a[0], cur[1]]; out.push(cur, next) }
    else if (C === 'V') { next = [cur[0], oy + a[0]]; out.push(cur, next) }
    else if (C === 'Z') { next = start; out.push(cur, start) }
    else if (C === 'C') { const b: Pt = [ox + a[0], oy + a[1]], c: Pt = [ox + a[2], oy + a[3]]; next = [ox + a[4], oy + a[5]]; cubic(cur, b, c, next); nc = c }
    else if (C === 'S') {
      const b: Pt = lastC ? [2 * cur[0] - lastC[0], 2 * cur[1] - lastC[1]] : cur
      const c: Pt = [ox + a[0], oy + a[1]]; next = [ox + a[2], oy + a[3]]; cubic(cur, b, c, next); nc = c
    } else if (C === 'Q') { const b: Pt = [ox + a[0], oy + a[1]]; next = [ox + a[2], oy + a[3]]; quad(cur, b, next); nq = b }
    else if (C === 'T') {
      const b: Pt = lastQ ? [2 * cur[0] - lastQ[0], 2 * cur[1] - lastQ[1]] : cur
      next = [ox + a[0], oy + a[1]]; quad(cur, b, next); nq = b
    } else if (C === 'A') { next = [ox + a[5], oy + a[6]]; out.push(cur, ...arcPoints(cur, a[0], a[1], a[2], a[3], a[4], next)) }
    cur = next; lastC = nc; lastQ = nq
  }
  return out
}

const n = (v: string | undefined) => Number(v ?? 0)
function elementPoints(el: El): Pt[] {
  const a = el.attrs
  switch (el.tag) {
    case 'path': return pathPoints(a.d ?? '')
    case 'circle': { // a dot (fill set) is checked by its centre: its edge may reach 2.0
      const r = a.fill ? 0 : n(a.r)
      return [[n(a.cx) - r, n(a.cy) - r], [n(a.cx) + r, n(a.cy) + r]]
    }
    case 'ellipse': return [[n(a.cx) - n(a.rx), n(a.cy) - n(a.ry)], [n(a.cx) + n(a.rx), n(a.cy) + n(a.ry)]]
    case 'rect': return [[n(a.x), n(a.y)], [n(a.x) + n(a.width), n(a.y) + n(a.height)]]
    case 'line': return [[n(a.x1), n(a.y1)], [n(a.x2), n(a.y2)]]
    default: { // polyline, polygon
      const v = (a.points ?? '').trim().split(/[\s,]+/).map(Number)
      return Array.from({ length: Math.floor(v.length / 2) }, (_, k) => [v[2 * k], v[2 * k + 1]] as Pt)
    }
  }
}

// ---- normalised form comparison -----------------------------------------------------------------------------
const fmt = (v: number) => String(Math.round(v * 100) / 100)

/** Shift every absolute coordinate of a path: axis 0 = x, axis 1 = y. */
function shiftPath(segs: Seg[], axis: 0 | 1, by: number): Seg[] {
  return segs.map(({ cmd, args }) => {
    if (cmd !== cmd.toUpperCase() || cmd === 'Z') return { cmd, args }
    const out = [...args]
    if (cmd === 'H') { if (axis === 0) out[0] += by }
    else if (cmd === 'V') { if (axis === 1) out[0] += by }
    else if (cmd === 'A') out[5 + axis] += by
    else for (let k = axis; k < out.length; k += 2) out[k] += by
    return { cmd, args: out }
  })
}
function canon(el: El, axis: 0 | 1, by: number): string {
  const a = { ...el.attrs }
  if (el.tag === 'path') {
    const segs = shiftPath(parsePath(a.d), axis, by)
    a.d = segs.map((s) => s.cmd + s.args.map(fmt).join(' ')).join('')
  } else {
    const key = el.tag === 'rect' ? ['x', 'y'][axis] : el.tag === 'circle' || el.tag === 'ellipse' ? ['cx', 'cy'][axis] : ''
    if (key && a[key] !== undefined) a[key] = String(n(a[key]) + by)
    for (const k of Object.keys(a)) if (/^-?[\d.]+$/.test(a[k])) a[k] = fmt(Number(a[k]))
  }
  return el.tag + ' ' + Object.keys(a).sort().map((k) => `${k}=${a[k]}`).join(' ')
}

/**
 * Exception rule (kept simple): the form check runs only when the brief is the plain pattern
 * "`form`" + optional ", glyph: ..." + optional ", mark: ..." (or ", no glyph"). Any other words after
 * the form name (a size word such as small, slim, tall, squat, wide, half height, or a change such as
 * "lid peeled back", "dollop", "torn open") mean the form geometry may differ, so the check is skipped.
 */
const PLAIN_BRIEF = /^`[a-z-]+`(, no glyph|, glyph: [^,]+)?(, mark: [a-z-]+)?$/
const formChecked = (e: Entry) => e.form !== null && PLAIN_BRIEF.test(e.draw)

// ---- the suite ----------------------------------------------------------------------------------------------
const drawn = files.map((f) => ({ ...f, entry: manifest.find((e) => e.id === f.id) }))
const check = (rule: (f: (typeof drawn)[number]) => string | null) =>
  drawn.map((f) => { const m = rule(f); return m ? `${f.id}.svg: ${m}` : null }).filter(Boolean)

describe('pantry symbol files', () => {
  it('spec parsing found 18 forms and the root element', () => {
    expect(forms.size).toBe(18)
    expect(ROOT.startsWith('<svg xmlns=')).toBe(true)
  })

  it('every file name is an ID in symbols.json (rule: known ID)', () => {
    expect(check((f) => (ids.has(f.id) ? null : 'name is not an ID in symbols.json'))).toEqual([])
  })

  it('every ID has a file (rule: complete set)', () => {
    if (!ALL_DRAWN) return
    const have = new Set(files.map((f) => f.id))
    expect([...ids].filter((id) => !have.has(id)).map((id) => `${id}.svg: missing`)).toEqual([])
  })

  it('root element is byte-exact (rule: root element)', () => {
    expect(check((f) => (f.content.startsWith(ROOT) && f.content.slice(ROOT.length).endsWith('</svg>\n') ? null : 'root element or closing tag differs from spec section 3'))).toEqual([])
  })

  const ALLOWED: Record<string, string[]> = {
    path: ['d'], circle: ['cx', 'cy', 'r', 'fill', 'stroke'], ellipse: ['cx', 'cy', 'rx', 'ry'],
    rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'],
    polyline: ['points'], polygon: ['points'],
  }
  function body(content: string) {
    return content.slice(ROOT.length, content.lastIndexOf('</svg>'))
  }

  it('only allowed elements and attributes (rule: allowed elements)', () => {
    expect(check((f) => {
      const b = body(f.content)
      const els = parseElements(b)
      if (b.replace(ELEMENT_RE, '').trim() !== '') return 'markup outside the allowed self-closing elements (g, text, style, comments, ...)'
      for (const el of els) {
        const ok = ALLOWED[el.tag]
        if (!ok) return `element <${el.tag}> is not allowed`
        for (const k of Object.keys(el.attrs)) if (!ok.includes(k)) return `attribute ${k} on <${el.tag}> is not allowed`
        const dot = 'fill' in el.attrs || 'stroke' in el.attrs
        if (dot && !(el.tag === 'circle' && el.attrs.r === '0.9' && el.attrs.fill === 'currentColor' && el.attrs.stroke === 'none'))
          return 'fill/stroke only as <circle r="0.9" fill="currentColor" stroke="none"/> dots'
        if (el.tag === 'circle' && el.attrs.r === '0.9' && !dot) return 'dot r="0.9" lacks fill="currentColor" stroke="none"'
      }
      return null
    })).toEqual([])
  })

  it('all geometry lies within 2.9..29.1 (rule: live area)', () => {
    const LO = 2.9 - 0.02, HI = 29.1 + 0.02
    expect(check((f) => {
      for (const el of parseElements(body(f.content))) {
        let pts: Pt[]
        try { pts = elementPoints(el) } catch (e) { return `cannot parse <${el.tag}>: ${(e as Error).message}` }
        if (pts.some((p) => p.some((v) => !Number.isFinite(v)))) return `non-numeric geometry in <${el.tag}>`
        for (const [x, y] of pts) if (x < LO || x > HI || y < LO || y > HI) return `<${el.tag}> reaches (${fmt(x)}, ${fmt(y)}), outside 2.9..29.1`
      }
      return null
    })).toEqual([])
  })

  it('at most 14 elements, 1200 bytes, 2 decimals (rule: budgets)', () => {
    expect(check((f) => {
      const els = parseElements(body(f.content))
      if (els.length > 14) return `${els.length} elements, limit 14`
      const bytes = new TextEncoder().encode(f.content).length
      if (bytes > 1200) return `${bytes} bytes, limit 1200`
      const bad = body(f.content).match(/\d*\.\d{3,}/)
      if (bad) return `number ${bad[0]} has more than 2 decimals`
      return null
    })).toEqual([])
  })

  const checked = drawn.filter((f) => f.entry && formChecked(f.entry))
  it(`contains the form geometry, shifted by its mark (${checked.length} drawn symbols checked)`, () => {
    expect(check((f) => {
      const e = f.entry
      if (!e || !formChecked(e)) return null
      const geo = forms.get(e.form!)
      if (!geo) return `unknown form ${e.form}`
      const corner = e.marks.some((m) => m === 'frozen' || m === 'plant-based')
      const flat = e.form === 'box-flat' || e.form === 'tin-flat'
      const [axis, by] = !corner ? [0 as const, 0] : flat ? [1 as const, 4] : [0 as const, -2]
      let have: string[]
      try { have = parseElements(body(f.content)).map((el) => canon(el, 0, 0)) } catch (err) { return `cannot parse: ${(err as Error).message}` }
      for (const el of geo) {
        const want = canon(el, axis, by)
        const k = have.indexOf(want)
        if (k < 0) return `form "${e.form}"${corner ? ` with mark shift (${axis ? 'y' : 'x'} ${by > 0 ? '+' : ''}${by})` : ''} geometry missing: ${want}`
        have.splice(k, 1)
      }
      return null
    })).toEqual([])
  })

  const skipped = drawn.filter((f) => f.entry?.form && !formChecked(f.entry)).map((f) => f.id)
  // Visible list of symbols whose form check is skipped by the exception rule above.
  it.skipIf(skipped.length === 0)(`form check skipped (size word or form change in brief): ${skipped.join(', ') || 'none'}`, () => {})

  it('no two files have identical content (rule: unique drawings)', () => {
    const seen = new Map<string, string>()
    const dup: string[] = []
    for (const f of files) {
      const first = seen.get(f.content.trim())
      if (first) dup.push(`${f.id}.svg: identical to ${first}.svg`)
      else seen.set(f.content.trim(), f.id)
    }
    expect(dup).toEqual([])
  })
})
