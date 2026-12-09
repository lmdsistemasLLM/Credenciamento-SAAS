export const FORM_TOOLBOX_GROUPS = [
  {
    title: 'Dados pessoais',
    items: [
      { type: 'text', label: 'Nome', kind: 'field', size: 'half', icon: 'NM', description: 'Campo simples para nome ou texto curto.', keywords: ['nome', 'texto', 'name'] },
      { type: 'last_name', label: 'Sobrenome', kind: 'field', size: 'half', icon: 'SB', description: 'Complemento do nome principal.', keywords: ['sobrenome', 'ultimo nome', 'lastname'] },
      { type: 'phone', label: 'Telefone', kind: 'field', size: 'half', icon: 'TLF', description: 'Celular, WhatsApp ou telefone fixo.', keywords: ['telefone', 'celular', 'whatsapp'] },
      { type: 'email', label: 'Email', kind: 'field', size: 'half', icon: 'EM', description: 'Contato principal do participante.', keywords: ['email', 'e-mail', 'mail'] }
    ]
  },
  {
    title: 'Documentos',
    items: [
      { type: 'cpf', label: 'CPF', kind: 'field', size: 'half', mask: '000.000.000-00', icon: 'CPF', description: 'Documento individual com mascara pronta.', keywords: ['cpf', 'documento', 'pessoa fisica'] },
      { type: 'cnpj', label: 'CNPJ', kind: 'field', size: 'half', mask: 'XX.XXX.XXX/XXXX-00', icon: 'CNPJ', description: 'Cadastro de empresa ou patrocinador. Aceita o CNPJ com letras.', keywords: ['cnpj', 'empresa', 'documento'] },
      { type: 'rg', label: 'RG', kind: 'field', size: 'half', icon: 'RG', description: 'Documento complementar de identificacao.', keywords: ['rg', 'identidade', 'documento'] }
    ]
  },
  {
    title: 'Localizacao',
    items: [
      { type: 'cep', label: 'CEP', kind: 'field', size: 'half', mask: '00000-000', icon: 'CEP', description: 'Busca e organizacao de endereco.', keywords: ['cep', 'endereco', 'postal'] },
      { type: 'address', label: 'Endereco', kind: 'field', size: 'full', icon: 'END', description: 'Rua, numero e complemento.', keywords: ['endereco', 'rua', 'logradouro'] },
      { type: 'city', label: 'Cidade', kind: 'field', size: 'half', icon: 'CID', description: 'Cidade de origem ou atendimento.', keywords: ['cidade', 'city', 'municipio'] },
      { type: 'state', label: 'Estado', kind: 'field', size: 'half', icon: 'UF', description: 'Unidade federativa do participante.', keywords: ['estado', 'uf', 'state'] },
      { type: 'country', label: 'Pais', kind: 'field', size: 'half', icon: 'PA', description: 'Pais ou origem internacional.', keywords: ['pais', 'country', 'nacao'] }
    ]
  },
  {
    title: 'Outros campos',
    items: [
      { type: 'short_text', label: 'Texto', kind: 'field', size: 'full', icon: 'TX', description: 'Linha simples para informacoes curtas.', keywords: ['texto', 'texto curto', 'input'] },
      { type: 'number', label: 'Numero', kind: 'field', size: 'half', icon: 'NM', description: 'Quantidade, vaga, idade ou codigo numerico.', keywords: ['numero', 'number', 'quantidade'] },
      { type: 'date', label: 'Data', kind: 'field', size: 'half', icon: 'DT', description: 'Agenda, nascimento ou validade.', keywords: ['data', 'calendario', 'date'] },
      { type: 'time', label: 'Hora', kind: 'field', size: 'half', icon: 'HR', description: 'Horario de atendimento ou sessao.', keywords: ['hora', 'time', 'horario'] },
      { type: 'textarea', label: 'Texto longo', kind: 'field', size: 'full', icon: 'TL', description: 'Bloco maior para respostas descritivas.', keywords: ['texto longo', 'descricao', 'observacao'] }
    ]
  },
  {
    title: 'Escolhas',
    items: [
      { type: 'checkbox', label: 'Caixa de seleção', kind: 'field', size: 'full', icon: 'CK', description: 'Aceites, termos e confirmacoes.', keywords: ['checkbox', 'aceite', 'termo'] },
      { type: 'radio', label: 'Escolha única', kind: 'field', size: 'full', options: ['Opcao 1', 'Opcao 2'], icon: 'RB', description: 'Permite escolher apenas uma opção.', keywords: ['radio', 'opcao', 'unica escolha'] },
      { type: 'select', label: 'Lista de opções', kind: 'field', size: 'half', options: ['Opcao 1', 'Opcao 2', 'Opcao 3'], icon: 'SL', description: 'Mostra uma lista para escolher uma opção.', keywords: ['select', 'lista', 'dropdown'] },
      { type: 'multiselect', label: 'Múltiplas escolhas', kind: 'field', size: 'full', options: ['Opcao A', 'Opcao B', 'Opcao C'], icon: 'MS', description: 'Permite escolher mais de uma opção.', keywords: ['multi select', 'multiplas escolhas', 'multi'] }
    ]
  },
  {
    title: 'Arquivos e mídia',
    items: [
      { type: 'photo', label: 'Foto', kind: 'field', size: 'half', icon: 'FT', description: 'Registro visual ou cracha.', keywords: ['foto', 'imagem', 'avatar'] },
      { type: 'file', label: 'Arquivo', kind: 'field', size: 'full', icon: 'UP', description: 'Anexe PDF, comprovante ou material.', keywords: ['upload', 'arquivo', 'anexo'] },
      { type: 'signature', label: 'Assinatura', kind: 'field', size: 'full', icon: 'AS', description: 'Assinatura digital do participante.', keywords: ['assinatura', 'signature', 'rubrica'] }
    ]
  },
  {
    title: 'Organização',
    items: [
      { type: 'section', label: 'Nova etapa', kind: 'structure', icon: 'SC', description: 'Cria uma nova parte do formulário.', keywords: ['secao', 'etapa', 'step'] },
      { type: 'title', label: 'Titulo', kind: 'structure', icon: 'TT', description: 'Destaca um bloco importante do conteudo.', keywords: ['titulo', 'heading', 'titulo bloco'] },
      { type: 'subtitle', label: 'Subtitulo', kind: 'structure', icon: 'ST', description: 'Complementa a leitura com contexto.', keywords: ['subtitulo', 'descricao', 'apoio'] },
      { type: 'separator', label: 'Separador', kind: 'structure', icon: 'SP', description: 'Divide visualmente areas do formulario.', keywords: ['separador', 'divisor', 'linha'] }
    ]
  }
]

function createId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID()
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function findFieldTemplate(type) {
  return FORM_TOOLBOX_GROUPS.flatMap((group) => group.items).find((item) => item.type === type)
}

export function isStructuralField(type) {
  return ['section', 'title', 'subtitle', 'separator'].includes(type)
}

export function fieldSupportsOptions(type) {
  return ['checkbox', 'radio', 'select', 'multiselect'].includes(type)
}

// CNPJ fica fora: desde julho/2026 ele pode ter letras (CNPJ alfanumerico).
const DEFAULT_NUMERIC_FORM_FIELD_TYPES = new Set(['phone', 'cpf', 'cep', 'number'])
const CONFIGURABLE_NUMERIC_FORM_FIELD_TYPES = new Set([
  'text',
  'last_name',
  'phone',
  'cpf',
  'rg',
  'cep',
  'short_text',
  'number'
])

export function supportsNumericOnly(type) {
  return CONFIGURABLE_NUMERIC_FORM_FIELD_TYPES.has(String(type || '').trim().toLowerCase())
}

export function isNumericFormField(item) {
  if (!item || isStructuralField(item.type)) return false
  if (String(item.type || '').trim().toLowerCase() === 'cnpj') return false
  if (typeof item.numericOnly === 'boolean') return item.numericOnly
  return DEFAULT_NUMERIC_FORM_FIELD_TYPES.has(String(item.type || '').trim().toLowerCase())
}

export function createSectionItem(title = 'Nova secao') {
  return {
    id: createId(),
    kind: 'structure',
    type: 'section',
    title,
    subtitle: '',
    content: title,
    visible: true
  }
}

export function createFormItem(type) {
  const template = findFieldTemplate(type)
  if (!template) return null

  const label = template.label

  if (template.kind === 'structure') {
    if (type === 'section') {
      return createSectionItem(label)
    }

    return {
      id: createId(),
      kind: 'structure',
      type,
      title: label,
      subtitle: '',
      content: label,
      visible: true
    }
  }

  return {
    id: createId(),
    kind: 'field',
    type,
    name: slugify(label) || `campo_${Date.now()}`,
    label,
    placeholder: '',
    description: '',
    required: false,
    defaultValue: '',
    helpText: '',
    mask: template.mask || '',
    validation: '',
    size: template.size || 'full',
    position: 'auto',
    visible: true,
    readOnly: false,
    hidden: false,
    icon: template.icon || '',
    minLength: '',
    maxLength: '',
    numericOnly: DEFAULT_NUMERIC_FORM_FIELD_TYPES.has(String(type || '').trim().toLowerCase()),
    options: Array.isArray(template.options) ? [...template.options] : [],
    accept: template.type === 'file' || template.type === 'photo' ? 'application/pdf,image/*' : ''
  }
}

export function cloneFormItem(item, overrides = {}) {
  if (!item) return null

  if (item.kind === 'structure') {
    const clonedTitle = item.title ? `${item.title} copia` : item.title
    return {
      ...item,
      id: createId(),
      title: clonedTitle,
      content: clonedTitle || item.content,
      ...overrides
    }
  }

  return {
    ...item,
    id: createId(),
    name: item.name ? `${item.name}_copia` : item.name,
    label: item.label ? `${item.label} copia` : item.label,
    options: Array.isArray(item.options) ? [...item.options] : [],
    ...overrides
  }
}

function createDefaultFormItems() {
  const defaultSection = createSectionItem('Dados pessoais')

  return [
    defaultSection,
    {
      ...createFormItem('text'),
      type: 'text',
      label: 'Nome completo',
      name: 'nome_completo',
      placeholder: 'Digite o nome completo',
      required: true
    },
    {
      ...createFormItem('email'),
      label: 'Email',
      name: 'email',
      placeholder: 'email@empresa.com',
      required: true
    },
    {
      ...createFormItem('phone'),
      label: 'Telefone',
      name: 'telefone',
      placeholder: '(63) 99999-9999'
    }
  ]
}

export function normalizeFormItems(rawItems) {
  if (!Array.isArray(rawItems) || !rawItems.length) {
    return createDefaultFormItems()
  }

  const normalizedItems = rawItems.map((item) => {
    const template = findFieldTemplate(item.type) || {}

    if (item.kind === 'structure' || isStructuralField(item.type)) {
      if (item.type === 'section') {
        return {
          ...createSectionItem(item.title || item.content || template.label || 'Nova secao'),
          ...item,
          id: item.id || createId(),
          title: item.title || item.content || template.label || 'Nova secao',
          subtitle: item.subtitle || '',
          content: item.content || item.title || template.label || 'Nova secao',
          visible: item.visible !== false
        }
      }

      return {
        id: item.id || createId(),
        kind: 'structure',
        type: item.type,
        title: item.title || template.label || 'Bloco estrutural',
        subtitle: item.subtitle || '',
        content: item.content || item.title || template.label || 'Bloco estrutural',
        visible: item.visible !== false
      }
    }

    return {
      ...createFormItem(item.type || 'text'),
      ...item,
      id: item.id || createId(),
      kind: 'field',
      description: item.description || '',
      minLength: item.minLength || '',
      maxLength: item.maxLength || '',
      position: item.position || 'auto',
      options: Array.isArray(item.options) ? item.options : []
    }
  })

  return normalizedItems.some((item) => item.type === 'section')
    ? normalizedItems
    : [createSectionItem('Dados pessoais'), ...normalizedItems]
}

export function buildFormSections(items = []) {
  const normalizedItems = normalizeFormItems(items)
  const sections = []
  let activeSection = null

  normalizedItems.forEach((item, index) => {
    if (item.type === 'section') {
      activeSection = {
        id: item.id,
        order: sections.length,
        sectionItem: {
          ...item,
          title: item.title || item.content || `Etapa ${sections.length + 1}`,
          content: item.content || item.title || `Etapa ${sections.length + 1}`
        },
        items: []
      }
      sections.push(activeSection)
      return
    }

    if (!activeSection) {
      const implicitSection = createSectionItem(index === 0 ? 'Dados pessoais' : `Etapa ${sections.length + 1}`)
      activeSection = {
        id: implicitSection.id,
        order: sections.length,
        sectionItem: implicitSection,
        items: []
      }
      sections.push(activeSection)
    }

    activeSection.items.push(item)
  })

  if (!sections.length) {
    const emptySection = createSectionItem('Dados pessoais')
    sections.push({
      id: emptySection.id,
      order: 0,
      sectionItem: emptySection,
      items: []
    })
  }

  return sections.map((section, index) => ({
    ...section,
    order: index,
    sectionItem: {
      ...section.sectionItem,
      title: section.sectionItem.title || section.sectionItem.content || `Etapa ${index + 1}`,
      content: section.sectionItem.content || section.sectionItem.title || `Etapa ${index + 1}`
    },
    items: [...section.items]
  }))
}

export function flattenFormSections(sections = []) {
  if (!Array.isArray(sections) || !sections.length) {
    return createDefaultFormItems()
  }

  return sections.flatMap((section, index) => {
    const title = section.sectionItem?.title || section.sectionItem?.content || `Etapa ${index + 1}`
    const sectionItem = {
      ...createSectionItem(title),
      ...(section.sectionItem || {}),
      id: section.sectionItem?.id || createId(),
      title,
      content: title,
      subtitle: section.sectionItem?.subtitle || ''
    }

    return [sectionItem, ...(section.items || [])]
  })
}

export function buildFormSteps(items = []) {
  return buildFormSections(items).map((section, index) => ({
    id: section.sectionItem.id,
    title: section.sectionItem.content || section.sectionItem.title || `Etapa ${index + 1}`,
    description: section.sectionItem.subtitle || '',
    items: [section.sectionItem, ...(section.items || [])]
  }))
}
