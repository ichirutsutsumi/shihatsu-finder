import { describe, expect, it } from 'vitest'
import line from '../public/data/line.json'
import sample from '../public/data/trains.json'
import { originCandidates, search, type Query } from '../src/core/search'
import { parseTime, serviceNow, toDisplay, toStored } from '../src/core/time'
import { deleteTrain, parseTimetable, removeSamples, upsertTrain } from '../src/core/timetable'
import type { Timetable, Train } from '../src/core/types'

let seq = 0
const train = (origin: string, stops: [string, string][], over: Partial<Train> = {}): Train => ({
  id: `t${++seq}`, serviceDays: 'weekday', type: '普通', destination: stops.at(-1)![0], origin,
  stops: stops.map(([station, t]) => ({ station, arr: t, dep: t })), ...over,
})
const q = (over: Partial<Query> = {}): Query => ({
  from: '守山', to: '大阪', day: 'weekday', n: 1, includeCloser: false, after: null, ...over,
})
const yasu = train('野洲', [['野洲', '10:00'], ['守山', '10:04'], ['大阪', '11:00']])
const shinohara = train('篠原', [['篠原', '9:00'], ['守山', '9:08'], ['大阪', '10:10']])
const moriyama = train('守山', [['守山', '8:00'], ['大阪', '9:00']])
const all = [yasu, shinohara, moriyama]
const origins = (trains: Train[], query: Query) => search(line, trains, query).hits.map((h) => h.train.origin)

describe('完成の条件（指示書8章）', () => {
  it('守山→大阪、1駅前、トグルオフで野洲発だけ', () => {
    expect(origins(all, q())).toEqual(['野洲'])
    expect(new Set(origins(sample.trains as Train[], q()))).toEqual(new Set(['野洲']))
  })
  it('2駅前にすると篠原発に変わる', () => {
    expect(origins(all, q({ n: 2 }))).toEqual(['篠原'])
    expect(new Set(origins(sample.trains as Train[], q({ n: 2 })))).toEqual(new Set(['篠原']))
  })
  it('1駅前、トグルオンで守山発と野洲発', () => {
    expect(origins(all, q({ includeCloser: true }))).toEqual(['守山', '野洲'])
  })
  it('降りる駅を通過する電車、手前で終点の電車は出ない', () => {
    const pass = train('野洲', [['守山', '10:00'], ['神戸', '11:30']])
    const short = train('野洲', [['守山', '10:00'], ['京都', '10:30']])
    expect(origins([pass, short], q())).toEqual([])
  })
  it('乗る駅を通過する電車、逆方向の電車は出ない', () => {
    const pass = train('野洲', [['野洲', '10:00'], ['大阪', '11:00']])
    const reverse = train('大阪', [['大阪', '10:00'], ['守山', '11:00']])
    expect(origins([pass, reverse], q())).toEqual([])
  })
  it('大阪→守山では0駅前しか選べず、エラーにならない', () => {
    expect(originCandidates(line, '大阪', '守山')).toEqual(['大阪'])
    expect(origins(all, q({ from: '大阪', to: '守山' }))).toEqual([])
  })
  it('0時過ぎの電車が最後に並ぶ', () => {
    const late = train('野洲', [['守山', '0:16'], ['大阪', '1:10']])
    const late2 = train('野洲', [['守山', '24:05'], ['大阪', '25:00']])
    const last = train('野洲', [['守山', '23:50'], ['大阪', '24:40']])
    const { hits } = search(line, [late, late2, last, yasu], q())
    expect(hits.map((h) => toStored(h.dep))).toEqual(['10:04', '23:50', '24:05', '24:16'])
    expect(hits[3].arr - hits[3].dep).toBe(54)
  })
})

describe('判定の細かい決まり', () => {
  it('駅の数は米原から守山まで10、同じ駅では検索しない', () => {
    expect(originCandidates(line, '守山', '大阪')).toHaveLength(11)
    expect(originCandidates(line, '守山', '大阪')[1]).toBe('野洲')
    expect(originCandidates(line, '守山', '守山')).toEqual([])
    expect(search(line, all, q({ to: '守山' }))).toEqual({ hits: [], nearest: null })
  })
  it('範囲外の始発は判定から除く', () => {
    const far = train('敦賀', [['守山', '10:00'], ['大阪', '11:00']])
    expect(search(line, [far], q({ n: 10, includeCloser: true }))).toEqual({ hits: [], nearest: null })
  })
  it('0件なら一番近い始発を、同じ時間帯から案内する', () => {
    expect(search(line, all, q({ n: 5 })).nearest?.train.origin).toBe('守山')
    expect(search(line, all, q({ n: 5, after: 9 * 60 })).nearest?.train.origin).toBe('野洲')
    expect(search(line, all, q()).nearest).toBeNull()
  })
  it('曜日と時間帯で絞る', () => {
    expect(origins(all, q({ day: 'holiday' }))).toEqual([])
    expect(origins(all, q({ after: 604 }))).toEqual(['野洲'])
    expect(origins(all, q({ after: 605 }))).toEqual([])
  })
})

describe('時刻', () => {
  it('読み取りと表示', () => {
    expect(parseTime('0:16')).toBe(parseTime('24:16'))
    expect(parseTime('3:00')).toBe(180)
    for (const bad of ['', '9:60', '27:00', 'abc']) expect(parseTime(bad)).toBeNull()
    expect(toDisplay(24 * 60 + 16)).toBe('0:16')
  })
  it('深夜は前日の運行日として扱う', () => {
    expect(serviceNow(new Date(2026, 11, 29, 10, 5))).toEqual({ day: 'weekday', minutes: 605 })
    expect(serviceNow(new Date(2026, 11, 30, 10, 5)).day).toBe('holiday')
    expect(serviceNow(new Date(2027, 0, 4, 1, 0)).day).toBe('holiday')
    expect(serviceNow(new Date(2027, 0, 4, 9, 0)).day).toBe('weekday')
    // 2026-12-28 は月曜。0:10 はまだ日曜の運行
    expect(serviceNow(new Date(2026, 11, 28, 0, 10))).toEqual({ day: 'holiday', minutes: 1450 })
  })
})

describe('データの編集と読み込み', () => {
  const data: Timetable = { timetableVersion: 'SAMPLE', isSample: true, trains: [yasu, shinohara] }
  const mine = { ...moriyama, id: 'my-1' }
  it('サンプルが1本でも残る間は isSample のまま', () => {
    const mixed = upsertTrain(data, mine)
    expect(mixed.isSample).toBe(true)
    expect(deleteTrain(mixed, yasu.id).isSample).toBe(true)
    const cleared = removeSamples(mixed)
    expect(cleared).toMatchObject({ isSample: false, timetableVersion: '手入力', trains: [mine] })
  })
  it('書き出したものをそのまま読める', () => {
    expect(parseTimetable(JSON.stringify(sample))).toEqual(sample)
    const partial = { ...data, coverage: '守山' }
    expect(parseTimetable(JSON.stringify(partial))).toEqual(partial)
  })
  it('壊れたデータは理由つきで断る', () => {
    expect(() => parseTimetable('{')).toThrow('JSON')
    expect(() => parseTimetable('{}')).toThrow('trains')
    const bad = { ...data, trains: [{ ...yasu, stops: [{ station: '守山', dep: '99:99' }, { station: '大阪' }] }] }
    expect(() => parseTimetable(JSON.stringify(bad))).toThrow('時刻')
    expect(() => parseTimetable(JSON.stringify({ ...data, trains: [yasu, yasu] }))).toThrow('重複')
  })
})
