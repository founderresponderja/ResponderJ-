"""Testes E2E da área de cliente (RJ-8.1, camada A).

Corre os fluxos completos no Chromium, no site compilado, com um servidor falso em memória
(Clerk, Gemini, Google e Stripe simulados). O servidor falso guarda o estado entre pedidos, por
isso cada passo só passa se a app enviar o pedido certo e mostrar o que o servidor devolveu.

Uso: bash scripts/e2e/run.sh   (ou npm run e2e)
"""
import functools, http.server, json, os, re, sys, threading
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright, expect

PORT = 4183
URL = f'http://127.0.0.1:{PORT}/'
NOW = datetime.now(timezone.utc).isoformat()


def serve(directory, port):
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def send_head(self):
            if not os.path.exists(self.translate_path(self.path.split('?')[0])): self.path = '/index.html'
            return super().send_head()
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=directory))
    threading.Thread(target=srv.serve_forever, daemon=True).start()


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

    def __init__(self, reviews):
        self.reviews = {r['id']: r for r in reviews}
        self.calls = []          # (método, caminho, corpo) dos pedidos que mudam o estado
        self.unknown = set()     # pedidos sem resposta própria (devolvem [])
        self.next_response_id = 101

    def by_response(self, response_id):
        return next(r for r in self.reviews.values() if r['response_id'] == response_id)

    def handle(self, method, path, body):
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
        if path.startswith('/api/inbox'):
            items = list(self.reviews.values())
            return {'items': items, 'page': 1, 'pageSize': 20, 'total': len(items)}
        fixed = [
            ('/api/account/preferences', {'emailNotifications': True}),
            ('/api/platforms/status', {'platforms': [{'platform': 'google', 'connected': True, 'lastSyncAt': NOW}], 'connections': []}),
            ('/api/business-profile', {'id': 1, 'name': 'O Pátio', 'businessType': 'restaurant', 'city': 'Lisboa'}),
            ('/api/establishments', [{'id': 1, 'name': 'O Pátio'}]),
            ('/api/billing/me', {'role': 'customer', 'planId': 'pro', 'status': 'active', 'isTrialing': False, 'trialEndsAt': None,
                                 'creditsRemaining': 120, 'creditsTotal': 150, 'creditsUsedThisPeriod': 30, 'currentPeriodStart': NOW,
                                 'currentPeriodEnd': NOW, 'platformsConnected': 1, 'platformsLimit': 3, 'stripeCustomerId': 'cus_1',
                                 'stripeSubscriptionId': 'sub_1', 'capabilities': {'hasAnalytics': True}}),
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
        try:
            body = req.post_data_json if req.post_data else None
        except Exception:
            body = None
        data = self.handle(req.method, path, body)
        route.fulfill(status=200, content_type='application/json', body=json.dumps(data))


def publicacoes(b):
    """Pedidos de publicação feitos até agora (tem de haver exatamente um, nunca a dobrar)."""
    return [c for c in b.calls if c[1].endswith('/publish')]


def abre_caixa(pg):
    pg.evaluate("()=>window.dispatchEvent(new CustomEvent('sofia:navigate',{detail:{view:'app',tab:'inbox'}}))")


def nova_pagina(browser, backend):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 900}, locale='pt-PT')
    pg = ctx.new_page()
    erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.clock.install()  # o «Publicar» espera 30 s (para dar tempo a anular): o relógio falso salta essa espera
    pg.route('**/api/**', backend.route)
    pg.goto(URL, wait_until='load')
    abre_caixa(pg)
    return ctx, pg, erros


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


def fluxo_assistido(browser):
    """Avaliação do TripAdvisor (modo assistido) → Responder com IA → Aceitar → «Já publiquei»."""
    b = FakeBackend([review(2, 'tripadvisor', 'Pedro Neves', 'Vista bonita, voltarei.')])
    ctx, pg, erros = nova_pagina(browser, b)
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


FLUXOS = [('Google: gerar, editar, aceitar e publicar', fluxo_google),
          ('TripAdvisor (modo assistido): gerar, aceitar e «Já publiquei»', fluxo_assistido)]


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
