import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
const out = process.env.CAPTURE || mkdtempSync(join(tmpdir(), 'whichdraft-'))
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome' })
const local = pathToFileURL(resolve('index.html')).href
const url = process.env.VERIFY_SITE || local
function docx(name, part) {
  const xml = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${part}</w:body></w:document>`
  return {
    name,
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from(
      zipSync({
        'word/document.xml': strToU8(xml),
        'word/comments.xml': strToU8('PRIVATE COMMENT'),
        'word/media/image1.png': new Uint8Array([0]),
      }),
    ),
  }
}
const plain = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) })
try {
  const page = await browser.newPage({
    viewport: { width: 1320, height: 900 },
    offline: url === local,
    locale: 'zh-CN',
  })
  const errors = []
  page.setDefaultTimeout(4800)
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && r.url() !== url) errors.push(r.url())
  })
  const response = await page.goto(url, { timeout: 30000 })
  if (url !== local) assert.ok(readFileSync('index.html').equals(await response.body()))
  const $ = (s) => page.locator(s)
  const capture = async (name) => {
    if (process.env.CAPTURE) await page.screenshot({ path: join(out, name + '.png'), fullPage: true })
  }
  await $('article').waitFor()
  await capture('start')
  assert.equal(await $('#A').inputValue(), '2')
  assert.equal((await $('svg.tree').boundingBox()).height, 380)
  assert.equal(await $('svg.tree path').count(), 4)
  assert.equal(await $('#B').inputValue(), '3')
  assert.equal(await $('.row.removed').count(), 1)
  assert.equal(await $('.row.added').count(), 1)
  assert.equal(await $('.row.edited').count(), 2)
  assert.match(await $('.row.removed').textContent(), /监护人/)
  await $('#filter').click()
  assert.equal(await $('.row.same').count(), 0)
  await $('#query').fill('监护人')
  assert.equal(await $('#hits button').count(), 1)
  await capture('find')
  await $('#swap').click()
  assert.match(await $('.row.added').textContent(), /监护人/)
  await $('#lang').click()
  await page.getByText('Compare drafts', { exact: false }).first().waitFor()
  assert.match(await $('.row.added').textContent(), /guardian/)
  await $('#A').selectOption('4')
  await $('#B').selectOption('3')
  assert.match(await $('.notice').textContent(), /Identical files/)
  await $('#lang').click()
  await $('.notice')
    .getByText(/文件内容完全一致/)
    .waitFor()
  await page.setViewportSize({ width: 390, height: 850 })
  await $('#A').selectOption('2')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await capture('mobile')
  await page.setViewportSize({ width: 1320, height: 900 })
  const old = docx(
    'old.docx',
    '<w:p><w:r><w:t>欢迎大家一起参与读书会！</w:t></w:r></w:p><w:p><w:r><w:t>人数 80</w:t></w:r></w:p>',
  )
  const revised = docx(
    'revised.docx',
    '<w:p><w:r><w:t>欢迎大家一起参与读书会！</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>人数 </w:t></w:r><w:del><w:r><w:delText>20</w:delText></w:r></w:del><w:ins><w:r><w:t>90</w:t></w:r></w:ins></w:p></w:tc></w:tr></w:tbl>',
  )
  await $('#files').setInputFiles([old, revised, plain('broken.docx', 'bad-zip')])
  await $('.warning').waitFor()
  assert.match(await $('.warning').textContent(), /broken.docx/)
  assert.match(await $('.warning').textContent(), /包含修订/)
  const body = await $('.rows').textContent()
  assert.ok(
    body.includes('90') && body.includes('80') && !body.includes('20') && !body.includes('PRIVATE COMMENT'),
  )
  await capture('docx')
  const [download] = await Promise.all([page.waitForEvent('download'), $('#save').click()])
  const file = join(out, 'check.txt')
  await download.saveAs(file)
  assert.match(readFileSync(file, 'utf8'), /SHA-256 [0-9a-f]{64}/)
  await $('#files').setInputFiles([
    plain('one.txt', '<img src=x>你好\r\n'),
    plain('two.md', '<img src=x>你好\n'),
  ])
  await $('.notice')
    .getByText(/正文相同/)
    .waitFor()
  assert.equal(await $('img').count(), 0)
  await $('#folder').setInputFiles(resolve('examples'))
  await page
    .getByText(/01-review.docx/)
    .first()
    .waitFor({ state: 'attached' })
  const wordRows = await $('.rows').textContent()
  assert.ok(wordRows.includes('监护人') && wordRows.includes('120 人') && wordRows.includes('90 人'))
  assert.ok(!wordRows.includes('请确认此条保留') && !wordRows.includes('虚构示例'))
  await capture('word')
  await $('#files').setInputFiles([plain('one.txt', 'hello')])
  await $('.empty').waitFor()
  assert.ok(await $('#save').isDisabled())
  await $('#clear').click()
  assert.equal(await $('.item').count(), 0)
  await $('#demo').click()
  await $('.row.removed').waitFor()
  assert.deepEqual(errors, [])
  console.log('Browser checks passed on', process.env.CHANNEL || 'chrome')
} finally {
  await browser.close()
}
