"""Verificação da extensão de Chrome num Chromium real (RJ-13.3, RJ-A11Y.2): npm run e2e:extensao

Carrega uma cópia da extensão com duas diferenças, só para o teste: a API é um servidor local com dados
inventados, e a autorização para ler a página vem do manifesto (na loja vem do clique da pessoa, activeTab,
que um teste automático não consegue dar). Precisa de playwright, como o npm run a11y:axe.
"""
import http.server, json, os, shutil, tempfile, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AXE = open(os.path.join(ROOT, 'node_modules/axe-core/axe.min.js')).read()
PORTA = 4191
BASE = f'http://127.0.0.1:{PORTA}'
CHAVE = 'rjx_' + 'A' * 32
CHAVE_B = 'rjx_' + 'B' * 32
AVALIACAO = 'Das Essen war sehr gut, aber wir mussten lange warten.'
estado = {'geracoes': 0, 'creditos': 5, 'demora': 0.6, 'falha_me': None, 'falha_gerar': None}

PAGINA = f'''<!doctype html><html lang="pt"><title>Avaliações</title><body>
<textarea id="pesquisa" name="q" role="combobox" aria-label="Pesquisar"></textarea><p id="avaliacao">{AVALIACAO}</p>
<iframe id="moldura" src="/moldura" title="Resposta" width="400" height="200"></iframe></body></html>'''
MOLDURA = '<!doctype html><html lang="pt"><title>Resposta</title><body><textarea id="resposta" aria-label="Resposta"></textarea></body></html>'

class Servidor(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def responde(self, codigo, corpo, tipo='application/json'):
        dados = (corpo if isinstance(corpo, str) else json.dumps(corpo)).encode()
        self.send_response(codigo); self.send_header('Content-Type', tipo + '; charset=utf-8'); self.send_header('Content-Length', str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)
    def do_GET(self):
        if self.path == '/api/extension/me':
            if self.headers.get('Authorization') == f'Bearer {CHAVE_B}': return self.responde(200, {'email': 'rui@exemplo.pt', 'credits': 9, 'establishments': [{'id': 7, 'name': 'Conta B'}]})
            if self.headers.get('Authorization') != f'Bearer {CHAVE}' or estado['falha_me'] == 401: return self.responde(401, {'message': 'Esta chave já não é válida. Crie uma nova na app.'})
            if estado['falha_me']: return self.responde(estado['falha_me'], {})
            return self.responde(200, {'email': 'ana@exemplo.pt', 'credits': estado['creditos'], 'establishments': [{'id': 1, 'name': 'O Pátio'}, {'id': 2, 'name': 'O Lagar'}]})
        return self.responde(200, MOLDURA if self.path == '/moldura' else PAGINA, 'text/html')
    def do_POST(self):
        corpo = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or '{}')
        time.sleep(estado['demora'])
        if estado['falha_gerar']: return self.responde(estado['falha_gerar'], {'message': 'Não foi possível gerar. Tente novamente.'})
        estado['geracoes'] += 1; estado['creditos'] -= 1; estado['ultimo'] = corpo
        self.responde(200, {'language': 'de', 'creditsRemaining': estado['creditos'], 'variations': [
            {'type': 'concise', 'text': f'Vielen Dank {estado["geracoes"]}.'}, {'type': 'balanced', 'text': 'Danke, wir verbessern uns.'}, {'type': 'detailed', 'text': 'Danke für Ihren Besuch und die Geduld.'}]})

def exige(condicao, mensagem):
    if not condicao: raise SystemExit(f'Extensão: {mensagem}')

def copia_de_teste():
    destino = os.path.join(tempfile.mkdtemp(prefix='rj-ext-'), 'extension')
    shutil.copytree(os.path.join(ROOT, 'extension'), destino)
    api = os.path.join(destino, 'api.js'); texto = open(api, encoding='utf8').read()
    exige('https://www.responderja.pt/api/extension' in texto, 'endereço da API não encontrado em api.js')
    open(api, 'w', encoding='utf8').write(texto.replace('https://www.responderja.pt', BASE))
    man = os.path.join(destino, 'manifest.json'); m = json.load(open(man, encoding='utf8'))
    exige(m['host_permissions'] == ['https://www.responderja.pt/*'], 'a extensão pede acesso a mais sites do que o nosso')
    m['host_permissions'] = [f'{BASE}/*']
    json.dump(m, open(man, 'w', encoding='utf8'))
    return destino

def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORTA), Servidor)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    ext = copia_de_teste()
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(prefix='rj-perfil-'), channel='chromium', headless=True, locale='pt-PT',
            args=[f'--disable-extensions-except={ext}', f'--load-extension={ext}'])
        ctx.set_default_timeout(8000)
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
        url = sw.url.replace('background.js', 'popup.html')
        site = ctx.new_page(); site.goto(BASE + '/')
        tab = sw.evaluate("async(u)=>(await chrome.tabs.query({url:u+'/*'}))[0].id", BASE)

        def abre(tab=tab):
            # A janela abre-se como página; «separador ativo» passa a ser o site, como quando se carrega no ícone.
            pg = ctx.new_page()
            pg.add_init_script(f"chrome.tabs.query = async () => [await chrome.tabs.get({tab})]; window.close = () => {{ window.__fechou = true; }};")
            pg.goto(url); pg.wait_for_timeout(500)
            return pg
        def foco(pg): return pg.evaluate("()=>{const e=document.activeElement;return e.id||e.getAttribute('aria-label')||e.tagName}")
        def axe(pg, nome):
            # O CSP da extensão não deixa juntar scripts à página: o axe corre pelo protocolo do navegador.
            pg.evaluate(AXE)
            r = pg.evaluate("async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}})).violations.map(v=>v.id+': '+v.nodes[0].html.slice(0,140))")
            exige(not r, f'acessibilidade em «{nome}»: {r}')

        # 1. Chave: Enter chega, erro ligado ao campo, sem internet não se perde nada.
        pg = abre()
        exige(foco(pg) == 'key', 'sem chave, o foco devia estar no campo da chave')
        axe(pg, 'chave')
        pg.keyboard.type('errada'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
        exige('formato certo' in pg.inner_text('#setup-error') and pg.get_attribute('#key', 'aria-invalid') == 'true', 'chave com formato errado sem aviso no campo')
        pg.fill('#key', CHAVE); pg.keyboard.press('Enter'); pg.wait_for_timeout(700)
        exige(pg.is_visible('#main') and '5 créditos' in pg.inner_text('#credits'), 'a chave certa, com Enter, não ligou')
        pg.close()

        # 2. Texto selecionado na página, com o negócio e a língua certos.
        site.bring_to_front(); site.evaluate("()=>getSelection().selectAllChildren(document.getElementById('avaliacao'))")
        pg = abre()
        exige(pg.input_value('#review') == AVALIACAO, 'não leu o texto selecionado')
        pg.select_option('#business', '2')
        axe(pg, 'avaliação')

        # 3. Fechar a janela a meio da geração não perde as respostas nem gasta outro crédito.
        estado['demora'] = 1.5
        pg.focus('#generate'); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
        exige(pg.inner_text('#generate') == 'A gerar…' and foco(pg) == 'generate', 'a gerar, o botão perdeu o foco ou não avisa')
        pg.keyboard.press('Enter'); pg.close()
        site.evaluate("()=>getSelection().removeAllRanges()")
        pg = abre(); pg.wait_for_selector('.result')
        pg.wait_for_timeout(300)
        exige(pg.locator('.result').count() == 3 and estado['geracoes'] == 1, f'respostas perdidas ou cobradas a dobrar (gerações: {estado["geracoes"]})')
        exige(estado['ultimo'] == {'reviewText': AVALIACAO, 'establishmentId': '2', 'platform': 'google_maps'}, f'pedido errado: {estado["ultimo"]}')
        exige(pg.input_value('#business') == '2' and pg.input_value('#review') == AVALIACAO, 'ao voltar, o negócio ou o texto não são os da geração')
        exige('4 créditos' in pg.inner_text('#credits'), 'créditos por atualizar')
        exige(foco(pg).startswith('Resposta 1 de 3'), f'o foco devia estar na 1.ª resposta (está em «{foco(pg)}»)')
        exige(pg.get_attribute('#resposta-1', 'lang') == 'de', 'a resposta em alemão não diz a língua')
        for b in pg.locator('.acoes button').all():
            exige(b.get_attribute('aria-label').startswith(b.inner_text()), 'o nome do botão não começa pelo texto que se vê')
        axe(pg, 'respostas')

        # 4. Inserir: vai para o campo de resposta, mesmo dentro de uma moldura e com o cursor na pesquisa.
        site.focus('#pesquisa')
        pg.get_by_role('button', name='Inserir na página: resposta 1').click(); pg.wait_for_timeout(500)
        moldura = site.frame_locator('#moldura')
        exige(moldura.locator('#resposta').input_value() == 'Vielen Dank 1.', 'não inseriu no campo de resposta da moldura')
        exige(site.input_value('#pesquisa') == '', 'escreveu a resposta na caixa de pesquisa')
        exige(pg.evaluate('()=>window.__fechou===true'), 'a janela devia fechar depois de inserir')
        # Campo já preenchido e sem cursor: não há onde escrever, e diz-se.
        site.evaluate("()=>document.getElementById('moldura').contentDocument.activeElement.blur()")
        pg.get_by_role('button', name='Inserir na página: resposta 2').click(); pg.wait_for_timeout(400)
        exige('Não encontrei o campo' in pg.inner_text('#error'), 'sem campo, devia avisar')
        pg.close()

        # 5. Outra avaliação selecionada: começa de novo, sem as respostas da anterior.
        site.evaluate("()=>{const p=document.getElementById('avaliacao');p.textContent='Muito bom.';getSelection().selectAllChildren(p)}")
        pg = abre()
        exige(pg.input_value('#review') == 'Muito bom.' and pg.locator('.result').count() == 0, 'misturou a avaliação nova com as respostas da anterior')
        # Erro do servidor: aviso, botão pronto, nada cobrado.
        estado['falha_gerar'] = 500; estado['demora'] = 0.1
        pg.click('#generate'); pg.wait_for_timeout(700)
        exige('Não foi possível gerar' in pg.inner_text('#error') and pg.inner_text('#generate').startswith('Gerar 3'), 'erro do servidor sem aviso')
        estado['falha_gerar'] = None; pg.close()

        # 6. Servidor em baixo ao abrir: a chave não se perde. Chave recusada: volta ao ecrã da chave.
        estado['falha_me'] = 503; pg = abre()
        exige(pg.is_visible('#main') and '503' in pg.inner_text('#error'), 'com o servidor em baixo pediu outra vez a chave')
        estado['falha_me'] = None; pg.click('#disconnect'); pg.wait_for_timeout(300)
        exige(pg.is_visible('#setup') and sw.evaluate("async()=>!(await chrome.storage.session.get('job')).job&&!(await chrome.storage.local.get('extensionKey')).extensionKey"), 'desligar a chave deixou dados guardados')
        pg.close()
        exige(estado['geracoes'] == 1, 'gerações a mais')

        # 7. Chave recusada a meio da geração; com outra chave (outra conta) entra-se, sem nada da conta anterior.
        def liga(pg, chave): pg.fill('#key', chave); pg.keyboard.press('Enter'); pg.wait_for_timeout(700)
        site.evaluate("()=>getSelection().removeAllRanges()")
        pg = abre(); liga(pg, CHAVE)
        pg.fill('#review', 'Avaliação da conta A.'); pg.click('#generate'); pg.wait_for_selector('.result')
        estado['falha_gerar'] = 401; pg.click('#generate'); pg.wait_for_timeout(700)
        exige(pg.is_visible('#setup'), 'chave recusada ao gerar devia pedir outra')
        estado['falha_gerar'] = None; pg.focus('#key'); liga(pg, CHAVE_B)
        exige(pg.is_visible('#main') and 'Conta B' in pg.inner_text('#business'), 'a chave nova não deixou entrar')
        exige(pg.locator('.result').count() == 0 and pg.input_value('#review') == '', 'a conta B vê a avaliação ou as respostas da conta A')
        pg.click('#disconnect'); pg.wait_for_timeout(300); liga(pg, CHAVE)
        # A geração feita com sucesso também não passa para outra conta.
        pg.fill('#review', 'Outra da conta A.'); pg.click('#generate'); pg.wait_for_selector('.result'); pg.close()
        estado['falha_me'] = 401; pg = abre(); exige(pg.is_visible('#setup'), 'chave desligada na app devia pedir outra')
        estado['falha_me'] = None; liga(pg, CHAVE_B)
        exige(pg.locator('.result').count() == 0 and 'conta A' not in pg.input_value('#review'), 'a conta B vê as respostas da conta A')
        pg.click('#disconnect'); pg.wait_for_timeout(300); liga(pg, CHAVE); pg.close()

        # 8. Duas avaliações em dois separadores: as respostas de uma não aparecem por baixo da outra.
        site2 = ctx.new_page(); site2.goto(BASE + '/?dois')
        tab2 = sw.evaluate("async(u)=>(await chrome.tabs.query({url:u}))[0].id", BASE + '/?dois')
        estado['demora'] = 1.5
        pg = abre(); pg.fill('#review', 'Avaliação um.'); pg.click('#generate'); pg.wait_for_timeout(300); pg.close()
        pg = abre(tab2); pg.fill('#review', 'Avaliação dois.')
        pg.click('#generate'); pg.wait_for_timeout(300)
        exige('para outra avaliação' in pg.inner_text('#error'), 'uma segunda geração por cima da primeira devia ser recusada')
        pg.wait_for_timeout(1800)
        exige(pg.locator('.result').count() == 0 and 'estão prontas' in pg.inner_text('#error'), 'respostas de uma avaliação por baixo de outra')
        pg.close(); pg = abre(); pg.wait_for_selector('.result'); pg.close()

        # O texto foi editado antes de gerar e continua selecionado na página: as respostas pagas têm de aparecer.
        estado['demora'] = 0.6; antes = estado['geracoes']
        site.evaluate("()=>{const p=document.getElementById('avaliacao');p.textContent='Bom, diz o João.';getSelection().selectAllChildren(p)}")
        pg = abre(); pg.fill('#review', 'Bom, diz o cliente.'); pg.click('#generate'); pg.wait_for_timeout(200); pg.close()
        pg = abre(); pg.wait_for_selector('.result'); pg.close()
        exige(estado['geracoes'] == antes + 1, 'texto editado: gerou outra vez')
        # Depois de vistas, outra avaliação no mesmo separador não traz o aviso das anteriores.
        site.evaluate("()=>{const p=document.getElementById('avaliacao');p.textContent='Terceira.';getSelection().selectAllChildren(p)}")
        pg = abre(); exige(pg.inner_text('#error') == '' and pg.locator('.result').count() == 0, 'aviso a mais numa avaliação nova'); pg.close()
        site.evaluate("()=>getSelection().removeAllRanges()")

        # 9. O Chrome para o background.js a meio: avisa em segundos, em vez de ficar 2 minutos em «A gerar…».
        estado['demora'] = 20
        pg = abre(); pg.fill('#review', 'Avaliação interrompida.'); pg.click('#generate'); pg.wait_for_timeout(500)
        cdp = ctx.browser.new_browser_cdp_session() if ctx.browser else ctx.new_cdp_session(pg)
        alvo = [t for t in cdp.send('Target.getTargets')['targetInfos'] if t['type'] == 'service_worker' and t['url'] == sw.url]
        cdp.send('Target.closeTarget', {'targetId': alvo[0]['targetId']})
        pg.wait_for_timeout(7000)
        exige('interrompida' in pg.inner_text('#error') and pg.inner_text('#generate').startswith('Gerar 3'), f'background.js parado: a janela ficou presa («{pg.inner_text("#generate")}», «{pg.inner_text("#error")}»)')
        pg.close()
        ctx.close()
    print('Extensão: 9 percursos e 3 verificações de acessibilidade, sem problemas.')

if __name__ == '__main__': main()
