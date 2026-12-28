"""Verificação automática de acessibilidade (axe-core, WCAG 2.2 A e AA + boas práticas).

Corre o axe nas páginas públicas e nos ecrãs principais da área de cliente (com dados fictícios),
em computador (1280 px) e telemóvel (390 px), e em modo escuro no computador. Sai com erro se encontrar problemas.
Uso: npm run a11y:axe   (precisa de: pip install playwright==1.63.0 && python -m playwright install chromium; a mesma versão da CI)
"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AXE = open(os.path.join(ROOT, 'node_modules/axe-core/axe.min.js')).read()
# Casos «incompletos» de contraste (gradientes, barras fixas por cima): ver contrast.js.
CONTRASTE = open(os.path.join(ROOT, 'scripts/a11y-check/contrast.js')).read()
TAGS = "['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']"
RUN = "async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:%s}});const out=r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,nodes:v.nodes.slice(0,3).map(n=>n.html.slice(0,160))}));const inc=await window.__rjContrasteIncompleto(r.incomplete);if(inc.length)out.push({id:'color-contrast (incompleto)',impact:'serious',n:inc.length,nodes:inc.slice(0,3).map(x=>x.motivo+' | '+x.html)});return out}" % TAGS
PUBLIC = ['/', '/pricing', '/about', '/terms', '/privacy', '/cookies', '/acessibilidade', '/apagar-conta', '/login', '/register', '/blog']
# Separadores que a Sofia pode abrir (MainApp: evento «sofia:navigate»).
TABS = ['overview', 'inbox', 'analytics', 'platforms', 'business-profile', 'social', 'privacy', 'pricing']
# Os outros abrem-se a carregar no botão do menu (no telemóvel, depois de abrir o menu).
# O script confirma que o ecrã ativo é o pedido antes de correr o axe (revisão do PR #155).
NAV = ['Reclamações', 'Pedir avaliações', 'Extensão de Chrome']
# Rótulos dos ecrãs que abrem com um clique, por língua (como aparecem na app; MainApp.tsx, Inbox.tsx,
# ComplaintsInbox, BillingPage, SocialProfile e utils/translations.ts). Se um mudar na app, muda aqui.
L = {
    'pt': {'nav': NAV, 'ver_passos': 'Ver passos', 'falta_passo': 'Falta 1 passo', 'nova_manual': 'Nova resposta manual',
           'perfil_contas': 'Perfil e contas', 'portal': 'Voltou da gestão da subscrição', 'retirar': 'Retirar do Google',
           'retirar_janela': 'Retirar a resposta do Google?',
           'sem_plano': {'expired': 'O seu plano terminou', 'canceled': 'Não tem um plano ativo.', 'erro': 'Não foi possível carregar o seu plano'},
           'privacidade': 'Privacidade e dados', 'voltar_planos': 'Voltar aos planos'},
    'en': {'nav': ['Complaints', 'Request reviews', 'Chrome extension'], 'ver_passos': 'Show steps', 'falta_passo': '1 step left',
           'nova_manual': 'New manual reply', 'perfil_contas': 'Profile and accounts', 'portal': "You're back from managing your subscription",
           'retirar': 'Remove from Google', 'retirar_janela': 'Remove the reply from Google?',
           'sem_plano': {'expired': 'Your plan has ended', 'canceled': 'You have no active plan.', 'erro': 'Could not load your plan'},
           'privacidade': 'Privacy and data', 'voltar_planos': 'Back to plans'},
    'es': {'nav': ['Reclamaciones', 'Pedir reseñas', 'Extensión de Chrome'], 'ver_passos': 'Ver pasos', 'falta_passo': 'Falta 1 paso',
           'nova_manual': 'Nueva respuesta manual', 'perfil_contas': 'Perfil y cuentas', 'portal': 'Ha vuelto de la gestión de la suscripción',
           'retirar': 'Retirar de Google', 'retirar_janela': '¿Retirar la respuesta de Google?',
           'sem_plano': {'expired': 'Su plan ha terminado', 'canceled': 'No tiene un plan activo.', 'erro': 'No se pudo cargar su plan'},
           'privacidade': 'Privacidad y datos', 'voltar_planos': 'Volver a los planes'},
}
# Línguas da app além do português, com o <html lang> esperado (utils/i18n-core.ts, localeOf).
LANGS = [('en', 'en-GB'), ('es', 'es-ES')]
# Nome do separador ativo no menu ([aria-current="page"], 1.ª linha) em cada língua, pela ordem de TABS.
# Prova que o separador abriu e que a app mudou mesmo de língua (revisão do PR #181).
# Se um texto do menu mudar em utils/translations, muda aqui também.
MENU = {
    'pt': ['Visão geral', 'Caixa de entrada', 'Estatísticas & SEO', 'Plataformas', 'Perfil do negócio', 'Redes sociais', 'Privacidade e dados', 'Planos & faturação'],
    'en': ['Overview', 'Inbox', 'Stats & SEO', 'Connected Apps', 'Business Profile', 'Social media', 'Privacy and data', 'Plans & Billing'],
    'es': ['Visión General', 'Inbox', 'Estadísticas & SEO', 'Plataformas', 'Perfil de Negocio', 'Redes sociales', 'Privacidad y datos', 'Planes y Facturación'],
}
# textContent e não innerText: no telemóvel o menu fechado está invisível e o innerText vem vazio.
ATIVO = "()=>{const e=document.querySelector('[aria-current=\"page\"]');return e?e.textContent.trim():null}"

def abre_menu(pg):
    # No telemóvel o menu da área de cliente está fechado atrás do botão «Abrir o menu» (MainApp.tsx).
    pg.get_by_role('button', name='Abrir o menu').first.click(); pg.wait_for_timeout(700)
    if pg.get_by_role('button', name=NAV[0]).count() == 0: raise SystemExit('O menu do telemóvel não abriu.')

def teste_menu(pg):
    # Menu do telemóvel como janela (maqueta aprovada a 16/12/2026): foco dentro, Escape, X e fundo fecham,
    # o foco volta a «Abrir o menu» e, fechado, o menu não recebe o foco do Tab.
    abrir = pg.get_by_role('button', name='Abrir o menu').first
    dentro = "()=>{const d=document.querySelector('[role=dialog][aria-modal=true]');return !!d&&d.contains(document.activeElement)}"
    no_abrir = "()=>document.activeElement&&document.activeElement.getAttribute('aria-label')==='Abrir o menu'"
    for fecho in ['Escape', 'X', 'fundo']:
        abrir.click(); pg.wait_for_timeout(500)
        if pg.get_by_role('dialog', name='Menu').count() != 1: raise SystemExit('Menu do telemóvel: não abre como janela (role=dialog, «Menu»).')
        if not pg.evaluate(dentro): raise SystemExit('Menu do telemóvel: o foco não entrou no menu.')
        pg.keyboard.press('Tab'); pg.keyboard.press('Shift+Tab'); pg.keyboard.press('Shift+Tab')
        if not pg.evaluate(dentro): raise SystemExit('Menu do telemóvel: o Tab saiu do menu.')
        if fecho == 'Escape': pg.keyboard.press('Escape')
        elif fecho == 'X': pg.get_by_role('dialog', name='Menu').get_by_role('button', name='Fechar o menu').click()
        else: pg.mouse.click(370, 400)
        pg.wait_for_timeout(500)
        if pg.get_by_role('dialog').count() != 0: raise SystemExit(f'Menu do telemóvel: não fechou com {fecho}.')
        if not pg.evaluate(no_abrir): raise SystemExit(f'Menu do telemóvel: depois de fechar com {fecho}, o foco não voltou a «Abrir o menu».')
    # Passar a computador com o menu aberto fecha-o (senão ficava janela sem fundo nem X à vista).
    abrir.click(); pg.wait_for_timeout(500)
    pg.set_viewport_size({'width': 1280, 'height': 900}); pg.wait_for_timeout(500)
    if pg.get_by_role('dialog').count() != 0: raise SystemExit('Menu do telemóvel: continua janela depois de passar a computador.')
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(500)
    pg.evaluate("()=>document.activeElement&&document.activeElement.blur()")
    for _ in range(25):
        pg.keyboard.press('Tab')
        if pg.evaluate("()=>!!document.activeElement.closest('#menu-lateral')"): raise SystemExit('Menu do telemóvel: fechado, mas o Tab entra nele.')

def abre_separador(pg, tab, query=''):
    pg.goto('http://127.0.0.1:4182/' + query, wait_until='load'); pg.wait_for_timeout(1500)
    pg.evaluate("t=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:t}}))", tab); pg.wait_for_timeout(1200)

def foco(pg):
    return pg.evaluate("()=>{const e=document.activeElement;return !e||e===document.body?'(perdido)':(e.id||e.getAttribute('aria-label')||e.textContent.trim().slice(0,60))}")

def espera_foco(pg, esperado, quando):
    pg.wait_for_timeout(700)
    atual = foco(pg)
    if esperado not in atual: raise SystemExit(f'Teclado: {quando}, o foco ficou em «{atual}» (esperado «{esperado}»).')

def teste_setas(pg):
    # Separadores e grupos de opções: um só Tab entra no grupo e as setas mudam e escolhem.
    def grupo(papel, nome, tecla, ids):
        for i, esperado in enumerate(ids):
            if i: pg.keyboard.press(tecla); pg.wait_for_timeout(500)
            g = pg.get_by_role(papel, name=nome, exact=True).first
            filho = 'tab' if papel == 'tablist' else 'radio'
            estado = 'aria-selected' if filho == 'tab' else 'aria-checked'
            sel = g.locator(f'[role={filho}][{estado}=true]')
            if sel.count() != 1 or esperado not in sel.first.inner_text(): raise SystemExit(f'Setas em «{nome}»: esperado «{esperado}» escolhido.')
            if g.locator(f'[role={filho}][tabindex="0"]').count() != 1: raise SystemExit(f'Setas em «{nome}»: o Tab tem de entrar no grupo uma só vez.')
            if i and not sel.first.evaluate('e=>e===document.activeElement'): raise SystemExit(f'Setas em «{nome}»: o foco não acompanhou.')
            if papel == 'tablist':
                p = sel.first.get_attribute('aria-controls')
                if not p or pg.locator(f'[id="{p}"][role=tabpanel]').count() != 1: raise SystemExit(f'Separador «{esperado}» sem painel ligado.')
    abre_separador(pg, 'social')
    pg.get_by_role('radio', name='Todas as redes').focus(); grupo('radiogroup', 'Redes', 'ArrowRight', ['Todas as redes', 'Escolher', 'Todas as redes'])
    pg.get_by_role('tab', name='Criar posts').focus(); grupo('tablist', 'Secções', 'ArrowRight', ['Criar posts', 'Calendário', 'Imagens', 'Perfil e contas', 'Criar posts'])
    pg.keyboard.press('End'); pg.wait_for_timeout(500); espera_foco(pg, 'social-seccao-profile', 'com End nos separadores')
    pg.keyboard.press('Home'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Menu de Natal').first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('tab', name='Instagram').focus(); grupo('tablist', 'Redes sociais', 'ArrowRight', ['Instagram', 'Facebook', 'X'])
    pg.get_by_role('button', name='Nova ideia').press('Enter'); espera_foco(pg, 'social-idea', 'depois de «Nova ideia»')
    abre_separador(pg, 'analytics'); pg.get_by_role('tab', name='Avaliações').focus(); grupo('tablist', 'Estatísticas', 'ArrowRight', ['Avaliações', 'Visibilidade na IA'])
    abre_separador(pg, 'pricing'); pg.locator('[role=tablist] [role=tab]').first.focus(); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(500)
    if pg.locator('[role=tabpanel]').count() != 1: raise SystemExit('Planos e faturação: separadores sem painel ligado.')

def teste_foco(pg, telemovel):
    # O botão usado desaparece depois da ação: o foco tem de ir para um sítio com sentido, não para o <body>.
    abre_separador(pg, 'inbox')
    if pg.get_by_text('2 de 5 estrelas').count() == 0: raise SystemExit('Caixa de entrada: as estrelas não se leem por palavras.')
    if pg.locator('button', has_text='Recomendo.').get_by_text('Sem classificação').count() != 1: raise SystemExit('Caixa de entrada: uma recomendação sem estrelas é lida como nota.')
    item = pg.locator('button', has_text='Demorou muito.').first
    item.press('Enter')
    if telemovel:
        espera_foco(pg, 'rj-avaliacao-titulo', 'ao abrir uma avaliação no telemóvel')
        pg.get_by_role('button', name='Todas as avaliações').press('Enter'); espera_foco(pg, 'rj-avaliacao-2', 'ao voltar à lista no telemóvel')
        item.press('Enter'); pg.wait_for_timeout(500)
    else:
        espera_foco(pg, 'rj-avaliacao-2', 'ao abrir uma avaliação no computador')
        if item.get_attribute('aria-current') != 'true': raise SystemExit('Caixa de entrada: a avaliação aberta não está marcada (aria-current).')
    pg.get_by_role('button', name='Editar').press('Enter'); espera_foco(pg, 'rj-editar-resposta', 'ao carregar em «Editar»')
    if pg.get_by_role('textbox', name='Texto da resposta').count() != 1: raise SystemExit('O campo de edição da resposta não tem nome.')
    pg.get_by_role('button', name='Cancelar').press('Enter'); espera_foco(pg, 'rj-editar-btn', 'ao cancelar a edição')
    pg.get_by_role('button', name='Aceitar', exact=True).press('Enter'); espera_foco(pg, 'rj-resposta', 'depois de aceitar a resposta')
    # Calendário: cancelar tira a publicação do mês; o foco vai para o nome do mês.
    abre_separador(pg, 'social'); pg.get_by_role('tab', name='Calendário').click(); pg.wait_for_timeout(700)
    if telemovel:
        # A página não pode alargar; o calendário desliza dentro da sua região, também com as setas.
        largura = pg.evaluate("()=>document.documentElement.scrollWidth")
        if largura > 390: raise SystemExit(f'Calendário no telemóvel: a página tem {largura} px (ecrã de 390).')
        r = pg.get_by_role('region', name='Calendário'); r.focus()
        for _ in range(5): pg.keyboard.press('ArrowRight')
        pg.wait_for_timeout(500)
        if r.evaluate('e=>e.scrollLeft') < 50: raise SystemExit('Calendário no telemóvel: não desliza com as setas.')
    pg.get_by_role('button', name='Instagram · Menu de Natal').press('Enter'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Cancelar agendamento').press('Enter'); espera_foco(pg, 'social-calendario-mes', 'depois de cancelar um agendamento')

def teste_tablet(pg):
    # Caixa de entrada até 1023 px: a lista ou a avaliação, e os 4 botões dentro do ecrã. Mede sem deslizar: o ecrã
    # corta o que sobra à direita (overflow-hidden), e deslizar até ao botão escondia o problema. A 1024 px, lado a lado.
    for w in (768, 820, 1023, 1024):
        pg.set_viewport_size({'width': w, 'height': 1180}); abre_separador(pg, 'inbox')
        item = pg.locator('button', has_text='Demorou muito.').first
        item.press('Enter'); pg.wait_for_timeout(700)
        if item.is_visible() != (w >= 1024): raise SystemExit(f'Caixa de entrada a {w} px: a lista devia estar ' + ('ao lado da avaliação.' if w >= 1024 else 'escondida.'))
        if w >= 1024: continue
        espera_foco(pg, 'rj-avaliacao-titulo', f'ao abrir uma avaliação a {w} px')
        for nome in ('Aceitar', 'Refazer (1/3)', 'Editar', 'Descartar'):
            b = pg.get_by_role('button', name=nome, exact=True)
            ok = b.evaluate("e=>{const r=e.getBoundingClientRect(),y=r.top+r.height/2;return r.left>=0&&r.right<=innerWidth&&[r.left+3,(r.left+r.right)/2,r.right-3].every(x=>e.contains(document.elementFromPoint(x,y)))}")
            if not ok: raise SystemExit(f'Caixa de entrada a {w} px: «{nome}» fica cortado ou tapado.')
        pg.get_by_role('button', name='Todas as avaliações').press('Enter'); espera_foco(pg, 'rj-avaliacao-2', f'ao voltar à lista a {w} px')

def teste_chave(pg):
    abre_separador(pg, 'overview'); pg.get_by_role('button', name='Extensão de Chrome').first.click(); pg.wait_for_timeout(1200)
    pg.get_by_role('button', name='Criar chave').press('Enter'); espera_foco(pg, 'chave-nova', 'depois de criar uma chave da extensão')
    pg.get_by_role('button', name='Desligar a chave que termina em a1b2').press('Enter'); espera_foco(pg, 'criar-chave', 'depois de desligar a chave')

def confirma_separador(pg, lang, tab):
    esperado = MENU[lang][TABS.index(tab)]
    atual = pg.evaluate(ATIVO)
    if not (atual or '').startswith(esperado): raise SystemExit(f'Separador «{tab}» em {lang}: o menu mostra «{atual}» (esperado «{esperado}»).')
# O site público, a área de cliente e os ecrãs sem plano estão dentro do invólucro do App.tsx, que muda de cores com o tema
# (linha «theme === 'dark' ?»); só com a classe «dark» o texto podia ficar escuro sobre escuro, o que nunca
# acontece na app. Pára se o invólucro mudar, para não voltar a medir um escuro que não existe.
DARK_APP = ("()=>{document.documentElement.classList.add('dark');"
            "const w=document.querySelector('#root > div.min-h-screen');"
            "if(!w)return false;"
            "if(w.classList.contains('bg-slate-50')&&w.classList.contains('text-slate-900')){"
            "w.classList.remove('bg-slate-50','text-slate-900');w.classList.add('bg-slate-950','text-white')}"
            "return w.classList.contains('bg-slate-950')&&w.classList.contains('text-white')}")

def escuro_app(pg):
    if not pg.evaluate(DARK_APP): raise SystemExit('Modo escuro: não encontrei o invólucro do App.tsx (#root > div.min-h-screen…).')


def serve(directory, port):
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def send_head(self):
            if not os.path.exists(self.translate_path(self.path.split('?')[0])): self.path = '/index.html'
            return super().send_head()
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=directory))
    threading.Thread(target=srv.serve_forever, daemon=True).start()

def teste_sem_piscar(ctx):
    """Abrir uma página pública não mostra pelo meio a página inicial nem «A carregar…» (28/12/2026)."""
    for path in PUBLIC + ['/terms/']:
        if path in ('/', '/login', '/register', '/pricing'): continue
        pg = ctx.new_page()
        pg.add_init_script("""window.__visto = new Set();
          new MutationObserver(() => {
            if (document.querySelector('#root #livro-reclamacoes')) window.__visto.add('página inicial');
            if (document.querySelector('#root .animate-spin')) window.__visto.add('A carregar');
          }).observe(document, { childList: true, subtree: true });""")
        pg.goto(f'http://127.0.0.1:4181{path}', wait_until='load'); pg.wait_for_timeout(1500)
        if pg.locator('#conteudo h1').count() != 1: raise SystemExit(f'{path}: a página não abriu.')
        visto = pg.evaluate('[...window.__visto]')
        if visto: raise SystemExit(f'{path}: ao abrir, apareceu pelo meio: {visto}.')
        pg.close()
    # Se o ficheiro da página não chegar, fica o HTML que já estava à vista (era um ecrã em branco).
    pg = ctx.new_page()
    pg.route('**/TermsAndConditionsPage-*.js', lambda r: r.abort())
    pg.goto('http://127.0.0.1:4181/terms', wait_until='load'); pg.wait_for_timeout(2500)
    if pg.locator('#root h1').count() != 1: raise SystemExit('/terms sem o ficheiro da página: o ecrã ficou em branco.')
    pg.close()

def check(pg, results, key):
    pg.add_script_tag(content=AXE); pg.add_script_tag(content=CONTRASTE)
    results[key] = pg.evaluate(RUN)

# Auto-teste do contrast.js: cada caso diz se a verificação de contraste tem de falhar.
# Sem contrast.js, o axe deixava todos como «incompletos» e passavam sem aviso.
PAG = '<html lang="pt"><head><title>Teste</title></head><body style="margin:0"><main><h1>Teste</h1>%s</main></body></html>'
GRAD = '<div style="background:linear-gradient(135deg,#eff6ff,#ffffff);padding:20px"><p>%s</p></div>'
AUTOTESTE = [
    ('texto claro sobre gradiente', GRAD % '<span style="color:#cbd5e1">Texto de teste</span>', True),
    ('texto escuro sobre gradiente', GRAD % '<span style="color:#1e293b">Texto de teste</span>', False),
    ('texto escuro com opacidade 0,35 sobre gradiente', GRAD % '<span style="color:#334155;opacity:.35">Texto de teste</span>', True),
    ('texto branco num cartão branco translúcido sobre gradiente escuro',
     '<div style="background:linear-gradient(#0f172a,#1e293b);padding:20px"><div style="background:rgba(255,255,255,.8);padding:10px"><span style="color:#fff">Texto de teste</span></div></div>', True),
    ('texto cinzento a meio de um gradiente de preto para branco',
     '<div style="background:linear-gradient(#000,#fff);padding:20px"><span style="color:#767676">Texto de teste</span></div>', True),
    ('texto escuro por baixo de um esbatido escuro com pointer-events: none',
     '<div style="position:relative;background:#fff;padding:20px"><span style="color:#1e293b">Texto de teste</span><div style="position:absolute;inset:0;pointer-events:none;background:linear-gradient(rgba(0,0,0,.85),rgba(0,0,0,.85))"></div></div>', True),
    ('texto escuro com uma caixa escura irmã por baixo',
     '<div style="position:relative;background:#fff;padding:20px"><div style="position:absolute;left:0;top:0;width:400px;height:80px;background:#111"></div><span style="position:relative;color:#1e293b">Texto de teste</span></div>', True),
]

def autoteste(b):
    pg = b.new_page()
    for nome, html, deve_falhar in AUTOTESTE:
        pg.set_content(PAG % html)
        r = {}; check(pg, r, 'x')
        falhou = any(v['id'].startswith('color-contrast') for v in r['x'])
        if falhou != deve_falhar: raise SystemExit(f'Auto-teste do contraste falhou («{nome}»): {r["x"]}')
    pg.close()

def ecras_de_clique(ctx, results, sfx, w, dark, lang):
    # Ecrãs da área de cliente que só abrem com um clique, numa língua (rótulos em L).
    URL = 'http://127.0.0.1:4182/' + ('' if lang == 'pt' else f'?lang={lang}')
    if w < 1280:
        # Menu da área de cliente aberto no telemóvel.
        pg = ctx.new_page(); pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1500)
        if not dark: teste_menu(pg)
        abre_menu(pg)
        if dark: escuro_app(pg); pg.wait_for_timeout(300)
        check(pg, results, f'app:menu aberto ({sfx})'); pg.close()
    for label in L[lang]['nav']:
        pg = ctx.new_page(); pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1500)
        if w < 1280: abre_menu(pg)
        pg.get_by_role('button', name=label).first.click(); pg.wait_for_timeout(1500)
        current = pg.locator('[aria-current="page"]').first.text_content()
        if label not in current: raise SystemExit(f'O botão «{label}» não abriu o ecrã (ativo: «{current}»).')
        if dark: escuro_app(pg); pg.wait_for_timeout(300)
        check(pg, results, f'app:{label} ({sfx})')
        if label == L[lang]['nav'][0]:
            # Detalhe de uma reclamação respondida («Falta 1 passo») e os passos da regra de email abertos.
            pg.get_by_text('O atendimento demorou muito.').first.click(); pg.wait_for_timeout(1200)
            steps = pg.get_by_role('button', name=L[lang]['ver_passos'])
            if steps.count(): steps.first.click(); pg.wait_for_timeout(500)
            if pg.get_by_text(L[lang]['falta_passo']).count() == 0: raise SystemExit('O detalhe da reclamação não abriu.')
            check(pg, results, f'app:Reclamações, detalhe ({sfx})')
        pg.close()
    # Janelas que só aparecem depois de um clique (revisão do PR #155: a gaveta ficava branca no escuro).
    for tab, role, button, name in [('inbox', 'button', L[lang]['nova_manual'], 'gaveta «Nova resposta manual»'), ('social', 'tab', L[lang]['perfil_contas'], 'Social «Perfil e contas»')]:
        pg = ctx.new_page(); pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1500)
        pg.evaluate("t=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:t}}))", tab); pg.wait_for_timeout(1500)
        pg.get_by_role(role, name=button).first.click(); pg.wait_for_timeout(1200)
        if dark: escuro_app(pg); pg.wait_for_timeout(300)
        check(pg, results, f'app:{name} ({sfx})'); pg.close()
    # Calendário do Social (#191) e a publicação aberta; posts de uma ideia (separadores por rede) e a janela «Agendar».
    pg = ctx.new_page(); pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1500)
    pg.evaluate("()=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:'social'}}))"); pg.wait_for_timeout(1500)
    if dark: escuro_app(pg)
    pg.locator('#social-seccao-calendar').click(); pg.wait_for_timeout(1000)
    if pg.locator('table button').count() != 2: raise SystemExit('Calendário do Social: não apareceram as 2 publicações.')
    check(pg, results, f'app:Social, calendário ({sfx})')
    pg.locator('table button').first.click(); pg.wait_for_timeout(600)
    if pg.get_by_role('dialog').count() == 0: raise SystemExit('Calendário do Social: a publicação não abriu.')
    check(pg, results, f'app:Social, publicação agendada ({sfx})')
    pg.keyboard.press('Escape'); pg.locator('#social-seccao-create').click(); pg.wait_for_timeout(500)
    pg.locator('aside button', has_text='Menu de Natal').last.click(); pg.wait_for_timeout(800)
    check(pg, results, f'app:Social, textos por rede ({sfx})')
    pg.get_by_role('button', name={'pt': 'Agendar', 'en': 'Schedule', 'es': 'Programar'}[lang], exact=True).first.click(); pg.wait_for_timeout(600)
    if pg.locator('#agendar-quando').count() == 0: raise SystemExit('A janela «Agendar publicação» não abriu.')
    check(pg, results, f'app:Social, agendar ({sfx})'); pg.close()
    # Regresso do portal do Stripe (/?portal=return): «Planos e Faturação» com o aviso.
    pg = ctx.new_page(); pg.goto(URL + ('&' if '?' in URL else '?') + 'portal=return', wait_until='load'); pg.wait_for_timeout(2500)
    if pg.get_by_text(L[lang]['portal']).count() == 0: raise SystemExit('O aviso do regresso do portal não apareceu.')
    if dark: escuro_app(pg); pg.wait_for_timeout(300)
    check(pg, results, f'app:regresso do portal ({sfx})'); pg.close()
    # Resposta publicada no Google: botão «Retirar do Google» e a janela de confirmação.
    pg = ctx.new_page(); pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1500)
    pg.evaluate("()=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:'inbox'}}))"); pg.wait_for_timeout(1500)
    # O filtro por omissão pode esconder as respondidas: tenta «Todas» se existir (só em pt; em en/es
    # a avaliação já aparece na lista sem este clique).
    todas = pg.get_by_role('button', name='Todas')
    if todas.count(): todas.first.click(); pg.wait_for_timeout(1000)
    pg.get_by_text('Muito bom, voltaremos.').first.click(); pg.wait_for_timeout(1000)
    if pg.get_by_role('button', name=L[lang]['retirar']).count() == 0: raise SystemExit('O botão «Retirar do Google» não apareceu.')
    if dark: escuro_app(pg); pg.wait_for_timeout(300)
    check(pg, results, f'app:inbox resposta publicada ({sfx})')
    pg.get_by_role('button', name=L[lang]['retirar']).first.click(); pg.wait_for_timeout(600)
    if pg.get_by_role('dialog', name=L[lang]['retirar_janela']).count() == 0: raise SystemExit('A janela de confirmação não abriu.')
    check(pg, results, f'app:inbox confirmar retirar ({sfx})'); pg.close()
    # Cada avaliação numa página nova: no telemóvel, abrir uma esconde a lista.
    for text in ['Comida excelente', 'Demorou muito', 'Têm opções sem glúten']:
        pg = ctx.new_page(); pg.goto(URL, wait_until='load'); pg.wait_for_timeout(1500)
        pg.evaluate("()=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:'inbox'}}))"); pg.wait_for_timeout(1500)
        if dark: escuro_app(pg)
        pg.get_by_text(text).first.click(); pg.wait_for_timeout(1000); check(pg, results, f'app:inbox «{text}» ({sfx})'); pg.close()

# Texto e controlos do conteúdo que passam as margens do ecrã. Mede cada um: o ecrã corta o que sobra (overflow-hidden), por isso
# a largura da página dá sempre certa. O que está dentro de uma zona que desliza na horizontal não conta.
FORA_DO_ECRA = ("()=>{const m=document.querySelector('main'),fora=[];for(const e of m.querySelectorAll('*')){"
                "if(!e.matches('button,select,input,textarea')&&![...e.childNodes].some(n=>n.nodeType===3&&n.nodeValue.trim()))continue;"
                "const r=e.getBoundingClientRect();if(!r.width||!r.height||r.left>=-1&&r.right<=innerWidth+1)continue;"
                "let p=e.parentElement;while(p!==m&&!/auto|scroll/.test(getComputedStyle(p).overflowX))p=p.parentElement;"
                "if(p===m)fora.push(`«${(e.textContent||e.id).trim().slice(0,40)}» de ${Math.round(r.left)} a ${Math.round(r.right)}`)}return fora}")

def ecras_agencia(ctx, results, sfx, w, dark):
    # Plano Agência (22/12/2026: nunca tinha sido verificado): escolha do negócio, quadro, negócios, equipa e as janelas de cada um.
    def abre(botao_menu=None):
        pg = ctx.new_page(); pg.goto('http://127.0.0.1:4182/?plano=agency', wait_until='load'); pg.wait_for_timeout(1800)
        if botao_menu:
            if w < 1280: abre_menu(pg)
            pg.locator('#menu-lateral, nav').get_by_role('button', name=botao_menu, exact=True).first.click(); pg.wait_for_timeout(1200)
        if dark: escuro_app(pg); pg.wait_for_timeout(300)
        fora = pg.evaluate(FORA_DO_ECRA)
        if fora: raise SystemExit(f'Plano Agência, «{botao_menu or "Visão geral"}» ({w} px): fora do ecrã: {"; ".join(fora[:3])}.')
        return pg
    pg = abre()
    if pg.get_by_label('Negócio:').count() != 1: raise SystemExit('Plano Agência: a escolha do negócio não tem nome.')
    check(pg, results, f'agência: visão geral ({sfx})'); pg.close()
    for menu, janela in [('Agência', 'Adicionar negócio'), ('Agência', 'Editar O Pátio'), ('Agência', 'Remover O Pátio'), ('Equipa', 'Convidar membro'), ('Equipa', 'Editar membro')]:
        pg = abre(menu)
        if f'agência: {menu} ({sfx})' not in results: check(pg, results, f'agência: {menu} ({sfx})')
        pg.get_by_role('button', name=janela).first.click(); pg.wait_for_timeout(700)
        if pg.get_by_role('dialog').count() == 0: raise SystemExit(f'Plano Agência: a janela «{janela}» não abriu.')
        check(pg, results, f'agência: janela «{janela}» ({sfx})'); pg.close()

def ecras_sem_plano(ctx, results, sfx, dark, lang):
    # Site sem plano ativo (#170, #173): janela de plano por renovar (RJ-13.7), faixa, «Privacidade e dados» e ecrã de erro.
    for estado, nome in [('expired', 'plano por renovar'), ('canceled', 'planos com faixa'), ('erro', 'erro ao carregar o plano')]:
        pg = ctx.new_page(); pg.goto(f'http://127.0.0.1:4182/app?estado={estado}', wait_until='load'); pg.wait_for_timeout(2500)
        esperado = L[lang]['sem_plano'][estado]
        if pg.get_by_text(esperado).count() == 0: raise SystemExit(f'O ecrã sem plano «{nome}» não abriu.')
        if lang != 'pt' and pg.evaluate('()=>document.documentElement.lang') != dict(LANGS)[lang]:
            raise SystemExit(f'Ecrã sem plano «{nome}» em {lang}: <html lang> não segue a língua.')
        if dark: escuro_app(pg); pg.wait_for_timeout(300)
        check(pg, results, f'sem plano: {nome} ({sfx})')
        if estado == 'canceled':
            pg.get_by_role('button', name=L[lang]['privacidade']).first.click(); pg.wait_for_timeout(1500)
            if pg.get_by_role('button', name=L[lang]['voltar_planos']).count() == 0: raise SystemExit('«Privacidade e dados» sem plano não abriu.')
            if dark: escuro_app(pg); pg.wait_for_timeout(300)
            check(pg, results, f'sem plano: Privacidade e dados ({sfx})')
        pg.close()

def teste_preferencias(ctx, w):
    # Língua e modo escuro em todas as páginas públicas, à vista e com 44 px no telemóvel (23/12/2026: não existiam lá).
    def mede(alvo, onde):
        if alvo.count() == 0: raise SystemExit(f'{onde} ({w} px): falta o controlo.')
        cx = alvo.first.bounding_box()
        if cx['x'] < 0 or cx['x'] + cx['width'] > w + 1: raise SystemExit(f'{onde} ({w} px): fora do ecrã.')
        if w < 768 and min(cx['width'], cx['height']) < 44: raise SystemExit(f"{onde} ({w} px): {cx['width']:.0f}x{cx['height']:.0f}, menos de 44.")
    for path in PUBLIC:
        pg = ctx.new_page(); pg.goto(f'http://127.0.0.1:4181{path}', wait_until='load'); pg.wait_for_timeout(1200)
        # No computador, a página inicial tem três botões (PT, EN, ES) em vez da lista.
        if w >= 768 and path in ('/', '/pricing'): pg.get_by_role('button', name='EN', exact=True).click()
        else:
            lingua = pg.get_by_label('Língua', exact=True).filter(visible=True)
            mede(lingua, f'{path}: língua'); lingua.first.select_option('en')
        pg.wait_for_timeout(200)
        if pg.evaluate('()=>document.documentElement.lang') != 'en-GB': raise SystemExit(f'{path} ({w} px): a língua não mudou.')
        escuro = pg.get_by_role('button', name='Switch to dark mode').filter(visible=True)
        mede(escuro, f'{path}: modo escuro'); escuro.first.click(); pg.wait_for_timeout(200)
        if not pg.evaluate("()=>document.documentElement.classList.contains('dark')"): raise SystemExit(f'{path} ({w} px): o modo escuro não ligou.')
        pg.close()
    pg = ctx.new_page(); pg.goto('http://127.0.0.1:4182/', wait_until='load'); pg.wait_for_timeout(1500)
    mede(pg.get_by_role('button', name='Mudar para o modo escuro').filter(visible=True), 'Área de cliente: modo escuro')
    if w < 768: abre_menu(pg)
    menu = pg.locator('#menu-lateral')
    mede(menu.get_by_role('button', name='EN', exact=True), 'Menu: língua')
    mede(menu.get_by_role('button', name='Terminar sessão'), 'Menu: terminar sessão')
    pg.close()
    # Uma ligação do próprio site e o «voltar» não repõem o português e o modo claro a quem não aceitou os cookies «Funcionais».
    pg = ctx.new_page(); pg.goto('http://127.0.0.1:4181/blog', wait_until='load'); pg.wait_for_timeout(1200)
    pg.get_by_label('Língua', exact=True).first.select_option('en'); pg.get_by_role('button', name='Switch to dark mode').first.click()
    def confirma(onde, titulo_do_blog):
        pg.wait_for_timeout(400)
        if (pg.locator('h1').text_content().strip() == 'Blog') != titulo_do_blog: raise SystemExit(f'{onde} ({w} px): não abriu a página certa.')
        if not pg.evaluate("()=>document.documentElement.lang === 'en-GB' && document.documentElement.classList.contains('dark')"): raise SystemExit(f'{onde} ({w} px): perdeu a língua ou o modo escuro.')
    pg.locator('a[href^="/blog/"]').first.click(); confirma('Artigo do blog', False)
    pg.go_back(); confirma('«Voltar» do navegador', True)
    # A barra de guardar dos cookies cabe em todas as larguras e a Sofia não a tapa.
    pg.goto('http://127.0.0.1:4181/cookies', wait_until='load'); pg.wait_for_timeout(1200); pg.get_by_label('Língua', exact=True).first.select_option('es')
    tamanho = pg.viewport_size
    for larg in (320, 360, 640, 800, 1024, 1280):
        pg.set_viewport_size({'width': larg, 'height': 800}); pg.wait_for_timeout(200)
        g, s = pg.get_by_role('button', name='Guardar preferencias').bounding_box(), pg.locator('aside button').first.bounding_box()
        if pg.evaluate('()=>document.documentElement.scrollWidth > innerWidth'): raise SystemExit(f'/cookies ({larg} px): sai do ecrã.')
        if g['x'] < s['x'] + s['width'] and s['x'] < g['x'] + g['width'] and g['y'] < s['y'] + s['height'] and s['y'] < g['y'] + g['height']: raise SystemExit(f'/cookies ({larg} px): a Sofia tapa «Guardar».')
    pg.set_viewport_size(tamanho); pg.close()

def main():
    serve('/tmp/rj-a11y-site', 4181); serve('/tmp/rj-a11y-app', 4182)
    results = {}
    with sync_playwright() as p:
        b = p.chromium.launch()
        autoteste(b)
        for w, h, dark in [(1280, 900, False), (390, 844, False), (1280, 900, True)]:
            sfx = f'{w}px' + (', escuro' if dark else '')
            ctx = b.new_context(viewport={'width': w, 'height': h}, locale='pt-PT')
            ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
            for path in PUBLIC:
                pg = ctx.new_page(); pg.goto(f'http://127.0.0.1:4181{path}', wait_until='load'); pg.wait_for_timeout(2500)
                if dark: escuro_app(pg); pg.wait_for_timeout(300)
                check(pg, results, f'{path} ({sfx})'); pg.close()
            for tab in TABS:
                pg = ctx.new_page(); pg.goto('http://127.0.0.1:4182/', wait_until='load'); pg.wait_for_timeout(1500)
                pg.evaluate("t=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:t}}))", tab)
                pg.wait_for_timeout(2000)
                confirma_separador(pg, 'pt', tab)
                if dark: escuro_app(pg); pg.wait_for_timeout(300)
                check(pg, results, f'app:{tab} ({sfx})'); pg.close()
            if not dark:
                teste_sem_piscar(ctx)
                teste_preferencias(ctx, w)
                testes = [teste_setas, lambda p: teste_foco(p, False), teste_chave, teste_tablet] if w == 1280 else [lambda p: teste_foco(p, True)]
                for f in testes: pg = ctx.new_page(); f(pg); pg.close()
            ecras_de_clique(ctx, results, sfx, w, dark, 'pt')
            ecras_sem_plano(ctx, results, sfx, dark, 'pt')
            ecras_agencia(ctx, results, sfx, w, dark)
            ctx.close()
        # Área de cliente em inglês e espanhol (computador, modo claro), separadores e ecrãs de clique: textos traduzidos têm outros
        # tamanhos e rótulos, e <html lang> tem de seguir a língua (WCAG 3.1.1).
        ctx = b.new_context(viewport={'width': 1280, 'height': 900})
        ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
        for lang, locale in LANGS:
            for tab in TABS:
                pg = ctx.new_page(); pg.goto(f'http://127.0.0.1:4182/?lang={lang}', wait_until='load'); pg.wait_for_timeout(1500)
                pg.evaluate("t=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:t}}))", tab)
                pg.wait_for_timeout(2000)
                atual = pg.evaluate('()=>document.documentElement.lang')
                if atual != locale: raise SystemExit(f'<html lang> é «{atual}» com a app em {lang} (esperado «{locale}»).')
                confirma_separador(pg, lang, tab)
                check(pg, results, f'app:{tab} ({lang})'); pg.close()
            ecras_de_clique(ctx, results, lang, 1280, False, lang)
            # Ecrãs sem plano: o App.tsx abre na língua guardada (só com consentimento «Funcionais»;
            # lib/ui-lang-store.ts). Contexto próprio, com o consentimento e a língua já guardados.
            ctx2 = b.new_context(viewport={'width': 1280, 'height': 900})
            ctx2.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
            ctx2.add_init_script(f"localStorage.setItem('cookie-consent', JSON.stringify({{essential:true,functional:true}}));localStorage.setItem('rj-lang','{lang}')")
            ecras_sem_plano(ctx2, results, lang, False, lang)
            ctx2.close()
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
