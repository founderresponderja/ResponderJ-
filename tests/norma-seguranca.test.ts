import assert from 'node:assert/strict'
import test from 'node:test'
import { impressoes, problemasDaPolitica, problemasDoContacto, problemasDosFluxos, procurarChaves, resumir } from '../scripts/seguranca.mjs'

const junta = (...p) => p.join('')
test('apanha chaves verdadeiras e deixa passar os exemplos', () => {
  assert.equal(procurarChaves(junta('chave = "AI', 'za', 'x'.repeat(35), '"')).length, 1)
  assert.equal(procurarChaves(junta('sk_', 'live_', 'a1'.repeat(12))).length, 1)
  assert.equal(procurarChaves(junta('postgres', '://dono:Zk3qv9TfLm2w@ep-x.neon.tech/base')).length, 1)
  assert.equal(procurarChaves('RESEND_API_KEY=re_...\nDATABASE_URL=\npostgres://user:password@localhost/x\npostgresql://user:password@ep-xxxx.neon.tech/x').length, 0)
  assert.equal(procurarChaves(junta('sk_', 'live_', 'a1'.repeat(12), ' // seguranca:permitido')).length, 0)
})
test('a política de origens tem de bloquear código desconhecido', () => {
  const bons = { 'content-security-policy': "default-src 'self'; script-src 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=()' }
  assert.deepEqual(problemasDaPolitica(bons), [])
  assert.match(problemasDaPolitica({ ...bons, 'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'" })[0], /unsafe-inline/)
  assert.ok(problemasDaPolitica({ ...bons, 'content-security-policy': "frame-ancestors 'none'" }).length > 0)
})
test('só os guiões que correm precisam de impressão digital', () => {
  assert.equal(impressoes('<script type="application/ld+json">{}</script><script src="/a.js"></script>').length, 0)
  assert.deepEqual(impressoes('<script>1</script>'), ["'sha256-a4ayc/80/OGda4BO/1o/V0etpOqiLx1JwB5S3beHW0s='"])
})
test('ações do GitHub presas ao código exato e só leitura', () => {
  assert.equal(problemasDosFluxos('ci', `permissions:\n  contents: read\nsteps:\n  - uses: a/b@${'a'.repeat(40)} # v1`).length, 0)
  assert.equal(problemasDosFluxos('ci', 'steps:\n  - uses: a/b@v4').length, 2)
})
test('o contacto para falhas não pode estar fora do prazo', () => {
  assert.deepEqual(problemasDoContacto('Contact: mailto:a@b.pt\nExpires: 2027-12-20T00:00:00Z', Date.parse('2026-12-30')), [])
  assert.equal(problemasDoContacto('Contact: mailto:a@b.pt\nExpires: 2027-01-10T00:00:00Z', Date.parse('2026-12-30')).length, 1)
  assert.equal(problemasDoContacto('').length, 1)
})
test('uma exceção só perdoa a falta que lá está escrita', () => {
  const r = { 'Cabeçalhos (F8)': ['falta a CSP', 'falta nosniff'] }
  assert.equal(resumir(r, { 'falta a CSP': 'até ao lançamento' }).falhou, true)
  assert.equal(resumir(r, { 'falta a CSP': 'até ao lançamento', 'falta nosniff': 'outro motivo' }).falhou, false)
  assert.equal(resumir(r, { 'Cabeçalhos (F8)': 'a regra toda' }).falhou, true)
})
