// Mostra no GitHub o resultado de uma compilação na Expo e, se falhou, as últimas linhas da fase que falhou.
// Uso: node scripts/registo-expo.mjs <resultado de «eas build --json»>
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ULTIMAS = 120;

/** O registo da Expo tem um objeto JSON por linha. Devolve a primeira fase que falhou e o texto dela. */
export function lerRegisto(texto) {
  const linhas = texto.split("\n").flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const fase = linhas.find((l) => l.marker === "END_PHASE" && l.result === "failed")?.phase ?? null;
  return { fase, linhas: linhas.filter((l) => l.phase === fase).map((l) => String(l.msg ?? "").replace(/\u001b\[[0-9;]*m/g, "")) };
}

/** Os endereços do registo são assinados: servem para o ir buscar e nunca são impressos (o repositório é público). */
export async function resumo(builds, buscar = fetch) {
  const partes = [];
  for (const b of builds) {
    partes.push(`${b.platform}: ${b.status}${b.error ? `, ${b.error.message}` : ""}`);
    partes.push(`https://expo.dev/accounts/${b.app.ownerAccount.name}/projects/${b.app.slug}/builds/${b.id}`);
    if (b.status !== "ERRORED") continue;
    const textos = await Promise.all((b.logFileUrls ?? []).map(async (u) => (await buscar(u)).text()));
    const { fase, linhas } = lerRegisto(textos.join("\n"));
    if (fase) partes.push(`Falhou em ${fase}:`, ...linhas.slice(-ULTIMAS));
  }
  return partes.join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const ficheiro = process.argv[2];
  const texto = ficheiro && existsSync(ficheiro) ? readFileSync(ficheiro, "utf8").trim() : "";
  const builds = texto ? JSON.parse(texto) : [];
  console.log(builds.length ? await resumo(builds) : "A Expo não chegou a dar um resultado: ver o passo anterior.");
  // O «eas build» também sai sem erro quando a compilação é cancelada. Aqui, só há verde com app feita.
  if (!builds.length || builds.some((b) => b.status !== "FINISHED")) process.exitCode = 1;
}
