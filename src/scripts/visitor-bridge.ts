import { campaignChannels, campaignTag } from "../lib/visitor-campaign";
import { watchSync } from "./visitor-auto.mjs";
import { announceChange, guardOtherTabs } from "./visitor-auth-events";
guardOtherTabs();
const avatar = document.querySelector<HTMLImageElement>("#brandAvatar");
if (avatar) {
  const unavailable = () => { avatar.hidden = true; };
  avatar.addEventListener("error",unavailable,{once:true});
  if (avatar.complete && !avatar.naturalWidth) unavailable();
}
window.addEventListener("ty-signout", announceChange);
watchSync(
  (
    state: { configured: boolean; sources: { connected: boolean; error: string | null }[] } | null,
    runs: { source: string; state: string; summary?: { received?: number; filtered?: number } }[],
  ) => {
    const el = document.getElementById("syncHealth");
    if (!el) return;
    const mail = runs.find((r) => r.source === "gmail" && r.state === "ok")?.summary;
    const total = (mail?.received || 0) + (mail?.filtered || 0);
    const issues = state?.sources.filter((s) => s.connected && s.error).length;
    el.textContent = !state
      ? "同步状态暂不可用"
      : issues
        ? issues + " 个数据源需检查"
        : total
          ? "已核对 " + total + " 条来信，请刷新查看"
          : !state.configured
            ? "Google 待配置"
            : "已连接 " + state.sources.filter((s) => s.connected).length + " / 3";
  },
);
import { setupAnalysis, type WaReport } from "./whatsapp-analysis";
const campaignForm = document.querySelector<HTMLFormElement>("#campaign-form")!;
const campaignLink = document.querySelector<HTMLInputElement>("#campaign-link")!;
const campaignFeedback = document.querySelector<HTMLElement>("#campaign-feedback")!;
function updateCampaignLink() {
  const form = new FormData(campaignForm);
  const channel =
    campaignChannels.find((item) => item.source === form.get("campaignSource")) || campaignChannels[0];
  const link = new URL(String(form.get("destination")), "https://www.tyuanwaterproof.com");
  link.searchParams.set("utm_source", channel.source);
  link.searchParams.set("utm_medium", channel.medium);
  const campaign = campaignTag(form.get("campaignName"));
  if (campaign) link.searchParams.set("utm_campaign", campaign);
  campaignLink.value = link.href;
  campaignFeedback.textContent = "活动名可用英文字母、数字、短横线和下划线。";
}
campaignForm.addEventListener("input", updateCampaignLink);
campaignForm.addEventListener("change", updateCampaignLink);
campaignForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  updateCampaignLink();
  try {
    await navigator.clipboard.writeText(campaignLink.value);
    campaignFeedback.textContent = "链接已复制。";
  } catch {
    campaignLink.focus();
    campaignLink.select();
    campaignFeedback.textContent = "已选中链接，请手动复制。";
  }
});
updateCampaignLink();

const bridge = window as unknown as {
  visitorReport: () => WaReport;
  openVisitor: (id: string) => void;
  reportRange: () => [string, string];
};
const refresh = setupAnalysis(
  async () => bridge.visitorReport(),
  (id) => bridge.openVisitor(id),
  (path) =>
    Array.from(campaignForm.querySelectorAll("option")).find((o) => o.value === path)?.text || path,
);
const update = () => refresh(...bridge.reportRange());
window.addEventListener("report-update", update);
update();
