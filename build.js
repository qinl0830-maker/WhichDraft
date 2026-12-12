import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
const read = (p) => readFileSync(p, 'utf8').replaceAll('\r\n', '\n')
const { outputFiles } = await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
  legalComments: 'none',
})
const notices = ['fflate', 'diff'].map((name) => name + '\n' + read('node_modules/' + name + '/LICENSE'))
writeFileSync(
  'index.html',
  `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';connect-src 'none';base-uri 'none';form-action 'none'">
<meta name="description" content="Compare drafts and find missing edits in local DOCX, Markdown and text files. 离线核对多份文稿，找回最终版里漏掉的修改。">
<title>WhichDraft · 哪一稿</title>
<style>${read('src/style.css')}</style></head>
<body><div id="app"></div><div role="status" id="status"></div><dialog></dialog>
<input type="file" id="files" multiple accept=".docx,.txt,.md,.markdown" hidden>
<input type="file" id="folder" multiple webkitdirectory hidden>
<div id="drop" hidden>Drop files here · 松开以比较文稿</div>
<noscript>请启用 JavaScript。Enable JavaScript to compare documents.</noscript>
<!-- ${notices.join('\n')} -->
<script>${outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>
</body></html>
`,
)
