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
  /** What /clout answers. */
  shown: string
  hidden: string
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
  shown: 'The crab is back.',
  hidden: 'The crab is hidden. /clout brings it back.',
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
  ],
  critReply: 'Em xin hàng!!!',
  koReply: 'Em ngất đây…',
  thanks: ['Cảm ơn sếp!', 'Sếp là nhất!', 'Tỉnh cả người!'],
  shown: 'Con cua đã trở lại.',
  hidden: 'Đã ẩn con cua. Gõ /clout để hiện lại.',
}

export const LANGUAGES: Readonly<Record<string, Words>> = { en, vi }

export const wordsOf = (language: unknown): Words =>
  (typeof language === 'string' ? LANGUAGES[language] : undefined) ?? en
