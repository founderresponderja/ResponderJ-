// Módulo Social: exportação (CSV do histórico, nomes de ficheiros, textos do ZIP) e biblioteca.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8, zipSync, strToU8 } from "fflate";
import { csvField, historyCsv, safeName, extensionFor, postTextFiles } from "../shared/social-export.ts";
import { networkLabel } from "../server/services/social-media-logic.ts";
import { RETENTION_DAYS } from "../server/services/retention-logic.ts";

test("CSV: separador ; com aspas quando é preciso, BOM para o Excel e sem fórmulas", () => {
  assert.equal(csvField("simples"), "simples");
  assert.equal(csvField('tem "aspas"; e ;'), '"tem ""aspas""; e ;"');
  assert.equal(csvField("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  const csv = historyCsv([{ id: 1, idea: "Abertura da esplanada", tone: "warm", language: "pt-PT", createdAt: "2026-11-30T10:00:00Z",
    drafts: [{ platform: "instagram", label: "Instagram", content: "Linha 1\nLinha 2" }, { platform: "twitter", label: "X", content: "Curto" }] }]);
  assert.ok(csv.startsWith("﻿Data;Ideia;Tom;Língua;Rede;Texto;Gerado por IA\r\n"));
  assert.equal(csv.trim().split("\r\n").length, 3, "cabeçalho + 2 posts");
  assert.match(csv, /2026-11-30;Abertura da esplanada;warm;pt-PT;Instagram;"Linha 1\nLinha 2"/);
});

test("nomes de ficheiros sem acentos nem símbolos", () => {
  assert.equal(safeName("Promoção de Natal — 20% já!"), "promocao-de-natal-20-ja");
  assert.equal(safeName("///"), "post");
  assert.equal(extensionFor("image/jpeg"), "jpg");
  assert.equal(extensionFor(undefined), "png");
});

test("ZIP dos 5 posts usa o texto editado e um ficheiro por rede", () => {
  const files = postTextFiles("Café novo", [
    { platform: "instagram", label: "Instagram", content: "original" },
    { platform: "linkedin", label: "LinkedIn", content: "outro" },
  ], { instagram: "editado" });
  assert.deepEqual(files, [{ name: "cafe-novo-instagram.txt", text: "editado" }, { name: "cafe-novo-linkedin.txt", text: "outro" }]);
  const zip = zipSync(Object.fromEntries(files.map((f) => [f.name, strToU8(f.text)])));
  assert.equal(strFromU8(unzipSync(zip)["cafe-novo-instagram.txt"]), "editado");
});

test("rede da imagem: só nomes conhecidos", () => {
  assert.equal(networkLabel("instagram"), "Instagram");
  assert.equal(networkLabel("X"), "X");
  assert.equal(networkLabel("<script>"), null);
});

test("imagens guardadas 12 meses", () => {
  assert.equal(RETENTION_DAYS.socialImages, 365);
});
