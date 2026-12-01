// Declaração de Acessibilidade do Responder Já (decisão do Luís a 30/11/2026: publicar, para dar o exemplo,
// mesmo estando a Amplia isenta como microempresa). Referência: WCAG 2.1 nível AA / EN 301 549.
// Ao mudar o conteúdo, atualizar a data «Última revisão».
import React from 'react';
import { ArrowLeft, Accessibility } from 'lucide-react';
import { useT } from '../utils/i18n';

const AccessibilityStatementPage: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const t = useT();
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="bg-brand-700 text-white">
        <div className="max-w-3xl mx-auto px-4 py-6 flex items-center gap-4">
          <button type="button" onClick={onBack} className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-brand-800 text-sm font-medium">
            <ArrowLeft className="w-4 h-4" aria-hidden /> {t('Voltar', 'Back', 'Volver')}
          </button>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><Accessibility className="w-6 h-6" aria-hidden /> {t('Declaração de Acessibilidade', 'Accessibility Statement', 'Declaración de Accesibilidad')}</h1>
            <p className="text-sm text-white/80 mt-1">{t('Última revisão: 30 de novembro de 2026', 'Last reviewed: 30 November 2026', 'Última revisión: 30 de noviembre de 2026')}</p>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 md:p-10 space-y-6 leading-relaxed">
          <section>
            <h2 className="text-xl font-bold mb-2">{t('Compromisso', 'Commitment', 'Compromiso')}</h2>
            <p>{t(
              'A Amplia Solutions quer que o Responder Já possa ser usado por todas as pessoas, incluindo quem usa leitores de ecrã, teclado, ampliação ou outras tecnologias de apoio. Esta declaração aplica-se ao site responderja.pt, à área de cliente e às apps para telemóvel.',
              'Amplia Solutions wants Responder Já to be usable by everyone, including people who use screen readers, keyboards, magnification or other assistive technologies. This statement covers the responderja.pt website, the customer area and the mobile apps.',
              'Amplia Solutions quiere que Responder Já pueda usarlo todo el mundo, incluidas las personas que usan lectores de pantalla, teclado, ampliación u otras tecnologías de apoyo. Esta declaración se aplica al sitio responderja.pt, al área de cliente y a las apps para móvil.',
            )}</p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-2">{t('Estado de conformidade', 'Compliance status', 'Estado de conformidad')}</h2>
            <p>{t(
              'O Responder Já está parcialmente conforme com as Diretrizes de Acessibilidade para o Conteúdo da Web (WCAG) 2.1, nível AA, e com a norma europeia EN 301 549. «Parcialmente conforme» significa que algumas partes ainda não cumprem; estão listadas abaixo.',
              'Responder Já is partially compliant with the Web Content Accessibility Guidelines (WCAG) 2.1, level AA, and the European standard EN 301 549. "Partially compliant" means some parts do not yet comply; they are listed below.',
              'Responder Já es parcialmente conforme con las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.1, nivel AA, y con la norma europea EN 301 549. «Parcialmente conforme» significa que algunas partes aún no cumplen; se indican abajo.',
            )}</p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-2">{t('O que já fazemos', 'What we already do', 'Lo que ya hacemos')}</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>{t('As janelas abrem com o foco no seu interior, fecham com Escape e devolvem o foco ao sítio de onde vieram.', 'Dialogs open with focus inside, close with Escape and return focus to where it came from.', 'Las ventanas se abren con el foco dentro, se cierran con Escape y devuelven el foco a su origen.')}</li>
              <li>{t('Os campos de formulário têm etiqueta; os botões só com ícone têm nome para leitores de ecrã.', 'Form fields have labels; icon-only buttons have names for screen readers.', 'Los campos de formulario tienen etiqueta; los botones con solo un icono tienen nombre para lectores de pantalla.')}</li>
              <li>{t('As imagens criadas pela IA levam texto alternativo, que pode copiar e usar nas redes sociais.', 'AI-created images come with alt text, which you can copy and use on social media.', 'Las imágenes creadas por la IA llevan texto alternativo, que puede copiar y usar en las redes sociales.')}</li>
              <li>{t('Cada alteração ao código passa por uma verificação automática de acessibilidade antes de ser publicada.', 'Every code change goes through an automatic accessibility check before it is published.', 'Cada cambio en el código pasa una verificación automática de accesibilidad antes de publicarse.')}</li>
              <li>{t('Verificamos com a ferramenta axe (regras WCAG 2.2, níveis A e AA) 10 páginas públicas e 11 ecrãs da área de cliente, no computador e no telemóvel. Na última verificação, a 1 de dezembro de 2026, não encontrou problemas.', 'We check 10 public pages and 11 customer-area screens with the axe tool (WCAG 2.2 rules, levels A and AA), on desktop and mobile. The last check, on 1 December 2026, found no issues.', 'Verificamos con la herramienta axe (reglas WCAG 2.2, niveles A y AA) 10 páginas públicas y 11 pantallas del área de cliente, en ordenador y en móvil. En la última verificación, el 1 de diciembre de 2026, no encontró problemas.')}</li>
              <li>{t('O site e as apps estão em português, inglês e espanhol; nas apps, os botões têm pelo menos 44 pontos e nome para o VoiceOver e o TalkBack.', 'The website and apps are in Portuguese, English and Spanish; in the apps, buttons are at least 44 points and named for VoiceOver and TalkBack.', 'El sitio y las apps están en portugués, inglés y español; en las apps, los botones tienen al menos 44 puntos y nombre para VoiceOver y TalkBack.')}</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-2">{t('Limitações conhecidas', 'Known limitations', 'Limitaciones conocidas')}</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>{t('Os documentos legais e os artigos do blog só existem em português.', 'Legal documents and blog articles are only available in Portuguese.', 'Los documentos legales y los artículos del blog solo están en portugués.')}</li>
              <li>{t('O relatório mensal em PDF do plano Agência não tem a estrutura que os leitores de ecrã precisam. A mesma informação está no ecrã Visão geral da agência.', 'The monthly PDF report in the Agency plan lacks the structure screen readers need. The same information is on the Agency overview screen.', 'El informe mensual en PDF del plan Agencia no tiene la estructura que necesitan los lectores de pantalla. La misma información está en la pantalla Visión general de la agencia.')}</li>
              <li>{t('Ainda não fizemos um teste completo com leitores de ecrã em todos os ecrãs.', 'We have not yet run a full screen-reader test on every screen.', 'Aún no hemos hecho una prueba completa con lectores de pantalla en todas las pantallas.')}</li>
              <li>{t('A verificação automática ainda não cobre o modo escuro, os formulários de entrada e de registo (fornecidos pela Clerk) nem as apps para telemóvel.', 'The automatic check does not yet cover dark mode, the sign-in and sign-up forms (provided by Clerk) or the mobile apps.', 'La verificación automática aún no cubre el modo oscuro, los formularios de acceso y registro (proporcionados por Clerk) ni las apps para móvil.')}</li>
              <li>{t('As páginas de Google, Meta, Stripe e outras plataformas abertas a partir do Responder Já não são da nossa responsabilidade.', 'Pages of Google, Meta, Stripe and other platforms opened from Responder Já are outside our control.', 'Las páginas de Google, Meta, Stripe y otras plataformas abiertas desde Responder Já no dependen de nosotros.')}</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-2">{t('Como foi preparada', 'How this statement was prepared', 'Cómo se preparó')}</h2>
            <p>{t(
              'Por autoavaliação da equipa, a 30 de novembro de 2026, revista a 1 de dezembro de 2026, com verificações automáticas no código, a ferramenta axe nas páginas e ecrãs principais e testes manuais com teclado. Revemos esta declaração pelo menos uma vez por ano e sempre que houver mudanças grandes.',
              'By the team\'s own assessment, on 30 November 2026, reviewed on 1 December 2026, with automatic code checks, the axe tool on the main pages and screens, and manual keyboard testing. We review this statement at least once a year and whenever there are major changes.',
              'Mediante autoevaluación del equipo, el 30 de noviembre de 2026, revisada el 1 de diciembre de 2026, con verificaciones automáticas del código, la herramienta axe en las páginas y pantallas principales y pruebas manuales con teclado. Revisamos esta declaración al menos una vez al año y siempre que haya cambios importantes.',
            )}</p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-2">{t('Contacto e reclamações', 'Contact and complaints', 'Contacto y reclamaciones')}</h2>
            <p>{t(
              'Se encontrar uma barreira, ou precisar de uma informação noutro formato, escreva para geral@responderja.pt. Respondemos em 1 dia útil. Também pode apresentar reclamação no Livro de Reclamações Eletrónico.',
              'If you find a barrier, or need information in another format, write to geral@responderja.pt. We reply within 1 working day. You can also file a complaint in the Electronic Complaints Book.',
              'Si encuentra una barrera, o necesita información en otro formato, escriba a geral@responderja.pt. Respondemos en 1 día laborable. También puede presentar una reclamación en el Libro de Reclamaciones Electrónico.',
            )}{' '}
              <a href="https://www.livroreclamacoes.pt/" target="_blank" rel="noopener noreferrer" className="text-brand-700 underline">www.livroreclamacoes.pt</a>
            </p>
          </section>
        </div>
      </main>
    </div>
  );
};

export default AccessibilityStatementPage;
