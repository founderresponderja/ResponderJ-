"""Verificação automática de acessibilidade (axe-core, WCAG 2.2 A e AA + boas práticas).

Corre o axe nas páginas públicas e nos ecrãs principais da área de cliente (com dados fictícios),
em computador (1280 px) e telemóvel (390 px), e em modo escuro no computador. Sai com erro se encontrar problemas.
Uso: npm run a11y:axe   (precisa de: pip install playwright==1.63.0 && python -m playwright install chromium; a mesma versão da CI)
"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AXE = open(os.path.join(ROOT, 'node_modules/axe-core/axe.min.js')).read()
TAGS = "['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']"
RUN = "async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:%s}});return r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,nodes:v.nodes.slice(0,3).map(n=>n.html.slice(0,160))}))}" % TAGS
PUBLIC = ['/', '/pricing', '/about', '/terms', '/privacy', '/cookies', '/acessibilidade', '/apagar-conta', '/login', '/register', '/blog']
# Separadores que a Sofia pode abrir (MainApp: evento «sofia:navigate»).
TABS = ['overview', 'inbox', 'analytics', 'platforms', 'business-profile', 'social', 'privacy', 'pricing']
# Os outros abrem-se a carregar no botão do menu (só no computador, onde o menu está à vista).
# O script confirma que o ecrã ativo é o pedido antes de correr o axe (revisão do PR #155).
NAV = ['Reclamações', 'Pedir avaliações', 'Extensão de Chrome']
NEW_MANUAL = 'Nova resposta manual'
DARK = "()=>document.documentElement.classList.add('dark')"

def serve(directory, port):
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def send_head(self):
            if not os.path.exists(self.translate_path(self.path.split('?')[0])): self.path = '/index.html'
            return super().send_head()
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=directory))
    threading.Thread(target=srv.serve_forever, daemon=True).start()

def check(pg, results, key):
    pg.add_script_tag(content=AXE)
    results[key] = pg.evaluate(RUN)

def main():
    serve('/tmp/rj-a11y-site', 4181); serve('/tmp/rj-a11y-app', 4182)
    results = {}
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h, dark in [(1280, 900, False), (390, 844, False), (1280, 900, True)]:
            sfx = f'{w}px' + (', escuro' if dark else '')
            ctx = b.new_context(viewport={'width': w, 'height': h}, locale='pt-PT')
            ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
            for path in PUBLIC:
                pg = ctx.new_page(); pg.goto(f'http://127.0.0.1:4181{path}', wait_until='load'); pg.wait_for_timeout(2500)
                if dark: pg.evaluate(DARK); pg.wait_for_timeout(300)
                check(pg, results, f'{path} ({sfx})'); pg.close()
            for tab in TABS:
                pg = ctx.new_page(); pg.goto('http://127.0.0.1:4182/', wait_until='load'); pg.wait_for_timeout(1500)
                pg.evaluate("t=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:t}}))", tab)
                pg.wait_for_timeout(2000)
                if dark: pg.evaluate(DARK); pg.wait_for_timeout(300)
                check(pg, results, f'app:{tab} ({sfx})'); pg.close()
            if w == 1280:
                for label in NAV:
                    pg = ctx.new_page(); pg.goto('http://127.0.0.1:4182/', wait_until='load'); pg.wait_for_timeout(1500)
                    pg.get_by_role('button', name=label).first.click(); pg.wait_for_timeout(1500)
                    current = pg.locator('[aria-current="page"]').first.inner_text()
                    if label not in current: raise SystemExit(f'O botão «{label}» não abriu o ecrã (ativo: «{current}»).')
                    if dark: pg.evaluate(DARK); pg.wait_for_timeout(300)
                    check(pg, results, f'app:{label} ({sfx})')
                    if label == 'Reclamações':
                        # Detalhe de uma reclamação respondida («Falta 1 passo») e os passos da regra de email abertos.
                        pg.get_by_text('O atendimento demorou muito.').first.click(); pg.wait_for_timeout(1200)
                        steps = pg.get_by_role('button', name='Ver passos')
                        if steps.count(): steps.first.click(); pg.wait_for_timeout(500)
                        if pg.get_by_text('Falta 1 passo').count() == 0: raise SystemExit('O detalhe da reclamação não abriu.')
                        check(pg, results, f'app:Reclamações, detalhe ({sfx})')
                    pg.close()
            if w == 1280:
                # Janelas que só aparecem depois de um clique (revisão do PR #155: a gaveta ficava branca no escuro).
                for tab, role, button, name in [('inbox', 'button', NEW_MANUAL, 'gaveta «Nova resposta manual»'), ('social', 'tab', 'Perfil e contas', 'Social «Perfil e contas»')]:
                    pg = ctx.new_page(); pg.goto('http://127.0.0.1:4182/', wait_until='load'); pg.wait_for_timeout(1500)
                    pg.evaluate("t=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:t}}))", tab); pg.wait_for_timeout(1500)
                    pg.get_by_role(role, name=button).first.click(); pg.wait_for_timeout(1200)
                    if dark: pg.evaluate(DARK); pg.wait_for_timeout(300)
                    check(pg, results, f'app:{name} ({sfx})'); pg.close()
            # Regresso do portal do Stripe (/?portal=return): «Planos e Faturação» com o aviso.
            pg = ctx.new_page(); pg.goto('http://127.0.0.1:4182/?portal=return', wait_until='load'); pg.wait_for_timeout(2500)
            if pg.get_by_text('Voltou da gestão da subscrição').count() == 0: raise SystemExit('O aviso do regresso do portal não apareceu.')
            if dark: pg.evaluate(DARK); pg.wait_for_timeout(300)
            check(pg, results, f'app:regresso do portal ({sfx})'); pg.close()
            # Resposta publicada no Google: botão «Retirar do Google» e a janela de confirmação.
            pg = ctx.new_page(); pg.goto('http://127.0.0.1:4182/', wait_until='load'); pg.wait_for_timeout(1500)
            pg.evaluate("()=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:'inbox'}}))"); pg.wait_for_timeout(1500)
            # O filtro por omissão pode esconder as respondidas: tenta «Todas» se existir.
            todas = pg.get_by_role('button', name='Todas')
            if todas.count(): todas.first.click(); pg.wait_for_timeout(1000)
            pg.get_by_text('Muito bom, voltaremos.').first.click(); pg.wait_for_timeout(1000)
            if pg.get_by_role('button', name='Retirar do Google').count() == 0: raise SystemExit('O botão «Retirar do Google» não apareceu.')
            if dark: pg.evaluate(DARK); pg.wait_for_timeout(300)
            check(pg, results, f'app:inbox resposta publicada ({sfx})')
            pg.get_by_role('button', name='Retirar do Google').first.click(); pg.wait_for_timeout(600)
            if pg.get_by_role('dialog', name='Retirar a resposta do Google?').count() == 0: raise SystemExit('A janela de confirmação não abriu.')
            check(pg, results, f'app:inbox confirmar retirar ({sfx})'); pg.close()
            # Cada avaliação numa página nova: no telemóvel, abrir uma esconde a lista.
            for text in ['Comida excelente', 'Demorou muito']:
                pg = ctx.new_page(); pg.goto('http://127.0.0.1:4182/', wait_until='load'); pg.wait_for_timeout(1500)
                pg.evaluate("()=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:'inbox'}}))"); pg.wait_for_timeout(1500)
                if dark: pg.evaluate(DARK)
                pg.get_by_text(text).first.click(); pg.wait_for_timeout(1000); check(pg, results, f'app:inbox «{text}» ({sfx})'); pg.close()
            # Site sem plano ativo (#170, #173): janela de fim de teste, faixa, «Privacidade e dados» e ecrã de erro.
            for estado, nome in [('expired', 'fim de teste'), ('canceled', 'planos com faixa'), ('erro', 'erro ao carregar o plano')]:
                pg = ctx.new_page(); pg.goto(f'http://127.0.0.1:4182/app?estado={estado}', wait_until='load'); pg.wait_for_timeout(2500)
                esperado = {'expired': 'O seu período gratuito terminou', 'canceled': 'Não tem um plano ativo.', 'erro': 'Não foi possível carregar o seu plano'}[estado]
                if pg.get_by_text(esperado).count() == 0: raise SystemExit(f'O ecrã sem plano «{nome}» não abriu.')
                if dark: pg.evaluate(DARK); pg.wait_for_timeout(300)
                check(pg, results, f'sem plano: {nome} ({sfx})')
                if estado == 'canceled':
                    pg.get_by_role('button', name='Privacidade e dados').first.click(); pg.wait_for_timeout(1500)
                    if pg.get_by_role('button', name='Voltar aos planos').count() == 0: raise SystemExit('«Privacidade e dados» sem plano não abriu.')
                    if dark: pg.evaluate(DARK); pg.wait_for_timeout(300)
                    check(pg, results, f'sem plano: Privacidade e dados ({sfx})')
                pg.close()
            ctx.close()
        b.close()
    bad = {k: v for k, v in results.items() if v}
    json.dump(results, open('/tmp/rj-a11y-results.json', 'w'), ensure_ascii=False, indent=1)
    print(f'{len(results)} páginas/ecrãs verificados; {len(bad)} com problemas.')
    for k, v in bad.items():
        for x in v: print(f'  {k}: {x["id"]} ({x["impact"]}, {x["n"]}) {x["nodes"][:1]}')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
