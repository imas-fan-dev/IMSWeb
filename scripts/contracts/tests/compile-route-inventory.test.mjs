import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vitest";
import {
  collectRouteInventory,
  routeInventoryArtifact,
  runInventoryCli,
} from "../compile-route-inventory.mjs";

function fixture(source) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "imsweb-route-inventory-"));
  fs.writeFileSync(path.join(root, "app.ts"), source);
  return root;
}

function write(root, name, source) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, source);
}

function runFixtureCli(root, arguments_) {
  let stdout = "";
  const artifact = runInventoryCli(arguments_, {
    root,
    output: { json: path.join(root, "current-wire-contract-inventory.json") },
    collectOptions: { entry: "app.ts", entrySymbol: "createApp" },
    writeStdout(value) { stdout += value; },
  });
  return { artifact, stdout };
}

function semanticFixture(overrides = {}) {
  return `
    function createRouter() { return {} as any }
    function jsonSchemaValidator(schema: unknown) { return schema }
    function strictRequestObject(value: unknown) { return value }
    function legacyStripRequestObject(value: unknown) { return value }
    ${overrides.declarations ?? ""}
    export function createApp() {
      const app = createRouter();
      app.post(${overrides.path ?? '"/items"'}, jsonSchemaValidator(${overrides.schema ?? "legacyStripRequestObject({})"}), async (c: any) => {
        ${overrides.requestRead ?? "await c.req.json();"}
        return ${overrides.response ?? 'c.json({ ok: true })'};
      });
      return app;
    }
  `;
}

test.describe('route inventory compiler', () => {
  test("expands factories, mounts, aliases, loops, method arrays, raw reads, and response candidates", () => {
    const root = fixture(`
      function createRouter() { return {} as any }
      function jsonSchemaValidator(schema: unknown) { return schema }
      function querySchemaValidator(schema: unknown) { return schema }
      function paramSchemaValidator(schema: unknown) { return schema }
      function strictRequestObject(value: unknown) { return value }
      function legacyStripRequestObject(value: unknown) { return value }
      function legacyPassthroughRequestObject(value: unknown) { return value }
      const aliasedProjectSchema = legacyStripRequestObject({});
      const transformedProjectSchema = (aliasedProjectSchema as any).transform((value: unknown) => value);
      const METHODS = ["GET", "HEAD"] as const;
      const aliases = ["/one", "/compat"] as const;
      function routes() {
        const router = createRouter();
        for (const route of aliases) {
          router.on(METHODS, route, querySchemaValidator(legacyStripRequestObject({})), (c: any) => c.json({ route }));
        }
        router.put("/hybrid/:id", paramSchemaValidator(strictRequestObject({})), jsonSchemaValidator(legacyPassthroughRequestObject({})), async (c: any) => {
          await c.req.json(); c.req.query("mode"); return c.json({ ok: true });
        });
        router.post("/form", async (c: any) => { await c.req.raw.formData(); JSON.parse("{}"); return c.text("ok"); });
        router.post("/transformed", jsonSchemaValidator(transformedProjectSchema), (c: any) => c.json({ ok: true }));
        router.get("/raw/:id", (c: any) => c.req.param("id"));
        return router;
      }
      export function createApp() { const app = createRouter(); app.route("/api", routes()); return app; }
    `);
    const inventory = collectRouteInventory(root, { entry: "app.ts", entrySymbol: "createApp" });
    assert.equal(inventory.diagnostics.length, 0);
    assert.deepEqual(inventory.routes.map((route) => `${route.method} ${route.path}`).sort(), [
      "GET /api/compat", "GET /api/one", "GET /api/raw/:id", "HEAD /api/compat", "HEAD /api/one", "POST /api/form", "POST /api/transformed", "PUT /api/hybrid/:id",
    ]);
    const hybrid = inventory.routes.find((route) => route.path === "/api/hybrid/:id");
    assert.deepEqual(hybrid.carriers.map((carrier) => [carrier.kind, carrier.policy]).sort(), [
      ["json", "passthrough"], ["param", "accept-and-project"], ["query", "accept-and-project"],
    ]);
    assert.equal(hybrid.carriers.find((carrier) => carrier.kind === "param").syntaxPolicy, "reject");
    const form = inventory.routes.find((route) => route.path === "/api/form");
    assert.deepEqual(form.carriers.map((carrier) => carrier.kind).sort(), ["form-data"]);
    const raw = inventory.routes.find((route) => route.path === "/api/raw/:id");
    assert.deepEqual(raw.carriers.map((carrier) => [carrier.kind, carrier.policy]), [["param", "non-object-applicable"]]);
    const transformed = inventory.routes.find((route) => route.path === "/api/transformed");
    assert.deepEqual(transformed.carriers.map((carrier) => [carrier.kind, carrier.policy]), [["json", "accept-and-project"]]);
    assert.ok(inventory.responses.some((response) => response.path === "/api/hybrid/:id" && response.kind === "json"));
    assert.ok(inventory.responses.some((response) => response.path === "/api/one" && response.kind === "json"));
  });

  test("follows imported request helpers and recognizes route-local validator wrappers", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "imsweb-route-inventory-"));
    write(root, "helpers.ts", `
      export async function readRequest(c: any) { await c.req.json(); return { ok: true }; }
    `);
    write(root, "app.ts", `
      import { readRequest } from "./helpers";
      function createRouter() { return {} as any }
      function strictRequestObject(value: unknown) { return value }
      function mapDeliveryJsonSchemaValidator(schema: unknown) { return schema }
      export function createApp() {
        const app = createRouter();
        app.post("/helper", async (c: any) => { await readRequest(c); return c.json({ ok: true }); });
        app.put("/custom", mapDeliveryJsonSchemaValidator(strictRequestObject({})), (c: any) => c.json({ ok: true }));
        app.get("/raw/:id", (context: any) => { new URL(context.req.raw.url); return c.json({ ok: true }); });
        return app;
      }
    `);
    const inventory = collectRouteInventory(root, { entry: "app.ts", entrySymbol: "createApp" });
    assert.equal(inventory.diagnostics.length, 0);
    assert.deepEqual(
      inventory.carriers.map((carrier) => [carrier.method, carrier.path, carrier.kind, carrier.policy]).sort(),
      [
        ["GET", "/raw/:id", "param", "non-object-applicable"],
        ["POST", "/helper", "json", "accept-and-project"],
        ["PUT", "/custom", "json", "reject"],
      ],
    );
  });

  test("production inventory preserves approved totals and route-level reconciliation", () => {
    const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
    const collected = collectRouteInventory(repositoryRoot);
    const current = routeInventoryArtifact(collected);
    const artifact = JSON.parse(fs.readFileSync(
      path.join(repositoryRoot, "scripts/contracts/current-wire-contract-inventory.json"),
      "utf8",
    ));

    assert.deepEqual(current.counts, {
      mountedRegistrations: 479,
      mountedMethodPaths: 370,
      noInputRoutes: 109,
      requestCarriers: 487,
      policies: {
        reject: 133,
        "accept-and-project": 234,
        passthrough: 17,
        "non-object-applicable": 103,
      },
      responses: { total: 937, json: 843, nonJson: 94 },
      unresolved: 0,
    });
    assert.deepEqual(current.baseline, {
      mountedMethodPaths: 296, carriers: 375, reject: 88, acceptAndProject: 186,
      passthrough: 17, nonObjectApplicable: 84,
    });
    assert.deepEqual(current.reconciliation.baselineCompatible, {
      mountedMethodPaths: 296, requestCarriers: 375,
      policies: { reject: 88, "accept-and-project": 186, passthrough: 17, "non-object-applicable": 84 },
    });
    assert.deepEqual(current.reconciliation.explicitAdminAdditions, [
      { module: "@imsweb/contracts/fudaba", symbol: "adminFudabaGuestSubmissionSettingsRequestSchema", kind: "json", method: "PUT", path: "/api/admin/cards/guest-submission", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/catalog", symbol: "adminCatalogStoryTargetRequestSchema", kind: "json", method: "POST", path: "/api/admin/catalog/story-target", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/catalog", symbol: "adminCatalogCreateCharacterRequestSchema", kind: "json", method: "POST", path: "/api/admin/catalog/characters", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/catalog", symbol: "adminCatalogCharacterStatusRequestSchema", kind: "json", method: "PUT", path: "/api/admin/catalog/character-status", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/catalog", symbol: "adminCatalogDefaultProfileRequestSchema", kind: "json", method: "PUT", path: "/api/admin/catalog/default-profile", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/catalog", symbol: "adminCatalogProfileRequestSchema", kind: "json", method: "PUT", path: "/api/admin/catalog/profiles", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/catalog", symbol: "adminCatalogGroupKindRequestSchema", kind: "json", method: "PUT", path: "/api/admin/catalog/group-kind", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/catalog", symbol: "adminCatalogBindingRequestSchema", kind: "json", method: "PUT", path: "/api/admin/catalog/wiki-bindings", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/catalog", symbol: "adminCatalogProfileImageParamsSchema", kind: "param", method: "GET", path: "/api/admin/catalog/profile-images/:kind/:id", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagFreeQuerySchema", kind: "query", method: "GET", path: "/api/admin/namecard-tags/free", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagPromoteRequestSchema", kind: "json", method: "POST", path: "/api/admin/namecard-tags/free/promote", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagBlockRequestSchema", kind: "json", method: "POST", path: "/api/admin/namecard-tags/free/block", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagPresetListQuerySchema", kind: "query", method: "GET", path: "/api/admin/namecard-tags/presets", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagPresetCreateRequestSchema", kind: "json", method: "POST", path: "/api/admin/namecard-tags/presets", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagPresetParamsSchema", kind: "param", method: "PATCH", path: "/api/admin/namecard-tags/presets/:id", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagPresetUpdateRequestSchema", kind: "json", method: "PATCH", path: "/api/admin/namecard-tags/presets/:id", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagPresetParamsSchema", kind: "param", method: "DELETE", path: "/api/admin/namecard-tags/presets/:id", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagPresetParamsSchema", kind: "param", method: "POST", path: "/api/admin/namecard-tags/presets/:id/merge", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagPresetMergeRequestSchema", kind: "json", method: "POST", path: "/api/admin/namecard-tags/presets/:id/merge", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagBlocklistListQuerySchema", kind: "query", method: "GET", path: "/api/admin/namecard-tags/blocklist", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagBlocklistCreateRequestSchema", kind: "json", method: "POST", path: "/api/admin/namecard-tags/blocklist", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagBlocklistParamsSchema", kind: "param", method: "PATCH", path: "/api/admin/namecard-tags/blocklist/:id", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagBlocklistUpdateRequestSchema", kind: "json", method: "PATCH", path: "/api/admin/namecard-tags/blocklist/:id", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagBlocklistParamsSchema", kind: "param", method: "DELETE", path: "/api/admin/namecard-tags/blocklist/:id", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "adminNamecardTagBlocklistParamsSchema", kind: "param", method: "POST", path: "/api/admin/namecard-tags/blocklist/:id/remove-matches", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "namecardTagValidateRequestSchema", kind: "json", method: "POST", path: "/api/cards/tags/validate", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "namecardTagCardParamsSchema", kind: "param", method: "PUT", path: "/api/community/exchange/cards/:cardId/tags", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "namecardTagSetRequestSchema", kind: "json", method: "PUT", path: "/api/community/exchange/cards/:cardId/tags", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "namecardScanTokenParamsSchema", kind: "param", method: "GET", path: "/api/community/exchange/scan/:token", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/policy", symbol: "adminPolicyCreateRequestSchema", kind: "json", method: "POST", path: "/api/admin/policy", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/policy", symbol: "adminPolicyOrderRequestSchema", kind: "json", method: "PUT", path: "/api/admin/policy/order", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/policy", symbol: "adminPolicyRegistrationRequestSchema", kind: "json", method: "PUT", path: "/api/admin/policy/registration", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/policy", symbol: "adminPolicyParamsSchema", kind: "param", method: "PUT", path: "/api/admin/policy/:id", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/policy", symbol: "adminPolicyUpdateRequestSchema", kind: "json", method: "PUT", path: "/api/admin/policy/:id", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/policy", symbol: "adminPolicyParamsSchema", kind: "param", method: "DELETE", path: "/api/admin/policy/:id", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/policy", symbol: "adminPolicyDeleteRequestSchema", kind: "json", method: "DELETE", path: "/api/admin/policy/:id", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageIdParamsSchema", kind: "param", method: "DELETE", path: "/api/community/exchange/messages/:messageId", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageListQuerySchema", kind: "query", method: "GET", path: "/api/admin/community/exchange/messages", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageListQuerySchema", kind: "query", method: "GET", path: "/api/community/exchange/me/messages", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageIdParamsSchema", kind: "param", method: "GET", path: "/api/community/exchange/messages/:messageId", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageOfficeParamsSchema", kind: "param", method: "GET", path: "/api/community/exchange/offices/:officeId/messages", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageListQuerySchema", kind: "query", method: "GET", path: "/api/community/exchange/offices/:officeId/messages", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba", symbol: "fudabaOfficeSlugParamsSchema", kind: "param", method: "GET", path: "/api/community/exchange/offices/:officeSlug/wall", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/wall", symbol: "fudabaWallQuerySchema", kind: "query", method: "GET", path: "/api/community/exchange/offices/:officeSlug/wall", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageSlugParamsSchema", kind: "param", method: "GET", path: "/api/community/exchange/offices/:slug/mixed-wall", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMixedWallQuerySchema", kind: "query", method: "GET", path: "/api/community/exchange/offices/:slug/mixed-wall", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageSlugParamsSchema", kind: "param", method: "GET", path: "/api/community/exchange/offices/:slug/wall-layout", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMixedWallQuerySchema", kind: "query", method: "GET", path: "/api/community/exchange/offices/:slug/wall-layout", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageSlugParamsSchema", kind: "param", method: "GET", path: "/api/community/exchange/offices/:slug/wall-scene", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMixedWallQuerySchema", kind: "query", method: "GET", path: "/api/community/exchange/offices/:slug/wall-scene", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageOfficeParamsSchema", kind: "param", method: "POST", path: "/api/community/exchange/offices/:officeId/messages", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageCreateRequestSchema", kind: "json", method: "POST", path: "/api/community/exchange/offices/:officeId/messages", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageIdParamsSchema", kind: "param", method: "PUT", path: "/api/admin/community/exchange/messages/:messageId/moderation", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageModerationRequestSchema", kind: "json", method: "PUT", path: "/api/admin/community/exchange/messages/:messageId/moderation", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageIdParamsSchema", kind: "param", method: "PUT", path: "/api/community/exchange/messages/:messageId", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageEditRequestSchema", kind: "json", method: "PUT", path: "/api/community/exchange/messages/:messageId", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageIdParamsSchema", kind: "param", method: "PUT", path: "/api/community/exchange/messages/:messageId/office-moderation", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageModerationRequestSchema", kind: "json", method: "PUT", path: "/api/community/exchange/messages/:messageId/office-moderation", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessageIdParamsSchema", kind: "param", method: "PUT", path: "/api/community/exchange/messages/:messageId/placement", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/messages", symbol: "fudabaMessagePlacementRequestSchema", kind: "json", method: "PUT", path: "/api/community/exchange/messages/:messageId/placement", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba", symbol: "fudabaCardOfficePlacementParamsSchema", kind: "param", method: "PUT", path: "/api/community/exchange/offices/:officeId/cards/:cardId/world-placement", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/wall", symbol: "fudabaWorldPlacementRequestSchema", kind: "json", method: "PUT", path: "/api/community/exchange/offices/:officeId/cards/:cardId/world-placement", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/idol-profiles", symbol: "idolProfileLookupQuerySchema", kind: "query", method: "GET", path: "/idols/api/registry", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/idol-profiles", symbol: "idolProfileLookupQuerySchema", kind: "query", method: "GET", path: "/idols/profile", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/idol-profiles", symbol: "idolProfilePageParamSchema", kind: "param", method: "GET", path: "/idols/:page/api/idol", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/idol-profiles", symbol: "idolProfileDetailQuerySchema", kind: "query", method: "GET", path: "/idols/:page/api/idol", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/idol-profiles", symbol: "idolProfilePageParamSchema", kind: "param", method: "GET", path: "/idols/:page/idol", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/idol-profiles", symbol: "idolProfilePageParamSchema", kind: "param", method: "GET", path: "/idols/:page/idol.html", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: null, symbol: null, kind: "param", method: "GET", path: "/idols/web/*", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: null, symbol: null, kind: "param", method: "GET", path: "/idols/images/*", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/namecards", symbol: "namecardScanTokenParamsSchema", kind: "param", method: "GET", path: "/api/community/exchange/scan/sessions/:token/stream", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/fudaba/characters", symbol: "namecardCharacterCandidatesQuerySchema", kind: "query", method: "GET", path: "/api/community/exchange/characters/candidates", carriers: 1, policy: "reject", actualCarriers: 1 },
      { module: "@imsweb/contracts/koma", symbol: "komaSeriesParamsSchema", kind: "param", method: "GET", path: "/api/koma/:series", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/koma", symbol: "komaSeriesParamsSchema", kind: "param", method: "GET", path: "/api/admin/koma/:series", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/koma", symbol: "adminKomaTranslationParamsSchema", kind: "param", method: "PUT", path: "/api/admin/koma/:series/translations/:comicId", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/koma", symbol: "adminKomaTranslationParamsSchema", kind: "param", method: "DELETE", path: "/api/admin/koma/:series/translations/:comicId", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/koma", symbol: "adminKomaComicParamsSchema", kind: "param", method: "PUT", path: "/api/admin/koma/:series/comics/:kind/:number", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/koma", symbol: "adminKomaComicParamsSchema", kind: "param", method: "DELETE", path: "/api/admin/koma/:series/comics/:kind/:number", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: null, symbol: null, kind: "param", method: "GET", path: "/uploads/koma/:filename", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: null, symbol: null, kind: "param", method: "HEAD", path: "/uploads/koma/:filename", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: null, symbol: null, kind: "param", method: "GET", path: "/uploads/koma/thumb/:filename", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: null, symbol: null, kind: "param", method: "HEAD", path: "/uploads/koma/thumb/:filename", carriers: 1, policy: "non-object-applicable", actualCarriers: 1 },
      { module: "@imsweb/contracts/wiki", symbol: "wikiCategoryCreateParamsSchema", kind: "param", method: "PUT", path: "/api/admin/wiki/agencies/:agencyId/idols/:idolId/story-order", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
      { module: "@imsweb/contracts/wiki", symbol: "wikiStoryOrderRequestSchema", kind: "json", method: "PUT", path: "/api/admin/wiki/agencies/:agencyId/idols/:idolId/story-order", carriers: 1, policy: "accept-and-project", actualCarriers: 1 },
    ]);
    assert.deepEqual(current, artifact);
  });

  test("reports a production baseline mismatch instead of accepting an incomplete inventory", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "imsweb-route-inventory-"));
    write(root, "apps/api/src/app.ts", `
      function createRouter() { return {} as any }
      export function createHonoApp() { const app = createRouter(); app.get("/only", (c: any) => c.req.query("q")); return app; }
    `);
    const inventory = collectRouteInventory(root);
    assert.match(
      inventory.diagnostics.map((issue) => issue.message).join("\n"),
      /baseline-compatible .* expected .* found/,
    );
  });

  test("reports unresolved dynamic routes as fatal diagnostics instead of dropping them", () => {
    const root = fixture(`
      function createRouter() { return {} as any }
      declare function runtimePath(): string;
      export function createApp() { const app = createRouter(); app.get(runtimePath(), () => new Response("ok")); return app; }
    `);
    const inventory = collectRouteInventory(root, { entry: "app.ts", entrySymbol: "createApp" });
    assert.equal(inventory.routes.length, 0);
    assert.equal(inventory.diagnostics.length, 1);
    assert.equal(inventory.diagnostics[0].message, "unresolved dynamic route path");
    assert.equal(inventory.diagnostics[0].file, "app.ts");
  });

  test("CLI check and write own only the JSON artifact while report renders Markdown to stdout", () => {
    const root = fixture(semanticFixture());
    const markdown = path.join(root, "current-wire-contract-inventory.md");
    fs.writeFileSync(markdown, "independent reviewer notes\n");

    const written = runFixtureCli(root, ["--write"]);
    assert.match(written.stdout, /1 mounted method\/path instances, 1 carriers, 2 response expressions/);
    const jsonPath = path.join(root, "current-wire-contract-inventory.json");
    const json = fs.readFileSync(jsonPath, "utf8");
    const parsed = JSON.parse(json);
    assert.equal(parsed.generation.sourceDigest, undefined);
    assert.match(parsed.generation.semanticDigest, /^[a-f0-9]{64}$/);
    const digestProjection = structuredClone(parsed);
    delete digestProjection.generation.semanticDigest;
    assert.equal(
      parsed.generation.semanticDigest,
      crypto.createHash("sha256").update(JSON.stringify(digestProjection)).digest("hex"),
    );
    assert.equal(fs.readFileSync(markdown, "utf8"), "independent reviewer notes\n");

    assert.doesNotThrow(() => runFixtureCli(root, []));
    fs.rmSync(markdown);
    assert.doesNotThrow(() => runFixtureCli(root, []));

    const jsonBeforeReport = fs.readFileSync(jsonPath);
    const report = runFixtureCli(root, ["--report"]).stdout;
    assert.equal(runFixtureCli(root, ["--report"]).stdout, report);
    assert.deepEqual(fs.readFileSync(jsonPath), jsonBeforeReport);
    assert.match(report, /^# Current API wire inventory/m);
    assert.match(report, /Semantic digest: `[a-f0-9]{64}`/);
    assert.match(report, /All mounted registrations \| 1/);
    assert.equal(fs.existsSync(markdown), false);
  });

  test("CLI writes deterministic JSON and rejects stale or invalid mode combinations", () => {
    const root = fixture(semanticFixture());
    runFixtureCli(root, ["--write"]);
    const first = fs.readFileSync(path.join(root, "current-wire-contract-inventory.json"));
    runFixtureCli(root, ["--write"]);
    const second = fs.readFileSync(path.join(root, "current-wire-contract-inventory.json"));
    assert.deepEqual(second, first);

    fs.writeFileSync(path.join(root, "current-wire-contract-inventory.json"), "{}\n");
    assert.throws(() => runFixtureCli(root, []), /route inventory is stale/);
    assert.throws(() => runFixtureCli(root, ["--write", "--report"]), /separate route inventory modes/);
    assert.throws(() => runFixtureCli(root, ["--write", "--write"]), /options may only be specified once/);
    assert.throws(() => runFixtureCli(root, ["--unknown"]), /unknown route inventory option/);
  });

  test("comment-only and unrelated source edits preserve semantic JSON freshness", () => {
    const root = fixture(semanticFixture());
    runFixtureCli(root, ["--write"]);
    const artifactPath = path.join(root, "current-wire-contract-inventory.json");
    const baseline = fs.readFileSync(artifactPath);

    fs.writeFileSync(path.join(root, "app.ts"), `// shifts every source line\n${semanticFixture()}`);
    assert.doesNotThrow(() => runFixtureCli(root, []));

    fs.writeFileSync(path.join(root, "app.ts"), `
      function createRouter() { return {} as any }
      function jsonSchemaValidator(schema: unknown) { return schema }
      function strictRequestObject(value: unknown) { return value }
      function legacyStripRequestObject(value: unknown) { return value }
      export function createApp() {
        const app = createRouter()
        app.post(
          "/items",
          jsonSchemaValidator(legacyStripRequestObject({})),
          async (c: any) => {
            await c.req.json()
            return c.json(({ ok: true }))
          },
        )
        return app
      }
    `);
    assert.doesNotThrow(() => runFixtureCli(root, []));

    fs.writeFileSync(path.join(root, "app.ts"), semanticFixture({
      declarations: "const unused = async (c: any) => { await c.req.json(); return c.json({ ok: true }); };",
    }));
    assert.doesNotThrow(() => runFixtureCli(root, []));

    fs.writeFileSync(path.join(root, "app.ts"), semanticFixture({
      requestRead: "// comment inside the handler\n        await c.req.json();",
    }));
    assert.doesNotThrow(() => runFixtureCli(root, []));

    fs.writeFileSync(path.join(root, "app.ts"), semanticFixture({
      response: "c.json({ /* response comment */ ok: true })",
    }));
    write(root, "unrelated.ts", "// unrelated API source edit\nexport const unrelated = 1;\n");
    assert.doesNotThrow(() => runFixtureCli(root, []));
    runFixtureCli(root, ["--write"]);
    assert.deepEqual(fs.readFileSync(artifactPath), baseline);
  });

  test("anonymous handler identity preserves distinct handlers and factory calls without false deduplication", () => {
    const root = fixture(`
      function createRouter() { return {} as any }
      async function shared(c: any) { return c.json({ ok: true }); }
      function makeHandler() { return async (c: any) => c.json({ ok: true }); }
      export function createApp() {
        const app = createRouter();
        app.get("/inline", async (c: any) => c.json({ ok: true }));
        app.get("/inline", async (c: any) => c.json({ ok: true }));
        app.get("/shared", shared);
        app.get("/shared", shared);
        app.get("/factory", makeHandler());
        app.get("/factory", makeHandler());
        return app;
      }
    `);
    const inventory = collectRouteInventory(root, { entry: "app.ts", entrySymbol: "createApp" });
    const routesAt = (routePath) => inventory.routes.filter((route) => route.path === routePath);

    assert.equal(routesAt("/inline").length, 2);
    assert.equal(new Set(routesAt("/inline").map((route) => route.handlerSymbol)).size, 2);
    assert.equal(routesAt("/shared").length, 1);
    assert.equal(routesAt("/factory").length, 2);
    assert.equal(new Set(routesAt("/factory").map((route) => route.handlerSymbol)).size, 2);
  });

  // node:test subtests do not exist in Vitest. Keeping the wrapper as a counted
  // test that folds the same cases, plus one test per case, preserves the
  // executed count and the wrapper's name while the per-case tests keep the
  // failure localisation the subtests used to provide.
  const linkageMutations = [
    ["mounted route", semanticFixture({ path: '"/renamed"' })],
    ["top-level request carrier", semanticFixture({ requestRead: 'await c.req.json(); c.req.query("mode");' })],
    ["unknown-key policy", semanticFixture({ schema: "strictRequestObject({})" })],
    ["response expression", semanticFixture({ response: "c.json({ ok: false })" })],
    ["non-JSON linkage", semanticFixture({ response: 'c.text("ok")' })],
  ];

  function assertLinkageMutationIsStale(source) {
    const root = fixture(semanticFixture());
    runFixtureCli(root, ["--write"]);
    fs.writeFileSync(path.join(root, "app.ts"), source);
    assert.throws(() => runFixtureCli(root, []), /route inventory is stale/);
  }

  test("route, carrier, policy, response, and non-JSON linkage mutations make JSON stale", () => {
    for (const [, source] of linkageMutations) {
      assertLinkageMutationIsStale(source);
    }
  });

  for (const [name, source] of linkageMutations) {
    test(name, () => {
      assertLinkageMutationIsStale(source);
    });
  }

  const displayCapAndWhitespaceMutations = [
    ["long expression suffix", `c.json({ value: "${"x".repeat(260)}a" })`, `c.json({ value: "${"x".repeat(260)}b" })`],
    ["string whitespace", 'c.json({ value: "a b" })', 'c.json({ value: "a  b" })'],
  ];

  function assertResponseChangeIsStale(before, after) {
    const root = fixture(semanticFixture({ response: before }));
    runFixtureCli(root, ["--write"]);
    fs.writeFileSync(path.join(root, "app.ts"), semanticFixture({ response: after }));
    assert.throws(() => runFixtureCli(root, []), /route inventory is stale/);
  }

  test("response changes after the former display cap and inside string whitespace make JSON stale", () => {
    for (const [, before, after] of displayCapAndWhitespaceMutations) {
      assertResponseChangeIsStale(before, after);
    }
  });

  for (const [name, before, after] of displayCapAndWhitespaceMutations) {
    test(name, () => {
      assertResponseChangeIsStale(before, after);
    });
  }

  test("a new source diagnostic fails closed before write or freshness comparison", () => {
    const root = fixture(semanticFixture());
    runFixtureCli(root, ["--write"]);
    fs.writeFileSync(path.join(root, "app.ts"), semanticFixture({
      declarations: "declare function runtimePath(): string;",
      path: "runtimePath()",
    }));
    assert.throws(
      () => runFixtureCli(root, []),
      (error) => error.diagnostics?.some((issue) => issue.message === "unresolved dynamic route path"),
    );
  });
});
