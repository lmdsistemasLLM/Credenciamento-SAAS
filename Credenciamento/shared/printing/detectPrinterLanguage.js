// Descobre a linguagem da impressora de etiquetas pelo nome, driver e porta do Windows.
// Retorna { language, reason } ou { language: null, reason, notLabelPrinter? }.

// language 'DRIVER' = imprime como imagem pelo driver do Windows (funciona em qualquer impressora).
const RULES = [
  { test: /print to pdf|onenote|xps document|\bfax\b|send to/, language: null, notLabelPrinter: true, reason: 'Esta impressora só gera arquivo e não imprime no papel.' },
  { test: /laserjet|deskjet|officejet|envy|\bpcl|canon|brother (hl|dcp|mfc)|ricoh|xerox|kyocera|lexmark|samsung (m|sl|ml)|epson (l|wf|xp|et)\d/, language: 'DRIVER', regularPrinter: true, reason: 'impressora comum: a etiqueta sai como imagem pelo driver do Windows' },
  { test: /ppla/, language: 'DRIVER', reason: 'driver PPLA: a etiqueta sai como imagem pelo driver do Windows' },
  { test: /lp ?2844|tlp ?2844|lp ?2824|tlp ?2824|\bepl2?\b|pplb/, language: 'EPL', reason: 'modelo que usa EPL' },
  { test: /zdesigner|zebra|\bzpl|pplz|gc420|gk420|gx420|zd2|zd4|zd6|zt2|zt4/, language: 'ZPL', reason: 'impressora Zebra (ZPL)' },
  { test: /epson|tm-?t\d|bematech|daruma|esc.?pos|pos-?58|pos-?80|elgin i[789]|elgin vox|receipt|cupom/, language: 'DRIVER', reason: 'impressora de cupom: a etiqueta sai como imagem pelo driver do Windows' },
  { test: /\btsc\b|tspl|tdp-|ttp-|te2\d\d|elgin|godex|gprinter|gainscha|xprinter|argox|rongta|knup|tanca/, language: 'TSPL', reason: 'impressora de etiquetas TSPL' }
]

export function detectPrinterLanguage({ name = '', driverName = '', portName = '' } = {}) {
  const identity = [name, driverName, portName].join(' ').toLowerCase()
  if (!identity.trim()) return { language: null, reason: '' }
  for (const rule of RULES) {
    if (rule.test.test(identity)) {
      return { language: rule.language, reason: rule.reason, notLabelPrinter: Boolean(rule.notLabelPrinter) }
    }
  }
  return { language: 'DRIVER', reason: 'modelo não reconhecido: a etiqueta sai como imagem pelo driver do Windows' }
}
