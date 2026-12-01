// Traduz as mensagens das respostas de erro (4xx/5xx) para a língua de quem pediu.
// Também garante que há sempre `message`: a app só lê esse campo, e algumas rotas antigas usam `error`.
import { requestLang, translateMessage } from "./messages.js";

const isSentence = (v: unknown): v is string => typeof v === "string" && /\s/.test(v);

export function localizeErrors(req: any, res: any, next: () => void) {
  const json = res.json.bind(res);
  res.json = (body: any) => {
    if (res.statusCode >= 400 && body && typeof body === "object" && !Array.isArray(body)) {
      const lang = requestLang(req.headers || {});
      const out = { ...body };
      if (typeof out.message === "string") out.message = translateMessage(out.message, lang);
      if (isSentence(out.error)) {
        out.error = translateMessage(out.error, lang);
        if (out.message === undefined) out.message = out.error;
      }
      return json(out);
    }
    return json(body);
  };
  next();
}
