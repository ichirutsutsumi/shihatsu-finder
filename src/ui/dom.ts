type Child = Node | string | null | false

/** 要素を作る小さな道具。文字は必ずテキストとして入るので、HTMLとしては解釈されない */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener)
    else if (key in el && key !== 'list') (el as unknown as Record<string, unknown>)[key] = value
    else el.setAttribute(key, String(value))
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false))
  return el
}

export function select(
  label: string, options: [value: string, text: string][], value: string, onchange: (v: string) => void,
): HTMLSelectElement {
  const el = h('select', { 'aria-label': label }, ...options.map(([v, t]) => h('option', { value: v }, t)))
  el.value = value
  el.addEventListener('change', () => onchange(el.value))
  return el
}

export function segmented<T extends string>(
  label: string, options: [T, string][], value: T, onchange: (v: T) => void,
): HTMLElement {
  const buttons = options.map(([v, text]) =>
    h('button', {
      type: 'button', 'aria-pressed': String(v === value),
      onclick: () => {
        buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === v)))
        onchange(v)
      },
    }, text),
  )
  return h('div', { className: 'segmented', role: 'group', 'aria-label': label }, ...buttons)
}
