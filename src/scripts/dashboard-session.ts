import { announceChange, guardOtherTabs } from './visitor-auth-events';
const form = document.querySelector<HTMLFormElement>('#dashboard-session')!;
const submit = form.querySelector('button')!;
const message = form.querySelector<HTMLElement>('[role=alert]')!;
const logout = form.dataset.action === 'logout';
if (logout) guardOtherTabs();

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  message.hidden = true;
  try {
    const response = await fetch('/api/visitor-session/', {
      method: 'POST', credentials: 'same-origin', mode: 'same-origin', redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), action: form.dataset.action }),
      signal: AbortSignal.timeout(20000)
    });
    if (response.status === 204) {
      announceChange();
      location.replace(logout ? '/visitor-dashboard/login/' : '/visitor-dashboard/');
      return;
    }
    message.textContent = response.status === 429 ? '尝试次数过多，请在 15 分钟后重试。'
      : response.status === 401 ? '账户或密码有误，请重新输入。'
      : response.status === 403 ? '请求来源校验失败，请刷新页面后重试。'
      : '登录服务暂时不可用，请稍后重试。';
  } catch {
    message.textContent = '连接失败，请检查网络后重试。';
  }
  message.hidden = false;
  submit.disabled = false;
});
submit.disabled = false;
export {};
