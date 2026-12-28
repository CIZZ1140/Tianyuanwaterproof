export const el = (id) => document.getElementById(id);
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
export const entries = (map, selected) =>
  Object.entries(map)
    .map(
      ([k, v]) => `<option value="${esc(k)}" ${selected === k ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("");
export const dateText = (value, time = true) =>
  value
    ? new Date(new Date(value).valueOf() + 28800000)
        .toISOString()
        .slice(0, time ? 16 : 10)
        .replace("T", " ")
    : "—";
export const today = () => dateText(Date.now(), false);
export function notice(message = "", tone = "") {
  el("notice").textContent = message;
  el("notice").hidden = !message;
  el("notice").className = tone;
}
let timer;
export function toast(message) {
  clearTimeout(timer);
  const t = el("toast");
  t.textContent = message;
  if (t.showPopover) t.showPopover();
  else t.classList.add("on");
  timer = setTimeout(() => {
    if (t.hidePopover) t.hidePopover();
    else t.classList.remove("on");
  }, 3500);
}
export function dialog(title, body) {
  el("editorTitle").textContent = title;
  el("panel").innerHTML = body;
  if (!el("editor").open) el("editor").showModal();
  el("editor").scrollTop = 0;
}
export const closeDialog = () => el("editor").close();
export async function request(route, body) {
  const res = await fetch("/api/visitor-" + route, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    mode: "same-origin",
    redirect: "error",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(38000),
  });
  if (res.status === 401) {
    location.replace("/visitor-dashboard/login/");
    throw Error("请重新登录");
  }
  const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(
      data.error ||
        (res.status === 409
          ? "记录有更新，请刷新后再保存。"
          : res.status === 403
            ? "当前账号无操作权限。"
            : "暂时无法完成，请稍后重试。"),
    );
  return data;
}
export function guarded(form, handler) {
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector('[type="submit"]'),
      error = form.querySelector('[role="alert"]');
    if (button.disabled) return;
    button.disabled = true;
    error.textContent = "";
    try {
      await handler(Object.fromEntries(new FormData(form)));
    } catch (err) {
      error.textContent = err.message || "操作未完成，请重试。";
    } finally {
      button.disabled = false;
    }
  };
}
export const submit = (label) =>
  `<div role="alert" class="error"></div><div class="actions"><button class="primary" type="submit">${esc(label)}</button></div>`;
export function csv(name, rows) {
  const cell = (v) => {
    let text = String(v ?? "");
    if (/^[\s\uFEFF]*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const body = "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
