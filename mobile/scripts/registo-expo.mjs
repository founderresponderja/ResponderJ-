// Mostra no GitHub o resultado de uma compilação na Expo e, se falhou, as últimas linhas da fase que falhou.
// Uso: node scripts/registo-expo.mjs <resultado de «eas build --json»>
// O repositório é público, e o que sai daqui também: nunca se imprimem os endereços do registo (são assinados) nem o
// registo do iPhone, onde pode vir o nome do titular da conta Apple.
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ULTIMAS = 120;

/** O registo da Expo tem um objeto JSON por linha. Devolve a primeira fase que falhou e o texto dela. */
export function lerRegisto(texto) {
  const linhas = texto.split("\n").flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const fase = linhas.find((l) => l.marker === "END_PHASE" && l.result === "failed")?.phase ?? null;
  // Nos erros que a Expo não reconhece, «msg» vem vazio e o motivo está em «err».
  return { fase, linhas: linhas.filter((l) => l.phase === fase).map((l) => String(l.msg || l.err?.message || "").replace(/\u001b\[[0-9;]*m/g, "")) };
}

async function porqueFalhou(build, buscar) {
  if (build.platform !== "ANDROID") return ["O registo do iPhone só se vê na página da Expo."];
  try {
    const textos = await Promise.all((build.logFileUrls ?? []).map(async (u) => {
      const r = await buscar(u);
      if (!r.ok) throw new Error(String(r.status));
      return r.text();
    }));
    const { fase, linhas } = lerRegisto(textos.join("\n"));
    if (fase) return [build.error?.message ?? "", `Falhou em ${fase}:`, "```text", ...linhas.slice(-ULTIMAS), "```"];
  } catch { /* sem o detalhe do erro: pode trazer o endereço assinado */ }
  return [build.error?.message ?? "", "Não consegui ler o registo: ver a página da Expo."];
}

export async function resumo(builds, buscar = fetch) {
  const partes = [];
  for (const b of builds) {
    partes.push(`${b.platform}: ${b.status}`, `https://expo.dev/accounts/${b.app.ownerAccount.name}/projects/${b.app.slug}/builds/${b.id}`);
    if (b.status === "ERRORED") partes.push(...await porqueFalhou(b, buscar));
  }
  return partes.join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const ficheiro = process.argv[2];
  const texto = ficheiro && existsSync(ficheiro) ? readFileSync(ficheiro, "utf8").trim() : "";
  const builds = texto ? JSON.parse(texto) : [];
  console.log(builds.length ? await resumo(builds) : "A Expo não chegou a dar um resultado: ver o passo anterior e as compilações na página da Expo.");
  // O «eas build» também sai sem erro quando a compilação é cancelada. Aqui, só há verde com app feita.
  if (!builds.length || builds.some((b) => b.status !== "FINISHED")) process.exitCode = 1;
}
