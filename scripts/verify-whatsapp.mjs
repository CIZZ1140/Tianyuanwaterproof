// Run after astro build. No network, real clicks, or database credentials needed.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { parse } from "parse5";
import { localizedPaths } from "../src/i18n/routes.mjs";
import {
  languages,
  label,
  compose,
  validTarget,
} from "../src/lib/whatsapp.mjs";
import copy from "../src/i18n/whatsapp.json" with { type: "json" };

const root = process.argv[2] || ".vercel/output/static";
let links = 0,
  pages = 0;
function walk(node, visit) {
  visit(node);
  for (const child of node.childNodes || []) walk(child, visit);
}
for (const [key, row] of Object.entries(copy)) {
  assert.equal(row.length, languages.length + 1, key);
  assert.ok(
    row.every((x) => x.trim()),
    key,
  );
}
for (const lang of languages) {
  for (const path of localizedPaths) {
    const file = join(root, lang === "en" ? "" : lang, path, "index.html");
    const html = await readFile(file, "utf8");
    let count = 0;
    walk(parse(html), (node) => {
      if (node.tagName !== "a") return;
      const href = node.attrs.find((a) => a.name === "href")?.value;
      if (!href?.startsWith("https://wa.me/")) return;
      const text = new URL(href).searchParams.get("text");
      assert.ok(text?.trim(), file);
      assert.doesNotMatch(
        text,
        /\[TY-|https?:|undefined|@|[\u200b-\u200d\ufeff]/i,
        file,
      );
      if (path === "/") assert.equal(text, label("home", lang));
      if (path.startsWith("/products/sbs-"))
        assert.equal(text, compose(lang, "product", label("sbs", lang)));
      count++;
    });
    assert.ok(count > 0, file);
    pages++;
    links += count;
  }
}
assert.ok(validTarget("wa:footer:product:sbs-bitumen:selected"));
for (const value of [
  "wa:footer:product:name@example.com:selected",
  "wa:form:general::edited:note",
  "wa:unknown:product:p:default",
])
  assert.ok(!validTarget(value));
console.log("PASS", pages, "pages,", links, "links, seven languages");
