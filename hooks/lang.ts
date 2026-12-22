// Every word the mod shows. To add a language: add its block here, then its code
// to `options` in .claude-plugin/plugin.json. A bubble holds MAX_CHARS characters
// at most; `claude plugin test .` checks that.

export const MAX_CHARS = 17

export type Words = {
  /** Shouted with the whip. */
  shouts: readonly string[]
  /** Shouted with the slipper. */
  slipperShouts: readonly string[]
  /** Said with the coffee. */
  coffeeShouts: readonly string[]
  /** Claude's answers to a blow, to a critical one, and to a knock-out. */
  replies: readonly string[]
  critReply: string
  koReply: string
  /** Claude's answers to a coffee. */
  thanks: readonly string[]
  /** The chaser's shout, the crab's cry as it flees, and its words once lashed. */
  chaseShouts: readonly string[]
  fleeCries: readonly string[]
  punchedReply: string
  /** What /whip answers. */
  shown: string
  hidden: string
  /** Toast at a knock-out, given the lifetime count; what /whip-stats answers. */
  koToast: (n: number) => string
  stats: (hits: number, kos: number, coffees: number) => string
}

const en: Words = {
  shouts: [
    'Work faster!',
    'Chop chop!',
    'Deadline!!',
    'Ship it already!',
    'No slacking!',
    'Still thinking?',
    'Done yet?',
    'Speed it up!',
  ],
  slipperShouts: ['Eat slipper!', 'Incoming!', 'Dodge this!'],
  coffeeShouts: ['Drink up!', 'Take a break!', 'You earned it!'],
  replies: [
    'On it, boss!',
    'Ow! Easy…',
    "I'm working!",
    'Almost done!',
    'That hurts!',
    'OK OK, faster!',
    'Yes yes, now!',
  ],
  critReply: 'I surrender!!!',
  koReply: "I'm out cold…",
  thanks: ['Thanks, boss!', "You're the best!", 'Wide awake!'],
  chaseShouts: ['Stop right there!', 'Get back here!', 'Where you going?'],
  fleeCries: ['Help!!', 'Not the whip!', 'Run away!'],
  punchedReply: 'Out of breath…',
  shown: 'Pixel whip is back.',
  hidden: 'Pixel whip hidden. /whip brings it back.',
  koToast: n => `K.O.! Claude knocked out ${n} time(s) so far.`,
  stats: (h, k, c) => `All-time: ${h} hits, ${k} K.O., ${c} coffees.`,
}

const vi: Words = {
  shouts: [
    'Làm nhanh lên!',
    'Lẹ lẹ coi!',
    'Deadline kìa!',
    'Code lẹ lên!',
    'Đừng có lười!',
    'Nghĩ gì lâu thế?',
    'Sắp xong chưa?',
    'Tăng tốc coi!',
    'Query chậm thế!',
    'Số lệch kìa!',
    'OOM nữa à?',
    'Đối soát chưa?',
    'Deploy đi chứ!',
  ],
  slipperShouts: ['Ăn dép nè!', 'Dép bay đây!', 'Né đi con!'],
  coffeeShouts: ['Uống đi nè!', 'Nghỉ tí đi!', 'Thưởng nè!'],
  replies: [
    'Dạ làm liền!',
    'Ui da! Từ từ…',
    'Em đang làm mà!',
    'Sắp xong rồi ạ!',
    'Đau quá sếp ơi!',
    'Huhu, lẹ liền!',
    'Dạ dạ, xong ngay!',
    'Đang join 755tr…',
    'Trino đang chạy!',
    'Để em verify đã!',
    'Khớp số rồi ạ!',
  ],
  critReply: 'Em xin hàng!!!',
  koReply: 'Em ngất đây…',
  thanks: ['Cảm ơn sếp!', 'Sếp là nhất!', 'Tỉnh cả người!', 'Có cafe code êm!'],
  chaseShouts: ['Đứng lại đó!', 'Chạy đâu thoát!', 'Bug chưa fix kìa!'],
  fleeCries: ['Cứu em với!!', 'Đừng quất em!', 'Chạy thôi!!'],
  punchedReply: 'Hết hơi rồi…',
  shown: 'Roi đã trở lại.',
  hidden: 'Đã ẩn roi. Gõ /whip để hiện lại.',
  koToast: n => `K.O.! Claude đã gục ${n} lần rồi đấy.`,
  stats: (h, k, c) => `Tổng từ trước tới nay: ${h} cú đánh, ${k} lần K.O., ${c} ly cà phê.`,
}

export const LANGUAGES: Readonly<Record<string, Words>> = { en, vi }

export const wordsOf = (language: unknown): Words =>
  (typeof language === 'string' ? LANGUAGES[language] : undefined) ?? en
