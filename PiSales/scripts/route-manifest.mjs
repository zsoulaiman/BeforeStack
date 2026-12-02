#!/usr/bin/env node
/**
 * Frontend route manifest generator (dependency-free).
 *
 * Walks the Next.js App Router `app/` tree and prints the URL routes implied
 * by `page.tsx` (pages) and `route.ts(x)` (API handlers), applying App Router
 * conventions:
 *   - route groups `(group)` are stripped from the URL
 *   - private folders `_foo` are ignored
 *   - dynamic segments `[id]` / `[...slug]` are kept verbatim
 *
 * Used as the static safety net for the architecture overhaul
 * (plan architecture-overhaul-21e4fe): regenerate and diff to prove the set
 * of reachable routes only changes intentionally.
 *
 *   node scripts/route-manifest.mjs > scripts/baseline-routes.txt
 */

import { readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, "..", "app");

/** @param {string} seg */
function isIgnoredSegment(seg) {
  return seg.startsWith("_") || seg === "node_modules";
}

/** Convert a filesystem segment to its URL contribution (may be empty). */
function segmentToUrl(seg) {
  if (seg.startsWith("(") && seg.endsWith(")")) return ""; // route group
  return seg;
}

const routes = new Set();

/** @param {string} dir @param {string[]} urlParts */
function walk(dir, urlParts) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (isIgnoredSegment(entry)) continue;
      const contribution = segmentToUrl(entry);
      walk(full, contribution ? [...urlParts, contribution] : urlParts);
    } else {
      const url = "/" + urlParts.join("/");
      if (/^page\.(tsx|ts|jsx|js)$/.test(entry)) {
        routes.add(`PAGE  ${url === "/" ? "/" : url}`);
      } else if (/^route\.(ts|tsx|js)$/.test(entry)) {
        routes.add(`API   ${url === "/" ? "/" : url}`);
      }
    }
  }
}

if (!existsSync(appDir)) {
  console.error(`app/ directory not found at ${appDir}`);
  process.exit(1);
}

walk(appDir, []);

const sorted = [...routes].sort((a, b) => a.localeCompare(b));
for (const r of sorted) console.log(r);
console.error(`TOTAL ${sorted.length}`);
