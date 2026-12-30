// Teste de carga da norma da Amplia. Igual em todos os repositórios, sem bibliotecas.
// Uso: node scripts/carga.mjs http://127.0.0.1:3001/api/rota [--niveis 1,10,50,100] [--segundos 8]
//      [--cabecalho 'nome: valor'] [--corpo '{"a":1}'] [--p95 500]
// Só aceita este computador: a Vercel proíbe testes de carga sem autorização e a conta podia ser suspensa.
import http from 'node:http'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'

export function percentil(ordenados, p) {
  return ordenados.length ? ordenados[Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1)] : 0
}
export function exigirLocal(endereco) {
  const url = new URL(endereco)
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('Os testes de carga só correm contra este computador.')
  return url
}

export async function medir(endereco, { pessoas, segundos, cabecalhos = {}, corpo } = {}) {
  const url = exigirLocal(endereco)
  const agent = new http.Agent({ keepAlive: true, maxSockets: pessoas })
  const tempos = [], estados = {}
  const inicio = performance.now(), fim = inicio + segundos * 1000
  const pedir = () =>
    new Promise((ok) => {
      const t = performance.now()
      const acabou = (estado) => {
        tempos.push(performance.now() - t)
        estados[estado] = (estados[estado] ?? 0) + 1
        ok()
      }
      const p = http.request(url, { agent, method: corpo ? 'POST' : 'GET', timeout: 30_000, headers: { ...(corpo ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(corpo) } : {}), ...cabecalhos } }, (r) => {
        r.resume()
        r.on('end', () => acabou(r.statusCode))
        r.on('error', () => acabou('cortado'))
      })
      p.on('timeout', () => p.destroy(new Error('demorou')))
      p.on('error', () => acabou('sem resposta'))
      p.end(corpo)
    })
  await Promise.all(Array.from({ length: pessoas }, async () => { while (performance.now() < fim) await pedir() }))
  agent.destroy()
  const duracao = (performance.now() - inicio) / 1000
  tempos.sort((a, b) => a - b)
  const falhas = Object.entries(estados).filter(([e]) => !(Number(e) < 400)).reduce((n, [, v]) => n + v, 0)
  return { pessoas, pedidos: tempos.length, porSegundo: Math.round(tempos.length / duracao), p50: Math.round(percentil(tempos, 50)), p95: Math.round(percentil(tempos, 95)), p99: Math.round(percentil(tempos, 99)), falhas, estados }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const opcao = (nome, omissao) => { const i = process.argv.indexOf(`--${nome}`); return i > 0 ? process.argv[i + 1] : omissao }
  const cabecalhos = Object.fromEntries(process.argv.flatMap((a, i) => (a === '--cabecalho' ? [process.argv[i + 1].split(/:\s*/, 2)] : [])))
  const limite = Number(opcao('p95', 0))
  let mau = false
  console.log('em simultâneo | por segundo | metade até | 95% até | 99% até | falhas')
  for (const pessoas of opcao('niveis', '1,10,50,100').split(',').map(Number)) {
    const r = await medir(process.argv[2], { pessoas, segundos: Number(opcao('segundos', 8)), cabecalhos, corpo: opcao('corpo') })
    console.log(`${String(r.pessoas).padStart(13)} | ${String(r.porSegundo).padStart(11)} | ${String(r.p50).padStart(7)} ms | ${String(r.p95).padStart(4)} ms | ${String(r.p99).padStart(4)} ms | ${r.falhas} de ${r.pedidos} ${JSON.stringify(r.estados)}`)
    if (r.falhas > 0 || (limite && r.p95 > limite)) mau = true
  }
  process.exit(mau ? 1 : 0)
}
