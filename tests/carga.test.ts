import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import { exigirLocal, medir, percentil } from '../scripts/carga.mjs'

test('percentis', () => {
  const v = Array.from({ length: 100 }, (_, i) => i + 1)
  assert.deepEqual([percentil(v, 50), percentil(v, 95), percentil(v, 99), percentil([], 95)], [50, 95, 99, 0])
})
test('recusa endereços que não são deste computador', () => {
  for (const mau of ['https://www.ampliasolutions.pt', 'http://10.0.0.1', 'http://127.0.0.1.burla.example']) assert.throws(() => exigirLocal(mau))
})
test('conta as respostas e as falhas', async () => {
  let n = 0
  const s = createServer((_q, r) => { r.statusCode = ++n % 2 ? 200 : 503; r.end() })
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)))
  const r = await medir(`http://127.0.0.1:${(s.address() as { port: number }).port}/`, { pessoas: 4, segundos: 0.3 } as any)
  s.close()
  assert.equal(r.pedidos, r.estados[200] + r.estados[503])
  assert.equal(r.falhas, r.estados[503])
})
