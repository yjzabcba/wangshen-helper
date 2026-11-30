const S = self.WS_SCHEMA;
const $ = (sel, root = document) => root.querySelector(sel);
let profile = null;
let saveQueue = Promise.resolve();
let revision = 0;
let savedRevision = 0;

// ---------- 数据 ----------
const blank = sec => Object.fromEntries(sec.fields.map(f => [f.key, '']));

const normalize = (p, isNew) => self.WS_PROFILE.normalize(p, { isNew });

function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys[keys.length - 1]] = value;
}

function save() {
  const current = ++revision;
  const snapshot = structuredClone(profile);
  $('#status').textContent = '保存中…';
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    await chrome.storage.local.set({ profile: snapshot });
    savedRevision = current;
    if (current === revision) {
      $('#status').textContent = '已保存到本机';
      $('#retry').hidden = true;
    }
  }).catch(() => {
    if (current === revision) {
      $('#status').textContent = '保存失败，内容尚未保存，请重试';
      $('#retry').hidden = false;
    }
  });
}
$('#retry').addEventListener('click', save);
window.addEventListener('beforeunload', e => {
  if (revision !== savedRevision) { e.preventDefault(); e.returnValue = ''; }
});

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
  if (f.control === 'select') {
    input = h('select', {}, h('option', { value: '' }, '请选择（尚未确认）'),
      ...(f.options || []).map(v => h('option', { value: v }, v)));
    if (value && !f.options.includes(value)) input.append(h('option', { value }, value));
  } else if (wide) {
    input = h('textarea', { rows: 4 });
  } else {
    const type = f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : 'text';
    input = h('input', { type });
  }
  input.value = value || '';
  input.dataset.path = path;
  if (f.hint) input.placeholder = f.hint;
  let list = null;
  if (f.options && f.control !== 'select') {
    const id = 'dl-' + path.replace(/\./g, '-');
    input.setAttribute('list', id);
    list = h('datalist', { id }, ...f.options.map(o => h('option', { value: o })));
  }
  return h('label', { class: 'field' + (wide ? ' wide' : ''), dataset: { fieldPath: path } }, h('span', { class: 'field-title' }, f.label), input, list,
    f.hint ? h('span', { class: 'muted' }, f.hint) : null);
}

function fieldGroups(sec, data, prefix) {
  const fields = sec.fields.filter(f => !f.module);
  const grid = fs => h('div', { class: 'grid' }, ...fs.map(f => fieldInput(f, data[f.key], `${prefix}.${f.key}`)));
  const children = [grid(fields.filter(f => !f.phase))];
  for (const [phase, title] of [['detail', '按经历补充'], ['form', '具体表单需要时补充']]) {
    const extra = fields.filter(f => f.phase === phase);
    if (extra.length) children.push(h('details', { class: 'collection-extra' }, h('summary', {}, title), grid(extra)));
  }
  return children;
}

function moduleControls(id) {
  const section = S.sections.find(s => s.id === 'collection');
  const fields = section.fields.filter(f => f.module === id);
  return fields.length ? h('div', { class: 'grid collection-states' }, ...fields.map(f => fieldInput(f, profile.collection[f.key], `collection.${f.key}`))) : null;
}

function objectSection(sec) {
  const data = profile[sec.id];
  return h('section', { class: 'sec', id: sec.id },
    h('div', { class: 'sec-head' }, h('h2', {}, sec.title)),
    sec.description ? h('p', { class: 'muted' }, sec.description) : null,
    moduleControls(sec.id), ...fieldGroups(sec, data, sec.id));
}

function listSection(sec) {
  const arr = profile[sec.id];
  const entries = arr.map((entry, i) => h('div', { class: 'entry' },
    h('div', { class: 'entry-head' },
      `${sec.title} ${i + 1}`,
      h('span', { class: 'spacer' }),
      i > 0 ? h('button', { class: 'link', dataset: { action: 'up', sec: sec.id, idx: i }, title: '上移' }, '上移') : null,
      h('button', { class: 'link danger', dataset: { action: 'remove', sec: sec.id, idx: i } }, '删除')),
    ...fieldGroups(sec, entry, `${sec.id}.${i}`)));
  return h('section', { class: 'sec', id: sec.id },
    h('div', { class: 'sec-head' },
      h('div', {}, h('h2', {}, sec.title), h('p', { class: 'muted' }, sec.description || '按网申页面的顺序排列：页面上第 1 段经历填第 1 条，以此类推。')),
      h('button', { dataset: { action: 'add', sec: sec.id } }, '+ 添加一条')),
    moduleControls(sec.id),
    ...(entries.length ? entries : [h('div', { class: 'empty' }, '还没有内容')]));
}

function renderCollectionCheck() {
  const result = self.WS_COLLECTION.assess(profile);
  $('#collection-progress').textContent = `已准备 ${result.ready} / ${result.total} 组` + (result.issues.length ? `，${result.issues.length} 项需核对` : '');
  const tasks = $('#collection-tasks');
  tasks.textContent = '';
  for (const task of result.groups) {
    const li = h('li', { class: task.ready ? 'collection-ready' : '' },
      h('a', { href: '#' + task.target }, `${task.ready ? '✓' : '○'} ${task.title}`));
    if (task.missing.length) li.append(h('p', { class: 'muted' }, task.missing.slice(0, 3).join('；') + (task.missing.length > 3 ? `；另有 ${task.missing.length - 3} 项` : '')));
    tasks.append(li);
  }
  const issues = $('#collection-issues');
  issues.textContent = '';
  if (result.issues.length) issues.append(h('p', {}, '需要核对的口径或冲突'), h('ul', {}, ...result.issues.map(v => h('li', {}, v))));
  const type = profile.collection.applicationType;
  const intern = /实习/.test(type), fulltime = /校招|社招|全职/.test(type);
  for (const path of ['intention.internDuration', 'intention.internDaysWeek', 'intention.onsiteDaysWeek', 'intention.internEndDate', 'collection.fulltimeStart']) {
    const field = document.querySelector(`[data-field-path="${path}"]`);
    if (field) field.hidden = path === 'collection.fulltimeStart' ? !(intern && fulltime) : !intern;
  }
  const title = document.querySelector('[data-field-path="intention.availableDate"] .field-title');
  if (title) title.textContent = intern ? '实习最早到岗时间' : '最早到岗安排';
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
  nav.append(h('a', { href: '#collection-check' }, '首次资料检查'));
  for (const sec of S.sections) {
    main.append(sec.list ? listSection(sec) : objectSection(sec));
    nav.append(h('a', { href: '#' + sec.id }, sec.title));
  }
  nav.append(h('a', { href: '#custom' }, '常见问答'), h('a', { href: '#settings' }, '设置'));
  renderQA();
  renderCollectionCheck();
}

// ---------- 交互 ----------
document.addEventListener('input', e => {
  const path = e.target.dataset && e.target.dataset.path;
  if (!path) return;
  setPath(profile, path, e.target.value);
  renderCollectionCheck();
  save();
});

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, sec, idx } = btn.dataset;
  const i = Number(idx);
  const def = S.sections.find(s => s.id === sec);
  if (action === 'add') {
    profile[sec].push(blank(def));
    const state = S.sections.find(s => s.id === 'collection').fields.find(f => f.module === sec);
    if (state) profile.collection[state.key] = '有';
  }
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
  if (action.endsWith('-qa')) { renderQA(); renderCollectionCheck(); } else render();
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
    if (file.size > self.WS_PROFILE.MAX_FILE_BYTES) throw new Error('文件超过 2 MB，请选择简历 JSON 备份');
    const data = JSON.parse(await file.text());
    const imported = self.WS_PROFILE.normalize(data, { strict: true });
    if (!confirm('导入会替换当前所有内容，继续吗？')) return;
    profile = imported;
    render();
    save();
  } catch (err) {
    alert('导入失败，原有简历未修改：' + err.message);
  }
});

$('#reset').addEventListener('click', () => {
  if (!confirm('清空所有简历内容？建议先“导出备份”。')) return;
  profile = normalize({}, true);
  render();
  save();
});

$('#overwrite').addEventListener('change', async e => {
  const checked = e.target.checked;
  try {
    const { settings = {} } = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({ settings: { ...settings, overwrite: checked } });
  } catch {
    e.target.checked = !checked;
    $('#status').textContent = '设置保存失败，请重试';
  }
});

$('#shortcuts').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

(async () => {
  const controls = ['#import', '#export', '#reset', '#overwrite'].map(s => $(s));
  controls.forEach(b => { b.disabled = true; });
  try {
    const { profile: stored, settings = {} } = await chrome.storage.local.get(['profile', 'settings']);
    profile = normalize(stored, !stored);
    $('#overwrite').checked = settings?.overwrite === true;
    render();
    controls.forEach(b => { b.disabled = false; });
  } catch {
    $('#status').textContent = '读取简历失败，请刷新后重试';
  }
})();
