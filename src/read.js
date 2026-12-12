import { unzipSync } from 'fflate'
const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const strictWord = 'http://purl.oclc.org/ooxml/wordprocessingml/main'
const mc = 'http://schemas.openxmlformats.org/markup-compatibility/2006'
const decode = (bytes, charset = 'utf-8') => new TextDecoder(charset, { fatal: true }).decode(bytes)
const MiB = 1024 * 1024
export const eligible = (name) => /\.(docx|txt|md|markdown)$/i.test(name) && !name.startsWith('~$')
export const limits = {
  files: 36,
  file: 8 * MiB,
  total: 64 * MiB,
  xml: 12 * MiB,
  chars: 120000,
  allChars: 500000,
  lines: 5000,
}

export function wordBody(bytes) {
  let media = 0,
    size = 0
  const parts = unzipSync(bytes, {
    filter: (entry) => {
      if (/^word\/media\/[^/]+$/.test(entry.name)) media++
      if (entry.name !== 'word/document.xml') return false
      size += entry.originalSize
      if (size > limits.xml) throw Error('limit')
      return true
    },
  })
  const main = parts['word/document.xml']
  if (!main || main.byteLength > limits.xml) throw Error('word')
  const raw = decode(main)
  if (/<!DOCTYPE/i.test(raw)) throw Error('word')
  const xml = new DOMParser().parseFromString(raw, 'application/xml')
  const ns = xml.documentElement.namespaceURI
  if (![word, strictWord].includes(ns) || xml.documentElement.localName !== 'document') throw Error('word')
  const body = xml.getElementsByTagNameNS(ns, 'body')[0]
  if (!body) throw Error('word')
  const lines = []
  let line = [],
    tracked = false
  // Read the revision view with insertions included and deletions excluded.
  function visit(el, depth) {
    if (depth > 120) throw Error('word')
    if (el.namespaceURI === mc && el.localName === 'AlternateContent') {
      const child = el.children[0]
      if (child) visit(child, depth + 1)
      return
    }
    if (el.namespaceURI === ns) {
      switch (el.localName) {
        case 'del':
        case 'moveFrom':
          tracked = true
          return
        case 'ins':
        case 'moveTo':
          tracked = true
          break
        case 'drawing':
        case 'pict':
        case 'object':
        case 'txbxContent':
        case 'instrText':
        case 'delText':
          return
        case 't':
          line.push(el.textContent)
          return
        case 'tab':
          line.push('\t')
          return
        case 'br':
        case 'cr':
          line.push('\n')
          return
        case 'noBreakHyphen':
          line.push('‑')
          return
      }
    }
    for (const child of el.children) visit(child, depth + 1)
    if (el.namespaceURI === ns && el.localName === 'p') {
      lines.push(line.join(''))
      line = []
    }
  }
  visit(body, 0)
  return { text: lines.join('\n'), media, tracked }
}

export async function readOne(file) {
  if (file.size > limits.file) throw Error('limit')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let info
  if (/\.docx$/i.test(file.name)) {
    try {
      info = wordBody(bytes)
    } catch (e) {
      throw Error(e.message === 'limit' ? 'limit' : 'word')
    }
  } else {
    if (
      bytes.includes(0) &&
      !((bytes[0] === 255 && bytes[1] === 254) || (bytes[0] === 254 && bytes[1] === 255))
    )
      throw Error('encoding')
    const charset =
      bytes[0] === 255 && bytes[1] === 254
        ? 'utf-16le'
        : bytes[0] === 254 && bytes[1] === 255
          ? 'utf-16be'
          : 'utf-8'
    try {
      info = { text: decode(bytes, charset) }
    } catch {
      try {
        info = { text: decode(bytes, 'gb18030'), guessed: true }
      } catch {
        throw Error('encoding')
      }
    }
  }
  info.text = info.text.replace(/\r\n?/g, '\n').replace(/\n+$/, '')
  if (!info.text.trim()) throw Error('empty')
  if (info.text.length > limits.chars || info.text.split('\n').length > limits.lines) throw Error('limit')
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
  return {
    ...info,
    name: file.webkitRelativePath || file.name,
    time: file.lastModified,
    size: file.size,
    hash,
  }
}

export async function loadFiles(list, progress = () => {}) {
  const files = Array.from(list).filter((f) => eligible(f.name))
  if (!files.length) throw Error('type')
  if (files.length > limits.files || files.reduce((s, f) => s + f.size, 0) > limits.total)
    throw Error('batch')
  if (!globalThis.crypto?.subtle) throw Error('crypto')
  const docs = [],
    issues = []
  if (files.length < list.length)
    issues.push({ code: 'unsupported', name: String(list.length - files.length) })
  let total = 0
  for (const [i, f] of files.entries()) {
    progress(i + 1, files.length)
    try {
      const doc = await readOne(f)
      total += doc.text.length
      if (total > limits.allChars) throw Error('batch')
      docs.push(doc)
    } catch (e) {
      if (e.message === 'batch') throw e
      issues.push({ name: f.webkitRelativePath || f.name, code: e.message })
    }
  }
  return { docs, issues }
}
