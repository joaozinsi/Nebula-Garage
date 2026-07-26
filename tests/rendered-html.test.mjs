import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const templateRoot = new URL("../", import.meta.url);
const previewRoot = new URL("../app/_sites-preview/", import.meta.url);

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the Nebula Garage landing page", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(
    html,
    /<title>Nebula Garage \| Montadora de Hipercarros<\/title>/i,
  );
  assert.match(html, /NEBULA-01/);
  assert.match(html, /ignition-intro/);
  assert.match(html, /Pular para conteúdo/);
  assert.match(html, /Visão da empresa/);
  assert.match(html, /Engenharia emocional/);
  assert.match(html, /Atelier orbital/);
  assert.match(html, /Experiência de posse/);
  assert.match(html, /Entrar no programa/);
  assert.doesNotMatch(
    html,
    /codex-preview|SkeletonPreview|react-loading-skeleton/,
  );
});

test("removes starter-only preview assets", async () => {
  const [css, page, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(css, /canvas-stage/);
  assert.match(css, /neon-contour-run/);
  assert.match(css, /neon-sketch-complete/);
  assert.match(css, /neon-sketch-scan/);
  assert.match(css, /skip-link/);
  assert.match(css, /pointer-events: none/);
  assert.match(css, /--ignition-duration: 12\.8s/);
  assert.match(css, /url\("\.\/nebula-sketch-neon-detail\.png"\)/);
  assert.match(css, /url\("\.\/nebula-sketch-neon-strong\.png"\)/);
  assert.match(css, /url\("\.\/nebula-hypercar\.png"\)/);
  assert.doesNotMatch(css, /url\("\/assets\/nebula-/);
  assert.match(page, /GITHUB_PAGES_BASE_PATH/);
  assert.match(page, /PUBLIC_ASSET_SEGMENT/);
  assert.match(page, /nebula-sketch-neon-detail\.png/);
  assert.match(page, /nebula-sketch-neon-strong\.png/);
  assert.doesNotMatch(page, /ignition-headlight|headlight-left|headlight-right/);
  assert.match(page, /@react-three\/fiber/);
  assert.match(page, /PARTICLE_COUNTS/);
  assert.match(page, /INTRO_TIMEOUT_MS/);
  assert.match(page, /nebula-hypercar\.png/);
  assert.match(layout, /lang="pt-BR"/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  assert.doesNotMatch(page, /_sites-preview|codex-preview/);
  assert.doesNotMatch(
    layout,
    /codex-preview|_sites-preview|themeColor|\bViewport\b/,
  );

  await access(new URL("public/assets/nebula-hypercar.png", templateRoot));
  await access(
    new URL("public/assets/nebula-sketch-neon-detail.png", templateRoot),
  );
  await access(
    new URL("public/assets/nebula-sketch-neon-strong.png", templateRoot),
  );
  await assert.rejects(access(previewRoot));
});
