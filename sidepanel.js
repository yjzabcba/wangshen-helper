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
    await navigator.clipboard.writeText(value);
    b.classList.add('done');
    setTimeout(() => b.classList.remove('done'), 800);
    const t = $('toast');
    t.textContent = `已复制：${label}`;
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
  const list = $('list');
  list.textContent = '';
  for (const sec of S.sections) {
    const entries = sec.list ? (p[sec.id] || []) : [p[sec.id] || {}];
    entries.forEach((entry, i) => {
      const rows = sec.fields.filter(f => clean(entry[f.key])).map(f => copyRow(f.label, clean(entry[f.key])));
      if (rows.length) list.append(group(sec.list ? `${sec.title} ${i + 1}` : sec.title, rows));
    });
  }
  const qa = (p.custom || []).filter(q => clean(q.answer))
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
}

async function load() {
  const { profile = {} } = await chrome.storage.local.get('profile');
  render(profile);
}

async function fillActiveTab() {
  const box = $('result');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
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
    // 侧边栏的点击不会授予 activeTab，第一次使用时需要用户授权一次
    box.append('侧边栏需要一次性授权才能直接填写网页（也可以改用工具栏图标里的“一键填写”）。 ');
    const btn = document.createElement('button');
    btn.textContent = '授权并填写';
    btn.addEventListener('click', async () => {
      const ok = await chrome.permissions.request({ origins: ['<all_urls>'] });
      if (ok) fillActiveTab();
    });
    box.append(btn);
  }
}

$('fill').addEventListener('click', fillActiveTab);
$('edit').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('search').addEventListener('input', applySearch);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.profile) render(changes.profile.newValue || {});
});
load();
