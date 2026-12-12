import test from 'node:test'
import assert from 'node:assert/strict'
import { timeline, compare, signature, similarity, inline, find } from '../src/compare.js'
import { eligible, loadFiles, readOne } from '../src/read.js'
import { sample } from '../src/sample.js'

test('same file and same extracted text are distinct', async () => {
  const { docs } = await loadFiles([
    new File(['hi\r\n'], 'a.txt'),
    new File(['hi\n'], 'b.md'),
    new File(['hi\r\n'], 'c.txt'),
  ])
  const { items } = timeline(docs)
  assert.equal(items[1].sameText, 0)
  assert.equal(items[1].duplicate, null)
  assert.equal(items[2].duplicate, 0)
})
test('only strictly earlier drafts qualify for a link', () => {
  const docs = [12, 12, 9].map((time, i) => ({
    name: String(i),
    time,
    text: i === 2 ? 'totally different' : 'never assume a parent',
  }))
  assert.deepEqual(
    timeline(docs).items.map((d) => d.earlier),
    [null, null, null],
  )
})
test('multiset similarity respects repeated trigrams and casing', () => {
  assert.equal(similarity(signature('大 家 好'), signature('大家好')), 1)
  assert.equal(similarity(signature('AaA'), signature('aaaaa')), 0.5)
  assert.equal(similarity(signature('abc'), signature('xyz')), 0)
})
test('both examples contain a branch, one missing requirement and one exact copy', async () => {
  for (const zh of [true, false]) {
    const { docs } = await loadFiles(sample(zh))
    const { items } = timeline(docs)
    assert.deepEqual(
      items.map((d) => d.earlier),
      [null, 0, 1, 1, 3],
    )
    assert.equal(items[4].duplicate, 3)
    assert.deepEqual(
      find(items, zh ? '监护人' : 'GUARDIAN').map((d) => d.i),
      [2],
    )
    const rows = compare(items[2].text, items[3].text)
    assert.equal(rows.filter((r) => r.kind === 'edited').length, 2)
    assert.equal(rows.filter((r) => r.kind === 'removed').length, 1)
    assert.equal(rows.filter((r) => r.kind === 'added').length, 1)
  }
})
test('sidebar defaults to distinct related drafts even after a copied file', async () => {
  const { docs } = await loadFiles(sample(true))
  const { a, b } = timeline(docs)
  assert.deepEqual([a, b], [1, 3])
})
test('numeric edits highlight the whole number', () => {
  const changes = inline('限额 90 人', '限额 120 人')
  assert.deepEqual(
    changes.filter((c) => c.added || c.removed).map((c) => c.value.join('')),
    ['90', '120'],
  )
})
test('text comparison preserves whitespace, punctuation and repeated lines', () => {
  const lines = ['', 'a', 'b', '📝', 'A', '段落。', '备注  5', '4.50', 'foo bar']
  let seed = 8
  const next = () => (seed = (seed * 48271) % 2147483647)
  const gen = () => Array.from({ length: 1 + (next() % 20) }, () => lines[next() % lines.length]).join('\n')
  for (let i = 0; i < 300; i++) {
    const a = gen(),
      b = gen(),
      rows = compare(a, b)
    for (const [side, original] of [
      ['left', a],
      ['right', b],
    ]) {
      assert.equal(
        rows
          .map((r) => r[side])
          .filter((x) => x !== null)
          .join('\n'),
        original,
      )
    }
  }
})
test('very different long files fall back to complete blocks', () => {
  const a = 'one\n'.repeat(1500),
    b = 'two\n'.repeat(1500)
  const [first] = compare(a, b)
  assert.equal(first.kind, 'block')
  assert.equal(first.left, a)
  assert.equal(first.right, b)
})
test('unsupported files, empty input and Word lock files are reported', async () => {
  assert.ok(!eligible('~$a.docx'))
  assert.ok(eligible('Report.DoCx'))
  const { docs, issues } = await loadFiles([
    new File(['abc'], 'a.txt'),
    new File([' '], 'b.md'),
    new File(['ignored'], 'x.exe'),
  ])
  assert.equal(docs.length, 1)
  assert.deepEqual(
    issues.map((w) => w.code),
    ['unsupported', 'empty'],
  )
})
test('oversized batches and documents are rejected', async () => {
  await assert.rejects(loadFiles(Array.from({ length: 37 }, (_, i) => new File(['a'], i + '.md'))), /batch/)
  await assert.rejects(readOne(new File(['a'.repeat(120001)], 'a.md')), /limit/)
  await assert.rejects(readOne(new File(['a\n'.repeat(5001)], 'a.md')), /limit/)
})
test('GB18030 fallback is labeled and UTF-16 BOMs are respected', async () => {
  const gb = await readOne(new File([new Uint8Array([0xd6, 0xd0, 0xce, 0xc4])], 'cn.txt'))
  assert.equal(gb.text, '中文')
  assert.ok(gb.guessed)
  assert.equal((await readOne(new File([new Uint8Array([255, 254, 65, 0])], 'u.txt'))).text, 'A')
})
test('a count change inside a table cell stays aligned', () => {
  const rows = compare('预约名额\n90 人', '预约名额\n120 人')
  assert.equal(rows.length, 2)
  assert.equal(rows[1].kind, 'edited')
})
