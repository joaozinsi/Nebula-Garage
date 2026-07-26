import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const clientDir = path.join(rootDir, "dist", "client");
const serverEntry = path.join(rootDir, "dist", "server", "index.js");
const outputDir = path.join(rootDir, "github-pages");
const pagesBasePath = normalizeBasePath(
  process.env.GITHUB_PAGES_BASE_PATH ?? "/Nebula-Garage",
);

await rm(outputDir, { force: true, recursive: true });
await mkdir(outputDir, { recursive: true });
await cp(clientDir, outputDir, { recursive: true });
await rewriteBuiltAssets(outputDir, pagesBasePath);

const workerUrl = pathToFileURL(serverEntry);
workerUrl.searchParams.set("github-pages-export", Date.now().toString());

const { default: worker } = await import(workerUrl.href);
const response = await worker.fetch(
  new Request("https://joaozinsi.github.io/", {
    headers: { accept: "text/html" },
  }),
  {
    ASSETS: {
      fetch: async () => new Response("Not found", { status: 404 }),
    },
  },
  {
    passThroughOnException() {},
    waitUntil() {},
  },
);

if (!response.ok) {
  throw new Error(`Failed to render static HTML: ${response.status}`);
}

const html = rewriteRootAssetPaths(await response.text(), pagesBasePath);
await writeFile(path.join(outputDir, "index.html"), html, "utf8");
await writeFile(path.join(outputDir, "404.html"), html, "utf8");
await writeFile(path.join(outputDir, ".nojekyll"), "", "utf8");

console.log(`GitHub Pages export ready at ${path.relative(rootDir, outputDir)}`);

function normalizeBasePath(basePath) {
  const trimmed = basePath.trim().replace(/\/+$/g, "");

  if (!trimmed || trimmed === "/") {
    return "";
  }

  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

async function rewriteBuiltAssets(directory, basePath) {
  const entries = await readdir(directory, { withFileTypes: true });

  await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        await rewriteBuiltAssets(entryPath, basePath);
        return;
      }

      if (!/\.(css|html|js|json|txt)$/i.test(entry.name)) {
        return;
      }

      const original = await readFile(entryPath, "utf8");
      const rewritten = rewriteRootAssetPaths(original, basePath);

      if (rewritten !== original) {
        await writeFile(entryPath, rewritten, "utf8");
      }
    }),
  );
}

function rewriteRootAssetPaths(source, basePath) {
  if (!basePath) {
    return rewriteVitePreloadBasePath(
      rewriteLocalFontPaths(source, basePath),
      basePath,
    );
  }

  const rewritten = source
    .replaceAll("/assets/", `${basePath}/assets/`)
    .replaceAll("/favicon.svg", `${basePath}/favicon.svg`)
    .replaceAll("/file.svg", `${basePath}/file.svg`)
    .replaceAll("/globe.svg", `${basePath}/globe.svg`)
    .replaceAll("/window.svg", `${basePath}/window.svg`)
    .replaceAll("/_vinext/", `${basePath}/_vinext/`);

  return rewriteVitePreloadBasePath(
    rewriteLocalFontPaths(rewritten, basePath),
    basePath,
  );
}

function rewriteLocalFontPaths(source, basePath) {
  const fontBase = basePath
    ? `${basePath}/assets/_vinext_fonts/`
    : "/assets/_vinext_fonts/";

  return source.replace(
    /url\([^)]*?\.vinext[\\/]+fonts[\\/]+/g,
    `url(${fontBase}`,
  );
}

function rewriteVitePreloadBasePath(source, basePath) {
  if (!basePath) {
    return source;
  }

  const preloadBase = `${basePath}/`;

  return source
    .replaceAll(
      "function(e){return`/`+e}",
      `function(e){return e.startsWith("/")?e:\`${preloadBase}\`+e}`,
    )
    .replaceAll(
      'function(e){return"/"+e}',
      `function(e){return e.startsWith("/")?e:"${preloadBase}"+e}`,
    );
}
