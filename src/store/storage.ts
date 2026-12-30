import { parseTimetable } from '../core/timetable'
import type { Timetable } from '../core/types'

const DATA_KEY = 'shihatsu.timetable'
const CHOICE_KEY = 'shihatsu.choice'

export type AfterMode = 'now' | 'from' | 'all'

export interface Choice {
  from: string
  to: string
  n: number
  includeCloser: boolean
  afterMode: AfterMode
  afterTime: string
}

const DEFAULT_CHOICE: Choice = {
  from: '守山', to: '大阪', n: 1, includeCloser: false, afterMode: 'now', afterTime: '07:00',
}

export function loadChoice(stations: string[]): Choice {
  try {
    const saved = { ...DEFAULT_CHOICE, ...JSON.parse(localStorage.getItem(CHOICE_KEY) ?? '{}') }
    if (
      stations.includes(saved.from) && stations.includes(saved.to) &&
      Number.isInteger(saved.n) && saved.n >= 0 && ['now', 'from', 'all'].includes(saved.afterMode)
    ) return saved
  } catch { /* 壊れていたら初期値に戻す */ }
  return { ...DEFAULT_CHOICE }
}

export function saveChoice(choice: Choice): void {
  try {
    localStorage.setItem(CHOICE_KEY, JSON.stringify(choice))
  } catch { /* 保存できなくても検索は使える */ }
}

/** 端末で編集した時刻表。まだ編集していなければ null */
export function loadEdited(): Timetable | null {
  try {
    const json = localStorage.getItem(DATA_KEY)
    return json === null ? null : parseTimetable(json)
  } catch {
    return null
  }
}

/** 失敗（容量不足など）はそのまま投げる。消えたと気づけるように、呼び出し側で知らせる */
export const saveEdited = (data: Timetable) => localStorage.setItem(DATA_KEY, JSON.stringify(data))

export const clearEdited = () => localStorage.removeItem(DATA_KEY)
