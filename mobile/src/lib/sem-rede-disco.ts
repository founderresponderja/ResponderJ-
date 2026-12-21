// Escrita no disco das avaliações guardadas para abrir sem rede (lógica em lib/sem-rede.ts).
// Pasta própria na cache (não entra nas cópias de segurança do iCloud), apagada ao sair da conta
// (lib/conta.ts) e ao abrir a app com outra conta (limparSeOutraConta).
import { Directory, File, Paths } from 'expo-file-system';
import type { Filtro, InboxItem } from './inbox';
import { contaDoGuardado, lerGuardado, nomeFicheiro, paraGuardar, registarApagarDisco, type Guardado } from './sem-rede';

const pasta = () => new Directory(Paths.cache, 'sem-rede');

export async function guardarCaixa(conta: string, filtro: Filtro, itens: InboxItem[], total: number): Promise<void> {
  try {
    const d = pasta();
    if (!d.exists) d.create({ intermediates: true });
    const f = new File(d, nomeFicheiro(filtro));
    await f.write(paraGuardar(conta, filtro, itens, total)); // write devolve uma Promise no SDK 58
  } catch {
    // Guardar é uma ajuda: se o disco falhar, a app continua a funcionar com rede.
  }
}

export async function lerCaixa(conta: string | null | undefined, filtro: Filtro): Promise<Guardado | null> {
  try {
    const f = new File(pasta(), nomeFicheiro(filtro));
    if (!f.exists) return null;
    return lerGuardado(await f.text(), conta, filtro);
  } catch {
    return null;
  }
}

/** Apaga tudo o que foi guardado (ao sair da conta ou entrar noutra; chamado por apagarGuardado). */
function apagarPasta(): void {
  try {
    const d = pasta();
    if (d.exists) d.delete();
  } catch {
    // nada a fazer
  }
}

/**
 * Ao abrir a Caixa: se a pasta tem avaliações de outra conta (a sessão expirou com a app fechada e
 * entrou outra pessoa), apaga-a. A outra conta nunca as lia (lerGuardado compara a conta), mas não
 * devem ficar no telemóvel.
 */
export async function limparSeOutraConta(conta: string): Promise<void> {
  try {
    const d = pasta();
    if (!d.exists) return;
    for (const item of d.list()) {
      if (!(item instanceof File)) continue;
      // Só os ficheiros de outra conta: o da conta atual pode estar a ser escrito agora (revisão do #190).
      const dono = contaDoGuardado(await item.text());
      if (dono !== null && dono !== conta) item.delete();
    }
  } catch {
    // nada a fazer
  }
}

registarApagarDisco(apagarPasta);
