const S = self.WS_SCHEMA;
const $ = id => document.getElementById(id);
const clean = v => String(v == null ? '' : v).trim();

function copyRow(label, value) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'copy';
  b.title = '点击复制，双击展开全文';
  b.dataset.search = (label + ' ' + value).toLowerCase();
  const k = document.createElement('span');
  k.className = 'k';
  k.textContent = label;
  const v = document.createElement('span');
  v.className = 'v';
  v.textContent = value;
  b.append(k, v);
  b.addEventListener('click', async () => {
    let copied = true;
    try { await navigator.clipboard.writeText(value); }
    catch { copied = false; }
    if (copied) b.classList.add('done');
    setTimeout(() => b.classList.remove('done'), 800);
    const t = $('toast');
    t.textContent = copied ? `已复制：${label}` : '复制失败，请展开内容后手动选择复制';
    if (!copied) b.classList.add('open');
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 1200);
  });
  b.addEventListener('dblclick', () => b.classList.toggle('open'));
  return b;
}

function group(title, rows) {
  const g = document.createElement('section');
  g.className = 'group';
  const h = document.createElement('h2');
  h.textContent = title;
  g.append(h, ...rows);
  return g;
}

function render(p) {
  p = self.WS_PROFILE.normalize(p);
  const list = $('list');
  list.textContent = '';
  for (const sec of S.sections) {
    if (sec.copy === false) continue;
    const entries = sec.list ? (p[sec.id] || []) : [p[sec.id] || {}];
    entries.forEach((entry, i) => {
      if (['拟参与', '待核实', '待确认'].includes(entry.status)) return;
      const rows = sec.fields.filter(f => f.copy !== false && S.isAnswer(entry[f.key])).map(f => copyRow(f.label, clean(entry[f.key])));
      if (rows.length) list.append(group(sec.list ? `${sec.title} ${i + 1}` : sec.title, rows));
    });
  }
  const qa = (p.custom || []).filter(q => S.isAnswer(q.answer))
    .map(q => copyRow(clean(q.keywords).split(/[|,，、]/)[0] || '问答', clean(q.answer)));
  if (qa.length) list.append(group('常见问答', qa));
  if (!list.children.length) {
    const d = document.createElement('p');
    d.className = 'muted';
    d.textContent = '还没有简历内容，点右上角“编辑”开始填写。';
    list.append(d);
  }
  applySearch();
}

function applySearch() {
  const q = $('search').value.trim().toLowerCase();
  for (const g of document.querySelectorAll('.group')) {
    let any = false;
    for (const r of g.querySelectorAll('.copy')) {
      const show = !q || r.dataset.search.includes(q) || g.firstChild.textContent.toLowerCase().includes(q);
      r.hidden = !show;
      any = any || show;
    }
    g.hidden = !any;
  }
  $('no-matches').hidden = !q || [...document.querySelectorAll('.group')].some(g => !g.hidden);
}

async function load() {
  try {
    const { profile = {} } = await chrome.storage.local.get('profile');
    render(profile);
  } catch { $('list').textContent = '读取简历失败，请重新打开复制面板。'; }
}

async function fillActiveTab() {
  const box = $('result');
  const button = $('fill');
  if (button.disabled) return;
  button.disabled = true;
  button.textContent = '填写中…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('没有找到可填写的标签页');
    wsRenderResult(box, await wsFillTab(tab.id));
  } catch (e) {
    const msg = wsErrorText(e);
    box.hidden = false;
    box.className = 'result error';
    box.textContent = '';
    if (msg !== 'NEED_PERMISSION') {
      box.textContent = msg;
      return;
    }
    box.textContent = '请先点击浏览器工具栏中的“网申助手”图标，再点“一键填写当前页”，即可取得当前页面的临时权限。复制面板仍可正常复制，无需授权所有网站。';
  } finally {
    button.disabled = false;
    button.textContent = '一键填写当前页';
  }
}

$('fill').addEventListener('click', fillActiveTab);
$('edit').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('search').addEventListener('input', applySearch);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.profile) render(changes.profile.newValue || {});
});
load();
