type Visit = {
  session_id: string; started_at: string; cursor_at: string; source: string; channel: string;
  entry: string; pages: number; contacted: boolean; whatsapp: boolean; email: boolean; confirmed: boolean;
};
type VisitEvent = {
  id: string; kind: string; received_at: string; path: string; target: string; confirmed_at: string | null;
};

const endpoint = '/api/visitor-dashboard/';
const filter = document.querySelector<HTMLFormElement>('#filters')!;
const dateInput = filter.querySelector<HTMLInputElement>('[name=date]')!;
const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' });
let trackingToday = true;
dateInput.value = calendar.format(new Date());
function readFilters() {
  const query = new URLSearchParams();
  new FormData(filter).forEach((value, name) => { if (typeof value === 'string') query.set(name, value); });
  return query;
}
let params = readFilters();
const table = document.querySelector<HTMLTableSectionElement>('#visits')!;
const timeline = document.querySelector<HTMLOListElement>('#timeline')!;
const refreshStatus = document.querySelector<HTMLElement>('#refresh-status')!;
const detailStatus = document.querySelector<HTMLElement>('#detail-status')!;
const older = document.querySelector<HTMLButtonElement>('#older')!;
const latest = document.querySelector<HTMLButtonElement>('#latest')!;
const empty = document.querySelector<HTMLElement>('#empty')!;
let selected = '';
let requestId = 0;
let detailId = 0;
let busy = false;
let pageEnd: Visit | undefined;
let before: Visit | undefined;

async function read<T>(query: URLSearchParams): Promise<T> {
  const response = await fetch(endpoint + '?' + query);
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || '暂时无法读取数据');
  }
  return response.json();
}

function cell(row: HTMLTableRowElement, value: string, className = '') {
  const td = row.insertCell();
  td.textContent = value;
  td.className = className;
  return td;
}

function renderVisits(visits: Visit[]) {
  table.replaceChildren();
  const channel: Record<string, string> = { direct: '直接访问', referral: '引荐', search: '自然搜索', paid: '广告', internal: '站内跳转' };
  for (const visit of visits) {
    const row = table.insertRow();
    row.classList.toggle('selected', visit.session_id === selected);
    const time = document.createElement('button');
    time.type = 'button';
    time.className = 'visit-button';
    time.textContent = clock.format(new Date(visit.started_at));
    time.setAttribute('aria-pressed', String(visit.session_id === selected));
    time.addEventListener('click', () => {
      selected = visit.session_id;
      table.querySelectorAll('.selected').forEach(item => item.classList.remove('selected'));
      table.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
      row.classList.add('selected');
      time.setAttribute('aria-pressed', 'true');
      timeline.replaceChildren();
      detailStatus.textContent = '正在读取会话';
      void details();
    });
    cell(row, '').append(time);
    cell(row, [visit.source, channel[visit.channel]].filter(Boolean).join(' · '));
    cell(row, visit.entry || '—', 'path');
    cell(row, String(visit.pages));
    const status = document.createElement('span');
    status.className = 'badge ' + (visit.confirmed ? 'confirmed' : visit.contacted ? 'pending' : '');
    const actions = [visit.whatsapp && 'WhatsApp', visit.email && '邮件'].filter(Boolean).join('、');
    status.textContent = visit.confirmed ? '已确认收件' : actions ? '已点' + actions : '未记录联系动作';
    cell(row, '').append(status);
  }
  empty.hidden = visits.length > 0;
  empty.textContent = '暂无符合条件的会话。';
}

async function details() {
  if (!selected) return;
  const id = ++detailId;
  try {
    const query = new URLSearchParams(params);
    query.set('session', selected);
    const events = await read<VisitEvent[]>(query);
    if (id !== detailId) return;
    if (timeline.contains(document.activeElement)) return;
    timeline.replaceChildren();
    detailStatus.textContent = events.length ? '按事件接收时间排序' : '这次会话暂无事件。';
    const names: Record<string, string> = { page: '浏览页面', click: '站内点击', whatsapp: '点击 WhatsApp', email: '点击邮件', form: '表单提交成功' };
    const targets: Record<string, string> = { button: '按钮', external: '外部链接', download: '下载' };
    for (const event of events) {
      const item = document.createElement('li');
      const time = document.createElement('time');
      time.textContent = clock.format(new Date(event.received_at));
      item.append(time, names[event.kind] || event.kind);
      const path = document.createElement('p');
      path.textContent = event.path + (event.target ? ' → ' + (targets[event.target] || event.target) : '');
      item.append(path);
      if (event.kind === 'whatsapp' || event.kind === 'email') {
        const ref = document.createElement('p');
        ref.textContent = '询价编号 TY-' + event.id;
        item.append(ref);
        if (event.confirmed_at) {
          item.append('已确认收件');
        } else {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = '确认已收到此编号的询盘';
          button.addEventListener('click', async () => {
            button.disabled = true;
            try {
              const response = await fetch(endpoint, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: event.id })
              });
              if (!response.ok) throw new Error();
              button.blur();
              void refresh(true);
            } catch {
              button.disabled = false;
              detailStatus.textContent = '保存失败，请重试。';
            }
          });
          item.append(button);
        }
      }
      timeline.append(item);
    }
  } catch {
    if (id === detailId) detailStatus.textContent = '会话详情暂时无法更新。';
  }
}

async function refresh(force = false) {
  if (busy && !force) return;
  busy = true;
  const id = ++requestId;
  if (trackingToday && !before) {
    params.set('date', calendar.format(new Date()));
    if (document.activeElement !== dateInput) dateInput.value = params.get('date')!;
  }
  const query = new URLSearchParams(params);
  if (before) {
    query.set('before', before.cursor_at);
    query.set('beforeSession', before.session_id);
  }
  try {
    const data = await read<{ rows: Visit[]; more: boolean }>(query);
    if (id !== requestId) return;
    renderVisits(data.rows);
    pageEnd = data.rows.at(-1);
    older.hidden = !data.more;
    latest.hidden = !before;
    refreshStatus.textContent = '更新于 ' + clock.format(new Date());
    await details();
  } catch (error) {
    if (id === requestId) {
      refreshStatus.textContent = error instanceof Error ? error.message : '暂时无法读取数据';
      if (!empty.hidden) empty.textContent = refreshStatus.textContent;
    }
  } finally {
    if (id === requestId) busy = false;
  }
}

filter.addEventListener('submit', event => {
  event.preventDefault();
  trackingToday = dateInput.value === calendar.format(new Date());
  params = readFilters();
  before = undefined;
  selected = '';
  detailId++;
  timeline.replaceChildren();
  detailStatus.textContent = '选择一条会话查看访问轨迹。';
  void refresh(true);
});
older.addEventListener('click', () => { before = pageEnd; void refresh(true); });
latest.addEventListener('click', () => { before = undefined; void refresh(true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
window.setInterval(() => { if (!document.hidden) void refresh(); }, 5000);
void refresh();
