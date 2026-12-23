import assert from "node:assert/strict";
import { detect, metrics, ipFrom, activity } from "../src/lib/visitor-v2.mjs";
assert.equal(ipFrom(new Headers({ "x-forwarded-for": "192.0.2.9" })), null);
assert.equal(
  ipFrom(new Headers({ "x-vercel-forwarded-for": "2001:db8::1" })),
  "2001:db8::1",
);
assert.equal(
  ipFrom(new Headers({ "x-vercel-forwarded-for": "invalid" })),
  null,
);
assert.equal(detect("Googlebot").suspect, true);
assert.equal(detect("Mozilla Chrome/104.2").browser, "Chrome");
assert.equal(detect("HeadlessChrome/101").suspect, true);
assert.deepEqual(metrics({ seconds: 9000, depth: 300 }), null);
assert.deepEqual(metrics({ seconds: 37, depth: 90 }), [37, 90]);
assert.equal(
  activity({ suspect: false, burst: false, seconds: null, clicks: 0 }),
  5,
);
assert.equal(
  activity({ suspect: false, burst: true, seconds: 0, clicks: 0 }),
  1,
);
assert.equal(
  activity({ suspect: false, burst: false, seconds: 60, clicks: 0 }),
  0,
);
console.log("visitor-v2 checks passed");
