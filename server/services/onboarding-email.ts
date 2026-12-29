// RJ-3.3: email de boas-vindas, enviado quando a conta é criada (server/auth.ts).
import { sendMail } from "./mailer.js";
import { htmlToPlainText } from "../utils/plain-text.js";

export const onboardingEmailService = {
  async sendWelcome(user: any): Promise<boolean> {
    const baseUrl = process.env.APP_BASE_URL || "https://www.responderja.pt";
    const html = `
        <div style="font-family: sans-serif; color: #333;">
          <h1>Olá${user.firstName ? ` ${user.firstName}` : ''}!</h1>
          <p>A sua conta foi criada com sucesso.</p>
          <p>Para começar, ligue o seu Google Business Profile em "Plataformas" ou adicione uma review na Caixa de entrada.</p>
          <p><strong>Dica rápida:</strong> Configure o "Perfil de Negócio" para que a IA conheça o tom da sua marca.</p>
          <br>
          <a href="${baseUrl}/dashboard" style="background: #0F5F66; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block;">Ir para Dashboard</a>
        </div>
      `;
    const result = await sendMail({ to: user.email, subject: "Comece a usar o Responder Já", text: htmlToPlainText(html), html });
    if (!result.ok) console.warn(`[email] boas-vindas não enviado: ${result.error}`);
    return result.ok;
  },
};
