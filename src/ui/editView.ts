import { direction } from '../core/search'
import { parseTime, toDisplay, toStored } from '../core/time'
import { OWN_PREFIX, deleteTrain, isSampleTrain, parseTimetable, removeSamples, upsertTrain } from '../core/timetable'
import type { Line, ServiceDay, Stop, Timetable, Train } from '../core/types'
import { h, segmented, select } from './dom'

const OTHER = '__other__'

interface Row { station: string; time: string; original?: Stop }

/** <input type="time"> 用。24:16 → 00:16 */
const toInput = (text: string | undefined) => {
  const min = text === undefined ? null : parseTime(text)
  return min === null ? '' : toDisplay(min).padStart(5, '0')
}

/** 時刻を変えていない駅は、元の到着・発車をそのまま残す */
function toStop(row: Row, kind: 'first' | 'middle' | 'last'): Stop {
  const o = row.original
  if (o && o.station === row.station && toInput(kind === 'last' ? (o.arr ?? o.dep) : (o.dep ?? o.arr)) === row.time) return o
  const t = toStored(parseTime(row.time)!)
  return { station: row.station, ...(kind !== 'first' && { arr: t }), ...(kind !== 'last' && { dep: t }) }
}

export function createEditView(
  line: Line,
  getData: () => Timetable,
  setData: (data: Timetable) => boolean,
  resetData: () => void,
  getRoute: () => { from: string; to: string },
): { el: HTMLElement; refresh: () => void } {
  const formBox = h('section', { className: 'panel' })
  const listBox = h('section', { className: 'panel' })
  const fileBox = h('section', { className: 'panel' })

  function renderForm(editing: Train | null, keep?: Train, message = '') {
    const base = editing ?? keep
    const route = getRoute()
    let day: ServiceDay = base?.serviceDays ?? 'weekday'
    const rows: Row[] = base
      ? base.stops.map((s, i) => ({
          station: s.station,
          time: editing ? toInput(i === base.stops.length - 1 ? (s.arr ?? s.dep) : (s.dep ?? s.arr)) : '',
          original: editing ? s : undefined,
        }))
      : [{ station: route.from, time: '' }, { station: route.to, time: '' }]

    const type = h('input', { type: 'text', value: base?.type ?? '', placeholder: '例: 新快速', required: true })
    type.setAttribute('list', 'types')
    const dest = h('input', { type: 'text', value: base?.destination ?? '', placeholder: '例: 姫路', required: true })
    const known = !base || line.stations.includes(base.origin)
    const other = h('input', { type: 'text', value: known ? '' : base!.origin, placeholder: '例: 敦賀', 'aria-label': '路線データにない始発駅' })
    other.hidden = known
    const origin = select('始発駅',
      [...line.stations.map((s): [string, string] => [s, s]), [OTHER, 'その他（範囲外）']],
      base ? (known ? base.origin : OTHER) : route.from, (v) => { other.hidden = v !== OTHER })
    const error = h('p', { className: 'error', role: 'alert' })
    const stopsBox = h('div', { className: 'stops' })

    const stationSelect = (row: Row, label: string) => {
      const names = line.stations.includes(row.station) ? line.stations : [row.station, ...line.stations]
      return select(label, names.map((s) => [s, s]), row.station, (v) => { row.station = v })
    }
    const timeInput = (row: Row, label: string) => {
      const el = h('input', { type: 'time', value: row.time, 'aria-label': label, required: true })
      el.addEventListener('input', () => { row.time = el.value })
      return el
    }
    const renderStops = () => stopsBox.replaceChildren(
      ...rows.map((row, i) => {
        const end = i === 0 ? '乗る駅（発車）' : i === rows.length - 1 ? '降りる駅（到着）' : null
        const name = end ?? `途中の停車駅${i}`
        return h('div', { className: 'stop' },
          h('span', {}, end ?? '途中'),
          stationSelect(row, name),
          timeInput(row, `${name}の時刻`),
          end === null && h('button', {
            type: 'button', className: 'quiet', 'aria-label': `${name}を消す`,
            onclick: () => { rows.splice(i, 1); renderStops() },
          }, '×'),
        )
      }),
      h('button', {
        type: 'button', className: 'quiet',
        onclick: () => {
          rows.splice(rows.length - 1, 0, { station: rows[rows.length - 2].station, time: '' })
          renderStops()
        },
      }, '＋ 途中の停車駅を足す（任意）'),
    )
    renderStops()

    function check(originName: string): string | null {
      if (!type.value.trim() || !dest.value.trim() || !originName) return '種別・行き先・始発駅を入れてください。'
      const times = rows.map((r) => parseTime(r.time))
      if (times.some((t) => t === null)) return '時刻をすべて入れてください。'
      if (times.some((t, i) => i > 0 && t! <= times[i - 1]!)) return '時刻が停車する順に進んでいません。'
      const dir = direction(line, rows[0].station, rows[rows.length - 1].station)
      const inLine = rows.every((r) => line.stations.includes(r.station))
      if (inLine) {
        const at = rows.map((r) => line.stations.indexOf(r.station))
        if (dir === null || at.some((a, i) => i > 0 && (a - at[i - 1]) * dir <= 0)) return '駅が進む順に並んでいません。'
        const o = line.stations.indexOf(originName)
        if (o >= 0 && (at[0] - o) * dir < 0) return '始発駅は、乗る駅と同じか、それより手前の駅にしてください。'
      }
      return null
    }

    const form = h('form', { noValidate: true },
      h('h2', {}, editing ? '電車を編集' : '電車を追加'),
      segmented<ServiceDay>('曜日', [['weekday', '平日'], ['holiday', '土休日']], day, (v) => { day = v }),
      h('div', { className: 'pair' },
        h('label', {}, h('span', {}, '種別'), type),
        h('label', {}, h('span', {}, '行き先'), dest),
      ),
      h('datalist', { id: 'types' }, ...['新快速', '快速', '普通', '特急'].map((t) => h('option', { value: t }))),
      h('label', {}, h('span', {}, '始発駅'), origin),
      other,
      stopsBox,
      error,
      h('div', { className: 'actions' },
        h('button', { type: 'submit', className: 'primary' }, editing ? '保存する' : '追加する'),
        editing && h('button', { type: 'button', onclick: () => renderForm(null) }, 'やめる'),
      ),
      message && h('p', { className: 'done', role: 'status' }, message),
    )
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      const originName = origin.value === OTHER ? other.value.trim() : origin.value
      const problem = check(originName)
      error.textContent = problem ?? ''
      if (problem) return
      const train: Train = {
        id: editing?.id ?? `${OWN_PREFIX}${Date.now()}`,
        serviceDays: day, type: type.value.trim(), destination: dest.value.trim(), origin: originName,
        stops: rows.map((r, i) => toStop(r, i === 0 ? 'first' : i === rows.length - 1 ? 'last' : 'middle')),
      }
      if (!setData(upsertTrain(getData(), train))) return
      renderList()
      // 追加のあとは時刻だけ空にして、続けて入れられるようにする
      if (editing) renderForm(null, undefined, '保存しました。')
      else renderForm(null, train, '追加しました。続けて追加できます。')
    })
    formBox.replaceChildren(form)
  }

  function renderList() {
    const data = getData()
    const item = (t: Train) => {
      const a = t.stops[0], b = t.stops[t.stops.length - 1]
      const show = (x: string | undefined) => { const m = parseTime(x ?? ''); return m === null ? '—' : toDisplay(m) }
      const text = `${t.serviceDays === 'weekday' ? '平日' : '土休日'} ${a.station} ${show(a.dep)} → ${b.station} ${show(b.arr)}`
      return h('li', {},
        h('div', {}, h('div', {}, text), h('small', {}, `${t.type}・${t.destination}行き・${t.origin}始発`)),
        h('button', { type: 'button', 'aria-label': `${text}を編集`, onclick: () => { renderForm(t); formBox.scrollIntoView() } }, '編集'),
        h('button', {
          type: 'button', className: 'danger', 'aria-label': `${text}を削除`,
          onclick: () => {
            if (!confirm(`この電車を削除しますか？\n${text}`)) return
            if (setData(deleteTrain(getData(), t.id))) { renderList(); renderForm(null) }
          },
        }, '削除'),
      )
    }
    const samples = data.trains.filter((t) => isSampleTrain(data, t))
    const others = data.trains.filter((t) => !isSampleTrain(data, t))
    listBox.replaceChildren(
      h('h2', {}, `登録した電車（${others.length}本）`),
      others.length ? h('ul', { className: 'trains' }, ...others.map(item)) : h('p', { className: 'note' }, 'まだありません。'),
      samples.length === 0 ? '' : h('details', {},
        h('summary', {}, `サンプルの電車（${samples.length}本・時刻は架空）`),
        h('button', {
          type: 'button', className: 'danger',
          onclick: () => {
            if (!confirm(`サンプル${samples.length}本を消して、自分で入れた電車だけにしますか？`)) return
            if (setData(removeSamples(getData()))) { renderList(); renderForm(null) }
          },
        }, 'サンプルを全部消す'),
        h('ul', { className: 'trains' }, ...samples.map(item)),
      ),
    )
  }

  function renderFile() {
    const status = h('p', { className: 'note', role: 'status' })
    const file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'JSONファイル' })
    file.addEventListener('change', async () => {
      const f = file.files?.[0]
      if (!f) return
      try {
        const data = parseTimetable(await f.text())
        if (confirm(`今の${getData().trains.length}本を消して、読み込んだ${data.trains.length}本に置きかえますか？`) && setData(data)) {
          renderList(); renderForm(null)
          status.textContent = `${data.trains.length}本を読み込みました。`
        }
      } catch (e) {
        status.textContent = `読み込めませんでした: ${(e as Error).message}`
      }
      file.value = ''
    })
    fileBox.replaceChildren(
      h('h2', {}, 'データの保存と読み込み'),
      h('p', { className: 'note' }, '入力した電車はこの端末の中だけに保存されます。機種変更の前などに書き出しておいてください。'),
      h('button', {
        type: 'button',
        onclick: () => {
          const url = URL.createObjectURL(new Blob([JSON.stringify(getData(), null, 2)], { type: 'application/json' }))
          h('a', { href: url, download: 'trains.json' }).click()
          setTimeout(() => URL.revokeObjectURL(url), 10_000)
        },
      }, 'JSONを書き出す'),
      h('label', { className: 'file' }, h('span', {}, 'JSONを読み込む'), file),
      h('button', {
        type: 'button', className: 'danger',
        onclick: () => {
          if (!confirm('自分で入れた電車もすべて消えて、最初のデータに戻ります。よろしいですか？')) return
          resetData(); renderList(); renderForm(null)
        },
      }, '最初のデータに戻す'),
      status,
    )
  }

  const refresh = () => { renderForm(null); renderList() }
  renderFile()
  refresh()
  return { el: h('div', { className: 'edit' }, formBox, listBox, fileBox), refresh }
}
