// Fotografias e vídeos no telemóvel: preparar, enviar, cortar e descarregar.
import { Directory, File, Paths, UploadType, type UploadTask } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { corteAoCentro } from './social-media';

/** O lado maior das fotografias, igual ao do site: chega para qualquer rede e o envio é muito mais rápido. */
const LADO_MAIOR = 2160;

/**
 * Fotografia pronta a enviar: reduzida, em JPG (ou PNG, que pode ter transparência) e sem os dados que o telemóvel lhe junta,
 * como o sítio onde foi tirada.
 */
export async function prepararFoto(uri: string, tipo: string): Promise<{ uri: string; type: string; bytes: number }> {
  const png = tipo === 'image/png';
  const imagem = await ImageManipulator.manipulate(uri, { maxWidth: LADO_MAIOR, maxHeight: LADO_MAIOR }).renderAsync();
  const { uri: nova } = await imagem.saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.9 });
  return { uri: nova, type: png ? 'image/png' : 'image/jpeg', bytes: tamanho(nova) };
}
export const tamanho = (uri: string) => new File(uri).size ?? 0;

/** Envio direto para o armazenamento, com o endereço que o servidor deu. */
export const criarEnvio = (uri: string, para: string, tipo: string, aoAvancar: (fracao: number) => void): UploadTask =>
  new File(uri).createUploadTask(para, {
    httpMethod: 'PUT', uploadType: UploadType.BINARY_CONTENT, headers: { 'Content-Type': tipo },
    onProgress: ({ bytesSent, totalBytes }) => { if (totalBytes > 0) aoAvancar(Math.min(1, bytesSent / totalBytes)); },
  });

/** Corta ao centro na proporção da rede. */
export async function cortar(uri: string, proporcao: string): Promise<string> {
  const inteira = await ImageManipulator.manipulate(uri).renderAsync();
  const cortada = await ImageManipulator.manipulate(uri).crop(corteAoCentro(inteira.width, inteira.height, proporcao)).renderAsync();
  const png = /\.png$/i.test(uri); // pode ter transparência, que em JPG fica preta
  return (await cortada.saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.92 })).uri;
}

export async function descarregar(url: string, nome: string): Promise<string> {
  const pasta = new Directory(Paths.cache, 'social');
  if (!pasta.exists) pasta.create({ intermediates: true });
  return (await File.downloadFileAsync(url, new File(pasta, nome), { idempotent: true })).uri;
}
