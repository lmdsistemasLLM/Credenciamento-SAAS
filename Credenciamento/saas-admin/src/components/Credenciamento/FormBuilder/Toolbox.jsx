import React, { useMemo, useState } from 'react'
import { Badge, Button, EmptyState, Input } from '../../ui'
import { FORM_TOOLBOX_GROUPS } from './formLibrary'

function normalizeSearchValue(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function matchesSearch(item, searchValue, groupTitle) {
  if (!searchValue) return true

  const haystack = [
    item.label,
    item.description,
    groupTitle,
    ...(item.keywords || [])
  ]
    .join(' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  return haystack.includes(searchValue)
}

export default function Toolbox({ onAdd }) {
  const [searchValue, setSearchValue] = useState('')
  const normalizedSearch = normalizeSearchValue(searchValue)

  const filteredGroups = useMemo(() => {
    return FORM_TOOLBOX_GROUPS
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => matchesSearch(item, normalizedSearch, group.title))
      }))
      .filter((group) => group.items.length)
  }, [normalizedSearch])

  const totalVisibleItems = filteredGroups.reduce((total, group) => total + group.items.length, 0)

  return (
    <div className="cred-builder-panel cred-builder-panel--toolbox">
      <div className="cred-builder-panel__header">
        <div>
          <strong>Escolha um campo</strong>
          <span>Clique em uma opção para adicioná-la à etapa que está aberta.</span>
        </div>
        <div className="cred-toolbox-search">
          <Input
            label="Buscar campo"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            placeholder="Buscar campo..."
          />
        </div>
      </div>

      <div className="cred-toolbox-toolbar">
        <Badge tone="primary">{totalVisibleItems} campos</Badge>
        {normalizedSearch ? <Badge>Filtro ativo</Badge> : <Badge>Todos visíveis</Badge>}
      </div>

      <div className="cred-toolbox-scroll">
        {filteredGroups.length ? filteredGroups.map((group) => (
          <div key={group.title} className="cred-toolbox-group">
            <div className="cred-toolbox-group__head">
              <span className="cred-toolbox-group__title">{group.title}</span>
              <Badge>{group.items.length}</Badge>
            </div>

            <div className="cred-toolbox-group__items">
              {group.items.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  className="cred-toolbox-item"
                  onClick={() => onAdd?.(item.type)}
                >
                  <span className="cred-toolbox-item__icon">{item.icon || item.label.slice(0, 2).toUpperCase()}</span>
                  <span className="cred-toolbox-item__copy">
                    <strong>{item.label}</strong>
                    <span>{item.description || (item.kind === 'structure' ? 'Estrutura visual' : 'Campo dinamico')}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )) : (
          <EmptyState
            icon="BUSCA"
            title="Nenhum campo encontrado"
            description="Tente buscar por nome, categoria ou palavra-chave como cpf, data ou upload."
            action={<Button variant="secondary" size="sm" onClick={() => setSearchValue('')}>Limpar busca</Button>}
          />
        )}
      </div>

      <div className="cred-toolbox-footer">
        <span>Não encontrou o que precisa?</span>
        <Button variant="secondary" size="sm" onClick={() => onAdd?.('section')}>Criar outra etapa</Button>
      </div>
    </div>
  )
}
