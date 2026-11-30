const S = self.WS_SCHEMA;
const $ = (sel, root = document) => root.querySelector(sel);
let profile = null;
let saveTimer = null;

// ---------- 数据 ----------
const blank = sec => Object.fromEntries(sec.fields.map(f => [f.key, '']));

function normalize(p, isNew) {
  p = p && typeof p === 'object' ? p : {};
  const out = {};
  for (const sec of S.sections) {
    if (sec.list) {
      const arr = Array.isArray(p[sec.id]) ? p[sec.id] : [];
      out[sec.id] = arr.map(e => ({ ...blank(sec), ...e }));
      if (isNew && sec.id === 'education' && !out[sec.id].length) out[sec.id].push(blank(sec));
    } else {
      out[sec.id] = { ...blank(sec), ...(p[sec.id] || {}) };
    }
  }
  out.custom = (Array.isArray(p.custom) ? p.custom : []).map(q => ({ keywords: q.keywords || '', answer: q.answer || '' }));
  return out;
}

function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys[keys.length - 1]] = value;
}

function save() {
  clearTimeout(saveTimer);
  $('#status').textContent = '保存中…';
  saveTimer = setTimeout(async () => {
    await chrome.storage.local.set({ profile });
    const t = new Date();
    $('#status').textContent = `已保存 ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
  }, 300);
}

// ---------- 渲染 ----------
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v !== undefined && v !== null) el.setAttribute(k, v);
  }
  el.append(...children.filter(c => c !== null && c !== undefined));
  return el;
}

function fieldInput(f, value, path) {
  const wide = f.type === 'textarea';
  let input;
  if (wide) {
    input = h('textarea', { rows: 4 });
  } else {
    const type = f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : 'text';
    input = h('input', { type });
  }
  input.value = value || '';
  input.dataset.path = path;
  if (f.hint) input.placeholder = f.hint;
  let list = null;
  if (f.options) {
    const id = 'dl-' + path.replace(/\./g, '-');
    input.setAttribute('list', id);
    list = h('datalist', { id }, ...f.options.map(o => h('option', { value: o })));
  }
  return h('label', { class: 'field' + (wide ? ' wide' : '') }, f.label, input, list);
}

function objectSection(sec) {
  const data = profile[sec.id];
  return h('section', { class: 'sec', id: sec.id },
    h('div', { class: 'sec-head' }, h('h2', {}, sec.title)),
    h('div', { class: 'grid' }, ...sec.fields.map(f => fieldInput(f, data[f.key], `${sec.id}.${f.key}`))));
}

function listSection(sec) {
  const arr = profile[sec.id];
  const entries = arr.map((entry, i) => h('div', { class: 'entry' },
    h('div', { class: 'entry-head' },
      `${sec.title} ${i + 1}`,
      h('span', { class: 'spacer' }),
      i > 0 ? h('button', { class: 'link', dataset: { action: 'up', sec: sec.id, idx: i }, title: '上移' }, '上移') : null,
      h('button', { class: 'link danger', dataset: { action: 'remove', sec: sec.id, idx: i } }, '删除')),
    h('div', { class: 'grid' }, ...sec.fields.map(f => fieldInput(f, entry[f.key], `${sec.id}.${i}.${f.key}`)))));
  return h('section', { class: 'sec', id: sec.id },
    h('div', { class: 'sec-head' },
      h('div', {}, h('h2', {}, sec.title), h('p', { class: 'muted' }, '按网申页面的顺序排列：页面上第 1 段经历填第 1 条，以此类推。')),
      h('button', { dataset: { action: 'add', sec: sec.id } }, '+ 添加一条')),
    ...(entries.length ? entries : [h('div', { class: 'empty' }, '还没有内容')]));
}

function renderQA() {
  const box = $('#qa-list');
  box.textContent = '';
  if (!profile.custom.length) {
    box.append(h('div', { class: 'empty' }, '例：关键词“为什么选择|求职动机|为何加入”，答案写一段通用的回答。'));
    return;
  }
  profile.custom.forEach((q, i) => {
    const kw = h('input', { type: 'text', placeholder: '关键词，用 | 分隔，如：为什么选择|求职动机' });
    kw.value = q.keywords;
    kw.dataset.path = `custom.${i}.keywords`;
    const ans = h('textarea', { rows: 4, placeholder: '你的回答' });
    ans.value = q.answer;
    ans.dataset.path = `custom.${i}.answer`;
    box.append(h('div', { class: 'entry' },
      h('div', { class: 'entry-head' }, `问答 ${i + 1}`, h('span', { class: 'spacer' }),
        h('button', { class: 'link danger', dataset: { action: 'remove-qa', idx: i } }, '删除')),
      h('div', { class: 'grid' },
        h('label', { class: 'field wide' }, '匹配关键词', kw),
        h('label', { class: 'field wide' }, '答案', ans))));
  });
}

function render() {
  const main = $('#sections');
  const nav = $('#nav');
  main.textContent = '';
  nav.textContent = '';
  for (const sec of S.sections) {
    main.append(sec.list ? listSection(sec) : objectSection(sec));
    nav.append(h('a', { href: '#' + sec.id }, sec.title));
  }
  nav.append(h('a', { href: '#custom' }, '常见问答'), h('a', { href: '#settings' }, '设置'));
  renderQA();
}

// ---------- 交互 ----------
document.addEventListener('input', e => {
  const path = e.target.dataset && e.target.dataset.path;
  if (!path) return;
  setPath(profile, path, e.target.value);
  save();
});

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, sec, idx } = btn.dataset;
  const i = Number(idx);
  const def = S.sections.find(s => s.id === sec);
  if (action === 'add') profile[sec].push(blank(def));
  if (action === 'remove') {
    const hasContent = Object.values(profile[sec][i]).some(v => String(v).trim());
    if (hasContent && !confirm('确定删除这一条吗？')) return;
    profile[sec].splice(i, 1);
  }
  if (action === 'up') [profile[sec][i - 1], profile[sec][i]] = [profile[sec][i], profile[sec][i - 1]];
  if (action === 'add-qa') profile.custom.push({ keywords: '', answer: '' });
  if (action === 'remove-qa') {
    if (profile.custom[i].answer.trim() && !confirm('确定删除这条问答吗？')) return;
    profile.custom.splice(i, 1);
  }
  const y = window.scrollY;
  if (action.endsWith('-qa')) renderQA(); else render();
  window.scrollTo(0, y);
  save();
});

$('#export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `网申简历-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('#import').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!confirm('导入会替换当前所有内容，继续吗？')) return;
    profile = normalize(data, false);
    render();
    save();
  } catch (err) {
    alert('文件不是有效的 JSON：' + err.message);
  }
});

$('#reset').addEventListener('click', () => {
  if (!confirm('清空所有简历内容？建议先“导出备份”。')) return;
  profile = normalize({}, true);
  render();
  save();
});

$('#overwrite').addEventListener('change', async e => {
  const { settings = {} } = await chrome.storage.local.get('settings');
  settings.overwrite = e.target.checked;
  await chrome.storage.local.set({ settings });
});

$('#shortcuts').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

(async () => {
  const { profile: stored, settings = {} } = await chrome.storage.local.get(['profile', 'settings']);
  profile = normalize(stored, !stored);
  $('#overwrite').checked = !!settings.overwrite;
  render();
})();
