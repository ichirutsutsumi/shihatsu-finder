import { parseTime } from './time'
import type { Timetable, Train } from './types'

/** 自分で追加した電車の印。サンプルを消しても残る */
export const OWN_PREFIX = 'my-'

export const isSampleTrain = (data: Timetable, train: Train) =>
  data.isSample && !train.id.startsWith(OWN_PREFIX)

function withTrains(data: Timetable, trains: Train[]): Timetable {
  const next = { ...data, trains }
  if (data.isSample && !trains.some((t) => isSampleTrain(data, t))) {
    next.isSample = false
    next.timetableVersion = '手入力'
  }
  return next
}

export function upsertTrain(data: Timetable, train: Train): Timetable {
  const exists = data.trains.some((t) => t.id === train.id)
  return withTrains(
    data,
    exists ? data.trains.map((t) => (t.id === train.id ? train : t)) : [...data.trains, train],
  )
}

export const deleteTrain = (data: Timetable, id: string) =>
  withTrains(data, data.trains.filter((t) => t.id !== id))

export const removeSamples = (data: Timetable) =>
  withTrains(data, data.trains.filter((t) => !isSampleTrain(data, t)))

/** 読み込んだ JSON の形を確かめる。おかしければ、どこが悪いかを書いた Error を投げる */
export function parseTimetable(json: string): Timetable {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new Error('JSONとして読めません')
  }
  const obj = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
  const str = (v: unknown): v is string => typeof v === 'string' && v !== ''

  if (!obj(raw) || !Array.isArray(raw.trains)) throw new Error('trains の一覧がありません')
  if (typeof raw.isSample !== 'boolean') throw new Error('isSample は true か false にしてください')
  if (!str(raw.timetableVersion)) throw new Error('timetableVersion がありません')

  const ids = new Set<string>()
  const trains = raw.trains.map((t: unknown, i): Train => {
    const at = `${i + 1}本目の電車`
    if (!obj(t)) throw new Error(`${at}の形が違います`)
    const { id, serviceDays, type, destination, origin, stops } = t
    if (!str(id)) throw new Error(`${at}に id がありません`)
    if (ids.has(id)) throw new Error(`${at}の id「${id}」が重複しています`)
    ids.add(id)
    if (serviceDays !== 'weekday' && serviceDays !== 'holiday')
      throw new Error(`${at}の serviceDays は weekday か holiday にしてください`)
    if (!str(type) || !str(destination) || !str(origin))
      throw new Error(`${at}の type・destination・origin のどれかがありません`)
    if (!Array.isArray(stops) || stops.length < 2) throw new Error(`${at}の stops は2駅以上必要です`)
    return {
      id,
      serviceDays,
      type,
      destination,
      origin,
      stops: stops.map((s: unknown) => {
        if (!obj(s) || !str(s.station)) throw new Error(`${at}に駅名のない停車駅があります`)
        const stop: Train['stops'][number] = { station: s.station }
        for (const key of ['arr', 'dep'] as const) {
          const v = s[key]
          if (v === undefined) continue
          if (typeof v !== 'string' || parseTime(v) === null)
            throw new Error(`${at}の${s.station}の時刻が読めません`)
          stop[key] = v
        }
        return stop
      }),
    }
  })
  const data: Timetable = { timetableVersion: raw.timetableVersion, isSample: raw.isSample, trains }
  if (str(raw.coverage)) data.coverage = raw.coverage
  return data
}
