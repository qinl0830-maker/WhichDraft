// Fictional sample. Use real File objects so the demo exercises the import path.
export function sample(zh) {
  const names = zh
    ? [
        '夜读计划_初稿.md',
        '夜读计划_二稿.md',
        '夜读计划_审核意见.md',
        '夜读计划_最终版.md',
        '夜读计划_最终版 (1).md',
      ]
    : [
        'Night reading - outline.md',
        'Night reading - draft 2.md',
        'Night reading - reviewed.md',
        'Night reading - final.md',
        'Night reading - final (1).md',
      ]
  const baseline = zh
    ? [
        '城市夜读计划 · 秋季场',
        '活动地点为西岸图书馆一层，面向全市读者免费开放。',
        '活动时间为 10 月 18 日 19:00 至 21:00。',
        '本次开放 120 个预约名额，活动开始前 30 分钟签到。',
        '读者可自带书籍，分享环节每人限时五分钟。',
        '活动经费合计 3,200 元，包含物料制作和场地布置。',
        '活动结束后，志愿者负责清点图书和回收设备。',
      ]
    : [
        'Night reading · Autumn session',
        'The event is free to all readers on the ground floor of Westbank Library.',
        'On October 18 the session runs from 19:00 to 21:00.',
        'We will offer 120 seats. Check-in opens 30 minutes before the event.',
        'Bring your own book. Each reader has five minutes to share.',
        'The budget is 3,200 yuan for materials and room setup.',
        'Volunteers will check the books and collect equipment after the event.',
      ]
  const outline = baseline.slice(0, 5)
  outline[3] = baseline[3].replace('120', '80')
  const review = [...baseline]
  review[3] = baseline[3].replace('120', '90')
  review.splice(
    4,
    0,
    zh ? '未满 14 周岁的读者须由监护人陪同入场。' : 'Readers under 14 must be accompanied by a guardian.',
  )
  const final = [...baseline]
  final[2] = baseline[2].replace('19:00', '19:30')
  final.splice(
    6,
    0,
    zh ? '报名成功后，系统将发送电子入场券。' : 'Registered readers will receive a digital ticket.',
  )
  const dates = [
    [8, 10, 15],
    [9, 15, 28],
    [10, 11, 20],
    [11, 16, 40],
    [12, 9, 3],
  ]
  return [outline, baseline, review, final, final].map(
    (rows, i) =>
      new File([rows.join('\n') + '\n'], names[i], {
        type: 'text/markdown',
        lastModified: new Date(2026, 9, ...dates[i]).getTime(),
      }),
  )
}
