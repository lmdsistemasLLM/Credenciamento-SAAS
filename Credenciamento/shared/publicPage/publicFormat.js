// Formatacao de datas e local usada na pagina publica.

function toDate(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

// "18 de março de 2027 · 08:00 às 18:00" / "18 a 19 de março de 2027"
export function formatFriendlyRange(startsAt, endsAt, locale = 'pt-BR') {
  const start = toDate(startsAt)
  const end = toDate(endsAt)
  if (!start && !end) return ''

  try {
    const full = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' })
    const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' })
    const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })

    if (start && !end) return `${full.format(start)} · ${time.format(start)}`
    if (!start && end) return full.format(end)
    if (sameDay(start, end)) return `${full.format(start)} · ${time.format(start)} às ${time.format(end)}`
    if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
      return `${start.getDate()} a ${full.format(end)}`
    }
    if (start.getFullYear() === end.getFullYear()) return `${dayMonth.format(start)} a ${full.format(end)}`
    return `${full.format(start)} a ${full.format(end)}`
  } catch {
    return ''
  }
}

export function formatDateBlock(value, locale = 'pt-BR') {
  const date = toDate(value)
  if (!date) return null
  try {
    return {
      day: new Intl.DateTimeFormat(locale, { day: '2-digit' }).format(date),
      month: new Intl.DateTimeFormat(locale, { month: 'short' }).format(date).replace('.', '')
    }
  } catch {
    return null
  }
}

export function formatShortLocation(event) {
  if (!event) return ''
  if (event.eventMode === 'online') return 'Evento online'

  const address = event.address && typeof event.address === 'object'
    ? event.address
    : event.addressJson && typeof event.addressJson === 'object'
      ? event.addressJson
      : {}
  const city = address.city || event.city
  const state = address.state || event.state
  if (city || state) return [city, state].filter(Boolean).join(' / ')

  return [address.street || event.addressLine, address.number || event.addressNumber].filter(Boolean).join(', ')
}
