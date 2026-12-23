import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const env = {};
vm.runInNewContext(readFileSync("src/scripts/visitor-reports.js", "utf8"), env);
const session = {
  id: 0,
  events: [
    {
      kind: "page",
      path: "/products/old/",
      title: "404 | Page Not Found",
      ms: 1,
      day: "2026-12-01",
    },
    { kind: "email", path: "/products/old/", ms: 2, day: "2026-12-01" },
    {
      kind: "page",
      path: "/es/products/sbs/",
      title: "SBS",
      ms: 3,
      day: "2026-12-01",
      seconds: 15,
    },
    {
      kind: "page",
      path: "/products/sbs/",
      title: "SBS",
      ms: 4,
      day: "2026-12-01",
      seconds: 20,
    },
    { kind: "whatsapp", path: "/products/sbs/", ms: 5, day: "2026-12-01" },
    {
      kind: "page",
      path: "/products/old/",
      title: "404 | Page Not Found",
      ms: 6,
      day: "2026-12-01",
    },
    {
      kind: "page",
      path: "/products/next/",
      title: "NEXT",
      ms: 7,
      day: "2026-12-02",
    },
  ],
};
const { errors, products } = env.aggregateVisits(
  [session],
  "2026-12-01",
  "2026-12-01",
);
assert.equal(errors.size, 1);
assert.equal(errors.get("/products/old/").views, 2);
assert.equal(errors.get("/products/old/").ids.size, 1);
assert.equal(products.size, 1);
const s = products.get("/products/sbs/");
assert.equal(s.hits, 1);
assert.equal(s.views, 2);
assert.equal(s.ids.size, 1);
assert.equal(s.seconds, 35);
console.log("Report aggregation passed");
