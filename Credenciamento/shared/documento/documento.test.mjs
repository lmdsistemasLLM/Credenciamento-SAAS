import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import * as telas from './documento.js'

const require = createRequire(import.meta.url)
const backend = require('../../backend/src/shared/documents/documento.js')

const amostras = [
  '529.982.247-25', '529.982.247-24', '11111111111', '11.222.333/0001-81',
  '12.ABC.345/01DE-35', '12.abc.345/01de-35', '12.ABC.345/01DE-36', '47.645.430/0001-24',
  '', '5', '5299822', '112223330001', '12a', '12abc34501de3599', '(32) 99999-9999'
]

test('copia das telas e igual a do backend', () => {
  const funcoes = ['normalizarDocumento', 'documentoValido', 'tipoDocumento', 'formatarDocumento', 'mascararDocumentoDigitado', 'rotuloDocumento', 'chaveDocumento']
  for (const nome of funcoes) {
    for (const valor of amostras) {
      assert.equal(telas[nome](valor), backend[nome](valor), `${nome}(${valor})`)
    }
  }
})

test('exemplos do License Control', () => {
  assert.equal(telas.documentoValido('529.982.247-25'), true)
  assert.equal(telas.documentoValido('11.222.333/0001-81'), true)
  assert.equal(telas.documentoValido('12.ABC.345/01DE-35'), true)
  assert.equal(telas.documentoValido('12.ABC.345/01DE-36'), false)
})
