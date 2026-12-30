"""Testes E2E da área de cliente (RJ-8.1, camada A).

Corre os fluxos completos no Chromium, no site compilado, com um servidor falso em memória
(Clerk, Gemini, Google e Stripe simulados). O servidor falso guarda o estado entre pedidos, por
isso cada passo só passa se a app enviar o pedido certo e mostrar o que o servidor devolveu.

Fluxos: avaliação → resposta (Google e modo assistido), Social (gerar e agendar) e plano pago por renovar → plano Essencial → Stripe.
Uso: bash scripts/e2e/run.sh   (ou npm run e2e)
"""
import base64, functools, http.server, json, os, re, sys, threading
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright, expect

PORT = 4183
URL = f'http://127.0.0.1:{PORT}/'
NOW = datetime.now(timezone.utc).isoformat()


# Cabeçalhos de segurança das páginas em produção (vercel.json): os fluxos correm com eles, para se ver se algum parte o ecrã.
with open('vercel.json', encoding='utf-8') as f:
    CABECALHOS = [h for regra in json.load(f)['headers'] if 'has' not in regra for h in regra['headers']]
# A CSP completa está só em observação em produção. Aqui bloqueia a sério: o que ela partir aparece neste teste primeiro.
h_csp = next(h['value'] for h in CABECALHOS if h['key'] == 'Content-Security-Policy-Report-Only')
CABECALHOS = [h for h in CABECALHOS if not h['key'].startswith('Content-Security-Policy')] + [{'key': 'Content-Security-Policy', 'value': h_csp}]


def serve(directory, port):
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def end_headers(self):
            for h in CABECALHOS: self.send_header(h['key'], h['value'])
            super().end_headers()
        def send_head(self):
            if not os.path.exists(self.translate_path(self.path.split('?')[0])): self.path = '/index.html'
            return super().send_head()
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=directory))
    threading.Thread(target=srv.serve_forever, daemon=True).start()


STRIPE = 'https://checkout.stripe.com'
PLANO_ATIVO = {'role': 'customer', 'planId': 'pro', 'status': 'active', 'isTrialing': False, 'trialEndsAt': None,
               'creditsRemaining': 120, 'creditsTotal': 150, 'creditsUsedThisPeriod': 30, 'currentPeriodStart': NOW,
               'currentPeriodEnd': NOW, 'platformsConnected': 1, 'platformsLimit': 3, 'stripeCustomerId': 'cus_1',
               'stripeSubscriptionId': 'sub_1', 'capabilities': {'hasAnalytics': True}}
# Plano pago por renovar: sem plano (como em produção, o /api/billing/me devolve status «expired»).
# RJ-13.7: o Gratuito já não acaba; a janela fica para um plano pago que não foi renovado.
FIM_DE_TESTE = {'role': 'customer', 'planId': 'starter', 'status': 'expired', 'isTrialing': False, 'creditsRemaining': 0,
                'creditsTotal': 10, 'creditsUsedThisPeriod': 10, 'capabilities': {}}


# Imagem PNG de 1×1 para as imagens do Social.
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')


def review(id, platform, author, text, rating=5):
    # Dados inventados (o repositório é público).
    return {'id': id, 'platform': platform, 'external_id': f'{platform[0]}{id}', 'author_name': author, 'rating': rating,
            'review_text': text, 'language': 'pt', 'sentiment': 'positive', 'keywords': [], 'review_date': NOW,
            'external_response_text': None, 'external_response_at': None, 'created_at': NOW, 'response_id': None,
            'response_text': None, 'is_published': None, 'published_at': None, 'approval_status': None,
            'attempts_count': 0, 'response_tone': None, 'response_language': None, 'establishment_id': 1,
            'establishment_name': 'O Pátio'}


class FakeBackend:
    """Servidor falso: responde aos pedidos /api/ e regista os que mudam o estado."""

    def __init__(self, reviews, billing=None):
        self.reviews = {r['id']: r for r in reviews}
        self.billing = dict(billing or PLANO_ATIVO)
        self.calls = []          # (método, caminho, corpo) dos pedidos que mudam o estado
        self.unknown = set()     # pedidos sem resposta própria (devolvem [])
        self.next_response_id = 101
        self.agenda = []          # publicações agendadas (calendário do Social)
        self.geracoes = 3         # gerações do Social já usadas este mês
        self.historico = [{'id': 7, 'idea': 'Menu de Ano Novo', 'tone': 'warm', 'language': 'pt', 'createdAt': NOW,
                           'drafts': [{'platform': 'instagram', 'label': 'Instagram', 'content': 'Começamos 2027 com um menu especial!'}]}]
        self.equipa = []          # membros da equipa do plano Agência
        self.falhas = {}          # caminho -> (código, corpo): o próximo pedido a esse caminho falha uma vez
        self.inbox_queries = []   # parâmetros dos pedidos à Caixa de entrada
        self.clientes = []        # negócios do plano Agência
        self.ligado = None        # negócio com o Google ligado
        self.locais = []          # locais da conta Google, quando há vários por escolher
        self.local = None         # o escolhido

    def by_response(self, response_id):
        return next(r for r in self.reviews.values() if r['response_id'] == response_id)

    def handle(self, method, path, body, query=''):
        if method != 'GET':
            self.calls.append((method, path, body))
        if path == '/api/generate-response' and method == 'POST':
            r = self.reviews[body['reviewId']]
            r.update(response_id=self.next_response_id, response_text=f"Obrigado pela visita, {r['author_name'].split()[0]}!",
                     approval_status='pending', attempts_count=1)
            self.next_response_id += 1
            return {'id': r['response_id'], 'responseText': r['response_text'], 'approvalStatus': 'pending', 'attemptsCount': 1}
        m = re.fullmatch(r'/api/responses/(\d+)/accept', path)
        if m and method == 'POST':
            r = self.by_response(int(m.group(1)))
            edited = bool(body and body.get('responseText'))
            if edited: r['response_text'] = body['responseText']
            r['approval_status'] = 'edited' if edited else 'approved'
            return {'id': r['response_id'], 'approvalStatus': r['approval_status']}
        m = re.fullmatch(r'/api/inbox/(\d+)/publish', path)
        if m and method == 'POST':
            r = self.reviews[int(m.group(1))]
            assert body['responseId'] == r['response_id'], f'publish com responseId errado: {body}'
            r.update(is_published=True, published_at=NOW)
            return {'ok': True}
        if path == '/api/platforms/finish' and self.locais:
            return {'platform': 'google', 'status': 'choose_location', 'establishmentId': 11}
        if path == '/api/platforms/status' and self.locais:
            return {'google': {'connected': True, 'status': 'connected', 'pageName': self.local} if self.local
                    else {'connected': False, 'status': 'pending_location', 'pages': self.locais}}
        if path == '/api/platforms/google/select-location':
            self.local = next(l['name'] for l in self.locais if l['id'] == body['locationId'])
            return {'connected': True, 'pageName': self.local}
        if path == '/api/platforms/finish' and method == 'POST':
            self.ligado = 11
            return {'platform': 'google', 'status': 'connected', 'establishmentId': 11}
        if path == '/api/platforms/status' and self.clientes:  # Agência: cada negócio tem as suas ligações
            return {'google': {'connected': query == f'establishmentId={self.ligado}', 'status': 'connected'}}
        if path == '/api/platforms/sync/google':
            self.calls.append((method, path, query))
            return {'ok': True, 'imported': 2}
        if path == '/api/agency/clients' and self.clientes:
            return self.clientes
        if path == '/api/agency/members' and self.equipa:
            return self.equipa
        m = re.fullmatch(r'/api/agency/members/(\d+)', path)
        if m and method == 'PATCH':
            p = next(x for x in self.equipa if x['id'] == int(m.group(1))); p.update(body)
            return p
        if path == '/api/social/schedule' and method == 'POST':
            post = {'id': len(self.agenda) + 1, 'platform': body['platform'], 'text': body['text'], 'imageUrl': None,
                    'scheduledFor': body['scheduledFor'], 'status': 'agendado', 'establishmentId': body.get('establishmentId')}
            self.agenda.append(post)
            return post
        if path == '/api/social/schedule' and method == 'GET':
            return {'items': [p for p in self.agenda if p['status'] != 'cancelado']}
        m = re.fullmatch(r'/api/social/schedule/(\d+)', path)
        if m and method == 'PATCH':
            p = next(x for x in self.agenda if x['id'] == int(m.group(1)))
            p['status'] = body['action']
            return p
        if path == '/api/social/history':
            return self.historico
        if path == '/api/social/usage':
            return {'used': self.geracoes, 'limit': 60, 'remaining': 60 - self.geracoes, 'periodStart': NOW}
        if path == '/api/social/generate' and method == 'POST':
            self.geracoes += 1
            nomes = {'instagram': 'Instagram', 'facebook': 'Facebook', 'linkedin': 'LinkedIn', 'twitter': 'X', 'tiktok': 'TikTok'}
            drafts = [{'platform': p, 'label': nomes[p], 'content': f"{body['idea']} ({nomes[p]})", 'imagePrompt': 'mesa de Natal posta',
                       'imageDescription': 'Uma mesa de Natal', 'aspectRatio': '1:1', 'truncated': False} for p in body['platforms']]
            item = {'id': 20 + self.geracoes, 'idea': body['idea'], 'tone': body['tone'], 'language': body['language'], 'createdAt': NOW, 'drafts': drafts, 'media': []}
            self.historico = [item] + self.historico
            return item
        if path == '/api/social/image' and method == 'POST':
            self.geracoes += 1
            return {'id': 501, 'imageUrl': '/api/social/images/501?u=1&e=1&s=teste', 'altText': 'Mesa de Natal com velas'}
        if path == '/api/social/translate' and method == 'POST':
            return {'text': 'Christmas menu until the 24th'}
        if path == '/api/billing/portal' and method == 'POST':
            return {'url': f'{STRIPE}/p/portal_e2e'}
        if path == '/api/billing/create-checkout-session' and method == 'POST':
            return {'url': f"{STRIPE}/c/pay/cs_test_e2e_{body['planId']}"}
        if path == '/api/billing/me':
            return self.billing
        if path.startswith('/api/inbox') and method == 'GET':
            self.inbox_queries.append(query)
        if path.startswith('/api/inbox'):
            items = [r for r in self.reviews.values() if not self.clientes or f"establishmentId={r['establishment_id']}" in query]
            return {'items': items, 'page': 1, 'pageSize': 20, 'total': len(items)}
        fixed = [
            ('/api/account/preferences', {'emailNotifications': True}),
            ('/api/consents/status', {'pending': [], 'versions': {}}),
            ('/api/social/profile', {'establishmentId': None, 'base': {}, 'own': None, 'business': {}, 'effective': {}, 'sources': {}}),
            ('/api/platforms/status', {'platforms': [{'platform': 'google', 'connected': True, 'lastSyncAt': NOW}], 'connections': []}),
            ('/api/business-profile', {'id': 1, 'name': 'O Pátio', 'businessType': 'restaurant', 'city': 'Lisboa'}),
            ('/api/establishments', [{'id': 1, 'name': 'O Pátio'}]),
            ('/api/analytics', {'totalReviews': 2, 'averageRating': 5, 'responseRate': 0, 'ratingDistribution': [], 'trend': [], 'platforms': []}),
            ('/api/user', {'id': 1, 'email': 'ana@exemplo.pt', 'firstName': 'Ana', 'subscriptionPlan': 'pro', 'credits': 100, 'role': 'customer'}),
            ('/api/me', {'id': 1, 'email': 'ana@exemplo.pt', 'firstName': 'Ana', 'role': 'customer'}),
        ]
        for prefix, data in fixed:
            if path.startswith(prefix): return data
        if method == 'GET': self.unknown.add(path)
        return []

    def route(self, route):
        req = route.request
        path = req.url.split('://', 1)[1].split('/', 1)[1].split('?')[0]
        path = '/' + path
        if path == '/api/social/images/501':
            return route.fulfill(status=200, content_type='image/png', body=PNG)
        try:
            body = req.post_data_json if req.post_data else None
        except Exception:
            body = None
        query = req.url.split('?', 1)[1] if '?' in req.url else ''
        if req.method == 'POST' and path in self.falhas:
            self.calls.append((req.method, path, body))
            status, erro = self.falhas.pop(path)
            return route.fulfill(status=status, content_type='application/json', body=json.dumps(erro))
        data = self.handle(req.method, path, body, query)
        route.fulfill(status=200, content_type='application/json', body=json.dumps(data))


def publicacoes(b):
    """Pedidos de publicação feitos até agora (tem de haver exatamente um, nunca a dobrar)."""
    return [c for c in b.calls if c[1].endswith('/publish')]


def abre_separador(pg, tab):
    pg.evaluate("(tab)=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab}}))", tab)


def abre_caixa(pg):
    abre_separador(pg, 'inbox')


def nova_pagina(browser, backend, url=URL, caixa=True, timezone=None, telemovel=False):
    ecra = dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True) if telemovel else dict(viewport={'width': 1280, 'height': 900})
    ctx = browser.new_context(**ecra, locale='pt-PT', **({'timezone_id': timezone} if timezone else {}))
    pg = ctx.new_page()
    erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.on('console', lambda m: 'Content Security Policy' in m.text and erros.append(m.text))
    pg.clock.install()  # o «Publicar» espera 30 s (para dar tempo a anular): o relógio falso salta essa espera
    # Sem rede para fora: o resto (imagens, letras) fica vazio,
    # para os testes não dependerem de serviços externos nem falharem quando estão em baixo.
    pg.route(re.compile(r'^https?://(?!127\.0\.0\.1)'), lambda r: r.fulfill(status=204, body=''))
    # O pagamento abre a página do Stripe: o script deles (e os cookies que põe) não pode voltar ao site.
    pg.on('request', lambda r: 'js.stripe.com' in r.url and erros.append(f'pediu {r.url}'))
    pg.route('**/api/**', backend.route)
    pg.goto(url, wait_until='load')
    if caixa: abre_caixa(pg)
    return ctx, pg, erros


def stripe_falso(pg):
    """Checkout do Stripe simulado: uma página com «Pagar» e «Voltar». «Pagar» faz o que o webhook do Stripe
    faria (ativa o plano no servidor falso) e volta à app pelo success_url de server/routes/billing.ts;
    «Voltar» usa o cancel_url."""
    # Os endereços de regresso copiam o success_url e o cancel_url de server/routes/billing.ts
    # (`/?checkout=success&session_id=…` e `/?checkout=cancelled`): se lá mudarem, mudar aqui também.
    visitas = []
    def handler(route):
        visitas.append(route.request.url)
        route.fulfill(status=200, content_type='text/html', body=(
            '<!doctype html><html lang="pt"><title>Stripe Checkout (teste)</title><body>'
            f'<a href="{URL}?app=completa&checkout=success&session_id=cs_test_e2e">Pagar</a> '
            f'<a href="{URL}?app=completa&checkout=cancelled">Voltar</a></body></html>'))
    pg.route(f'{STRIPE}/**', handler)
    return visitas


def fluxo_google(browser):
    """Avaliação do Google → Responder com IA → Editar → Aceitar editado → Publicar → (30 s) → Publicada."""
    b = FakeBackend([review(1, 'google', 'Joana Lopes', 'Comida ótima e atendimento rápido.')])
    ctx, pg, erros = nova_pagina(browser, b)
    pg.get_by_role('button', name=re.compile('Joana Lopes')).first.click()
    pg.get_by_role('button', name='Responder com IA').click()
    expect(pg.get_by_text('Obrigado pela visita, Joana!')).to_be_visible()
    assert ('POST', '/api/generate-response') in [(m, p) for m, p, _ in b.calls], 'não pediu a resposta à IA'
    gen = next(c for c in b.calls if c[1] == '/api/generate-response')[2]
    assert gen['reviewId'] == 1 and gen['originalMessage'] == 'Comida ótima e atendimento rápido.', gen

    pg.get_by_role('button', name='Editar').click()
    texto = 'Obrigado, Joana! Até breve no Pátio.'
    pg.locator('textarea').fill(texto)
    pg.get_by_role('button', name='Aceitar editado').click()
    expect(pg.get_by_text('Resposta editada e aceite')).to_be_visible()
    assert ('POST', '/api/responses/101/accept', {'responseText': texto}) in b.calls, b.calls

    pg.get_by_role('button', name='Publicar resposta no Google').click()
    expect(pg.get_by_text('A publicar em 30 segundos...')).to_be_visible()
    # Aos 29 s ainda não pode ter publicado (a pessoa tem 30 s para anular); só depois dos 30 s.
    pg.clock.fast_forward(29_000)
    pg.wait_for_timeout(300)
    assert not publicacoes(b), 'publicou antes dos 30 s'
    pg.clock.fast_forward(2_000)
    expect(pg.get_by_text('Publicada no Google').first).to_be_visible()
    assert publicacoes(b) == [('POST', '/api/inbox/1/publish', {'responseId': 101})], b.calls
    assert b.reviews[1]['is_published'] and b.reviews[1]['response_text'] == texto
    ctx.close()
    return erros, b.unknown


def fluxo_publicar_sem_perder(browser):
    """Computador: publicar duas seguidas, desfazer, ir a outro separador, sair da Caixa de entrada e voltar, e fechar a
    página antes dos 30 s. Telemóvel: trocar de app. Nenhuma resposta se perde nem sai a dobrar."""
    nomes = {1: 'Joana Lopes', 5: 'Pedro Neves', 6: 'Rita Sousa', 7: 'Rui Dias'}
    b = FakeBackend([review(i, 'google', nome, 'Comida ótima.') for i, nome in nomes.items()])
    ctx, pg, erros = nova_pagina(browser, b)
    def abre(i): pg.get_by_role('button', name=re.compile(nomes[i])).first.click()
    def esconde(): pg.evaluate("()=>{Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'))}")
    def publica(i):
        abre(i)
        pg.get_by_role('button', name='Publicar resposta no Google').click()
        expect(pg.get_by_text('A publicar em 30 segundos...').first).to_be_visible()
    def publicadas(espera):
        for _ in range(50):
            if len(publicacoes(b)) >= len(espera): break
            pg.wait_for_timeout(100)
        assert [int(c[1].split('/')[3]) for c in publicacoes(b)] == espera, publicacoes(b)
    for i, nome in nomes.items():
        abre(i)
        pg.get_by_role('button', name='Responder com IA').click()
        pg.get_by_role('button', name='Aceitar', exact=True).click()
        expect(pg.get_by_role('button', name='Publicar resposta no Google')).to_be_visible()
    publica(1)
    primeiro_aviso = pg.locator('[data-sonner-toast]').first.element_handle()
    publica(5)
    publicadas([1])  # a primeira sai logo que se publica a segunda (antes era cancelada sem aviso)
    # Durante um instante há dois avisos: espera que o da primeira saia da página antes de contar os que ficam.
    pg.wait_for_function('(aviso) => !aviso.isConnected', arg=primeiro_aviso)
    expect(pg.get_by_role('button', name='Desfazer')).to_have_count(1)
    pg.get_by_role('button', name='Desfazer').click()
    pg.clock.fast_forward(40_000); pg.wait_for_timeout(300)
    publicadas([1])  # desfeita: não sai
    publica(5)
    esconde(); pg.clock.fast_forward(5_000); pg.wait_for_timeout(300)
    publicadas([1])  # no computador, ir ver a avaliação noutro separador não publica nem tira o «Desfazer»
    expect(pg.get_by_role('button', name='Desfazer')).to_have_count(1)
    pg.evaluate("()=>{delete document.visibilityState}")
    abre_separador(pg, 'overview')
    expect(pg.get_by_role('button', name=re.compile(nomes[5]))).to_have_count(0)
    abre_caixa(pg); abre(5)
    expect(pg.get_by_role('button', name='Publicar resposta no Google')).to_be_disabled()  # voltou: a mesma resposta continua à espera
    pg.clock.fast_forward(26_000)
    expect(pg.get_by_text('Publicada no Google').first).to_be_visible()  # e a lista atualiza-se quando sai
    publicadas([1, 5])
    publica(6)
    pg.evaluate("()=>window.dispatchEvent(new PageTransitionEvent('pagehide'))")
    publicadas([1, 5, 6])  # fechar a página: sai logo
    pg.clock.fast_forward(40_000); pg.wait_for_timeout(300)
    publicadas([1, 5, 6])  # e nenhuma sai a dobrar
    ctx.close()

    ctx, pg, outros = nova_pagina(browser, b, telemovel=True)
    publica(7); esconde()
    publicadas([1, 5, 6, 7])  # telemóvel: trocar de app ou bloquear o ecrã para o temporizador, por isso sai logo
    ctx.close()
    return erros + outros, b.unknown


def fluxo_agencia_troca(browser):
    """Agência: publicar e escolher outro cliente antes dos 30 s. A resposta sai e a lista continua a ser a do cliente escolhido."""
    aceite = {'response_id': 101, 'response_text': 'Obrigado!', 'approval_status': 'approved', 'attempts_count': 1, 'is_published': False}
    b = FakeBackend([{**review(1, 'google', 'Joana Lopes', 'Ótimo.'), 'establishment_id': 10, **aceite},
                     {**review(2, 'google', 'Pedro Neves', 'Bom.'), 'establishment_id': 11}],
                    billing=dict(PLANO_ATIVO, planId='agency', capabilities={'hasAnalytics': True, 'hasClientManagement': True}))
    b.clientes = [{'id': 10, 'name': 'Cliente Um'}, {'id': 11, 'name': 'Cliente Dois'}]
    ctx, pg, erros = nova_pagina(browser, b, caixa=False)
    escolha = pg.locator('select').first
    escolha.select_option('10'); abre_caixa(pg)
    pg.get_by_role('button', name=re.compile('Joana Lopes')).first.click()
    pg.get_by_role('button', name='Publicar resposta no Google').click()
    escolha.select_option('11')
    expect(pg.get_by_role('button', name=re.compile('Pedro Neves')).first).to_be_visible()
    pg.clock.fast_forward(31_000); pg.wait_for_timeout(500)
    assert [c[1] for c in publicacoes(b)] == ['/api/inbox/1/publish'], b.calls
    expect(pg.get_by_role('button', name=re.compile('Pedro Neves')).first).to_be_visible()
    expect(pg.get_by_role('button', name=re.compile('Joana Lopes'))).to_have_count(0)
    ctx.close()
    return erros, b.unknown


def fluxo_agencia_equipa(browser):
    """Agência: suspender um membro da equipa cheia liberta um lugar. O dono não tem o botão de editar."""
    pessoa = lambda id, nome, email, **mais: {'id': id, 'userId': id, 'role': 'member', 'status': 'active', 'joinedAt': NOW, 'canEdit': True,
                                              'user': {'id': id, 'firstName': nome, 'lastName': 'Matos', 'email': email}, **mais}
    b = FakeBackend([], billing=dict(PLANO_ATIVO, planId='agency', capabilities={'hasAnalytics': True, 'hasClientManagement': True}))
    b.clientes = [{'id': 10, 'name': 'Cliente Um'}]
    b.equipa = [pessoa(1, 'Ana', 'ana@exemplo.pt', role='admin', canEdit=False), pessoa(2, 'Rui', 'rui@exemplo.pt')] + [
        pessoa(n, nome, f'{nome.lower()}@exemplo.pt') for n, nome in ((3, 'Eva'), (4, 'Tiago'), (5, 'Marta'))]
    ctx, pg, erros = nova_pagina(browser, b, caixa=False)
    pg.get_by_role('button', name='Equipa', exact=True).first.click()
    expect(pg.get_by_role('button', name=re.compile('^Editar membro'))).to_have_count(4)
    expect(pg.get_by_role('button', name='Convidar membro')).to_be_disabled()
    pg.get_by_role('button', name='Editar membro: Rui Matos').click()
    janela = pg.get_by_role('dialog', name='Editar membro')
    expect(janela.get_by_label('Acesso')).to_have_value('active')
    janela.get_by_label('Acesso').select_option('suspended')
    janela.get_by_role('button', name='Guardar').click()
    expect(janela).to_have_count(0)
    expect(pg.get_by_text('Suspenso', exact=True)).to_be_visible()
    expect(pg.get_by_role('button', name='Convidar membro')).to_be_enabled()
    # Só vai o que se mudou: a função podia ter sido alterada entretanto por outra pessoa.
    assert [c for c in b.calls if 'members' in c[1]] == [('PATCH', '/api/agency/members/2', {'status': 'suspended'})], b.calls
    ctx.close()
    return erros, b.unknown


def fluxo_ligar_google(browser):
    """Regresso da autorização do Google: abre Plataformas, conclui a ligação com a sessão, diz que ligou e importa logo as
    avaliações do negócio que se ligou. O link do lembrete do Social abre o calendário."""
    b = FakeBackend([])
    ctx, pg, erros = nova_pagina(browser, b, url=f'{URL}?app=completa&platformConnect=google&status=finish&ticket={"a1" * 32}', caixa=False)
    expect(pg.get_by_text('Google ligado. A importar as avaliações…')).to_be_visible()
    expect(pg.get_by_text('Sincronização do Google concluída.')).to_be_visible()
    assert [c for c in b.calls if c[1].endswith('/finish')] == [('POST', '/api/platforms/finish', {'ticket': 'a1' * 32})], b.calls
    assert [c for c in b.calls if c[1].endswith('/sync/google')] == [('GET', '/api/platforms/sync/google', 'establishmentId=11')], b.calls
    assert pg.url.endswith('/?app=completa'), pg.url
    ctx.close()
    # Agência com o segundo negócio escolhido: o cartão passa logo a «Desligar» (ficava em «Ligar» até trocar de negócio).
    a = FakeBackend([], billing=dict(PLANO_ATIVO, planId='agency', capabilities={'hasAnalytics': True, 'hasClientManagement': True}))
    a.clientes = [{'id': 10, 'name': 'Cliente Um'}, {'id': 11, 'name': 'Cliente Dois'}]
    ctx, pg, agencia = nova_pagina(browser, a, caixa=False)
    pg.locator('select').first.select_option('11')
    pg.goto(f'{URL}?app=completa&platformConnect=google&status=finish&ticket={"b2" * 32}')
    expect(pg.get_by_text('Google ligado. A importar as avaliações…')).to_be_visible()
    expect(pg.get_by_role('button', name='Desligar').first).to_be_visible()
    # Desligar e trocar logo de negócio: quando a resposta chega, o cartão continua a ser o do negócio escolhido.
    por_responder = []
    pg.route('**/api/platforms/disconnect/**', lambda r: por_responder.append(r))
    pg.get_by_role('button', name='Desligar').first.click()
    pg.locator('select').first.select_option('10')
    expect(pg.get_by_role('button', name='Desligar')).to_have_count(0)
    with pg.expect_response(re.compile('/api/platforms/status')):
        por_responder[0].fulfill(status=200, content_type='application/json', body='{}')
    pg.wait_for_timeout(300)
    expect(pg.get_by_role('button', name='Desligar')).to_have_count(0)
    ctx.close()
    erros += agencia
    ctx, pg, outros = nova_pagina(browser, b, url=f'{URL}?app=completa&social=calendario', caixa=False)
    expect(pg.get_by_role('tab', name='Calendário', selected=True).or_(pg.get_by_role('button', name='Calendário', pressed=True)).first).to_be_visible()
    ctx.close()
    return erros + outros, b.unknown


def fluxo_escolher_local(browser):
    """Conta Google com vários locais: pergunta qual é o deste negócio, não deixa escolher um já usado noutro, e só depois
    importa as avaliações."""
    b = FakeBackend([])
    b.locais = [{'id': 'accounts/1/locations/1', 'name': 'O Pátio · Cais do Sodré'},
                {'id': 'accounts/1/locations/2', 'name': 'O Pátio · Belém', 'usedBy': 'A Horta'}]
    ctx, pg, erros = nova_pagina(browser, b, url=f'{URL}?app=completa&platformConnect=google&status=finish&ticket={"c3" * 32}', caixa=False)
    expect(pg.get_by_text('Esta conta do Google tem vários locais. Escolha o deste negócio.')).to_be_visible()
    lista = pg.get_by_role('combobox', name='Escolha o local')
    expect(lista.locator('option')).to_have_text(['Local…', 'O Pátio · Cais do Sodré', 'O Pátio · Belém (já ligado a A Horta)', 'Usar outra conta…'])
    expect(lista.locator('option').nth(2)).to_be_disabled()
    pg.get_by_role('button', name='Sincronizar Google').click()
    expect(pg.get_by_text('Escolha o local do Google deste negócio para sincronizar as avaliações.').first).to_be_visible()
    assert not [c for c in b.calls if c[1].endswith('/sync/google')], b.calls
    lista.select_option('accounts/1/locations/1')
    expect(pg.get_by_text('Ligado: O Pátio · Cais do Sodré')).to_be_visible()
    expect(pg.get_by_text('Sincronização do Google concluída.')).to_be_visible()
    escolha = [c for c in b.calls if c[1].endswith('/select-location')]
    assert [c[2]['locationId'] for c in escolha] == ['accounts/1/locations/1'], b.calls
    assert len([c for c in b.calls if c[1].endswith('/sync/google')]) == 1, b.calls
    ctx.close()
    return erros, b.unknown


def fluxo_assistido(browser):
    """Avaliação do TripAdvisor (modo assistido) → Responder com IA → Aceitar → «Já publiquei»."""
    b = FakeBackend([review(2, 'tripadvisor', 'Pedro Neves', 'Vista bonita, voltarei.'), review(4, 'uber_eats', 'Marta Reis', 'Chegou quente.')])
    ctx, pg, erros = nova_pagina(browser, b)
    # O nome de cada plataforma, nunca o código interno («uber_eats»): na lista, no filtro e no formulário.
    expect(pg.get_by_role('button', name=re.compile('Marta Reis')).first).to_contain_text('Uber Eats')
    nomes = ['Google', 'TripAdvisor', 'Booking.com', 'TheFork', 'Airbnb', 'Facebook', 'Instagram', 'Yelp', 'Uber Eats', 'Expedia']
    expect(pg.get_by_role('combobox', name='Plataforma').locator('option')).to_have_text([re.compile('Todas'), *nomes])
    pg.get_by_role('button', name=re.compile('Pedro Neves')).first.click()
    pg.get_by_role('button', name='Responder com IA').click()
    expect(pg.get_by_text('Obrigado pela visita, Pedro!')).to_be_visible()
    pg.get_by_role('button', name='Aceitar', exact=True).click()
    expect(pg.get_by_text('Resposta aceite')).to_be_visible()
    assert ('POST', '/api/responses/101/accept', None) in b.calls, b.calls
    # Sem API do TripAdvisor: em vez de «Publicar» aparecem «Copiar resposta e abrir» e «Já publiquei».
    expect(pg.get_by_role('button', name='Copiar resposta e abrir TripAdvisor')).to_be_visible()
    expect(pg.get_by_role('button', name=re.compile('Publicar resposta'))).to_have_count(0)
    pg.get_by_role('button', name='Já publiquei').click()
    expect(pg.get_by_role('button', name='Já publiquei')).to_have_count(0)
    assert publicacoes(b) == [('POST', '/api/inbox/2/publish', {'responseId': 101, 'manual': True})], b.calls
    assert b.reviews[2]['is_published']
    ctx.close()
    return erros, b.unknown


def fluxo_plano(browser):
    """Plano pago por renovar → «Mudar para Essencial» → Stripe (teste) → «Pagar» → volta à app com o plano ativo."""
    b = FakeBackend([review(3, 'google', 'Rita Sousa', 'Excelente.')], billing=FIM_DE_TESTE)
    ctx, pg, erros = nova_pagina(browser, b, url=URL + '?app=completa', caixa=False)
    visitas = stripe_falso(pg)
    janela = pg.get_by_role('dialog', name='O seu plano terminou')
    expect(janela).to_be_visible()
    janela.get_by_role('button', name='Mudar para Essencial').click()
    pg.wait_for_url(f'{STRIPE}/**')
    assert [c for c in b.calls if c[1] == '/api/billing/create-checkout-session'] == \
        [('POST', '/api/billing/create-checkout-session', {'planId': 'starter'})], b.calls
    assert visitas == [f'{STRIPE}/c/pay/cs_test_e2e_starter'], visitas
    pg.get_by_role('link', name='Pagar').click()
    pg.wait_for_url(re.compile(r'127\.0\.0\.1'))
    # Como no Stripe real, a pessoa volta antes de o webhook ativar o plano: a app ainda vê o plano expirado...
    expect(janela).to_be_visible()
    # ...e o webhook chega depois. A app tem de voltar a perguntar (de 2 em 2 s) até ver o plano ativo.
    b.billing = dict(PLANO_ATIVO, planId='starter', isTrialing=False)
    pg.clock.fast_forward(2_500)
    expect(pg.get_by_role('button', name='Caixa de entrada').first).to_be_visible(timeout=10_000)
    expect(pg.get_by_text('O seu plano terminou')).to_have_count(0)
    expect(pg.get_by_text('Não tem um plano ativo.', exact=False)).to_have_count(0)
    # A app limpa o checkout=success e o session_id do endereço (não ficam no histórico nem num favorito).
    assert 'checkout=' not in pg.url and 'session_id' not in pg.url, pg.url
    ctx.close()
    return erros, b.unknown


def fluxo_plano_cancelado(browser):
    """Plano pago por renovar → Stripe → «Voltar» → a app avisa que o pagamento foi cancelado e continua sem plano."""
    b = FakeBackend([], billing=FIM_DE_TESTE)
    ctx, pg, erros = nova_pagina(browser, b, url=URL + '?app=completa', caixa=False)
    stripe_falso(pg)
    pg.get_by_role('button', name='Mudar para Essencial').click()
    pg.wait_for_url(f'{STRIPE}/**')
    pg.get_by_role('link', name='Voltar').click()
    pg.wait_for_url(re.compile(r'127\.0\.0\.1'))
    # O aviso tem de estar dentro da janela de fim de teste (por trás dela ninguém o via) e ser lido pelo leitor de ecrã.
    janela = pg.get_by_role('dialog', name='O seu plano terminou')
    expect(janela).to_be_visible()
    expect(janela.get_by_role('alert')).to_have_text('Pagamento cancelado. Pode tentar outra vez quando quiser.')
    expect(pg.get_by_text('Pagamento cancelado. Pode tentar outra vez quando quiser.')).to_have_count(1)
    expect(pg.get_by_role('button', name='Caixa de entrada')).to_have_count(0)
    assert 'checkout=' not in pg.url, pg.url
    ctx.close()
    return erros, b.unknown


def fluxo_social_gerar(browser):
    """Social: ideia e redes → a IA falha → «Tentar outra vez» → textos → traduzir → imagem → contador e histórico."""
    b = FakeBackend([])
    ctx, pg, erros = nova_pagina(browser, b, caixa=False, timezone='Europe/Lisbon')
    pg.evaluate("()=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:'social'}}))")
    expect(pg.get_by_text('3 de 60')).to_be_visible()
    gerar = pg.get_by_role('button', name=re.compile('^Gerar textos'))
    expect(gerar).to_be_disabled()  # sem ideia não há pedido
    pg.locator('#social-idea').fill('Menu de Natal até dia 24')
    pg.get_by_role('radiogroup', name='Redes').get_by_role('radio', name='Escolher').click()
    expect(gerar).to_be_disabled()  # nenhuma rede escolhida
    for rede in ('Instagram', 'Facebook'):
        pg.get_by_role('button', name=rede, exact=True).click()

    b.falhas['/api/social/generate'] = (502, {'message': 'Não foi possível gerar agora. Tente outra vez.', 'code': 'ai_error', 'attempts': 2})
    gerar.click()
    expect(pg.get_by_text('Não foi possível gerar agora.').first).to_be_visible()
    expect(pg.get_by_text('3 de 60')).to_be_visible()  # a falha não gasta
    expect(pg.locator('#social-idea')).to_have_value('Menu de Natal até dia 24')  # nem apaga a ideia
    pg.get_by_role('button', name='Tentar outra vez').click()
    expect(pg.get_by_text('2 textos prontos. Reveja, edite e copie.')).to_be_visible()
    pedidos = [c[2] for c in b.calls if c[1] == '/api/social/generate']
    assert len(pedidos) == 2 and pedidos[0] == pedidos[1], pedidos
    assert pedidos[1]['idea'] == 'Menu de Natal até dia 24' and sorted(pedidos[1]['platforms']) == ['facebook', 'instagram'], pedidos[1]
    expect(pg.get_by_text('4 de 60')).to_be_visible()

    # Cada rede tem o seu texto; editar uma não mexe na outra.
    texto = pg.locator('#social-text')
    pg.get_by_role('tab', name='Facebook', exact=True).click()
    texto.fill('Texto meu para o Facebook')
    pg.get_by_role('tab', name='Instagram', exact=True).click()
    expect(texto).to_have_value('Menu de Natal até dia 24 (Instagram)')
    pg.get_by_role('button', name='Traduzir', exact=True).click()
    expect(texto).to_have_value('Christmas menu until the 24th')
    pg.get_by_role('tab', name='Facebook', exact=True).click()
    expect(texto).to_have_value('Texto meu para o Facebook')
    expect(pg.get_by_text('4 de 60')).to_be_visible()  # traduzir não gasta

    pg.get_by_role('tab', name='Instagram', exact=True).click()
    pg.get_by_role('button', name=re.compile('^Gerar imagem')).click()
    imagem = pg.get_by_role('img', name='Mesa de Natal com velas')
    expect(imagem).to_be_visible()
    expect(imagem).to_have_js_property('naturalWidth', 1)  # espera que a imagem abra
    pedidos = {c[1]: c[2] for c in b.calls}
    assert pedidos['/api/social/translate'] == {'text': 'Menu de Natal até dia 24 (Instagram)', 'language': 'en'}, pedidos['/api/social/translate']
    img = pedidos['/api/social/image']
    assert (img['prompt'], img['aspectRatio'], img['network']) == ('mesa de Natal posta', '1:1', 'Instagram'), img
    expect(pg.get_by_role('button', name='Descarregar imagem')).to_be_visible()
    expect(pg.get_by_text('5 de 60')).to_be_visible()

    # Fica em «Gerações anteriores» e volta a abrir de lá.
    pg.get_by_role('button', name='Nova ideia').click()
    expect(pg.locator('#social-idea')).to_have_value('')
    pg.get_by_role('complementary', name='Gerações anteriores').get_by_role('button', name=re.compile('Menu de Natal até dia 24')).click()
    expect(pg.get_by_text('2 textos prontos. Reveja, edite e copie.')).to_be_visible()
    ctx.close()
    return erros, b.unknown


def fluxo_agenda(browser):
    """Social: rascunho → «Agendar» (dia e hora) → aparece no «Calendário» → «Já publiquei»."""
    b = FakeBackend([])
    ctx, pg, erros = nova_pagina(browser, b, caixa=False, timezone='Europe/Lisbon')
    pg.clock.set_system_time(datetime(2026, 12, 21, 10, 0, tzinfo=timezone.utc))
    pg.evaluate("()=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:'social'}}))")
    pg.get_by_role('button', name=re.compile('Menu de Ano Novo')).click()
    pg.get_by_role('button', name='Agendar', exact=True).click()
    janela = pg.get_by_role('dialog', name='Agendar publicação')
    expect(janela).to_be_visible()
    expect(janela.get_by_label('Rede')).to_have_value('instagram')
    janela.get_by_label('Dia e hora').fill('2027-01-02T12:00')
    janela.get_by_role('button', name='Agendar', exact=True).click()
    expect(janela).to_have_count(0)
    posts = [c for c in b.calls if c[1] == '/api/social/schedule']
    assert len(posts) == 1, b.calls
    corpo = posts[0][2]
    # 12:00 em Lisboa a 2/1 (inverno, UTC+0) = 12:00 UTC.
    assert corpo['platform'] == 'instagram' and corpo['text'] == 'Começamos 2027 com um menu especial!' and corpo['scheduledFor'] == '2027-01-02T12:00:00.000Z', corpo
    pg.get_by_role('tab', name='Calendário').click()
    expect(pg.get_by_role('heading', name=re.compile('dezembro de 2026', re.I))).to_be_visible()
    pg.get_by_role('button', name=re.compile('^Seguinte')).click()
    expect(pg.get_by_role('heading', name=re.compile('janeiro de 2027', re.I))).to_be_visible()
    chip = pg.get_by_role('button', name=re.compile('12:00 Instagram'))
    expect(chip).to_be_visible()
    chip.click()
    detalhe = pg.get_by_role('dialog', name=re.compile('Instagram'))
    expect(detalhe.get_by_text('Começamos 2027 com um menu especial!')).to_be_visible()
    detalhe.get_by_role('button', name='Já publiquei').click()
    expect(detalhe).to_have_count(0)
    assert ('PATCH', '/api/social/schedule/1', {'action': 'publicado'}) in b.calls, b.calls
    expect(pg.get_by_role('button', name=re.compile('Instagram · .*, publicada'))).to_be_visible()
    ctx.close()
    return erros, b.unknown


def fluxo_comentario_instagram(browser):
    """Comentário do Instagram: filtro «Comentários» → contexto da publicação → IA → Aceitar → «Responder no Instagram»."""
    c = review(4, 'instagram', '@rita.sousa', 'Isto é só no dia 31 ou também no dia 1? 😍', rating=None)
    c.update(external_id='17870913679156914', kind='comentario', sentiment=None,
             post_context={'id': 'm1', 'text': 'Menu de Ano Novo: começamos 2027 com…', 'permalink': 'https://www.instagram.com/p/abc/', 'date': NOW})
    b = FakeBackend([c])
    ctx, pg, erros = nova_pagina(browser, b)
    pg.get_by_label('Tipo').select_option('comentario')
    expect(pg.get_by_role('button', name=re.compile('Comentário · Instagram'))).to_be_visible()
    assert any('kind=comentario' in q for q in b.inbox_queries), b.inbox_queries
    pg.get_by_role('button', name=re.compile('@rita.sousa')).first.click()
    expect(pg.get_by_text('«Menu de Ano Novo: começamos 2027 com…»').last).to_be_visible()
    expect(pg.get_by_role('link', name='Ver no Instagram')).to_have_attribute('href', 'https://www.instagram.com/p/abc/')
    pg.get_by_role('button', name='Responder com IA').click()
    expect(pg.get_by_text('Obrigado pela visita, @rita.sousa!')).to_be_visible()
    pg.get_by_role('button', name='Aceitar', exact=True).click()
    pg.get_by_role('button', name='Responder no Instagram').click()
    pg.clock.fast_forward(31_000)
    expect(pg.get_by_text('Publicada no Instagram')).to_be_visible()
    assert publicacoes(b) == [('POST', '/api/inbox/4/publish', {'responseId': 101})], b.calls
    ctx.close()
    return erros, b.unknown


def fluxo_plano_gratuito(browser):
    """RJ-13.7: plano pago por renovar → «Gratuito» abre o portal do Stripe (cancelar), sem terminar a sessão."""
    b = FakeBackend([], billing=FIM_DE_TESTE)
    ctx, pg, erros = nova_pagina(browser, b, url=URL + '?app=completa', caixa=False)
    visitas = stripe_falso(pg)
    janela = pg.get_by_role('dialog', name='O seu plano terminou')
    expect(janela).to_be_visible()
    pg.evaluate("document.querySelector('.fixed.inset-0').remove()")  # a janela fica por cima; aqui testa-se o cartão
    pg.get_by_role('heading', name='Gratuito').locator('xpath=..').get_by_role('button', name='Selecionar plano').click()
    pg.wait_for_url(f'{STRIPE}/**')
    assert visitas == [f'{STRIPE}/p/portal_e2e'], visitas
    assert ('POST', '/api/billing/portal', {}) in b.calls, b.calls
    ctx.close()
    return erros, b.unknown


def fluxo_voltar(browser):
    """«Voltar» do navegador: na área de cliente não perde o que se está a escrever; nas páginas públicas muda de página."""
    b = FakeBackend([review(5, 'google', 'Rui Alves', 'Muito bom.')])
    ctx, pg, erros = nova_pagina(browser, b, url=URL + '?app=completa', caixa=False)
    abre = lambda caminho: pg.evaluate("(c)=>{history.pushState({}, '', c); dispatchEvent(new PopStateEvent('popstate'))}", caminho)  # como utils/navegar.ts
    titulo = lambda nome: pg.get_by_role('heading', level=1, name=nome)
    # Do artigo para os Termos pelo rodapé, «Voltar» (lista do blog) e outra vez o mesmo artigo: ficava na lista (revisão do #231).
    artigo = 'Como responder a uma avaliação negativa no Google (com exemplos)'
    abre('/blog/como-responder-reviews-negativas-google'); expect(titulo(artigo)).to_be_visible()
    pg.locator('footer').get_by_role('button', name='Identificação legal').click()
    expect(titulo('Termos e Condições')).to_be_visible()
    pg.get_by_role('button', name='Voltar').first.click(); expect(titulo('Blog')).to_be_visible()
    pg.locator('main a[href="/blog/como-responder-reviews-negativas-google"]').first.click()
    expect(titulo(artigo)).to_be_visible()
    # Páginas públicas: a ligação abre sem recarregar e o «voltar» muda de página.
    abre('/terms'); expect(titulo('Termos e Condições')).to_be_visible()
    abre('/apagar-conta')
    pg.locator('main a[href="/privacy"]').first.click()
    expect(titulo('Política de Privacidade')).to_be_visible()
    pg.go_back(); expect(titulo('Política de Privacidade')).to_have_count(0)
    pg.go_back(); expect(titulo('Termos e Condições')).to_be_visible()
    # Daí para a área de cliente, com uma resposta a meio.
    pg.get_by_role('button', name='Voltar').first.click()
    expect(pg.get_by_role('button', name='Caixa de entrada').first).to_be_visible()
    abre_caixa(pg)
    pg.get_by_role('button', name=re.compile('Rui Alves')).first.click()
    pg.get_by_role('button', name='Responder com IA').click()
    pg.get_by_role('button', name='Editar').click()
    pg.locator('textarea').fill('Obrigado, Rui! A meio de escrever.')
    pg.go_back(); pg.wait_for_timeout(300)
    assert pg.url.endswith('/terms'), pg.url
    expect(pg.locator('textarea')).to_have_value('Obrigado, Rui! A meio de escrever.')
    ctx.close()
    return erros, b.unknown


def fluxo_ecra_de_erro(browser):
    """Um erro ao desenhar: numa página, o menu continua a funcionar; no site inteiro, há sempre uma saída. Antes ficava tudo em branco."""
    b = FakeBackend([review(5, 'google', 'Rui Alves', 'Muito bom.')])
    normal, estragado = b.handle, [True]
    def handle(method, path, body, query=''):
        if path == '/api/analytics/dashboard':
            return {'totalReviewsReceived': 2, 'totalResponsesGenerated': 1, 'responseRate': {'x': 1} if estragado[0] else 50}
        return normal(method, path, body, query)
    b.handle = handle
    ctx, pg, erros = nova_pagina(browser, b)
    registos = []
    pg.on('request', lambda r: '/api/client-errors' in r.url and registos.append(r.post_data))
    cartao = pg.get_by_role('heading', name='Não foi possível mostrar esta página')
    abre_separador(pg, 'analytics'); expect(cartao).to_be_visible()
    # O menu e os outros separadores continuam a funcionar.
    pg.get_by_role('button', name='Caixa de entrada').first.click()
    expect(pg.get_by_text('Rui Alves').first).to_be_visible(); expect(cartao).to_have_count(0)
    abre_separador(pg, 'analytics'); expect(cartao).to_be_visible()
    pg.get_by_role('button', name='Reportar o erro').click()
    expect(pg.get_by_role('dialog')).to_be_visible(); pg.keyboard.press('Escape'); expect(pg.get_by_role('dialog')).to_have_count(0)
    # Se nem a janela de reporte abrir, só ela se fecha.
    ctx2, pg2, mais = nova_pagina(browser, b); erros += mais
    pg2.route('**/assets/ReportIssueModal-*.js', lambda r: r.abort())
    pg2.evaluate("sessionStorage.setItem('rj-stale-reload-at', String(Date.now()))")  # já recarregou há pouco: não volta a fazê-lo
    abre_separador(pg2, 'analytics')
    pg2.get_by_role('button', name='Reportar o erro').click()
    expect(pg2.get_by_text('Não foi possível abrir. Escreva-nos para')).to_be_visible()
    expect(pg2.get_by_role('heading', name='Não foi possível mostrar esta página')).to_be_visible()
    erros[:] = [e for e in erros if 'dynamically imported module' not in e]
    ctx2.close()
    # «Tentar novamente»: com os dados certos, a página abre sem recarregar o site.
    estragado[0] = False
    pg.evaluate('window.__mesma = true')
    pg.get_by_role('button', name='Tentar novamente').click()
    expect(cartao).to_have_count(0); expect(pg.get_by_role('tab', name='Avaliações')).to_be_visible()
    assert pg.evaluate('window.__mesma') is True, 'recarregou à primeira'
    assert len(registos) == 1 and '"kind":"react"' in registos[0], registos  # uma vez por erro igual, para a Saúde técnica
    ctx.close()
    # Se voltar a falhar, à segunda recarrega o site.
    estragado[0] = True
    ctx, pg, mais = nova_pagina(browser, b); erros += mais
    abre_separador(pg, 'analytics')
    pg.evaluate('window.__mesma = true')
    pg.get_by_role('button', name='Tentar novamente').click(); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Tentar novamente').click(); pg.wait_for_function('window.__mesma === undefined')
    ctx.close()
    # O site inteiro.
    ctx, pg, mais = nova_pagina(browser, b, url=URL + '?app=completa&falha=site', caixa=False); erros += mais
    expect(pg.get_by_role('heading', level=1, name='Algo correu mal')).to_be_visible()
    expect(pg.get_by_role('link', name='geral@responderja.pt')).to_be_visible()
    pg.get_by_role('link', name='Página inicial').click()
    pg.wait_for_function("!location.search.includes('falha')")
    expect(pg.get_by_role('heading', name='Algo correu mal')).to_have_count(0)
    ctx.close()
    return erros, b.unknown


GRATUITO = dict(PLANO_ATIVO, planId='trial', creditsRemaining=10, creditsTotal=15, stripeSubscriptionId=None, capabilities={})


def fluxo_estatisticas_no_gratuito(browser):
    """A Sofia propõe abrir as estatísticas: no Gratuito aparecem os planos, como no botão do menu, e o separador não abre."""
    b = FakeBackend([], billing=GRATUITO)
    ctx, pg, erros = nova_pagina(browser, b, url=URL + '?app=completa', caixa=False)  # a app completa só mostra o menu com o plano já lido
    pedidos = []
    pg.on('request', lambda r: '/api/analytics/' in r.url and pedidos.append(r.url))
    expect(pg.get_by_role('button', name='Estatísticas & SEO')).to_be_visible()
    abre_separador(pg, 'analytics')
    expect(pg.get_by_text('O seu plano não inclui esta funcionalidade.')).to_be_visible()
    expect(pg.get_by_role('tablist', name='Estatísticas')).to_have_count(0)
    assert not pedidos, pedidos
    ctx.close()
    return erros, b.unknown


def fluxo_do_gratuito_ao_pago(browser):
    """Volta do Stripe antes de o pagamento chegar ao servidor: a app continua a perguntar e mostra o plano pago sozinha."""
    b = FakeBackend([], billing=GRATUITO)
    ctx, pg, erros = nova_pagina(browser, b, url=URL + '?app=completa&checkout=success&session_id=cs_test_e2e', caixa=False)
    botao = pg.get_by_role('button', name='Estatísticas & SEO')
    expect(botao.locator('svg')).to_have_count(2)  # ícone e cadeado
    pg.wait_for_timeout(500)
    b.billing = dict(PLANO_ATIVO)  # só agora chega o aviso do Stripe
    for _ in range(3): pg.clock.fast_forward(2_100); pg.wait_for_timeout(200)
    expect(botao.locator('svg')).to_have_count(1)
    abre_separador(pg, 'analytics')
    expect(pg.get_by_role('tablist', name='Estatísticas')).to_be_visible()
    ctx.close()
    return erros, b.unknown


FLUXOS = [('Google: gerar, editar, aceitar e publicar', fluxo_google),
          ('Google: publicar duas seguidas, desfazer e sair da página sem perder nenhuma', fluxo_publicar_sem_perder),
          ('Google: regresso da autorização → Plataformas → importa as avaliações', fluxo_ligar_google),
          ('Google: conta com vários locais → escolher o do negócio → importa só esse', fluxo_escolher_local),
          ('Agência: publicar e trocar de cliente antes dos 30 s', fluxo_agencia_troca),
          ('Agência: suspender um membro da equipa', fluxo_agencia_equipa),
          ('TripAdvisor (modo assistido): gerar, aceitar e «Já publiquei»', fluxo_assistido),
          ('Plano: pago por renovar → Essencial → Stripe → plano ativo', fluxo_plano),
          ('Plano: Stripe cancelado → aviso e continua sem plano', fluxo_plano_cancelado),
          ('Plano: por renovar → «Gratuito» → portal do Stripe (sem terminar a sessão)', fluxo_plano_gratuito),
          ('Social: gerar textos (com falha da IA), traduzir, imagem, contador e histórico', fluxo_social_gerar),
          ('Social: agendar um rascunho → Calendário → «Já publiquei»', fluxo_agenda),
          ('Comentário do Instagram: filtro, publicação, IA e «Responder no Instagram»', fluxo_comentario_instagram),
          ('«Voltar» do navegador: não perde o que se escreve e muda de página no site', fluxo_voltar),
          ('Ecrã de erro: numa página (o menu continua) e no site inteiro', fluxo_ecra_de_erro),
          ('Estatísticas no Gratuito: a Sofia mostra os planos, como o menu', fluxo_estatisticas_no_gratuito),
          ('Do Gratuito ao pago: o plano aparece sem recarregar a página', fluxo_do_gratuito_ao_pago)]


def main():
    serve('/tmp/rj-e2e-app', PORT)
    falhas = 0
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for nome, fluxo in FLUXOS:
            try:
                erros, unknown = fluxo(browser)
                if erros: raise AssertionError(f'erros de JavaScript na página: {erros}')
                print(f'✓ {nome}')
                if unknown: print(f'   (pedidos sem resposta própria, devolveram []: {sorted(unknown)})')
            except Exception as e:
                falhas += 1
                print(f'✗ {nome}\n   {type(e).__name__}: {str(e)[:1500]}')
        browser.close()
    print(f'\n{len(FLUXOS) - falhas}/{len(FLUXOS)} fluxos passaram')
    sys.exit(1 if falhas else 0)


if __name__ == '__main__':
    main()
