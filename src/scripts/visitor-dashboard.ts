type Visit = {
  session_id: string; started_at: string; cursor_at: string; source: string; channel: string;
  country: string | null; device: string | null;
  entry: string; pages: number; contacted: boolean; whatsapp: boolean; email: boolean; confirmed: boolean; pending: boolean;
};
type VisitEvent = {
  id: string; kind: string; received_at: string; path: string; target: string; title: string; confirmed_at: string | null;
};
type PageOption = { path: string; title: string | null };
type DashboardData = {
  rows: Visit[]; more: boolean; pages: PageOption[]; sources: string[];
  overview: { sessions: number; contacted: number; confirmed: number };
  products: (PageOption & { sessions: number; clicks: number })[];
};

const endpoint = '/api/visitor-dashboard/';
const filter = document.querySelector<HTMLFormElement>('#filters')!;
const rangeInput = filter.querySelector<HTMLSelectElement>('[name=range]')!;
const startInput = filter.querySelector<HTMLInputElement>('[name=start]')!;
const endInput = filter.querySelector<HTMLInputElement>('[name=end]')!;
const pageInput = filter.querySelector<HTMLInputElement>('[name=page]')!;
const sourceInput = filter.querySelector<HTMLInputElement>('[name=source]')!;
const statusInput = filter.querySelector<HTMLSelectElement>('[name=status]')!;
const sources = document.querySelector<HTMLDataListElement>('#visitor-sources')!;
const pages = document.querySelector<HTMLDataListElement>('#visitor-pages')!;
const productNames: Record<string, string> = JSON.parse(filter.dataset.productNames || '{}');
const channels: Record<string, string> = { direct: '直接访问', referral: '引荐', search: '自然搜索', paid: '广告', internal: '站内跳转' };
const devices: Record<string, string> = { mobile: '手机', desktop: '电脑', tablet: '平板' };
const regions = new Intl.DisplayNames('zh-CN', { type: 'region', fallback: 'none' });
const productLabels: Record<string, string> = {
  'laminated-asphalt-shingles-manufacturer': '层压沥青瓦',
  '3-tab-asphalt-shingles-wholesale': '三片式沥青瓦',
  'artistic-asphalt-shingles-supplier': '艺术沥青瓦',
  'sbs-bitumen-waterproofing-membrane-manufacturer': 'SBS 防水卷材',
  'app-modified-bitumen-waterproofing-membrane-manufacturer': 'APP 防水卷材',
  'self-adhesive-bitumen-waterproofing-membrane-wholesale': '自粘防水卷材',
  'tpo-waterproofing-membrane-manufacturer': 'TPO 防水卷材',
  'pvc-waterproofing-membrane-manufacturer': 'PVC 防水卷材',
  'epdm-waterproofing-membrane-wholesale': 'EPDM 防水卷材',
  'polyurethane-waterproof-coating-factory': '聚氨酯防水涂料',
  'two-component-polyurethane-waterproof-coating': '双组分聚氨酯防水涂料'
};
const pageValues = new Map<string, string>();
const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' });
const today = () => calendar.format(new Date());
startInput.value = endInput.value = today();
let activeRange = rangeInput.value;
function dateRange(range: string) {
  const now = today();
  const shift = (days: number) => new Date(Date.parse(now) + days * 86_400_000).toISOString().slice(0, 10);
  if (range === 'custom') return [startInput.value, endInput.value];
  if (range === 'yesterday') return [shift(-1), shift(-1)];
  return [shift(range === 'today' ? 0 : 1 - Number(range)), now];
}
function readFilters() {
  const [start, end] = dateRange(rangeInput.value);
  const source = sourceInput.value.trim();
  const channel = Object.keys(channels).find(key => channels[key] === source);
  const host = Array.from(sources.options).some(option => option.value === source) && !channel;
  return new URLSearchParams({
    start, end, status: statusInput.value,
    source: channel ? 'channel:' + channel : host ? 'domain:' + source : source,
    page: pageValues.get(pageInput.value) || pageInput.value.trim(),
    reference: String(new FormData(filter).get('reference') || '').trim()
  });
}
let params = readFilters();
const table = document.querySelector<HTMLTableSectionElement>('#visits')!;
const timeline = document.querySelector<HTMLOListElement>('#timeline')!;
const refreshStatus = document.querySelector<HTMLElement>('#refresh-status')!;
const periodLabel = document.querySelector<HTMLElement>('#active-period')!;
const detailStatus = document.querySelector<HTMLElement>('#detail-status')!;
const older = document.querySelector<HTMLButtonElement>('#older')!;
const latest = document.querySelector<HTMLButtonElement>('#latest')!;
const empty = document.querySelector<HTMLElement>('#empty')!;
const detailTabs = document.querySelector<HTMLElement>('#detail-tabs')!;
const detailTitle = document.querySelector<HTMLElement>('#detail-title')!;
const history = document.querySelector<HTMLDetailsElement>('#history')!;
const productTable = document.querySelector<HTMLTableSectionElement>('#product-performance')!;
const productsEmpty = document.querySelector<HTMLElement>('#products-empty')!;
let selected = '';
let mode = 'all';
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

function pageName(path: string, title?: string | null) {
  const slug = path.match(/\/products\/([^/]+)\/?$/)?.[1];
  return (slug && (productLabels[slug] || productNames[slug])) || title || ({ '/': '首页', '/contact/': '联系页', '/products/': '产品列表' } as Record<string, string>)[path] || path;
}

function pageLink(path: string, title?: string | null) {
  const name = pageName(path, title);
  if (!/^\/(?!\/)[a-z0-9_./%~-]*$/i.test(path)) return document.createTextNode(name);
  const link = document.createElement('a');
  link.href = new URL(path, location.origin).href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = name;
  return link;
}

function setMode(value: string) {
  mode = value;
  detailTitle.textContent = mode === 'pages' ? '浏览页面' : '会话详情';
  detailTabs.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
}

function openVisit(id: string, view: string, row: HTMLTableRowElement) {
  selected = id;
  setMode(view);
  table.querySelectorAll('.selected').forEach(item => item.classList.remove('selected'));
  table.querySelectorAll('[aria-pressed=true]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  row.classList.add('selected');
  row.querySelector(view === 'pages' ? '[data-browse]' : '[data-visit]')?.setAttribute('aria-pressed', 'true');
  detailTabs.hidden = false;
  timeline.replaceChildren();
  detailStatus.textContent = '正在读取会话';
  void details();
  if (matchMedia('(max-width:1080px)').matches) detailTitle.scrollIntoView({ block: 'start' });
}

function renderOverview(data: DashboardData) {
  document.querySelector('#session-total')!.textContent = data.overview.sessions.toLocaleString('zh-CN');
  document.querySelector('#contact-total')!.textContent = data.overview.contacted.toLocaleString('zh-CN');
  document.querySelector('#confirmed-total')!.textContent = data.overview.confirmed.toLocaleString('zh-CN');
  const sourceOptions = [...Object.values(channels), ...data.sources.filter(source => source !== 'deployment-check').sort()];
  sources.replaceChildren(...sourceOptions.map(value => new Option(value, value)));
  pageValues.clear();
  pages.replaceChildren(...data.pages.map(({path, title}) => {
    const name = pageName(path, title);
    const label = name === path ? path : name + ' · ' + path;
    pageValues.set(label, path);
    return new Option(label, label);
  }));
  productTable.replaceChildren();
  const maxSessions = Math.max(1, ...data.products.map(product => product.sessions));
  for (const product of data.products) {
    const row = productTable.insertRow();
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'visit-button';
    select.textContent = pageName(product.path, product.title);
    select.title = product.path;
    select.addEventListener('click', () => {
      pageInput.value = [...pageValues].find(([, path]) => path === product.path)?.[0] || product.path;
      filter.requestSubmit();
      table.scrollIntoView({ block: 'nearest' });
    });
    cell(row, '').append(select);
    const volume = document.createElement('span');
    volume.className = 'volume';
    const meter = document.createElement('meter');
    meter.max = maxSessions;
    meter.value = product.sessions;
    meter.setAttribute('aria-hidden', 'true');
    volume.append(meter, String(product.sessions));
    cell(row, '').append(volume);
    cell(row, String(product.clicks));
  }
  productsEmpty.hidden = data.products.length > 0;
  productsEmpty.textContent = '这个范围暂无产品页活动。';
}

function renderVisits(visits: Visit[]) {
  table.replaceChildren();
  for (const visit of visits) {
    const row = table.insertRow();
    row.classList.toggle('selected', visit.session_id === selected);
    const time = document.createElement('button');
    time.type = 'button';
    time.className = 'visit-button';
    time.dataset.visit = '';
    const start = new Date(visit.started_at);
    time.textContent = (activeRange !== 'today' ? calendar.format(start).slice(5) + ' ' : '') + clock.format(start);
    time.setAttribute('aria-pressed', String(visit.session_id === selected && mode === 'all'));
    time.addEventListener('click', () => openVisit(visit.session_id, 'all', row));
    cell(row, '').append(time);
    cell(row, [visit.source, channels[visit.channel]].filter(Boolean).join(' · '));
    cell(row, visit.country ? regions.of(visit.country) || visit.country : '未知', 'visitor-context');
    cell(row, devices[visit.device || ''] || '未知', 'visitor-context');
    cell(row, visit.entry ? '' : '—', 'path').append(visit.entry ? pageLink(visit.entry) : '');
    const browse = document.createElement('button');
    browse.type = 'button';
    browse.className = 'page-count';
    browse.dataset.browse = '';
    browse.textContent = String(visit.pages);
    browse.setAttribute('aria-label', '查看这次会话浏览的 ' + visit.pages + ' 个页面');
    browse.setAttribute('aria-pressed', String(visit.session_id === selected && mode === 'pages'));
    browse.addEventListener('click', () => openVisit(visit.session_id, 'pages', row));
    cell(row, '').append(browse);
    const status = document.createElement('span');
    status.className = 'badge ' + (visit.confirmed ? 'confirmed' : visit.contacted ? 'pending' : '');
    const actions = [visit.whatsapp && 'WhatsApp', visit.email && '邮件'].filter(Boolean).join('、');
    status.textContent = visit.confirmed ? (visit.pending ? '已确认 · 另有待确认' : '已确认收件') : actions ? '已点' + actions : '未记录联系动作';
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
    const visible = mode === 'pages' ? events.filter(event => event.kind === 'page') : events;
    detailStatus.textContent = visible.length ? '按访问时间排序 · ' + visible.length + ' 条' : '这次会话暂无相关记录。';
    const names: Record<string, string> = { page: '浏览页面', click: '站内点击', whatsapp: '点击 WhatsApp', email: '点击邮件', form: '表单提交成功' };
    const targets: Record<string, string> = { button: '按钮', external: '外部链接', download: '下载' };
    for (const event of visible) {
      const item = document.createElement('li');
      const time = document.createElement('time');
      time.textContent = clock.format(new Date(event.received_at));
      item.append(time, names[event.kind] || event.kind);
      const path = document.createElement('p');
      path.className = 'page-detail';
      path.append(pageLink(event.path, event.title));
      const target = document.createElement('small');
      target.textContent = event.path + (event.target ? ' → ' + (targets[event.target] || event.target) : '');
      path.append(target);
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
  if (activeRange !== 'custom' && !before) {
    const [start, end] = dateRange(activeRange);
    params.set('start', start);
    params.set('end', end);
  }
  const query = new URLSearchParams(params);
  if (before) {
    query.set('before', before.cursor_at);
    query.set('beforeSession', before.session_id);
  }
  try {
    const data = await read<DashboardData>(query);
    if (id !== requestId) return;
    renderVisits(data.rows);
    renderOverview(data);
    pageEnd = data.rows.at(-1);
    older.hidden = !data.more;
    latest.hidden = !before;
    const start = query.get('start')!;
    const end = query.get('end')!;
    periodLabel.textContent = query.get('reference')
      ? '跨日期查找询价编号'
      : (start === end ? start : start + ' 至 ' + end) + ' · 北京时间';
    refreshStatus.textContent = '更新于 ' + clock.format(new Date());
    refreshStatus.parentElement!.dataset.state = 'online';
    await details();
  } catch (error) {
    if (id === requestId) {
      refreshStatus.textContent = error instanceof Error ? error.message : '暂时无法读取数据';
      refreshStatus.parentElement!.dataset.state = 'error';
      if (!empty.hidden) empty.textContent = refreshStatus.textContent;
    }
  } finally {
    if (id === requestId) busy = false;
  }
}

filter.addEventListener('submit', event => {
  event.preventDefault();
  const next = readFilters();
  if (next.get('start')! > next.get('end')!) {
    refreshStatus.textContent = '结束日期不能早于开始日期。';
    return;
  }
  if (!next.get('reference') && next.get('page') && !next.get('page')!.startsWith('/')) {
    refreshStatus.textContent = '请从「浏览过的页面」选择一项，或输入完整页面路径。';
    return;
  }
  activeRange = rangeInput.value;
  params = next;
  before = undefined;
  selected = '';
  detailId++;
  timeline.replaceChildren();
  setMode('all');
  detailTabs.hidden = true;
  detailStatus.textContent = '选择一条会话查看访问轨迹。';
  document.querySelectorAll<HTMLButtonElement>('#visit-tabs [data-status]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.status === statusInput.value)));
  if (params.get('start')! <= history.dataset.end! && params.get('end')! >= history.dataset.start!) history.open = true;
  void refresh(true);
});
rangeInput.addEventListener('change', () => {
  const custom = rangeInput.value === 'custom';
  filter.querySelectorAll<HTMLElement>('[data-custom-date]').forEach(label => { label.hidden = !custom; });
  startInput.disabled = endInput.disabled = !custom;
  if (!custom) filter.requestSubmit();
});
document.querySelectorAll<HTMLButtonElement>('[data-status]').forEach(button => button.addEventListener('click', () => {
  statusInput.value = button.dataset.status || '';
  filter.requestSubmit();
}));
detailTabs.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button => button.addEventListener('click', () => {
  setMode(button.dataset.mode || 'all');
  void details();
}));
older.addEventListener('click', () => { before = pageEnd; void refresh(true); });
latest.addEventListener('click', () => { before = undefined; void refresh(true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
window.setInterval(() => { if (!document.hidden) void refresh(); }, 5000);
void refresh();
