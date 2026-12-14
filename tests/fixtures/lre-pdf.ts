// Ficha do Livro de Reclamações Eletrónico INVENTADA (mesma estrutura da real, dados falsos).
// Nunca pôr aqui fichas reais: o repositório é público e elas têm dados pessoais.
export const LRE_SHEET_LINES = [
  "NÚMERO DA RECLAMAÇÃO", "ROR00000000099999901",
  "DADOS DO RECLAMANTE",
  "PRIMEIRO NOME", "Maria Teste", "ÚLTIMO NOME", "Exemplo", "NACIONALIDADE", "Portugal",
  "NIF", "999999990", "Cartão de Cidadão Português", "12345678", "EMAIL", "maria.teste@example.com",
  "TELEFONE MÓVEL", "910000000", "TELEFONE FIXO",
  "ARRUAMENTO", "Rua do Exemplo", "PORTA", "10", "ANDAR",
  "CÓDIGO POSTAL", "1000-001", "LOCALIDADE", "Lisboa", "PAÍS", "Portugal",
  "AUTORIZO", "QUE OS DADOS DE RESIDÊNCIA E DE CONTACTOS SEJAM FACULTADOS AO FORNECEDOR.",
  "IDENTIFICAÇÃO DO FORNECEDOR", "OPERADOR:", "Restaurante Inventado",
  "RECLAMAÇÃO", "ASSUNTO/MOTIVO PRINCIPAL", "Atendimento",
  "RECLAMAÇÃO", "Na sequência da reclamação ROR00000000099999900 o atendimento demorou.",
  "RECLAMAÇÃO ASSOCIADA", "ROR00000000099999900",
  "DATA/HORA", "2026-12-01 10:16:31",
];

/** PDF mínimo (Latin-1, uma linha por bloco de texto), feito à mão para o teste não depender de ficheiros reais. */
export function minimalPdf(lines: string[]): Uint8Array {
  const esc = (t: string) => t.replace(/[\\()]/g, (c) => `\\${c}`);
  const content = ["BT", "/F1 10 Tf", "40 800 Td", "12 TL", ...lines.map((l) => `(${esc(l)}) Tj T*`), "ET"].join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out, "latin1")); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}
