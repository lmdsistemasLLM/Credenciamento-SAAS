import React, { useEffect, useRef, useState } from 'react'
import { Button, Input, Textarea, Upload } from '../../components/ui'
import { EvIcon } from './eventVisuals'

// Formulario de criar/editar evento, em etapas com navegacao lateral.

export const EVENT_EDITOR_STEPS = [
  { value: 'dados', label: 'Dados principais', hint: 'Nome, imagem e status', icon: 'spark' },
  { value: 'agenda', label: 'Agenda', hint: 'Início e término', icon: 'calendar' },
  { value: 'local', label: 'Local e contato', hint: 'Endereço ou link', icon: 'pin' },
  { value: 'inscricoes', label: 'Inscrições', hint: 'Período e aprovação', icon: 'users' }
]

const STEP_FIELDS = {
  dados: ['nome', 'imagemEvento', 'limiteParticipantes', 'status'],
  agenda: ['dataInicio', 'horaInicio', 'dataFim', 'horaFim'],
  local: ['linkEvento', 'cep', 'rua', 'numero', 'bairro', 'cidade', 'estado', 'complemento', 'referencia', 'responsavelEvento', 'telefoneEvento', 'emailEvento'],
  inscricoes: ['dataInicioInscricoes', 'dataFimInscricoes', 'limiteParticipantes']
}

const STATUS_CHOICES = {
  draft: { label: 'Rascunho', hint: 'Só a equipe vê' },
  active: { label: 'Ativo', hint: 'Aberto ao público' },
  closed: { label: 'Encerrado', hint: 'Evento finalizado' },
  cancelled: { label: 'Cancelado', hint: 'Mantido no histórico' }
}

function stepHasError(step, errors) {
  return STEP_FIELDS[step].some((field) => errors?.[field])
}

// Primeira etapa com erro, para levar a pessoa direto ao campo a corrigir.
export function firstStepWithError(errors) {
  return EVENT_EDITOR_STEPS.find((step) => stepHasError(step.value, errors))?.value || null
}

function durationLabel(form) {
  if (!form.dataInicio || !form.dataFim) return ''
  const start = new Date(`${form.dataInicio}T${form.horaInicio || '00:00'}:00`)
  const end = new Date(`${form.dataFim}T${form.horaFim || '23:59'}:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return ''
  const days = Math.round((new Date(form.dataFim) - new Date(form.dataInicio)) / 86400000) + 1
  return days === 1 ? 'Evento de 1 dia' : `Evento de ${days} dias`
}

function Switch({ checked, onChange, label, hint }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={`ev-switch ${checked ? 'is-on' : ''}`} onClick={() => onChange(!checked)}>
      <span className="ev-switch__copy">
        <strong>{label}</strong>
        {hint ? <small>{hint}</small> : null}
      </span>
      <span className="ev-switch__track" aria-hidden="true"><span /></span>
    </button>
  )
}

function SectionTitle({ title, hint }) {
  return (
    <div className="ev-section-title">
      <strong>{title}</strong>
      {hint ? <span>{hint}</span> : null}
    </div>
  )
}

// Preenche rua, bairro, cidade e estado pelo CEP (ViaCEP). Falhas sao silenciosas.
function useCepLookup(cep, onChange, enabled) {
  const lastLookup = useRef('')
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const digits = String(cep || '').replace(/\D/g, '')
    if (!enabled || digits.length !== 8 || lastLookup.current === digits) return undefined
    lastLookup.current = digits
    const controller = new AbortController()

    fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data || data.erro) return
        const apply = onChangeRef.current
        if (data.logradouro) apply('rua', data.logradouro)
        if (data.bairro) apply('bairro', data.bairro)
        if (data.localidade) apply('cidade', data.localidade)
        if (data.uf) apply('estado', data.uf)
      })
      .catch(() => {})

    return () => controller.abort()
  }, [cep, enabled])
}

export default function EventEditor({
  mode = 'create',
  activeTab,
  onTabChange,
  form,
  errors,
  statusOptions,
  onChange,
  submitLabel,
  submitDisabled,
  onCancel,
  onSubmit
}) {
  const isOnline = form.tipoEvento === 'online'
  const stepIndex = Math.max(0, EVENT_EDITOR_STEPS.findIndex((step) => step.value === activeTab))
  const isLast = stepIndex === EVENT_EDITOR_STEPS.length - 1
  const [cepTouched, setCepTouched] = useState(false)
  useCepLookup(form.cep, onChange, cepTouched && !isOnline)
  const duration = durationLabel(form)

  return (
    <div className="ev-editor">
      <nav className="ev-editor__nav" aria-label="Etapas do evento">
        {EVENT_EDITOR_STEPS.map((step, index) => {
          const hasError = stepHasError(step.value, errors)
          return (
            <button
              key={step.value}
              type="button"
              className={`ev-step ${activeTab === step.value ? 'is-active' : ''} ${hasError ? 'has-error' : ''}`}
              onClick={() => onTabChange(step.value)}
            >
              <span className="ev-step__icon"><EvIcon name={step.icon} /></span>
              <span className="ev-step__copy">
                <strong>{step.label}</strong>
                <small>{hasError ? 'Revise os campos' : step.hint}</small>
              </span>
              <span className="ev-step__index">{index + 1}</span>
            </button>
          )
        })}
      </nav>

      <div className="ev-editor__main">
        <div className="ev-editor__content">
          {activeTab === 'dados' ? (
            <section className="ev-pane">
              <Input
                label="Nome do evento"
                value={form.nome}
                onChange={(event) => onChange('nome', event.target.value)}
                placeholder="Ex.: Feira de Negócios 2026"
                error={errors.nome}
                autoFocus={mode === 'create'}
              />

              <div className="ev-field">
                <span className="ds-label">Status</span>
                <div className="ev-segmented" role="radiogroup" aria-label="Status do evento">
                  {statusOptions.map((option) => {
                    const choice = STATUS_CHOICES[option.value] || { label: option.label }
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={form.status === option.value}
                        className={`ev-segmented__item ev-tone-${option.value} ${form.status === option.value ? 'is-active' : ''}`}
                        onClick={() => onChange('status', option.value)}
                      >
                        <i aria-hidden="true" />
                        <span><strong>{choice.label}</strong>{choice.hint ? <small>{choice.hint}</small> : null}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <Upload
                label="Imagem do evento"
                description="Aparece no topo da página de inscrição e nos cartões da lista."
                value={form.imagemEvento}
                onChange={(nextValue) => onChange('imagemEvento', nextValue)}
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                helperText="PNG, JPG, WEBP ou SVG. Uma imagem horizontal funciona melhor."
                buttonText="Escolher imagem"
                emptyTitle="Arraste a imagem aqui"
                emptyDescription="ou clique para escolher"
                urlLabel="Ou cole o endereço da imagem"
                className="events-upload-field"
              />
              {errors.imagemEvento ? <span className="ds-error">{errors.imagemEvento}</span> : null}

              <Textarea
                label="Descrição"
                value={form.descricao}
                onChange={(event) => onChange('descricao', event.target.value)}
                placeholder="Conte em poucas linhas do que se trata o evento"
                rows={3}
              />
            </section>
          ) : null}

          {activeTab === 'agenda' ? (
            <section className="ev-pane">
              <div className="ev-when">
                <div className="ev-when__block">
                  <SectionTitle title="Começa" />
                  <div className="ev-grid-2">
                    <Input label="Data" type="date" value={form.dataInicio} onChange={(event) => onChange('dataInicio', event.target.value)} error={errors.dataInicio} />
                    <Input label="Hora" type="time" value={form.horaInicio} onChange={(event) => onChange('horaInicio', event.target.value)} />
                  </div>
                </div>
                <div className="ev-when__block">
                  <SectionTitle title="Termina" />
                  <div className="ev-grid-2">
                    <Input label="Data" type="date" value={form.dataFim} min={form.dataInicio || undefined} onChange={(event) => onChange('dataFim', event.target.value)} error={errors.dataFim} />
                    <Input label="Hora" type="time" value={form.horaFim} onChange={(event) => onChange('horaFim', event.target.value)} />
                  </div>
                </div>
              </div>
              <p className="ev-note">
                <EvIcon name="clock" />
                {duration || 'Preencha as datas para ver a duração do evento.'}
              </p>
            </section>
          ) : null}

          {activeTab === 'local' ? (
            <section className="ev-pane">
              <div className="ev-choice-row" role="radiogroup" aria-label="Tipo do evento">
                {[
                  { value: 'in_person', label: 'Presencial', hint: 'Em um endereço físico', icon: 'pin' },
                  { value: 'online', label: 'Online', hint: 'Por um link de sala virtual', icon: 'globe' }
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={form.tipoEvento === option.value}
                    className={`ev-choice ${form.tipoEvento === option.value ? 'is-active' : ''}`}
                    onClick={() => onChange('tipoEvento', option.value)}
                  >
                    <span className="ev-choice__icon"><EvIcon name={option.icon} /></span>
                    <span><strong>{option.label}</strong><small>{option.hint}</small></span>
                  </button>
                ))}
              </div>

              {isOnline ? (
                <Input
                  label="Link da sala"
                  value={form.linkEvento}
                  onChange={(event) => onChange('linkEvento', event.target.value)}
                  placeholder="https://meet.exemplo.com/sala-principal"
                  error={errors.linkEvento}
                />
              ) : (
                <div className="ev-subcard">
                  <SectionTitle title="Endereço" hint="Digite o CEP para preencher o resto automaticamente." />
                  <div className="ev-grid-address">
                    <Input label="CEP" value={form.cep} onChange={(event) => { setCepTouched(true); onChange('cep', event.target.value) }} placeholder="36880-000" error={errors.cep} inputMode="numeric" />
                    <Input label="Rua" value={form.rua} onChange={(event) => onChange('rua', event.target.value)} placeholder="Avenida Brasil" error={errors.rua} className="ev-span-2" />
                    <Input label="Número" value={form.numero} onChange={(event) => onChange('numero', event.target.value)} placeholder="100" error={errors.numero} />
                    <Input label="Bairro" value={form.bairro} onChange={(event) => onChange('bairro', event.target.value)} placeholder="Centro" error={errors.bairro} />
                    <Input label="Cidade" value={form.cidade} onChange={(event) => onChange('cidade', event.target.value)} placeholder="Muriaé" error={errors.cidade} />
                    <Input label="Estado" value={form.estado} onChange={(event) => onChange('estado', event.target.value.toUpperCase().slice(0, 2))} placeholder="MG" error={errors.estado} />
                    <Input label="Complemento" value={form.complemento} onChange={(event) => onChange('complemento', event.target.value)} placeholder="Pavilhão 2" error={errors.complemento} />
                    <Input label="Referência" value={form.referencia} onChange={(event) => onChange('referencia', event.target.value)} placeholder="Próximo ao shopping" error={errors.referencia} className="ev-span-2" />
                  </div>
                </div>
              )}

              <div className="ev-subcard">
                <SectionTitle title="Contato do evento" hint="Aparece para os participantes quando precisarem de ajuda." />
                <div className="ev-grid-3">
                  <Input label="Responsável" value={form.responsavelEvento} onChange={(event) => onChange('responsavelEvento', event.target.value)} placeholder="Organização do evento" error={errors.responsavelEvento} />
                  <Input label="Telefone / WhatsApp" value={form.telefoneEvento} onChange={(event) => onChange('telefoneEvento', event.target.value)} placeholder="(32) 99999-9999" error={errors.telefoneEvento} inputMode="tel" />
                  <Input label="E-mail" type="email" value={form.emailEvento} onChange={(event) => onChange('emailEvento', event.target.value)} placeholder="evento@empresa.com.br" error={errors.emailEvento} />
                </div>
              </div>
            </section>
          ) : null}

          {activeTab === 'inscricoes' ? (
            <section className="ev-pane">
              <div className="ev-switch-list">
                <Switch
                  checked={Boolean(form.permitirInscricoes)}
                  onChange={(value) => onChange('permitirInscricoes', value)}
                  label="Inscrições abertas"
                  hint="Quando desligado, a página pública não aceita novas inscrições."
                />
                <Switch
                  checked={Boolean(form.aprovacaoAutomatica)}
                  onChange={(value) => onChange('aprovacaoAutomatica', value)}
                  label="Aprovação automática"
                  hint="Quem se inscreve já fica confirmado, sem precisar de aprovação da equipe."
                />
              </div>

              <div className="ev-subcard">
                <SectionTitle title="Período de inscrição" hint="Deixe em branco para aceitar inscrições a qualquer momento." />
                <div className="ev-grid-4">
                  <Input label="Abre em" type="date" value={form.dataInicioInscricoes} onChange={(event) => onChange('dataInicioInscricoes', event.target.value)} />
                  <Input label="Hora" type="time" value={form.horaInicioInscricoes} onChange={(event) => onChange('horaInicioInscricoes', event.target.value)} />
                  <Input label="Fecha em" type="date" value={form.dataFimInscricoes} min={form.dataInicioInscricoes || undefined} onChange={(event) => onChange('dataFimInscricoes', event.target.value)} error={errors.dataFimInscricoes} />
                  <Input label="Hora" type="time" value={form.horaFimInscricoes} onChange={(event) => onChange('horaFimInscricoes', event.target.value)} />
                </div>
              </div>

              <div className="ev-grid-2">
                <Input
                  label="Limite de participantes"
                  type="number"
                  min="1"
                  value={form.limiteParticipantes}
                  onChange={(event) => onChange('limiteParticipantes', event.target.value)}
                  placeholder="Sem limite"
                  error={errors.limiteParticipantes}
                />
              </div>
            </section>
          ) : null}
        </div>

        <footer className="ev-editor__footer">
          <span className="ev-editor__progress">Etapa {stepIndex + 1} de {EVENT_EDITOR_STEPS.length}</span>
          <div className="ev-editor__actions">
            <Button variant="secondary" onClick={onCancel} disabled={submitDisabled}>Cancelar</Button>
            {mode === 'create' && !isLast ? (
              <>
                <Button variant="ghost" onClick={onSubmit} disabled={submitDisabled}>{submitLabel}</Button>
                <Button onClick={() => onTabChange(EVENT_EDITOR_STEPS[stepIndex + 1].value)}>Próximo</Button>
              </>
            ) : (
              <Button onClick={onSubmit} disabled={submitDisabled}>{submitLabel}</Button>
            )}
          </div>
        </footer>
      </div>
    </div>
  )
}
