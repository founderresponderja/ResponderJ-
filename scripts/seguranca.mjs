// Verificação da norma de segurança da Amplia. Igual em todos os repositórios, sem bibliotecas.
// Uso: node scripts/seguranca.mjs [--publicado dist] [--historico]
// Nunca mostra o valor de uma chave: só a regra, o ficheiro e a linha.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const CHAVES = {
  'Google API': /AIza[0-9A-Za-z_-]{35}/,
  'Google OAuth': /GOCSPX-[A-Za-z0-9_-]{20,}/,
  Resend: /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{10,}/,
  'Stripe ou Clerk': /\b[sr]k_(live|test)_[0-9A-Za-z]{16,}/,
  Webhook: /\bwhsec_[A-Za-z0-9+/=]{20,}/,
  GitHub: /\b(gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,})/,
  AWS: /\bAKIA[0-9A-Z]{16}\b/,
  'OpenAI ou Anthropic': /\bsk-(proj-|ant-)?[A-Za-z0-9_-]{32,}/,
  'Chave privada': /-----BEGIN [A-Z ]*PRIVATE KEY-----(\\n|\s)*[A-Za-z0-9+/=]{60,}/,
  'Base de dados': /postgres(ql)?:\/\/[^:\s"'`<>$]+:(?!pass|senha|segredo|xxx)[^@\s"'`<>$*]{8,}@(?!localhost|127\.|exemplo|example)[a-z0-9.-]+\.[a-z]{2,}/i,
}
// Nomes que só existem no servidor. Se aparecem no que o navegador descarrega, algo foi parar ao sítio errado.
const SO_NO_SERVIDOR = /\b(DATABASE_URL|GOOGLE_SERVICE_ACCOUNT_JSON|RESEND_API_KEY|[A-Z]+_SECRET_KEY|ENCRYPTION_KEY|SESSION_SECRET|CRON_SECRET|AWS_SECRET_ACCESS_KEY)\b/
const PERIGO_AO_ABRIR = ['.claude/settings.json', '.gemini/settings.json', '.vscode/tasks.json', '.mcp.json', '.github/setup.js']
const BINARIO = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf|pdf|mp4|mp3|zip|docx|xlsx|wasm)$/i
const DIA = 86_400_000

export function procurarChaves(texto) {
  const achados = []
  texto.split('\n').forEach((linha, i) => {
    if (linha.includes('seguranca:permitido')) return
    for (const [regra, padrao] of Object.entries(CHAVES)) if (padrao.test(linha)) achados.push({ regra, linha: i + 1 })
  })
  return achados
}

export function politica(vercel) {
  const cabecalhos = {}
  for (const grupo of vercel?.headers ?? []) {
    if (grupo.has) continue
    for (const { key, value } of grupo.headers ?? []) cabecalhos[key.toLowerCase()] ??= value
  }
  return cabecalhos
}

export function problemasDaPolitica(cabecalhos) {
  const faltas = []
  const csp = cabecalhos['content-security-policy'] ?? ''
  const regras = Object.fromEntries(csp.split(';').map((r) => r.trim().split(/\s+/)).filter(([n]) => n).map(([n, ...v]) => [n, v]))
  if (!regras['default-src']) faltas.push('a lista de origens (CSP) não está a bloquear: falta default-src')
  const guioes = regras['script-src'] ?? regras['default-src'] ?? []
  for (const mau of ["'unsafe-inline'", "'unsafe-eval'", '*', 'https:', 'http:']) if (guioes.includes(mau)) faltas.push(`a CSP deixa correr código com ${mau}`)
  if (!regras['frame-ancestors']) faltas.push('falta frame-ancestors: outro site pode meter este dentro de uma moldura')
  if (cabecalhos['x-content-type-options'] !== 'nosniff') faltas.push('falta X-Content-Type-Options: nosniff')
  if (!cabecalhos['referrer-policy']) faltas.push('falta Referrer-Policy')
  if (!cabecalhos['permissions-policy']) faltas.push('falta Permissions-Policy')
  // O Strict-Transport-Security (só ligações cifradas) é posto pela Vercel em todos os endereços.
  return faltas
}

/** Guiões escritos dentro da página: cada um precisa da sua impressão digital na CSP. */
export function impressoes(html) {
  const lista = []
  for (const [, atributos, corpo] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc=/i.test(atributos) || /type="application\/(ld\+)?json"/i.test(atributos)) continue
    lista.push(`'sha256-${createHash('sha256').update(corpo).digest('base64')}'`)
  }
  return lista
}

export function problemasDosFluxos(nome, texto) {
  const faltas = []
  for (const [, acao] of texto.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)) if (!acao.startsWith('./') && !/@[0-9a-f]{40}$/.test(acao)) faltas.push(`${nome}: ${acao} não está preso ao código exato`)
  if (!/^permissions:/m.test(texto)) faltas.push(`${nome}: falta «permissions» (só leitura)`)
  if (/pull_request_target/.test(texto)) faltas.push(`${nome}: usa pull_request_target, que dá chaves a código de fora`)
  return faltas
}

export function problemasDoContacto(texto, agora = Date.now()) {
  if (!texto) return ['não há security.txt com o contacto para falhas']
  const faltas = []
  if (!/^Contact:/m.test(texto)) faltas.push('security.txt sem contacto')
  const fim = Date.parse(/^Expires:\s*(.+)$/m.exec(texto)?.[1] ?? '')
  if (!Number.isFinite(fim) || fim - agora < 30 * DIA) faltas.push('security.txt fora do prazo ou a menos de 30 dias do fim')
  return faltas
}

const ler = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')
function percorrer(pasta) {
  return readdirSync(pasta).flatMap((n) => {
    const f = join(pasta, n)
    return statSync(f).isDirectory() ? percorrer(f) : [f]
  })
}

export function verificar({ publicado, historico } = {}) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 30 })
  const ficheiros = git('ls-files', '-z').split('\0').filter((f) => f && existsSync(f))
  const resultado = {}
  const juntar = (regra, faltas) => (resultado[regra] = [...(resultado[regra] ?? []), ...faltas])

  juntar('Chaves no código (F3)', ficheiros.filter((f) => !BINARIO.test(f)).flatMap((f) => procurarChaves(ler(f)).map((a) => `${f}:${a.linha} parece uma chave (${a.regra})`)))
  juntar('Chaves no código (F3)', ficheiros.filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !f.endsWith('.example')).map((f) => `${f} não pode estar no repositório`))
  juntar('Versões presas (F2)', ['package-lock.json', 'pnpm-lock.yaml'].some(existsSync) ? [] : ['falta o ficheiro que prende as versões'])
  const pnpm = existsSync('pnpm-lock.yaml')
  juntar('Nada corre ao instalar (F13)', pnpm || /^ignore-scripts=true$/m.test(ler('.npmrc')) ? [] : ['falta ignore-scripts=true no .npmrc'])
  juntar('Ficheiros que correm ao abrir a pasta (F15)', ficheiros.filter((f) => PERIGO_AO_ABRIR.includes(f) || f.startsWith('.cursor/')))
  const fluxos = ficheiros.filter((f) => /^\.github\/workflows\/.+\.ya?ml$/.test(f))
  juntar('Verificação no GitHub (F14)', fluxos.length ? fluxos.flatMap((f) => problemasDosFluxos(f, ler(f))) : ['não há verificação automática'])
  const cabecalhos = politica(JSON.parse(ler('vercel.json') || '{}'))
  juntar('Cabeçalhos e lista de origens (F8)', problemasDaPolitica(cabecalhos))

  if (publicado) {
    const saida = percorrer(publicado)
    const textos = saida.filter((f) => /\.(html|js|mjs|css|json|txt|map|webmanifest)$/.test(f))
    juntar('Chaves no que se publica (F3)', textos.flatMap((f) => procurarChaves(ler(f)).map((a) => `${f} traz uma chave (${a.regra})`)))
    juntar('Chaves no que se publica (F3)', textos.filter((f) => SO_NO_SERVIDOR.test(ler(f))).map((f) => `${f} fala de uma variável que é só do servidor`))
    juntar('Chaves no que se publica (F3)', saida.filter((f) => f.endsWith('.map')).map((f) => `${f}: o código original não se publica`))
    // Enquanto a lista de origens só observa, os guiões conferem-se contra a que está em observação.
    const firme = cabecalhos['content-security-policy'] ?? ''
    const csp = firme.includes('default-src') ? firme : (cabecalhos['content-security-policy-report-only'] ?? firme)
    const paginas = textos.filter((f) => f.endsWith('.html'))
    juntar('Cabeçalhos e lista de origens (F8)', [...new Set(paginas.flatMap((f) => impressoes(ler(f)).filter((h) => !csp.includes(h)).map((h) => `guião dentro da página sem autorização na CSP: ${h}`)))])
    juntar('Letras e ferramentas de fora (F12)', textos.filter((f) => /\.(html|css)$/.test(f) && /fonts\.(googleapis|gstatic)\.com/.test(ler(f))).map((f) => `${f} pede letras à Google`))
    juntar('Contacto para falhas (F11)', problemasDoContacto(ler(join(publicado, '.well-known/security.txt'))))
  }
  if (historico) {
    let commit = '', ficheiro = ''
    const vistos = new Set()
    for (const linha of git('log', '--all', '-p', '-U0', '--no-color', '--format=@@C %h').split('\n')) {
      if (linha.startsWith('@@C ')) commit = linha.slice(4)
      else if (linha.startsWith('+++ ')) ficheiro = linha.slice(6)
      else if (linha.startsWith('+')) for (const a of procurarChaves(linha)) vistos.add(`${ficheiro} em ${commit} (${a.regra}): trocar a chave, mesmo que já tenha sido apagada`)
    }
    juntar('Chaves no histórico (F3)', [...vistos])
  }
  return resultado
}

/** Uma exceção vale só para aquela falta, escrita tal e qual em seguranca.json com o motivo. Aparece sempre no resultado. */
export function resumir(resultado, excecoes = {}) {
  const linhas = []
  let falhou = false
  for (const [regra, faltas] of Object.entries(resultado)) {
    const graves = faltas.filter((f) => !excecoes[f])
    if (graves.length) falhou = true
    linhas.push(`${graves.length ? 'FALHA  ' : faltas.length ? 'exceção' : 'passa  '} ${regra}`)
    for (const f of faltas) linhas.push(`          ${f}${excecoes[f] ? ` · ${excecoes[f]}` : ''}`)
  }
  return { linhas, falhou }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const i = process.argv.indexOf('--publicado')
  const resultado = verificar({ publicado: i > 0 ? process.argv[i + 1] : undefined, historico: process.argv.includes('--historico') })
  const { linhas, falhou } = resumir(resultado, JSON.parse(ler('seguranca.json') || '{}').excecoes)
  console.log(linhas.join('\n'))
  process.exit(falhou ? 1 : 0)
}
