import { originCandidates, search, type Hit } from '../core/search'
import { parseTime, serviceNow, toDisplay } from '../core/time'
import { isSampleTrain } from '../core/timetable'
import type { Line, ServiceDay, Timetable } from '../core/types'
import { saveChoice, type AfterMode, type Choice } from '../store/storage'
import { h, segmented, select } from './dom'

const typeClass = (type: string) =>
  type.includes('新快速') ? 'rapid-s' : type.includes('快速') ? 'rapid' : type.includes('特急') ? 'limited' : 'local'

export interface SearchView {
  el: HTMLElement
  refresh: () => void
}

export function createSearchView(line: Line, getData: () => Timetable, choice: Choice): SearchView {
  // 手で切り替えるまでは、日付から判定した曜日に従う
  let manualDay: ServiceDay | null = null
  const controls = h('section', { className: 'controls', 'aria-label': '条件' })
  const coverage = h('p', { className: 'coverage', role: 'note' })
  const results = h('section', { className: 'results', 'aria-live': 'polite' })
  const stationOptions = line.stations.map((s): [string, string] => [s, s])

  const save = () => saveChoice(choice)

  function renderControls() {
    const candidates = originCandidates(line, choice.from, choice.to)
    const max = Math.max(0, candidates.length - 1)
    const n = () => Math.min(choice.n, max)

    const big = h('output', { className: 'origin-label' })
    const label = () => {
      if (candidates.length === 0) return big.replaceChildren('—')
      const many = choice.includeCloser && n() > 0
      big.replaceChildren(
        h('span', { className: 'steps' }, many ? `0〜${n()}駅前` : `${n()}駅前`),
        h('strong', {}, many ? `${candidates[n()]}〜${candidates[0]}` : candidates[n()]),
        h('span', {}, '発'),
      )
      slider.setAttribute('aria-valuetext', `${n()}駅前、${candidates[n()]}発`)
    }
    const slider = h('input', {
      type: 'range', min: '0', max: String(max), step: '1', disabled: max === 0,
      'aria-label': '何駅前の駅が始発か',
    })
    slider.value = String(n())
    slider.addEventListener('input', () => {
      choice.n = Number(slider.value)
      save(); label(); renderResults()
    })
    const step = (d: number, text: string, name: string) =>
      h('button', {
        type: 'button', className: 'step', 'aria-label': name, disabled: max === 0,
        onclick: () => {
          choice.n = Math.min(max, Math.max(0, n() + d))
          slider.value = String(choice.n)
          save(); label(); renderResults()
        },
      }, text)
    label()

    const changed = () => { save(); renderControls(); renderResults() }
    const time = h('input', { type: 'time', value: choice.afterTime, 'aria-label': 'この時刻以降' })
    time.hidden = choice.afterMode !== 'from'
    time.addEventListener('change', () => {
      if (time.value) { choice.afterTime = time.value; save(); renderResults() }
    })
    const closer = h('input', { type: 'checkbox', checked: choice.includeCloser })
    closer.addEventListener('change', () => {
      choice.includeCloser = closer.checked
      save(); label(); renderResults()
    })

    controls.replaceChildren(
      h('div', { className: 'route' },
        h('label', {}, h('span', {}, '乗る駅'), select('乗る駅', stationOptions, choice.from, (v) => { choice.from = v; changed() })),
        h('button', {
          type: 'button', className: 'swap', 'aria-label': '乗る駅と降りる駅を入れ替える',
          onclick: () => { [choice.from, choice.to] = [choice.to, choice.from]; changed() },
        }, '⇄'),
        h('label', {}, h('span', {}, '降りる駅'), select('降りる駅', stationOptions, choice.to, (v) => { choice.to = v; changed() })),
      ),
      h('div', { className: 'origin' },
        big,
        h('div', { className: 'slider' }, step(-1, '−', '1駅近くする'), slider, step(1, '＋', '1駅遠くする')),
        max === 0 && candidates.length > 0 &&
          h('p', { className: 'note' }, `${choice.from}より手前の駅は路線データにないため、0駅前だけ選べます。`),
        h('label', { className: 'check' }, closer, 'それより近い駅発も含む'),
      ),
      h('div', { className: 'filters' },
        segmented<ServiceDay>('曜日', [['weekday', '平日'], ['holiday', '土休日']],
          manualDay ?? serviceNow(new Date()).day, (v) => { manualDay = v; renderResults() }),
        h('div', { className: 'time' },
          select('時間帯', [['now', '現在以降'], ['from', '時刻を指定'], ['all', '終日']], choice.afterMode, (v) => {
            choice.afterMode = v as AfterMode
            time.hidden = v !== 'from'
            save(); renderResults()
          }),
          time,
        ),
      ),
    )
  }

  function card(hit: Hit, data: Timetable): HTMLElement {
    const { train, dep, arr, distance } = hit
    return h('li', { className: 'card' },
      h('div', { className: 'dep' }, toDisplay(dep)),
      h('div', { className: 'detail' },
        h('div', { className: 'service' },
          h('span', { className: `type ${typeClass(train.type)}` }, train.type),
          h('span', { className: 'dest' }, `${train.destination}行き`),
          isSampleTrain(data, train) && h('span', { className: 'chip' }, 'サンプル'),
        ),
        h('div', {}, `${choice.to} ${toDisplay(arr)}着（${arr - dep}分）`),
        h('div', { className: 'from' }, h('strong', {}, `${train.origin}始発`), distance === 0 ? '' : `・${distance}駅前`),
      ),
    )
  }

  function renderResults() {
    const data = getData()
    const candidates = originCandidates(line, choice.from, choice.to)
    if (candidates.length === 0) {
      coverage.hidden = true
      results.replaceChildren(h('p', { className: 'empty' }, '乗る駅と降りる駅が同じです。別の駅を選んでください。'))
      return
    }
    const limited = data.coverage !== undefined && choice.from !== data.coverage && choice.to !== data.coverage
    coverage.hidden = !limited
    coverage.textContent = limited ? `このデータは${data.coverage}に停まる電車だけです。この区間には、ほかの電車もあります。` : ''
    const now = serviceNow(new Date())
    const after =
      choice.afterMode === 'all' ? null : choice.afterMode === 'now' ? now.minutes : parseTime(choice.afterTime)
    const { hits, nearest } = search(line, data.trains, {
      from: choice.from, to: choice.to, day: manualDay ?? now.day,
      n: Math.min(choice.n, candidates.length - 1), includeCloser: choice.includeCloser, after,
    })
    if (hits.length > 0) {
      results.replaceChildren(
        h('h2', {}, `${hits.length}本`),
        h('ol', {}, ...hits.map((hit) => card(hit, data))),
      )
      return
    }
    results.replaceChildren(
      h('div', { className: 'empty' },
        h('p', {}, h('strong', {}, '該当なし')),
        data.trains.length === 0
          ? h('p', {}, '電車がまだ登録されていません。「電車の編集」から追加できます。')
          : nearest
            ? h('p', {}, `始発駅が一番近いのは、${nearest.distance}駅前の${nearest.train.origin}発（${choice.from} ${toDisplay(nearest.dep)}発）です。`)
            : h('p', {}, 'この曜日と時間帯には、条件を変えても候補がありません。'),
        nearest && h('button', {
          type: 'button', className: 'primary',
          onclick: () => { choice.n = nearest.distance!; save(); renderControls(); renderResults() },
        }, `${nearest.distance}駅前に合わせる`),
      ),
    )
  }

  const refresh = () => { renderControls(); renderResults() }
  refresh()
  // 「現在以降」の一覧を、開いたままでも古くしない
  setInterval(renderResults, 60_000)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })

  return { el: h('div', {}, controls, coverage, results), refresh }
}
