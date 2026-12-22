// Mostra só a fase que falhou. Os endereços dos registos (assinados) nunca são impressos.
import { readFileSync } from "node:fs";
const b = JSON.parse(readFileSync(process.argv[2], "utf8"));
console.log("estado:", b.status, "| erro:", b.error?.errorCode, "|", b.error?.message, "| registos:", (b.logFileUrls || []).length);
const linhas = [];
for (const url of b.logFileUrls || []) {
  const r = await fetch(url);
  const t = await r.text();
  for (const l of t.split("\n")) { if (!l.trim()) continue; try { linhas.push(JSON.parse(l)); } catch { linhas.push({ msg: l }); } }
}
const limpar = (s) => String(s).replace(/https?:\/\/\S*(X-Goog|Signature|X-Amz)\S*/g, "[endereço]").replace(/\x1b\[[0-9;]*m/g, "");
const fases = [...new Set(linhas.map((l) => l.phase).filter(Boolean))];
for (const f of fases) {
  const daFase = linhas.filter((l) => l.phase === f);
  const fim = daFase.find((l) => l.marker === "end-phase" || l.marker === "END_PHASE");
  console.log("fase", f, "→", fim?.result ?? "?", `(${daFase.length} linhas)`);
}
const falhada = fases.find((f) => linhas.some((l) => l.phase === f && /^fail/i.test(l.result || "")));
const ultimas = linhas.filter((l) => !falhada || l.phase === falhada).slice(-160);
console.log(`\n--- últimas linhas de ${falhada ?? "tudo"}`);
for (const l of ultimas) console.log(limpar(l.msg ?? ""));
