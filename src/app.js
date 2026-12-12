import { timeline, compare, inline, find, threshold } from './compare.js'
import { loadFiles } from './read.js'
import { sample } from './sample.js'

const $ = (s) => document.querySelector(s)
const app = $('#app'),
  modal = $('dialog')
const esc = (v) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const glyph = {
  folder: 'M3 6h6l2 2h10v12H3z M3 10h18',
  up: 'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',
  save: 'M12 3v13m-5-5 5 5 5-5M4 15v6h16v-6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  swap: 'M3 8h17l-4-4M21 16H4l4 4',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  tree: 'M6 6v12M18 6c0 9-12 3-12 10 M4 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M16 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M4 20a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  close: 'M6 6l12 12M6 18 18 6',
  info: 'M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0M12 11v5M12 8h.01',
  file: 'M6 2h8l5 5v15H6zM14 2v6h5M9 12h7m-7 4h5',
  check: 'M4 12l5 5 11-11',
}
const icon = (k) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyph[k]}"/></svg>`
const logo = `<svg class="logo" viewBox="0 0 42 42" aria-hidden="true"><rect x="1" y="1" width="40" height="40" rx="12" fill="#5144c7"/><path d="M11 11l6 20 5-13 4 13 5-20" stroke="white" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="31" cy="11" r="4" fill="#f9ba61" stroke="#5144c7" stroke-width="1.6"/></svg>`
let zh = true,
  demo = false,
  busy = false,
  model = null,
  rows = [],
  a = 0,
  b = 1,
  changesOnly = false,
  query = '',
  warnings = [],
  limit = 60
const t = (cn, en) => (zh ? cn : en)
const date = (time) =>
  time
    ? new Intl.DateTimeFormat(zh ? 'zh-CN' : 'en-GB', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(time)
    : '—'
const label = (kind) =>
  ({
    added: t('新增', 'Added'),
    removed: t('仅对照稿', 'Only in A'),
    edited: t('改写', 'Edited'),
    same: t('一致', 'Same'),
    block: t('整段变化', 'Block change'),
  })[kind]
const reason = (code) =>
  ({
    unsupported: t('未读取的其他格式或临时文件数', 'Other formats or temporary files skipped'),
    type: t(
      '请选择 DOCX、TXT 或 Markdown 文稿。旧版 DOC 请先另存为 DOCX。',
      'Choose DOCX, TXT or Markdown files. Convert legacy DOC files to DOCX first.',
    ),
    batch: t(
      '每批最多 36 份、64 MiB，正文合计不超过 50 万字符。请分批导入。',
      'Select at most 36 files, 64 MiB and 500,000 characters per batch.',
    ),
    word: t('无法读取 Word 正文，请检查格式或加密状态。', 'Cannot read DOCX. Check format or encryption.'),
    encoding: t('无法识别文本编码，请另存为 UTF-8。', 'Unsupported encoding. Save as UTF-8.'),
    limit: t('超出单份限制，请拆分后重试。', 'File exceeds limits. Split it and try again.'),
    empty: t('未提取到正文，扫描件和图片需先转成文字。', 'No body text found. Images require OCR first.'),
    crypto: t(
      '请用现代浏览器打开本地 HTML 文件，或使用 HTTPS 站点。',
      'Use a recent browser with the local HTML file or HTTPS.',
    ),
    folder: t(
      '导入整个目录请点击「选择文件夹」，拖放仅支持文件。',
      'Use Choose folder for directories. Drag and drop individual files only.',
    ),
    guessed: t('按 GB18030 读取，请核对字符。', 'Read as GB18030. Check the text.'),
    tracked: t(
      '包含修订，比较时保留插入并忽略删除。',
      'Tracked changes found. Insertions included and deletions excluded.',
    ),
  })[code] ?? t('文件读取失败。', 'File could not be read.')

async function load(files, isDemo = false, keep = false) {
  if (busy) return
  busy = true
  app.setAttribute('inert', '')
  $('#status').textContent = t('正在读取…', 'Reading…')
  try {
    const { docs, issues } = await loadFiles(files, (i, n) => {
      $('#status').textContent = t('正在读取 ', 'Reading ') + i + ' / ' + n
    })
    if (!docs.length) {
      warnings = issues
      model = null
      demo = false
      rows = []
      query = ''
      render()
      return
    }
    model = timeline(docs)
    if (!keep) {
      demo = isDemo
      a = demo ? 2 : model.a
      b = demo ? 3 : model.b
      query = ''
      changesOnly = false
    }
    warnings = issues
    for (const d of docs)
      for (const code of ['guessed', 'tracked']) if (d[code]) warnings.push({ code, name: d.name })
    update()
  } catch (e) {
    warnings = [{ code: e.message, name: '' }]
    model = null
    demo = false
    rows = []
    query = ''
    render()
  } finally {
    busy = false
    app.removeAttribute('inert')
    $('#status').textContent = ''
  }
}
function update() {
  limit = 60
  rows = model?.items.length > 1 ? compare(model.items[a].text, model.items[b].text) : []
  render()
}
function graph(items) {
  const y = (i) => i * 76 + 38
  let edges = '',
    nodes = ''
  for (const d of items) {
    const { i, earlier: j } = d
    if (j !== null) {
      const path =
        i - j === 1
          ? `M13 ${y(j)}V${y(i)}`
          : `M13 ${y(j)}C13 ${y(j) + 18} 30 ${y(j) + 12} 30 ${y(j) + 32}V${y(i) - 32}C30 ${y(i) - 12} 13 ${y(i) - 18} 13 ${y(i)}`
      edges += `<path d="${path}" fill="none" stroke="#b6b3dd" stroke-width="2" ${d.sameText !== null ? 'stroke-dasharray="4 4"' : ''}/>`
    }
    nodes += `<circle cx="13" cy="${y(i)}" r="7" fill="white"/><circle cx="13" cy="${y(i)}" r="4.7" stroke="${i === a ? '#c36340' : i === b ? '#098371' : '#756bc7'}" stroke-width="2.4" fill="${i === a ? '#ffcfbc' : i === b ? '#9fe5d1' : 'white'}"/>`
  }
  return `<svg class="tree" aria-hidden="true" width="34" height="${items.length * 76}">${edges}${nodes}</svg>`
}
const pct = (x) => Math.min(100, Math.floor(x * 100)) + '%'
function relation(d) {
  if (d.duplicate !== null) return t('文件相同 · V', 'Identical file · V') + (d.duplicate + 1)
  if (d.sameText !== null) return t('正文相同 · V', 'Same text · V') + (d.sameText + 1)
  if (d.earlier === null) return t('无相近的更早稿件', 'No close earlier text')
  return t('接近 V', 'Like V') + (d.earlier + 1) + ' · ' + pct(model.score(d.i, d.earlier))
}
function track() {
  const items = model.items
  return `<aside><div class="bar"><h2>${icon('tree')}${t('文稿时间线', 'Draft timeline')}</h2><span class="count">${items.length}</span></div>
 <div class="rail"><div class="track">${graph(items)}
 ${items
   .map(
     (d) => `<div class="item ${d.i === a ? 'isA' : d.i === b ? 'isB' : ''}" data-doc="${d.i}">
 <button class="open" data-ref="${d.i}" title="${esc(d.name)}"><span class="filename"><i>V${d.i + 1}</i>${esc(d.name)}</span>
 <small>${date(d.time)}</small><small class="rel">${esc(relation(d))}</small></button>
 <button class="pick" data-target="${d.i}" title="${t('设为目标稿', 'Set as target')}" aria-label="${t('设为目标稿', 'Set as target')} V${d.i + 1}">${d.i === a ? 'A' : d.i === b ? 'B' : icon('arrow')}</button></div>`,
   )
   .join('')}
 </div></div><div class="note">${t('按修改时间排序。连线表示正文相似，无法证明版本来源。', 'Sorted by modified time. Lines suggest similarity, not ancestry.')}</div></aside>
 <section class="finder"><h2>${icon('search')}${t('跨版本查找', 'Find across drafts')}</h2>
 <input id="query" type="search" maxlength="240" aria-label="${t('跨版本查找', 'Find across drafts')}" placeholder="${demo ? t('试试「监护人」', 'Try “guardian”') : t('输入一句原文', 'Enter an exact phrase')}" value="${esc(query)}">
 <div id="hits" aria-live="polite"></div></section>`
}
function hits() {
  if (!$('#hits')) return
  const matches = find(model.items, query)
  $('#hits').innerHTML = query.trim()
    ? `<small>${matches.length} / ${model.items.length} ${t('份含有这句话，点击设为对照稿', 'drafts contain this phrase. Click to compare.')}</small><div>${matches.map((d) => `<button data-ref="${d.i}" title="${esc(d.name)}">V${d.i + 1}</button>`).join('')}</div>`
    : `<small>${t('查一句话还在哪几份文稿里。', 'Check which drafts contain an exact phrase.')}</small>`
  for (const el of document.querySelectorAll('[data-doc]'))
    el.classList.toggle(
      'hit',
      matches.some((d) => d.i === Number(el.dataset.doc)),
    )
}
function selector(k, i) {
  return `<label><span class="badge ${k}">${k}</span>${k === 'A' ? t('对照稿', 'Reference') : t('目标稿', 'Target')}
 <select id="${k}" title="${esc(model.items[i].name)}">${model.items.map((d) => `<option value="${d.i}" ${d.i === i ? 'selected' : ''}>V${d.i + 1} · ${esc(d.name)}</option>`).join('')}</select></label>`
}
function select(which, i) {
  if (!model || model.items.length < 2) return
  if ((which === 'A' && b === i) || (which === 'B' && a === i)) [a, b] = [b, a]
  else if (which === 'A') a = i
  else b = i
  update()
}
function info() {
  const l = model.items[a],
    r = model.items[b],
    s = model.score(a, b)
  if (l.hash === r.hash)
    return t('两份文件的 SHA-256 相同，文件内容完全一致。', 'Identical files, matching SHA-256.')
  if (l.text === r.text)
    return t(
      '正文相同，文件不同。请另查图片、样式和批注。',
      'Same extracted text, different files. Check images, styling and comments.',
    )
  if (s < threshold)
    return t('正文相似度较低，可能属于不同文稿。', 'Low similarity. These may be unrelated documents.')
  if (rows.some((r) => r.kind === 'block'))
    return t('大段差异已按整块显示，请逐段核对。', 'Large edits are shown as whole blocks.')
  return ''
}

function rowView(row) {
  const edits = row.kind === 'edited' ? inline(row.left, row.right) : null
  function cell(side) {
    const left = side === 'left'
    const val = row[side]
    if (val === null) return '<div class="blank" aria-hidden="true"></div>'
    const num = left ? row.ln : row.rn
    const text = edits
      ? edits
          .filter((e) => (left ? !e.added : !e.removed))
          .map((e) => {
            const body = esc(e.value.join(''))
            return e.added || e.removed ? `<mark>${body}</mark>` : body
          })
          .join('')
      : esc(val)
    const tag =
      row.kind === 'removed' || row.kind === 'added'
        ? `<span class="tag">${left ? '−' : '+'} ${label(row.kind)}</span>`
        : ''
    return `<div class="cell ${side}"><span class="num">${num}</span><div>${tag}${text || '&nbsp;'}</div></div>`
  }
  return `<div class="row ${row.kind} ${row.kind === 'edited' && !edits ? 'whole' : ''}">${cell('left')}${cell('right')}</div>`
}
function board() {
  const l = model.items[a],
    r = model.items[b]
  const visible = changesOnly ? rows.filter((row) => row.kind !== 'same') : rows
  const stats = ['removed', 'edited', 'added', 'block'].map((k) => ({
    k,
    n: rows.filter((row) => row.kind === k).length,
  }))
  const message = info()
  const media =
    l.media || r.media
      ? t(
          `Word 媒体资源数 A / B 为 ${l.media || 0} / ${r.media || 0}，未对比媒体内容。`,
          `Word media files A / B: ${l.media || 0} / ${r.media || 0}. Media contents not compared.`,
        )
      : ''
  return `<article>
 <div class="bar"><h2>${icon('file')}${t('正文对照', 'Text comparison')}</h2>
 <span class="score">${t('正文相似度', 'Text similarity')} <b>${pct(model.score(a, b))}</b></span></div>
 <div class="selects">${selector('A', a)}<button id="swap" title="${t('交换文稿', 'Swap drafts')}" aria-label="${t('交换文稿', 'Swap drafts')}">${icon('swap')}</button>${selector('B', b)}</div>
 <div class="tools">${stats
   .filter((o) => o.n || o.k !== 'block')
   .map(({ k, n }) => `<span class="stat ${k}">${label(k)} <b>${n}</b></span>`)
   .join('')}
 <label class="filter"><input id="filter" type="checkbox" ${changesOnly ? 'checked' : ''}>${t('只看变化', 'Changes only')}</label></div>
 ${message || media ? `<div class="notice">${message} ${media}</div>` : ''}
 <div class="rows">${visible.slice(0, limit).map(rowView).join('') || `<p>${t('提取的正文没有差异。', 'No differences in the extracted text.')}</p>`}</div>
 ${limit < visible.length ? `<button id="more">${t('继续显示', 'Show more')} · ${limit} / ${visible.length}</button>` : ''}
 <div class="note">${t('对照范围为提取的正文。移动的段落可能显示为一删一增，行号对应提取后的文本。', 'Body text only. Moved passages may appear as removal and addition. Numbers refer to extracted text lines.')}</div>
 </article>`
}
function render() {
  const has = model?.items.length >= 2
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  document.title = t('WhichDraft · 哪一稿', 'WhichDraft · Compare drafts')
  app.innerHTML = `<header><nav><div class="brand">${logo}WhichDraft${zh ? '<span>哪一稿</span>' : ''}</div><span class="safe">${icon('lock')}${t('只读 · 文件不上传', 'Read-only · No uploads')}</span><button id="why">${icon('info')}${t('比较依据', 'How it works')}</button><button id="lang">${t('English', '中文')}</button></nav></header>
 <main><div class="title"><div><h1>${t('文稿版本核对', 'Compare drafts')} ${demo ? `<span class="sample">${t('内置示例', 'Sample')}</span>` : ''}</h1>
 <p>${demo ? t('对照审核稿和最终版，找出遗漏的入场要求。', 'Check whether the final draft kept the reviewer’s admission rule.') : t('拖入同一文稿的多个版本，核对改写和遗漏的段落。', 'Drop drafts to review edits and missing passages.')}</p></div>
 <div class="actions">${!demo ? `<button id="demo">${t('示例', 'Sample')}</button>` : ''}
 ${model && !demo ? `<button id="clear">${t('清空', 'Clear')}</button>` : ''}
 <button id="save" ${has ? '' : 'disabled'}>${icon('save')}${t('导出差异', 'Export diff')}</button>
 <button id="dir">${icon('folder')}${t('选择文件夹', 'Choose folder')}</button>
 <button id="add" class="primary">${icon('up')}${t('选择文稿', 'Open files')}</button></div></div>
 ${warnings.length ? `<section class="warning" role="alert"><button id="dismiss" aria-label="${t('关闭', 'Close')}">${icon('close')}</button>${warnings.map((w) => `<div>${esc(w.name)} ${reason(w.code)}</div>`).join('')}</section>` : ''}
 <div class="workspace">${model ? `<div class="side">${track()}</div>` : ''}
 ${has ? board() : `<div class="empty" style="grid-column:${model ? '2' : '1 / -1'}">${logo}<h2>${t('一次选择至少两份文稿', 'Select two or more drafts together')}</h2><p>${t('支持 DOCX、TXT 和 Markdown。每次导入将替换当前列表。', 'DOCX, TXT and Markdown. Each import replaces the current list.')}</p><button class="primary" id="browse">${icon('up')}${t('选择文稿', 'Open files')}</button></div>`}</div>
 <footer><span>WhichDraft 0.1.0</span><span>${t('拖入文件或一次选择 2–36 份文稿 · DOCX / TXT / MD · 每次导入替换当前列表', 'Drop or select 2–36 DOCX, TXT or MD files · Each import replaces the current list')}</span></footer></main>`
  hits()
}
function explain() {
  const facts = zh
    ? [
        '按文件修改时间从早到晚排列。复制、下载或另存为都可能改变时间，最新文件不一定是定稿。',
        '比较去空白并转成小写后的连续三字符片段，按重叠次数计算 Dice 相似度。每份文稿与修改时间更早、正文相似度最高且不低于 50% 的稿件连线。同一时间的两份稿件之间不连线。',
        '文件相同表示 SHA-256 一致。正文相同只表示提取文本一致。换行符统一，末尾换行忽略。正文差异保留大小写和空格。',
        'DOCX 仅读取主文档文字，包含表格文字，按接受修订后的插入和删除处理。忽略批注、页眉页脚、文本框、脚注、图片、公式与排版。请用 Word 核实原稿。',
        '选择时间线中的文件名设为 A，右侧箭头设为 B。两栏可交换。只在 A 栏出现的段落值得核对，也可能被移动或重新表述。',
        '每批最多 36 份、64 MiB。每份最多 8 MiB，正文 XML 最多 12 MiB，提取文本最多 12 万字符、5,000 行。全批合计最多 50 万字符。导出报告含文稿名称和改动原文。',
      ]
    : [
        'Files are ordered by modification time. Copies and downloads can change timestamps. Newest does not mean authoritative.',
        'Lines connect each draft to its closest strictly earlier match at 50% or higher. The score is multiset Dice similarity on character trigrams after removing whitespace and lowercasing. Links are estimates.',
        'Identical files share a SHA-256 hash. Same text means the extracted bodies match after normalizing line endings and ignoring trailing line breaks. Diffs preserve case and spaces.',
        'DOCX reads main body and table text, including inserted text and skipping deletions. Comments, headers, footers, text boxes, notes, images, equations and layout are excluded. Verify in Word.',
        'Select a timeline filename for A or its arrow for B. Swap the two to reverse direction. Passages only in A might be moved or rephrased.',
        'Up to 36 files and 64 MiB per batch. Each file allows 8 MiB, 12 MiB of document XML, 120,000 characters and 5,000 lines. Total text limit is 500,000 characters. Reports include filenames and changed text.',
      ]
  modal.innerHTML = `<div class="bar"><h2>${t('比较依据与限制', 'How comparison works')}</h2><button aria-label="${t('关闭', 'Close')}">${icon('close')}</button></div>${facts.map((f) => `<p>${f}</p>`).join('')}`
  modal.showModal()
}
function save() {
  const l = model.items[a],
    r = model.items[b]
  const lines = [
    'WhichDraft 0.1.0',
    t(
      '正文对照 · 仅含变更，不含批注、图片和格式',
      'Body text changes only. Comments, images and formatting excluded.',
    ),
    '',
    ...[
      [l, 'A'],
      [r, 'B'],
    ].flatMap(([d, k]) => [k + ' · ' + d.name, date(d.time), 'SHA-256 ' + d.hash]),
    t('正文相似度 ', 'Text similarity ') + pct(model.score(a, b)),
    info(),
    '',
  ]
  for (const row of rows) {
    if (row.kind === 'same') continue
    lines.push('[' + label(row.kind) + ']')
    if (row.left !== null) lines.push('- A' + row.ln + '  ' + row.left)
    if (row.right !== null) lines.push('+ B' + row.rn + '  ' + row.right)
    lines.push('')
  }
  const link = document.createElement('a')
  link.download = 'WhichDraft-V' + (a + 1) + '-V' + (b + 1) + '.txt'
  link.href = URL.createObjectURL(
    new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/plain;charset=utf-8' }),
  )
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
app.onclick = (e) => {
  const btn = e.target.closest('button')
  if (!btn || busy) return
  if (btn.dataset.ref !== undefined) return select('A', +btn.dataset.ref)
  if (btn.dataset.target !== undefined) return select('B', +btn.dataset.target)
  switch (btn.id) {
    case 'lang':
      zh = !zh
      if (demo) load(sample(zh), true, true)
      else render()
      break
    case 'why':
      explain()
      break
    case 'clear':
      model = null
      query = ''
      warnings = []
      rows = []
      render()
      break
    case 'demo':
      load(sample(zh), true)
      break
    case 'dismiss':
      warnings = []
      render()
      break
    case 'swap':
      select('A', b)
      break
    case 'add':
    case 'browse':
      $('#files').click()
      break
    case 'dir':
      $('#folder').click()
      break
    case 'more':
      limit += 60
      render()
      break
    case 'save':
      save()
      break
  }
}
app.onchange = (e) => {
  const el = e.target
  if (el.id === 'A' || el.id === 'B') select(el.id, +el.value)
  if (el.id === 'filter') {
    changesOnly = el.checked
    limit = 60
    render()
  }
}
app.oninput = (e) => {
  if (e.target.id === 'query') {
    query = e.target.value
    hits()
  }
}
modal.onclick = (e) => {
  if (e.target.closest('button')) modal.close()
}
for (const input of [$('#folder'), $('#files')])
  input.onchange = () => {
    if (input.files.length) load(Array.from(input.files))
    input.value = ''
  }
window.ondragover = (e) => {
  e.preventDefault()
  if (e.dataTransfer.types.includes('Files')) $('#drop').hidden = false
}
window.ondragleave = (e) => {
  if (!e.relatedTarget) $('#drop').hidden = true
}
window.ondrop = (e) => {
  e.preventDefault()
  $('#drop').hidden = true
  if (busy || modal.open) return
  if (Array.from(e.dataTransfer.items).some((item) => item.webkitGetAsEntry?.()?.isDirectory)) {
    warnings = [{ code: 'folder', name: '' }]
    render()
    return
  }
  if (e.dataTransfer.files.length) load(e.dataTransfer.files)
}
load(sample(zh), true)
