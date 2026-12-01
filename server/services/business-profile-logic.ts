// Perfil do negócio: só estes campos podem ser mudados pelo cliente. Antes a rota copiava o pedido
// inteiro para a base de dados (podia mudar o dono do negócio ou os códigos das páginas públicas).
export type BusinessProfileValues = {
  name?: string; type?: string | null; brandTone?: string | null; responseGuidelines?: string | null;
  forbiddenPhrases?: string | null; website?: string | null; keywords?: string[]; logoUrl?: string | null;
};

const text = (v: unknown, max: number) => (v == null || v === "" ? null : String(v).trim().slice(0, max) || null);

export function businessProfileValues(body: any): { ok: true; values: BusinessProfileValues } | { ok: false; error: string } {
  const b = body && typeof body === "object" ? body : {};
  const values: BusinessProfileValues = {};
  if ("name" in b) {
    const name = text(b.name, 120);
    if (!name) return { ok: false, error: "Escreva o nome do negócio." };
    values.name = name;
  }
  if ("type" in b) values.type = text(b.type, 60);
  if ("brandTone" in b) values.brandTone = text(b.brandTone, 40);
  if ("responseGuidelines" in b) values.responseGuidelines = text(b.responseGuidelines, 2000);
  if ("forbiddenPhrases" in b) values.forbiddenPhrases = text(b.forbiddenPhrases, 2000);
  if ("website" in b) {
    const w = text(b.website, 300);
    if (w && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(w)) return { ok: false, error: "O endereço do site tem de começar por https://." };
    values.website = w;
  }
  if ("keywords" in b) {
    const list = Array.isArray(b.keywords) ? b.keywords : String(b.keywords || "").split(",");
    values.keywords = list.map((k: unknown) => String(k).trim().slice(0, 60)).filter(Boolean).slice(0, 20);
  }
  if ("logoUrl" in b) {
    const l = text(b.logoUrl, 2_000_000);
    if (l && !/^(https:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(l)) return { ok: false, error: "Imagem inválida." };
    values.logoUrl = l;
  }
  return { ok: true, values };
}
