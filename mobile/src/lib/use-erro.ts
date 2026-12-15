import { useCallback, useState } from 'react';

import { proximoErro, type EstadoErro } from '@/lib/anunciar-erro';

// Como useState<string | null>, mas conta cada vez que um erro é mostrado (vez).
// Assim o TextoErro volta a anunciar o mesmo erro quando ele se repete: o React junta
// setErro(null) + setErro(mensagem) numa só atualização e o texto, igual, não muda.
export function useErro(): [string | null, (mensagem: string | null) => void, number] {
  const [estado, setEstado] = useState<EstadoErro>({ texto: null, vez: 0 });
  const setErro = useCallback((mensagem: string | null) => setEstado((e) => proximoErro(e, mensagem)), []);
  return [estado.texto, setErro, estado.vez];
}
