// Escrita no disco das avaliações guardadas para abrir sem rede (lógica em lib/sem-rede.ts).
// Pasta própria em Documentos, apagada ao sair da conta (lib/conta.ts).
import { Directory, File, Paths } from 'expo-file-system';
import type { Filtro, InboxItem } from './inbox';
import { lerGuardado, nomeFicheiro, paraGuardar, registarApagarDisco, type Guardado } from './sem-rede';

const pasta = () => new Directory(Paths.document, 'sem-rede');

export async function guardarCaixa(conta: string, filtro: Filtro, itens: InboxItem[], total: number): Promise<void> {
  try {
    const d = pasta();
    if (!d.exists) d.create({ intermediates: true });
    const f = new File(d, nomeFicheiro(filtro));
    f.write(paraGuardar(conta, filtro, itens, total));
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

registarApagarDisco(apagarPasta);
