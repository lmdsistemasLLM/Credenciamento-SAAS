import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizePublicResourceToken,
  resolvePublicResourceToken
} from './publicResourceToken.js'

test('pathname token has priority over the legacy event query', () => {
  assert.deepEqual(resolvePublicResourceToken({
    pathname: '/token-do-path',
    searchParams: '?tenant=empresa-teste&event=token-legado'
  }), {
    token: 'token-do-path',
    source: 'pathname'
  })
})

test('legacy event query remains supported when pathname has no token', () => {
  assert.deepEqual(resolvePublicResourceToken({
    pathname: '/',
    searchParams: '?tenant=empresa-teste&event=token-legado'
  }), {
    token: 'token-legado',
    source: 'legacy-query'
  })
})

test('tokens are decoded and empty input remains empty', () => {
  assert.equal(normalizePublicResourceToken('evento%20teste'), 'evento teste')
  assert.equal(normalizePublicResourceToken(''), '')
})
