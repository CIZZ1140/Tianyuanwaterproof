import { setupAnalysis, type WaReport } from './whatsapp-analysis';
import { describeTarget } from '../lib/whatsapp.mjs';
import { campaignChannels, campaignTag } from '../lib/visitor-campaign';

type Visit = {
  session_id: string; started_at: string; cursor_at: string; source: string; channel: string;
  country: string | null; device: string | null;
  last_at: string; last_page: string | null; clicks: number;
  utm_source: string | null; utm_medium: string | null; utm_campaign: string | null;
  key_click: boolean; requested_tds: boolean; opened_quote: boolean; opened_download: boolean;
  entry: string; pages: number; contacted: boolean; whatsapp: boolean; email: boolean; confirmed: boolean; pending: boolean; filtered_receipt: boolean;
};
type VisitEvent = {
  id: string; kind: string; received_at: string; path: string; target: string; title: string; confirmed_at: string | null; receipt: string | null;
};
type PageOption = { path: string; title: string | null };
type DashboardData = {
  rows: Visit[]; more: boolean; pages: PageOption[]; sources: string[]; countries: string[]; campaign_sources: string[];
  overview: { sessions: number; contacted: number; confirmed: number };
  products: (PageOption & { sessions: number; clicks: number })[];
  missing_total: { sessions: number; views: number };
  missing: { path: string; sessions: number; views: number; last_seen: string }[];
};

const endpoint = '/api/visitor-dashboard/';
const filter = document.querySelector<HTMLFormElement>('#filters')!;
const rangeInput = filter.querySelector<HTMLSelectElement>('[name=range]')!;
const startInput = filter.querySelector<HTMLInputElement>('[name=start]')!;
const endInput = filter.querySelector<HTMLInputElement>('[name=end]')!;
const pageInput = filter.querySelector<HTMLInputElement>('[name=page]')!;
const sourceInput = filter.querySelector<HTMLInputElement>('[name=source]')!;
const statusInput = filter.querySelector<HTMLSelectElement>('[name=status]')!;
const countryInput = filter.querySelector<HTMLSelectElement>('[name=country]')!;
const deviceInput = filter.querySelector<HTMLSelectElement>('[name=device]')!;
const sources = document.querySelector<HTMLDataListElement>('#visitor-sources')!;
const campaignLabels = new Map<string, string>(campaignChannels.map(({ source, label }) => [source, label]));
const campaignSourceValues = new Map<string, string>();
const pages = document.querySelector<HTMLDataListElement>('#visitor-pages')!;
const productNames: Record<string, string> = JSON.parse(filter.dataset.productNames || '{}');
const channels: Record<string, string> = { direct: '直接访问', referral: '引荐', search: '自然搜索', paid: '广告', internal: '站内跳转' };
const devices: Record<string, string> = { mobile: '手机', desktop: '电脑', tablet: '平板' };
const regions = new Intl.DisplayNames('zh-CN', { type: 'region', fallback: 'none' });
const regionName = (country: string) => regions.of(country) || country;
const themeToggle = document.querySelector<HTMLButtonElement>('#theme-toggle')!;
function updateThemeButton() {
  const dark = document.documentElement.dataset.theme === 'dark';
  themeToggle.textContent = dark ? '浅色模式' : '深色模式';
  themeToggle.setAttribute('aria-pressed', String(dark));
}
themeToggle.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('tianyuan-dashboard-theme', theme); } catch {}
  updateThemeButton();
});
updateThemeButton();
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
  const campaignSource = campaignSourceValues.get(source);
  const host = Array.from(sources.options).some(option => option.value === source) && !channel;
  return new URLSearchParams({
    start, end, status: statusInput.value, country: countryInput.value, device: deviceInput.value,
    source: channel ? 'channel:' + channel : campaignSource ? 'utm:' + campaignSource : host ? 'domain:' + source : source,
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
const activitySummary = document.querySelector<HTMLElement>('#activity-summary')!;
const older = document.querySelector<HTMLButtonElement>('#older')!;
const latest = document.querySelector<HTMLButtonElement>('#latest')!;
const empty = document.querySelector<HTMLElement>('#empty')!;
const detailTabs = document.querySelector<HTMLElement>('#detail-tabs')!;
const sideButtons = document.querySelectorAll<HTMLButtonElement>('[data-side]');
const sessionPanel = document.querySelector<HTMLElement>('#session-panel')!;
const campaignPanel = document.querySelector<HTMLElement>('#campaign-panel')!;
function selectSide(side: string) {
  sessionPanel.hidden = side !== 'session';
  campaignPanel.hidden = side !== 'campaign';
  sideButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.side === side)));
}
sideButtons.forEach(button => button.addEventListener('click', () => selectSide(button.dataset.side || 'session')));
const campaignForm = document.querySelector<HTMLFormElement>('#campaign-form')!;
const campaignLink = document.querySelector<HTMLInputElement>('#campaign-link')!;
const campaignFeedback = document.querySelector<HTMLElement>('#campaign-feedback')!;
function updateCampaignLink() {
  const form = new FormData(campaignForm);
  const channel = campaignChannels.find(item => item.source === form.get('campaignSource')) || campaignChannels[0];
  const link = new URL(String(form.get('destination')), 'https://www.tyuanwaterproof.com');
  link.searchParams.set('utm_source', channel.source);
  link.searchParams.set('utm_medium', channel.medium);
  const campaign = campaignTag(form.get('campaignName'));
  if (campaign) link.searchParams.set('utm_campaign', campaign);
  campaignLink.value = link.href;
  campaignFeedback.textContent = '活动名可用英文字母、数字、短横线和下划线。';
}
campaignForm.addEventListener('input', updateCampaignLink);
campaignForm.addEventListener('change', updateCampaignLink);
campaignForm.addEventListener('submit', async event => {
  event.preventDefault();
  updateCampaignLink();
  try {
    await navigator.clipboard.writeText(campaignLink.value);
    campaignFeedback.textContent = '链接已复制。';
  } catch {
    campaignLink.focus();
    campaignLink.select();
    campaignFeedback.textContent = '已选中链接，请手动复制。';
  }
});
updateCampaignLink();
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
  if (response.status === 401) location.replace('/visitor-dashboard/login/');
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
  selectSide('session');
  selected = id;
  setMode(view);
  table.querySelectorAll('.selected').forEach(item => item.classList.remove('selected'));
  table.querySelectorAll('[aria-pressed=true]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  row.classList.add('selected');
  row.querySelector(view === 'pages' ? '[data-browse]' : '[data-visit]')?.setAttribute('aria-pressed', 'true');
  detailTabs.hidden = false;
  timeline.replaceChildren();
  activitySummary.hidden = true;
  detailStatus.textContent = '正在读取会话';
  void details();
  if (matchMedia('(max-width:1080px)').matches) detailTitle.scrollIntoView({ block: 'start' });
}

function renderOverview(data: DashboardData) {
  document.querySelector('#session-total')!.textContent = data.overview.sessions.toLocaleString('zh-CN');
  document.querySelector('#contact-total')!.textContent = data.overview.contacted.toLocaleString('zh-CN');
  document.querySelector('#confirmed-total')!.textContent = data.overview.confirmed.toLocaleString('zh-CN');
  const sourceOptions = [...Object.values(channels), ...data.sources.filter(source => source !== 'deployment-check').sort()];
  campaignSourceValues.clear();
  const campaignOptions = [...new Set([...campaignLabels.keys(), ...data.campaign_sources])].map(code => {
    const label = campaignLabels.get(code) || '渠道标记 · ' + code;
    campaignSourceValues.set(label, code);
    return label;
  });
  sources.replaceChildren(...[...sourceOptions, ...campaignOptions].map(value => new Option(value, value)));
  if (document.activeElement !== countryInput) {
    const selection = countryInput.value;
    const values = new Set(data.countries);
    if (selection && selection !== 'unknown') values.add(selection);
    const options = [...values].map(code => new Option(regionName(code), code))
      .sort((a, b) => a.text.localeCompare(b.text, 'zh-CN'));
    countryInput.replaceChildren(new Option('全部国家／地区', ''), ...options, new Option('未知', 'unknown'));
    countryInput.value = selection;
  }
  pageValues.clear();
  pages.replaceChildren(...data.pages.map(({path, title}) => {
    const name = pageName(path, title);
    const label = name === path ? path : name + ' · ' + path;
    pageValues.set(label, path);
    return new Option(label, label);
  }));
  function pathButton(path: string, label: string) {
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'visit-button';
    select.textContent = label;
    select.title = path;
    select.addEventListener('click', () => {
      pageInput.value = [...pageValues].find(([, value]) => value === path)?.[0] || path;
      filter.requestSubmit();
      table.scrollIntoView({ block: 'nearest' });
    });
    return select;
  }
  const missingTable = document.querySelector<HTMLTableSectionElement>('#missing-rows')!;
  missingTable.replaceChildren();
  missingTable.closest<HTMLElement>('.table-wrap')!.hidden = !data.missing.length;
  document.querySelector('#missing-summary')!.textContent = data.missing.length
    ? `${data.missing_total.views} 次浏览 · ${data.missing_total.sessions} 个独立会话 · ${data.missing.length} 条路径。点击路径可查看访问过该地址的会话。`
    : '这个范围内没有记录到 404 页面访问。';
  for (const item of data.missing) {
    const row = missingTable.insertRow();
    cell(row, '').append(pathButton(item.path, item.path));
    cell(row, String(item.views));
    cell(row, String(item.sessions));
    const date = new Date(item.last_seen);
    cell(row, calendar.format(date) + ' ' + clock.format(date));
  }
  productTable.replaceChildren();
  const maxSessions = Math.max(1, ...data.products.map(product => product.sessions));
  for (const product of data.products) {
    const row = productTable.insertRow();
    cell(row, '').append(pathButton(product.path, pageName(product.path, product.title)));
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
    const timing = cell(row, '');
    timing.append(time);
    if (visit.last_at && visit.last_at !== visit.started_at) {
      const lastTime = document.createElement('small');
      lastTime.className = 'secondary-value';
      lastTime.textContent = '最后 ' + clock.format(new Date(visit.last_at));
      timing.append(lastTime);
    }
    const attribution = cell(row, '');
    const referrer = visit.channel === 'direct' && !visit.source ? '直接访问 · 来源未识别' : [visit.source, channels[visit.channel]].filter(Boolean).join(' · ');
    if (visit.utm_source) {
      const label = document.createElement('span');
      label.className = 'campaign-source';
      label.textContent = campaignLabels.get(visit.utm_source) || visit.utm_source;
      attribution.append(label);
      const metadata = document.createElement('small');
      metadata.className = 'secondary-value';
      metadata.textContent = [visit.utm_medium, visit.utm_campaign, visit.source].filter(Boolean).join(' · ');
      if (metadata.textContent) attribution.append(metadata);
    } else {
      attribution.textContent = referrer;
    }
    cell(row, visit.country ? regionName(visit.country) : '未知', 'visitor-context');
    cell(row, devices[visit.device || ''] || '未知', 'visitor-context');
    const entry = cell(row, visit.entry ? '' : '—', 'path');
    if (visit.entry) entry.append(pageLink(visit.entry));
    if (visit.last_page && visit.last_page !== visit.entry) {
      const lastPage = document.createElement('small');
      lastPage.className = 'secondary-value';
      lastPage.append('最后浏览 ', pageLink(visit.last_page));
      entry.append(lastPage);
    }
    const browse = document.createElement('button');
    browse.type = 'button';
    browse.className = 'page-count';
    browse.dataset.browse = '';
    browse.textContent = String(visit.pages);
    browse.setAttribute('aria-label', '查看这次会话浏览的 ' + visit.pages + ' 个页面');
    browse.setAttribute('aria-pressed', String(visit.session_id === selected && mode === 'pages'));
    browse.addEventListener('click', () => openVisit(visit.session_id, 'pages', row));
    const clicks = document.createElement('small');
    clicks.className = 'secondary-value';
    clicks.textContent = visit.clicks + ' 次点击';
    cell(row, '').append(browse, clicks);
    const status = document.createElement('span');
    status.className = 'badge ' + (visit.confirmed ? 'confirmed' : visit.contacted ? 'pending' : '');
    const actions = [visit.whatsapp && 'WhatsApp', visit.email && '邮件'].filter(Boolean).join('、');
    status.textContent = visit.confirmed ? (visit.pending ? '已确认 · 另有待确认' : '已确认收件')
      : visit.filtered_receipt && !visit.pending ? '已被过滤' : actions ? '已点' + actions : visit.pending ? '表单成功 · 待核实'
      : visit.requested_tds ? '申请 TDS' : visit.opened_quote ? '打开询价表单' : visit.opened_download ? '点击资料'
      : visit.key_click ? '点击产品' : visit.pages > 1 ? '浏览 ' + visit.pages + ' 页' : '未记录联系动作';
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
    const targets: Record<string, string> = {
      button: '点击按钮', external: '打开外部链接', download: '下载资料', quote: '打开询价表单',
      tds: '申请技术资料（TDS）', menu: '打开导航菜单', language: '切换语言'
    };
    const visits = events.filter(event => event.kind === 'page');
    const last = visits.at(-1);
    const fullTime = (event: VisitEvent) => {
      const time = new Date(event.received_at);
      return calendar.format(time).slice(5) + ' ' + clock.format(time);
    };
    activitySummary.replaceChildren();
    if (events.length) {
      const facts: [string, string | Node][] = [
        ['首次记录', fullTime(events[0])],
        ['最后活动', fullTime(events.at(-1)!)],
        ['最后浏览页', last ? pageLink(last.path, last.title) : '未记录页面浏览']
      ];
      for (const [label, value] of facts) {
        const group = document.createElement('div');
        group.classList.toggle('wide', label === '最后浏览页');
        const term = document.createElement('dt');
        term.textContent = label;
        const description = document.createElement('dd');
        description.append(value);
        group.append(term, description);
        activitySummary.append(group);
      }
    }
    activitySummary.hidden = events.length === 0;
    for (const event of visible) {
      const item = document.createElement('li');
      const time = document.createElement('time');
      time.textContent = clock.format(new Date(event.received_at));
      const download = event.target.startsWith('download:') ? event.target.slice(9) : '';
      const action = event.kind === 'click'
        ? (download ? '下载或打开技术资料' : targets[event.target] || (event.target.startsWith('/') ? '点击站内链接' : '站内点击'))
        : names[event.kind] || event.kind;
      item.append(time, action);
      const path = document.createElement('p');
      path.className = 'page-detail';
      path.append(pageLink(event.path, event.title));
      const target = document.createElement('small');
      target.textContent = event.path;
      path.append(target);
      const destination = download || (event.target.startsWith('/') ? event.target : '');
      if (destination) {
        const targetInfo = document.createElement('small');
        targetInfo.append('目标 ', pageLink(destination));
        path.append(targetInfo);
      } else if (event.target.startsWith('#')) {
        const targetInfo = document.createElement('small');
        targetInfo.textContent = '页面位置 ' + event.target;
        path.append(targetInfo);
      }
      item.append(path);
      if (event.kind === 'whatsapp' || event.kind === 'email' || event.kind === 'form') {
        const ref = document.createElement('p');
        const internal = event.kind==='whatsapp' && event.target.startsWith('wa:');
        ref.textContent = internal ? '预设含义 · '+describeTarget(event.target)+' · 语言 '+(event.path.match(/^\/(es|fr|ar|pt-br|vi|th)\//)?.[1]||'en') : '询价编号 TY-' + event.id;
        item.append(ref);
        if (event.confirmed_at) {
          item.append('已确认收件');
        } else if (event.receipt) {
          item.append((event.receipt==='filtered'?'已被过滤':event.receipt==='missing'?'未找到':'待核实')+' · 请在 V3 询盘管理中更新');
        } else {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = internal ? '人工核实后确认收件' : '确认已收到此编号的询盘';
          button.addEventListener('click', async () => {
            button.disabled = true;
            try {
              const response = await fetch(endpoint, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: event.id })
              });
              if (response.status === 401) location.replace('/visitor-dashboard/login/');
              if (!response.ok) throw new Error();
              button.blur();
              void refresh(true);
            } catch {
              button.disabled = false;
              detailStatus.textContent = '请在访客分析 V3 的询盘管理中核实并保存。';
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

const updateAnalysis=setupAnalysis(async()=>{
  if(params.get('reference')) throw Error('reference');
  const query=new URLSearchParams(params);
  query.set('analysis','wa');
  return read<WaReport>(query);
},id=>{
  openVisit(id,'all',document.createElement('tr'));
  detailTitle.scrollIntoView({block:'center'});
},pageName);
updateAnalysis(params.get('start')!,params.get('end')!);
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
  updateAnalysis(next.get('start')!,next.get('end')!);
  before = undefined;
  selected = '';
  detailId++;
  timeline.replaceChildren();
  setMode('all');
  detailTabs.hidden = true;
  activitySummary.hidden = true;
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
