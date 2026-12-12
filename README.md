# WhichDraft · 哪一稿

**Find edits missing from your final draft.** Drop in a folder of Word, Markdown or text files. Compare any two versions and find which copies still contain a specific sentence.

**把散落的稿件放在一起，查出最终版漏了哪些修改。** 按时间查看版本，逐行比较正文，搜索一句话出现在哪几份文件里。

**[在线试用 · Try it now](https://qinl0830-maker.github.io/WhichDraft/)** · [离线下载 · Download](https://github.com/qinl0830-maker/WhichDraft/releases/latest/download/index.html) · [中文说明](README.zh-CN.md) · [Word 示例 · Samples](examples)

勾选「只看变化」，搜索「监护人」。五份示例中只有审核稿保留了这条要求。

![A reviewer added an admission requirement that the final draft omitted. Search all five drafts and confirm which copy kept it.](docs/demo.gif)

## Try the five-draft example

Open [WhichDraft](https://qinl0830-maker.github.io/WhichDraft/) and click **English** in the top right. For offline use, save [index.html](https://github.com/qinl0830-maker/WhichDraft/releases/latest/download/index.html) and open it directly in Chrome or Edge.

1. **Changes only** shows how the event time and seat count changed between the reviewed draft (V3) and the final (V4). The final also dropped an entire admission rule.
2. Search **guardian** across drafts. Only V3 contains the term. A search matches literal text, ignoring case.
3. Click the V5 filename. The final and its copy have identical SHA-256 hashes despite different names and timestamps.

## Compare your files

Select 2–36 files together, drop files on the page or choose a folder. Each import replaces the current list. Select a filename for reference A or its arrow for target B. The two selectors and swap button also work on small screens. **Export diff** saves a UTF-8 text report with filenames, dates, hashes and changed passages. It may contain sensitive text.

| Indicator | Interpretation |
| --- | --- |
| Timeline link | The closest strictly earlier body text, if similarity is at least 50%. Copying a file can change its timestamp. A link is a hypothesis about related text. |
| Identical file | Matching SHA-256 hashes of the original bytes. |
| Same text | Extracted text matches after normalizing line endings and ignoring terminal newlines. Layout, images or comments may differ. |
| Only in A / Added | A passage appears on just one side of this alignment. It may have moved or been rephrased. |

For similarity, the app lowercases text, removes whitespace and counts overlapping three-character sequences. The score is twice the shared count divided by the total count across both drafts. The actual diff keeps case and spaces. Large or costly comparisons fall back to whole blocks. WhichDraft never selects an authoritative version or writes to your originals.

## Formats and privacy

- **DOCX** reads main body paragraphs and table text. Insertions are included and deletions skipped. Review comments, headers, footers, footnotes, text boxes, images, equations and formatting in the original application. Legacy DOC, locked files and scanned pages are unsupported.
- **TXT, MD, Markdown** support UTF-8 and BOM-marked UTF-16. A GB18030 fallback is flagged for review. Each batch allows 64 MiB and 500,000 extracted UTF-16 code units. Each file allows 8 MiB, 12 MiB of document XML, 120,000 code units and 5,000 lines.
- Files are read in browser memory. There is no account, analytics script or upload service. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection) logs visitor IP addresses when serving the live site. Use the offline file for a disconnected session.

## Development

Use Node.js 22+ and an installed Chrome browser. For Edge, set `CHANNEL=msedge`.

```sh
npm ci
npm test
npm run build
npm run test:browser
```

The HTML includes [jsdiff](https://github.com/kpdecker/jsdiff) for bounded text comparison and [fflate](https://github.com/101arrowz/fflate) for reading DOCX archives, with both license notices embedded. The two [Word samples](examples) are fictional.

[MIT License](LICENSE)
