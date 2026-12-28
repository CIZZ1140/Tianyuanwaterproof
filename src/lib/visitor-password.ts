import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const salesUsername = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[a-z][a-z0-9._-]{2,23}$/.test(v) &&
  !["dashboard", "admin", "legacy", "system", "gmail"].includes(v);
export const salesPassword = (v: unknown): v is string =>
  typeof v === "string" &&
  v.trim().length >= 14 &&
  v.length <= 128 &&
  !/[\x00-\x1f]/.test(v) &&
  new Set(v).size >= 5;

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}
export async function encodeSalesPassword(password: string) {
  const salt = randomBytes(18).toString("base64url");
  return "s1." + salt + "." + (await derive(password, salt)).toString("hex");
}
export async function checkSalesPassword(password: string, encoded?: string) {
  const valid = encoded && /^s1\.[\w-]{24}\.[\da-f]{64}$/.test(encoded);
  const [, salt, key] = valid ? encoded.split(".") : ["", "unused", "0".repeat(64)];
  const actual = await derive(password, salt);
  return timingSafeEqual(actual, Buffer.from(key, "hex")) && !!valid;
}
