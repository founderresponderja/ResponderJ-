// RJ-4.7: modo de publicação por plataforma.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { publishModeFor, assistedUrlFor, MANUAL_PLATFORMS, PLATFORM_LABELS } from "../shared/publish-modes.ts";

test("Google e Facebook sincronizados publicam pela API", () => {
  assert.equal(publishModeFor("google", "accounts/1/locations/2/reviews/3"), "google");
  assert.equal(publishModeFor("facebook", "123_456"), "facebook");
});

test("TripAdvisor, Booking e reviews manuais são assistidas", () => {
  assert.equal(publishModeFor("tripadvisor", "abc"), "assisted");
  assert.equal(publishModeFor("booking", "abc"), "assisted");
  assert.equal(publishModeFor("google", "manual:uuid"), "assisted");
  assert.equal(publishModeFor("google", null), "assisted");
});

test("cada plataforma assistida abre a página certa", () => {
  assert.match(assistedUrlFor("tripadvisor"), /tripadvisor\.com\/Owners/);
  assert.match(assistedUrlFor("booking"), /admin\.booking\.com/);
});

test("as plataformas do separador «Plataformas» podem todas ser escritas à mão, com nome e página própria", () => {
  // 22/12/2026: a TheFork, o Airbnb, o Yelp, a Uber Eats e a Expedia diziam «Adicione as avaliações à mão» e o formulário não as tinha.
  const lista = readFileSync(new URL("../components/PlatformList.tsx", import.meta.url), "utf8");
  const chaves = [...lista.matchAll(/^\s+key: '([a-z_]+)',/gm)].map((m) => m[1]);
  assert.equal(chaves.length, 9);
  for (const k of [...chaves, "instagram"]) {
    assert.ok((MANUAL_PLATFORMS as readonly string[]).includes(k), k);
    assert.ok(PLATFORM_LABELS[k], k);
    assert.notEqual(assistedUrlFor(k), "https://www.google.com/", k);
  }
  for (const f of ["../server/routes/inbox.ts", "../components/Inbox.tsx"]) assert.match(readFileSync(new URL(f, import.meta.url), "utf8"), /MANUAL_PLATFORMS/, f);
});
