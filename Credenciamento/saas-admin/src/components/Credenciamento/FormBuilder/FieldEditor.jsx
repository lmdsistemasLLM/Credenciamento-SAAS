import React from 'react'
import { Badge, Button, Card, Input, Select, Textarea } from '../../ui'
import { fieldSupportsOptions, findFieldTemplate, isNumericFormField, isStructuralField, supportsNumericOnly } from './formLibrary'

const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'Sim' },
  { value: 'false', label: 'Nao' }
]

function updateOptionAt(options, index, nextValue) {
  return options.map((option, optionIndex) => (optionIndex === index ? nextValue : option))
}

function moveOption(options, index, direction) {
  const nextIndex = index + direction
  if (nextIndex < 0 || nextIndex >= options.length) return options

  const nextOptions = [...options]
  const [currentOption] = nextOptions.splice(index, 1)
  nextOptions.splice(nextIndex, 0, currentOption)
  return nextOptions
}

export default function FieldEditor({ draft, onChange, onCancel, onSave }) {
  if (!draft) return null

  const template = findFieldTemplate(draft.type)
  const isStructural = isStructuralField(draft.type)
  const options = Array.isArray(draft.options) ? draft.options : []
  const usesMask = ['cpf', 'cnpj', 'cep', 'phone'].includes(draft.type)
  const usesNumericRange = draft.type === 'number'
  const usesCharacterLimit = ['text', 'last_name', 'short_text', 'textarea', 'address', 'city', 'state', 'country', 'rg'].includes(draft.type)
  const supportsNumeric = supportsNumericOnly(draft.type)
  const numericOnly = isNumericFormField(draft)
  const hasValidationBlock = usesMask || usesNumericRange || usesCharacterLimit || draft.type === 'email' || supportsNumeric
  const typeLabel = template?.label || draft.type
  const numericCardStyle = {
    display: 'grid',
    gap: '14px',
    padding: '18px',
    borderRadius: '20px',
    border: '1px solid color-mix(in srgb, var(--primary) 22%, transparent)',
    background: 'var(--primary-soft)',
    boxShadow: '0 12px 28px rgba(15, 23, 42, 0.06)'
  }
  const numericBadgeStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: '28px',
    padding: '0 12px',
    borderRadius: '999px',
    border: '1px solid color-mix(in srgb, var(--primary) 18%, transparent)',
    background: 'var(--surface)',
    color: 'var(--primary)',
    fontSize: '12px',
    fontWeight: 700
  }

  function updateDraft(patch) {
    onChange?.({
      ...draft,
      ...patch
    })
  }

  return (
    <div className="cred-field-modal">
      <div className="cred-field-modal__content">
        <div className="cred-field-modal__hero">
          <div className="cred-field-modal__hero-copy">
            <strong>{isStructural ? 'Edite este bloco' : 'Edite este campo'}</strong>
            <span>{isStructural ? 'Ajuste os textos que organizam a leitura desta parte do formulario.' : 'Mostramos apenas as configuracoes que realmente importam para este campo.'}</span>
          </div>
          <Badge tone={isStructural ? 'warning' : 'primary'}>{typeLabel}</Badge>
        </div>

        <div className={`cred-field-modal__grid ${isStructural ? 'cred-field-modal__grid--single' : ''}`}>
          <Card className="cred-field-modal__panel">
            <div className="cred-field-modal__section-head">
              <strong>{isStructural ? 'Conteudo do bloco' : 'Informacoes basicas'}</strong>
              <span>{isStructural ? 'Defina o titulo e o texto de apoio.' : 'Esses sao os campos mais importantes para o participante.'}</span>
            </div>

            {isStructural ? (
              <div className="cred-field-modal__form">
                <Input
                  autoFocus
                  label="Titulo"
                  value={draft.title || ''}
                  onChange={(event) => updateDraft({ title: event.target.value, content: event.target.value })}
                  placeholder="Ex.: Informacoes pessoais"
                />
                <Textarea
                  label="Texto de apoio"
                  value={draft.subtitle || ''}
                  onChange={(event) => updateDraft({ subtitle: event.target.value })}
                  rows={4}
                  placeholder="Explique rapidamente o objetivo deste bloco"
                />
              </div>
            ) : (
              <div className="cred-field-modal__form">
                <Input
                  autoFocus
                  label="Titulo do campo"
                  value={draft.label || ''}
                  onChange={(event) => updateDraft({ label: event.target.value })}
                  placeholder="Ex.: Nome completo"
                />
                <Input
                  label="Placeholder"
                  value={draft.placeholder || ''}
                  onChange={(event) => updateDraft({ placeholder: event.target.value })}
                  placeholder="Ex.: Digite aqui"
                />
                <Textarea
                  label="Texto de ajuda"
                  value={draft.helpText || draft.description || ''}
                  onChange={(event) => updateDraft({ helpText: event.target.value, description: event.target.value })}
                  rows={4}
                  placeholder="Ex.: Esse texto aparecera abaixo do campo para orientar o participante"
                />
                <label className="cred-select-field">
                  <span>Obrigatorio</span>
                  <Select
                    value={String(draft.required ?? false)}
                    onChange={(nextValue) => updateDraft({ required: nextValue === 'true' })}
                    options={BOOLEAN_OPTIONS}
                    placeholder=""
                  />
                </label>
              </div>
            )}
          </Card>

          {!isStructural && hasValidationBlock ? (
            <Card className="cred-field-modal__panel">
              <div className="cred-field-modal__section-head">
                <strong>Validacao</strong>
                <span>Mostramos somente o que faz sentido para o tipo selecionado.</span>
              </div>

              <div className="cred-field-modal__form">
                {supportsNumeric ? (
                  <label className="cred-field-modal__hint" style={numericCardStyle}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px' }}>
                      <div style={{ display: 'grid', gap: '6px', minWidth: 0 }}>
                        <strong style={{ color: 'var(--text)', fontSize: '16px', lineHeight: 1.25 }}>Campo numerico</strong>
                        <span style={{ color: 'var(--muted)', fontSize: '14px', lineHeight: 1.65 }}>
                          Quando ativado, este campo aceita somente numeros no credenciamento e pode ser usado na busca do Totem.
                        </span>
                      </div>

                      <input
                        type="checkbox"
                        checked={numericOnly}
                        disabled={draft.type === 'number'}
                        onChange={(event) => updateDraft({ numericOnly: event.target.checked })}
                        style={{ width: '18px', height: '18px', margin: '3px 0 0', accentColor: 'var(--primary)', flex: '0 0 auto' }}
                      />
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      <span style={numericBadgeStyle}>Aceita somente numeros</span>
                      <span style={numericBadgeStyle}>Disponivel na busca do Totem</span>
                      {draft.type === 'number' ? <span style={numericBadgeStyle}>Sempre ativo neste tipo de campo</span> : null}
                    </div>

                    {draft.type === 'rg' ? (
                      <span style={{ color: 'var(--text-2)', fontSize: '12px', lineHeight: 1.6 }}>
                        Exemplo: ative para RG de clientes que utilizam apenas a parte numerica.
                      </span>
                    ) : null}
                  </label>
                ) : null}

                {usesMask ? (
                  <Input
                    label="Mascara"
                    value={draft.mask || ''}
                    onChange={(event) => updateDraft({ mask: event.target.value })}
                    placeholder={template?.mask || 'Digite a mascara'}
                  />
                ) : null}

                {usesNumericRange ? (
                  <div className="cred-field-modal__split">
                    <Input
                      type="number"
                      label="Valor minimo"
                      value={draft.min || ''}
                      onChange={(event) => updateDraft({ min: event.target.value })}
                      placeholder="0"
                    />
                    <Input
                      type="number"
                      label="Valor maximo"
                      value={draft.max || ''}
                      onChange={(event) => updateDraft({ max: event.target.value })}
                      placeholder="999"
                    />
                  </div>
                ) : null}

                {usesCharacterLimit ? (
                  <Input
                    type="number"
                    label="Limite de caracteres"
                    value={draft.maxLength || ''}
                    onChange={(event) => updateDraft({ maxLength: event.target.value })}
                    placeholder="Ex.: 120"
                  />
                ) : null}

                {draft.type === 'email' ? (
                  <div className="cred-field-modal__hint">
                    <strong>Formato de e-mail</strong>
                    <span>Esse campo ja valida automaticamente se o participante informar um e-mail valido.</span>
                  </div>
                ) : null}
              </div>
            </Card>
          ) : null}

          {!isStructural && fieldSupportsOptions(draft.type) ? (
            <Card className="cred-field-modal__panel cred-field-modal__panel--full">
              <div className="cred-field-modal__section-head">
                <strong>Opcoes</strong>
                <span>Adicione, remova e reorganize as escolhas disponiveis para o participante.</span>
              </div>

              <div className="cred-field-modal__options">
                {options.length ? options.map((option, index) => (
                  <div key={`${draft.id}-option-${index}`} className="cred-field-modal__option-row">
                    <Input
                      label={`Opcao ${index + 1}`}
                      value={option}
                      onChange={(event) => updateDraft({ options: updateOptionAt(options, index, event.target.value) })}
                      placeholder="Digite a opcao"
                    />
                    <div className="cred-field-modal__option-actions">
                      <Button variant="secondary" size="sm" onClick={() => updateDraft({ options: moveOption(options, index, -1) })} disabled={index === 0}>Subir</Button>
                      <Button variant="secondary" size="sm" onClick={() => updateDraft({ options: moveOption(options, index, 1) })} disabled={index === options.length - 1}>Descer</Button>
                      <Button variant="secondary" size="sm" onClick={() => updateDraft({ options: options.filter((_, optionIndex) => optionIndex !== index) })}>Remover</Button>
                    </div>
                  </div>
                )) : (
                  <p className="cred-field-modal__empty-options">Nenhuma opcao cadastrada ainda.</p>
                )}
              </div>

              <Button variant="secondary" size="sm" onClick={() => updateDraft({ options: [...options, `Opcao ${options.length + 1}`] })}>
                Adicionar opcao
              </Button>
            </Card>
          ) : null}
        </div>
      </div>

      <div className="cred-field-modal__footer">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button onClick={onSave}>Salvar alteracoes</Button>
      </div>
    </div>
  )
}
