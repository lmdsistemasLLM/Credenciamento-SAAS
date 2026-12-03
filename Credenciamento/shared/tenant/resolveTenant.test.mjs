import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeTenantSlug, resolveTenant } from './resolveTenant.js'

function storage(values = {}) {
  return { getItem: (key) => values[key] ?? null }
}

test('tenant explicito tem prioridade sobre sessao, ambiente e hostname', () => {
  const result = resolveTenant({
    searchParams: '?tenant= Empresa-Teste ',
    hostname: 'cliente.exemplo.com',
    storage: storage({ LMD_TENANT_SLUG: 'tenant-salvo' }),
    env: { VITE_DEFAULT_TENANT: 'tenant-ambiente' }
  })

  assert.deepEqual(result, { slug: 'empresa-teste', source: 'query' })
})

test('tenant valido salvo tem prioridade sobre ambiente', () => {
  const result = resolveTenant({
    hostname: 'admincredenciamento.lmdsistemasdev.qzz.io',
    storage: storage({ ADMIN_TENANT: JSON.stringify({ slug: 'empresa-teste' }) }),
    env: { VITE_DEFAULT_TENANT: 'outro-tenant' }
  })

  assert.deepEqual(result, { slug: 'empresa-teste', source: 'storage' })
})

test('hostnames tecnicos nunca sao tratados como tenant', () => {
  for (const hostname of [
    'admincredenciamento.lmdsistemasdev.qzz.io',
    'credenciamento.lmdsistemasdev.qzz.io',
    'totemcredenciamento.lmdsistemasdev.qzz.io',
    'admincredenciamento-homolog.lmdsistemasdev.qzz.io',
    'credenciamento-homolog.lmdsistemasdev.qzz.io',
    'totemcredenciamento-homolog.lmdsistemasdev.qzz.io'
  ]) {
    assert.equal(resolveTenant({ hostname }).slug, '')
  }
})

test('subdominio real continua disponivel como ultimo recurso', () => {
  assert.deepEqual(
    resolveTenant({ hostname: 'empresa-teste.lmdsistemasdev.qzz.io' }),
    { slug: 'empresa-teste', source: 'hostname' }
  )
})

test('normalizacao rejeita slug invalido e nomes de interface', () => {
  assert.equal(normalizeTenantSlug(' Minha Empresa '), 'minha-empresa')
  assert.equal(normalizeTenantSlug('admin'), '')
  assert.equal(normalizeTenantSlug('tenant_com_underscore'), '')
})
