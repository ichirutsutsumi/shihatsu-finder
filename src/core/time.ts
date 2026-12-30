import type { ServiceDay } from './types'

/** この時刻より前は、前日の運行の続きとして扱う（0:16 → 24:16） */
export const DAY_START_HOUR = 3

/** "9:05" "24:16" などを分に直す。0〜2時台は24時間を足す。読めなければ null */
export function parseTime(text: string): number | null {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(text.trim())
  if (!m) return null
  let hour = Number(m[1])
  if (hour < DAY_START_HOUR) hour += 24
  if (hour >= 24 + DAY_START_HOUR) return null
  return hour * 60 + Number(m[2])
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 保存用。24時以降もそのまま（例 "24:16"） */
export function toStored(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
}

/** 画面用。24:16 は 0:16 と出す */
export function toDisplay(min: number): string {
  return `${Math.floor(min / 60) % 24}:${pad(min % 60)}`
}

/** 運行日の曜日と、その日の始まりから数えた現在時刻（分） */
export function serviceNow(now: Date): { day: ServiceDay; minutes: number } {
  const date = new Date(now)
  let minutes = now.getHours() * 60 + now.getMinutes()
  if (now.getHours() < DAY_START_HOUR) {
    date.setDate(date.getDate() - 1)
    minutes += 24 * 60
  }
  const w = date.getDay()
  const md = (date.getMonth() + 1) * 100 + date.getDate()
  // 年末年始（12/30〜1/3）は土休日ダイヤ。祝日は手で切り替える
  const yearEnd = md >= 1230 || md <= 103
  return { day: w === 0 || w === 6 || yearEnd ? 'holiday' : 'weekday', minutes }
}
