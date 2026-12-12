import { diffArrays } from 'diff'

// Multiset Dice on character trigrams keeps CJK and Latin drafts comparable without dictionaries.
export function signature(text) {
  const chars = Array.from(text.toLowerCase().replace(/\s+/gu, ''))
  const counts = new Map()
  const n = Math.min(3, chars.length)
  const size = n ? chars.length - n + 1 : 0
  for (let i = 0; i < size; i++) {
    const token = chars.slice(i, i + n).join('')
    counts.set(token, (counts.get(token) || 0) + 1)
  }
  return { counts, size }
}
export function similarity(a, b) {
  if (!a.size || !b.size) return 0
  if (a.counts.size > b.counts.size) return similarity(b, a)
  let overlap = 0
  for (const [k, v] of a.counts) overlap += Math.min(v, b.counts.get(k) || 0)
  return (2 * overlap) / (a.size + b.size)
}

export const threshold = 0.5
export function timeline(docs) {
  const ordered = [...docs].sort(
    (a, b) => a.time - b.time || (a.name > b.name ? 1 : a.name < b.name ? -1 : 0),
  )
  const sigs = ordered.map((d) => signature(d.text))
  const scores = ordered.map((d, i) =>
    ordered.slice(0, i).map((p, j) => (d.text === p.text ? 1 : similarity(sigs[i], sigs[j]))),
  )
  const score = (i, j) => (i === j ? 1 : scores[Math.max(i, j)][Math.min(i, j)])
  const items = ordered.map((doc, i) => {
    let earlier = null,
      duplicate = null,
      sameText = null
    for (let j = 0; j < i; j++) {
      const prev = ordered[j]
      if (doc.hash && prev.hash === doc.hash) duplicate ??= j
      if (doc.text === prev.text) sameText ??= j
      if (prev.time >= doc.time || !prev.time || score(i, j) < threshold) continue
      if (earlier === null || score(i, j) >= score(i, earlier)) earlier = j
    }
    return { ...doc, i, earlier, duplicate, sameText }
  })
  let a = 0,
    b = items.length - 1
  for (const item of items.slice().reverse()) {
    if (item.earlier !== null && item.sameText === null) {
      a = item.earlier
      b = item.i
      break
    }
  }
  return { items, score, a, b }
}

// Line alignment is bounded. For expensive hunks, display whole blocks without dropping text.
function align(left, right, out) {
  const m = left.length,
    n = right.length
  if (!m || !n || m * n > 2400 || m + n > 140) {
    if (m && n) out.push({ kind: 'block', left: left.join('\n'), right: right.join('\n') })
    else {
      for (const l of left) out.push({ kind: 'removed', left: l, right: null })
      for (const r of right) out.push({ kind: 'added', left: null, right: r })
    }
    return
  }
  const numericShape = (s) => (/\d/.test(s) ? s.replace(/\d+(?:[,.]\d+)*/g, '#') : null)
  const shapesA = left.map(numericShape),
    shapesB = right.map(numericShape)
  const la = left.map(signature),
    ra = right.map(signature)
  const cost = Array.from({ length: m + 1 }, () => new Float64Array(n + 1))
  const dir = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1))
  for (let i = 1; i <= m; i++) cost[i][0] = i
  for (let j = 1; j <= n; j++) cost[0][j] = j
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      const sameUnits = shapesA[i - 1] && shapesA[i - 1] === shapesB[j - 1]
      const sim = sameUnits ? 1 : similarity(la[i - 1], ra[j - 1])
      const pair = cost[i - 1][j - 1] + (sim >= 0.16 ? 1.5 - sim : 2.1)
      const del = cost[i - 1][j] + 1,
        add = cost[i][j - 1] + 1
      const best = Math.min(del, add, pair)
      cost[i][j] = best
      dir[i][j] = best === pair ? 1 : best === add ? 2 : 3
    }
  const rows = []
  let i = m,
    j = n
  while (i || j) {
    if (i && j && dir[i][j] === 1) rows.push({ kind: 'edited', left: left[--i], right: right[--j] })
    else if (j && (!i || dir[i][j] === 2)) rows.push({ kind: 'added', left: null, right: right[--j] })
    else rows.push({ kind: 'removed', left: left[--i], right: null })
  }
  out.push(...rows.reverse())
}

export function compare(a, b) {
  const chunks = diffArrays(a.split('\n'), b.split('\n'), { maxEditLength: 1000, timeout: 200 })
  if (!chunks) return [{ kind: 'block', left: a, right: b, ln: 1, rn: 1 }]
  let left = [],
    right = []
  const rows = []
  for (const chunk of chunks) {
    if (chunk.removed) left.push(...chunk.value)
    else if (chunk.added) right.push(...chunk.value)
    else {
      align(left, right, rows)
      left = []
      right = []
      for (const text of chunk.value) rows.push({ kind: 'same', left: text, right: text })
    }
  }
  align(left, right, rows)
  let ln = 1,
    rn = 1
  for (const row of rows) {
    if (row.left !== null) {
      row.ln = ln
      ln += row.left.split('\n').length
    }
    if (row.right !== null) {
      row.rn = rn
      rn += row.right.split('\n').length
    }
  }
  return rows
}

export function inline(left, right) {
  if (left.length + right.length > 6000) return null
  const tokens = (s) => s.match(/[0-9]+(?:[,.][0-9]+)*|[a-zA-Z]+|\s+|./gu) ?? []
  return diffArrays(tokens(left), tokens(right), { maxEditLength: 300, timeout: 30 }) ?? null
}

export function find(items, query) {
  const q = query.trim().toLowerCase()
  return q ? items.filter((d) => d.text.toLowerCase().includes(q)) : []
}
