// Recarregar uma vez quando a app aberta é de uma versão anterior.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isStaleVersionError, shouldReloadNow } from "../utils/staleVersion.ts";

test("reconhece o erro de ficheiro de ecrã antigo", () => {
  assert.ok(isStaleVersionError("Uncaught TypeError: Failed to fetch dynamically imported module: https://www.responderja.pt/assets/LoginPage-BEYld4Gy.js"));
  assert.ok(isStaleVersionError(new Error("Importing a module script failed.")));
  assert.ok(!isStaleVersionError("Cannot read properties of undefined"));
});

test("não recarrega em ciclo", () => {
  assert.ok(shouldReloadNow(null, 1000));
  assert.ok(!shouldReloadNow(1000, 30_000));
  assert.ok(shouldReloadNow(1000, 70_000));
});

test("o segundo aviso do mesmo ficheiro não fica registado como erro (25/12/2026)", async () => {
  const { reloadIfStale } = await import("../utils/staleVersion.ts");
  let vezes = 0; const guardado: Record<string, string> = {};
  Object.assign(globalThis, { window: { location: { reload: () => { vezes++; } } }, sessionStorage: { getItem: (k: string) => guardado[k] ?? null, setItem: (k: string, v: string) => { guardado[k] = v; } } });
  try {
    const erro = "Failed to fetch dynamically imported module: https://www.responderja.pt/assets/Backoffice-x.js";
    assert.deepEqual([reloadIfStale(erro), reloadIfStale(erro), reloadIfStale("outro erro")], [true, true, false]);
    assert.equal(vezes, 1);
  } finally { delete (globalThis as any).window; delete (globalThis as any).sessionStorage; }
});
