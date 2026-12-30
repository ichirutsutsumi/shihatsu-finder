import './style.css'
import { parseTimetable } from './core/timetable'
import type { Line, Timetable } from './core/types'
import { clearEdited, loadChoice, loadEdited, saveEdited } from './store/storage'
import { h } from './ui/dom'
import { createEditView } from './ui/editView'
import { createSearchView } from './ui/searchView'

const app = document.getElementById('app')!

async function load(file: string): Promise<string> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${file}`)
  if (!res.ok) throw new Error(`${file}: ${res.status}`)
  return res.text()
}

async function start() {
  const [lineJson, trainsJson] = await Promise.all([load('line.json'), load('trains.json')])
  const line = JSON.parse(lineJson) as Line
  const bundled = parseTimetable(trainsJson)
  let data: Timetable = loadEdited() ?? bundled

  const banner = h('div', { className: 'banner', role: 'note' }, 'サンプルデータ：時刻は架空です。実際の乗車には使えません')
  const version = h('footer')
  const showData = () => {
    banner.hidden = !data.isSample
    version.textContent = `時刻表データ: ${data.timetableVersion}`
  }
  const setData = (next: Timetable) => {
    try {
      saveEdited(next)
    } catch {
      alert('端末に保存できませんでした。空き容量を確認してください。変更は反映していません。')
      return false
    }
    data = next
    showData()
    return true
  }
  const choice = loadChoice(line.stations)
  const searchView = createSearchView(line, () => data, choice)
  const editView = createEditView(line, () => data, setData, () => { clearEdited(); data = bundled; showData() }, () => choice)

  const link = h('a', {})
  const main = h('main')
  const route = () => {
    const edit = location.hash === '#edit'
    link.href = edit ? '#' : '#edit'
    link.textContent = edit ? '検索に戻る' : '電車の編集'
    if (edit) editView.refresh()
    else searchView.refresh()
    main.replaceChildren(edit ? editView.el : searchView.el)
    scrollTo(0, 0)
  }
  addEventListener('hashchange', route)
  showData()
  app.replaceChildren(h('div', { className: 'top' }, h('header', {}, h('h1', {}, '始発ねらい'), link), banner), main, version)
  route()
}

start().catch((e) => {
  console.error(e)
  app.replaceChildren(h('p', { className: 'empty' }, 'データを読み込めませんでした。通信を確認して、開き直してください。'))
})
