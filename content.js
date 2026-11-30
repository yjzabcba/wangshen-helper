/* 网申助手 · 页面填写引擎
 * 由弹窗 / 侧边栏 / 快捷键通过 chrome.scripting 按需注入（不常驻页面），
 * 入口：self.__wsFill(profile, settings) → { filled, skipped, review, items }
 *
 * 思路：
 * 1. 找出页面上所有可填的 input / textarea / select / 单选组；
 * 2. 为每个字段找“标签文字”（label、表单项标题、前面的文字、placeholder）；
 * 3. 用 schema 里的别名打分匹配；“开始时间”这类通用字段，用它前面最近的区块标题
 *    （教育经历 / 实习经历…）判断归属；同一字段第 N 次出现就填第 N 段经历；
 * 4. 用原生 setter 写值并派发 input/change，兼容 React / Vue 受控组件；
 * 5. 填好的标绿框，需要手动处理的（自定义下拉、级联选择等）标橙框。
 */
(() => {
  if (self.__wsFill) return;
  const S = self.WS_SCHEMA;
  const SEC = Object.fromEntries(S.sections.map(s => [s.id, s]));

  // 额外的上下文区块：这些区块里的“姓名 / 电话”不是本人信息
  const EXTRA_CONTEXTS = [
    { id: 'emergency', markers: ['紧急联系人'] },
    { id: 'family', markers: ['家庭成员', '家庭信息', '家庭情况', '家庭关系', '社会关系', '推荐人信息', '内推人信息'] },
  ];
  const EMERGENCY_REMAP = { 'basic.name': 'basic.emergencyName', 'basic.phone': 'basic.emergencyPhone' };
  const CONTEXTS = [...S.sections.map(s => ({ id: s.id, markers: s.markers })), ...EXTRA_CONTEXTS];

  const TEXT_TYPES = new Set(['text', 'email', 'tel', 'number', 'date', 'month', 'url', 'search']);
  const FIELD = 'input,textarea,select';
  const FORM_ITEM = [
    '.el-form-item', '.ant-form-item', '.ivu-form-item', '.arco-form-item', '.t-form__item', '.n-form-item',
    '.semi-form-field', '.van-field', '.form-item', '.form-group',
    '[class*="form-item"]', '[class*="formItem"]', '[class*="FormItem"]', '[class*="form-field"]', '[class*="formField"]',
  ].join(',');
  const LABEL_SEL = 'label,legend,dt,th,[class*="label"],[class*="Label"],[class*="title"],[class*="Title"]';
  const RADIO_GROUP = '[role="radiogroup"],.el-radio-group,.ant-radio-group,.ivu-radio-group,.arco-radio-group,.t-radio-group,.n-radio-group';
  const SELECT_LIKE = '.el-select,.el-cascader,.ant-select,.ant-cascader,.ivu-select,.ivu-cascader,.arco-select,.arco-cascader,.t-select,.n-select,.semi-select,[class*="cascader"],[class*="Cascader"]';
  const NAV_LIKE = 'nav,aside,[role="navigation"],[role="tablist"],[class*="nav"],[class*="Nav"],[class*="menu"],[class*="Menu"],[class*="anchor"],[class*="Anchor"],[class*="sidebar"],[class*="Sidebar"]';
  const HEADING = 'h1,h2,h3,h4,h5,h6,legend,[role="heading"]';
  const MARKER_CANDIDATES = 'h1,h2,h3,h4,h5,h6,legend,[role="heading"],div,span,p,strong,b,li,dt,th,td';
  const RANGE_RE = /起止|起讫|时间段|时间范围|在校时间|就读时间|实习时间|工作时间|任职时间|在职时间|项目时间|经历时间/;

  const OPTION_SYNONYMS = [
    ['男', 'male', '先生'], ['女', 'female', '女士'],
    ['本科', '学士', 'bachelor', '大学本科'], ['硕士', '研究生', 'master', '硕士研究生'], ['博士', 'phd', 'doctor', '博士研究生'], ['大专', '专科'],
    ['中共党员', '党员'], ['中共预备党员', '预备党员'], ['共青团员', '团员'], ['群众'],
    ['全日制', '统招'], ['非全日制'],
  ];

  // ---------- 小工具 ----------
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const textOf = n => (n ? clean(n.innerText ?? n.textContent) : '');
  const norm = s => (s || '').replace(/请输入|请选择|请填写|必填|选填/g, '').replace(/[\s*＊:：]/g, '').toLowerCase();
  const isVisible = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const before = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); // a 在 b 之前
  const inputType = el => (el.tagName === 'INPUT' ? (el.getAttribute('type') || 'text').toLowerCase() : el.tagName.toLowerCase());
  const inChoiceWrapper = n => !!n.closest('[class*="radio"],[class*="Radio"],[class*="checkbox"],[class*="Checkbox"]');
  const fieldDef = (sec, key) => SEC[sec].fields.find(f => f.key === key);
  const direct = (sec, key) => ({ sec, key, field: fieldDef(sec, key), score: 0 });

  // ---------- 1. 找标签文字 ----------
  function labelFor(el, useOwn = true) {
    const doc = el.ownerDocument;
    if (useOwn) {
      const aria = clean(el.getAttribute('aria-label'));
      if (aria) return aria;
      const ids = el.getAttribute('aria-labelledby');
      if (ids) {
        const t = clean(ids.split(/\s+/).map(id => textOf(doc.getElementById(id))).join(' '));
        if (t) return t;
      }
      if (el.labels && el.labels[0]) {
        const t = textOf(el.labels[0]);
        if (t && t.length <= 40) return t;
      }
    }
    // 组件库的表单项：.el-form-item / .ant-form-item 等，往外最多找 3 层
    let item = el.closest(FORM_ITEM);
    for (let i = 0; i < 3 && item; i++) {
      for (const n of item.querySelectorAll(LABEL_SEL)) {
        if (n.contains(el) || n.querySelector(FIELD) || inChoiceWrapper(n)) continue;
        const t = textOf(n);
        if (t && t.length <= 40) return t;
      }
      item = item.parentElement && item.parentElement.closest(FORM_ITEM);
    }
    // 普通布局：往上走几层，取紧挨在前面的文字（表格的上一格、行内的“姓名：”）
    let node = el;
    for (let d = 0; d < 5 && node.parentElement && node !== doc.body; d++) {
      for (let s = node.previousSibling; s; s = s.previousSibling) {
        if (s.nodeType === Node.TEXT_NODE) {
          const t = clean(s.textContent);
          if (t) return t.length <= 40 ? t : '';
          continue;
        }
        if (s.nodeType !== Node.ELEMENT_NODE) continue;
        if (s.matches(FIELD) || s.querySelector(FIELD)) return '';
        const t = textOf(s);
        if (t) return t.length <= 40 ? t : '';
      }
      node = node.parentElement;
    }
    return '';
  }

  function radioText(r) {
    const l = (r.labels && r.labels[0]) || r.closest('label');
    let t = l ? textOf(l) : '';
    for (let s = r.nextSibling; !t && s; s = s.nextSibling) t = s.nodeType === Node.TEXT_NODE ? clean(s.textContent) : textOf(s);
    return t || r.value || '';
  }

  function commonAncestor(nodes) {
    let a = nodes[0].parentElement;
    while (a && !nodes.every(n => a.contains(n))) a = a.parentElement;
    return a || nodes[0].ownerDocument.body;
  }

  // ---------- 2. 收集页面字段 ----------
  function collectFields() {
    const list = [];
    const groups = new Map();
    for (const el of document.querySelectorAll(FIELD)) {
      if (el.matches(':disabled') || el.closest('[inert],[data-ws-ui]')) continue;
      const type = inputType(el);
      if (type === 'radio') {
        const owner = el.form || el.getRootNode();
        if (!groups.has(owner)) groups.set(owner, new Map());
        const owned = groups.get(owner);
        const key = el.name ? 'name:' + el.name : (el.closest(RADIO_GROUP) || el.closest(FORM_ITEM) || el.parentElement.parentElement || el);
        if (!owned.has(key)) owned.set(key, []);
        owned.get(key).push(el);
        continue;
      }
      if (el.tagName === 'INPUT' && !TEXT_TYPES.has(type)) continue;
      if (!isVisible(el)) continue;
      const selectLike = el.tagName !== 'SELECT' && (el.readOnly || !!el.closest(SELECT_LIKE));
      list.push({
        el, type,
        kind: el.tagName === 'SELECT' ? 'select' : 'text',
        manual: selectLike,
        label: labelFor(el),
        placeholder: clean(el.getAttribute('placeholder')),
      });
    }
    for (const radios of [...groups.values()].flatMap(g => [...g.values()])) {
      const box = radios.length > 1 ? commonAncestor(radios) : (radios[0].closest(FORM_ITEM) || radios[0].parentElement);
      if (!isVisible(box) || getComputedStyle(box).visibility === 'hidden') continue;
      list.push({ el: radios[0], box, radios, kind: 'radio', type: 'radio', label: labelFor(box, false), placeholder: '' });
    }
    return list.sort((a, b) => (a.el === b.el ? 0 : before(a.el, b.el) ? -1 : 1));
  }

  // ---------- 3. 区块标题（教育经历 / 实习经历…） ----------
  function contextOfText(raw) {
    const t = norm(raw).replace(/^[\d一二三四五六七八九十]+[、.．]?/, '');
    for (const c of CONTEXTS) {
      for (const m of c.markers) if (t.startsWith(m) && t.length <= m.length + 8) return c.id;
    }
    return null;
  }

  function looksLikeFieldLabel(n) {
    if (n.matches(HEADING)) return false;
    if (n.closest('label')) return true;
    const item = n.closest(FORM_ITEM);
    if (item) {
      const count = item.querySelectorAll(FIELD).length;
      if (count > 0 && count <= 2) return true;
    }
    const next = n.nextElementSibling;
    return !!next && (next.matches(FIELD) || next.querySelectorAll(FIELD).length === 1);
  }

  function collectMarkers(fields) {
    const raw = [];
    for (const n of document.body.querySelectorAll(MARKER_CANDIDATES)) {
      if (n.childElementCount > 3) continue;
      const txt = n.textContent;
      if (!txt || txt.length > 60) continue;
      const t = clean(txt);
      if (!t || t.length > 24) continue;
      const ctx = contextOfText(t);
      if (!ctx) continue;
      if (n.querySelector(FIELD) || n.closest(NAV_LIKE) || n.closest('[data-ws-ui]') || looksLikeFieldLabel(n) || !isVisible(n)) continue;
      raw.push({ node: n, ctx });
    }
    // 只保留后面真正跟着表单项的标题：侧边导航里那串连续的区块名会在这里被过滤掉
    return raw.filter((m, i) => {
      const next = raw[i + 1];
      return fields.some(f => before(m.node, f.el) && (!next || before(f.el, next.node)));
    });
  }

  function contextOf(el, markers) {
    let ctx = null;
    for (const m of markers) {
      if (before(m.node, el)) ctx = m.ctx;
      else break;
    }
    return ctx;
  }

  // ---------- 4. 匹配字段 ----------
  function candidates(text) {
    const t = norm(text);
    if (!t) return [];
    const out = [];
    for (const sec of S.sections) {
      if (sec.autoFill === false) continue;
      for (const f of sec.fields) {
        if (f.autoFill === false) continue;
        if (f.exclude && f.exclude.some(x => t.includes(x.toLowerCase()))) continue;
        let score = 0;
        for (const a of f.aliases) {
          const al = a.toLowerCase();
          if (!t.includes(al)) continue;
          if (t.length > 16 && al.length < 4) continue; // 长问题里偶然出现的短词（如“描述”）不算
          score = Math.max(score, al.length * 2 + (t === al ? 3 : 0));
        }
        if (score) out.push({ sec: sec.id, key: f.key, field: f, score });
      }
    }
    return out;
  }

  function choose(cands, ctx) {
    if (!cands.length) return null;
    for (const c of cands) if (c.sec === ctx) c.score += 3;
    cands.sort((a, b) => b.score - a.score);
    const [a, b] = cands;
    if (b && b.score === a.score && (b.sec !== a.sec || b.key !== a.key)) return null;
    return a;
  }

  function matchCustom(text, custom) {
    const t = norm(text);
    if (!t || !Array.isArray(custom)) return null;
    let best = null;
    let bestLen = 0;
    for (const q of custom) {
      if (!q || !S.isAnswer(q.answer)) continue;
      for (const k of String(q.keywords || '').split(/[|,，、\n]+/).map(norm).filter(Boolean)) {
        if (t.includes(k) && k.length > bestLen) { best = q; bestLen = k.length; }
      }
    }
    return best;
  }

  function rangeMatch(f, text, ctx) {
    const t = norm(text);
    const sec = /在校|就读|学习/.test(t) ? 'education'
      : /实习|工作|任职|在职/.test(t) ? 'experience'
      : /项目/.test(t) ? 'projects' : ctx;
    if (!['education', 'experience', 'projects'].includes(sec)) return null;
    let box = f.el.parentElement;
    let pair = [];
    for (let d = 0; d < 4 && box; d++, box = box.parentElement) {
      pair = [...box.querySelectorAll('input')].filter(i => TEXT_TYPES.has(inputType(i)) && labelFor(i) === f.label);
      if (pair.length >= 2) break;
    }
    const i = pair.indexOf(f.el);
    if (pair.length < 2 || i < 0 || i > 1) return null;
    return direct(sec, i === 0 ? 'startDate' : 'endDate');
  }

  function resolve(f, ctx, profile) {
    if (f.kind === 'text') {
      const qa = matchCustom(f.label, profile.custom) || (!f.label && matchCustom(f.placeholder, profile.custom));
      if (qa) return { custom: qa };
    }
    for (const t of [f.label, f.placeholder]) {
      const c = t && choose(candidates(t), ctx);
      if (c) return c;
    }
    const rt = [f.label, f.placeholder].find(t => t && RANGE_RE.test(t));
    if (rt) return rangeMatch(f, rt, ctx);
    // 明确标成“推荐人邮箱”等字段，不可因 type=email/tel 而写入本人信息。
    if (!f.label && !f.placeholder && f.type === 'email') return direct('basic', 'email');
    if (!f.label && !f.placeholder && f.type === 'tel') return direct('basic', 'phone');
    return null;
  }

  // ---------- 5. 写值 ----------
  function formatDate(v, el) {
    if (!/^\d{4}-\d{1,2}(-\d{1,2})?$/.test(v)) return v; // “至今”等原样填
    const [y, m, d] = v.split('-').map((x, i) => (i ? x.padStart(2, '0') : x));
    const type = inputType(el);
    if (type === 'date') return d ? `${y}-${m}-${d}` : v;
    if (type === 'month') return `${y}-${m}`;
    const ph = el.getAttribute('placeholder') || '';
    if (/年/.test(ph)) return d && /日/.test(ph) ? `${y}年${m}月${d}日` : `${y}年${m}月`;
    const sep = ph.includes('/') ? '/' : ph.includes('.') ? '.' : '-';
    return [y, m, d].filter(Boolean).join(sep);
  }

  function scoreOption(optText, want) {
    const o = norm(optText);
    const w = norm(want);
    if (!o || !w) return 0;
    if (o === w) return 100;
    const syn = OPTION_SYNONYMS.find(g => g.some(x => norm(x) === w));
    if (syn && syn.some(x => norm(x) === o)) return 90;
    // 禁止子串匹配：male/female、全日制/非全日制、党员/预备党员会被误选。
    return 0;
  }

  function bestOption(items, want, getText) {
    let best = null;
    let bestScore = 0;
    for (const it of items) {
      const s = scoreOption(getText(it), want);
      if (s > bestScore) { best = it; bestScore = s; }
    }
    return best;
  }

  function setValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new FocusEvent('blur'));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }

  function hasValue(f) {
    if (f.kind === 'radio') return f.radios.some(r => r.checked);
    if (f.kind === 'select') return f.el.selectedIndex >= 0 && f.el.value !== '';
    return clean(f.el.value) !== '';
  }

  // 返回 null 表示成功，否则返回需要用户处理的原因
  function apply(f, value, def) {
    const el = f.el;
    if (f.kind === 'select') {
      const opt = bestOption([...el.options].filter(o => !o.disabled && !o.parentElement.disabled && o.value !== ''), value, o => o.text || o.value);
      if (!opt) return `没有找到选项“${value}”`;
      setValue(el, opt.value);
      return null;
    }
    if (f.kind === 'radio') {
      const r = bestOption(f.radios, value, radioText);
      if (!r) return `没有找到选项“${value}”`;
      if (!r.checked) (r.closest('label') || r).click();
      if (!r.checked) {
        r.checked = true;
        r.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return null;
    }
    if (def && (def.type === 'month' || def.type === 'date')) value = formatDate(value, el);
    if (f.type === 'number' && !/^-?\d+(\.\d+)?$/.test(value.trim())) return '内容不是纯数字，请手动确认单位与格式';
    if ((f.type === 'date' || f.type === 'month') && !/^\d{4}-\d{2}(-\d{2})?$/.test(value)) return '日期无法转换，请手动填写';
    let note = null;
    if (el.maxLength > 0 && value.length > el.maxLength) {
      value = value.slice(0, el.maxLength);
      note = `超出 ${el.maxLength} 字限制，已截断，请检查`;
    }
    const previous = el.value;
    // 先检查浏览器原生格式，避免非法日期把已有内容清空。
    const probe = el.cloneNode(false);
    probe.value = value;
    if (!clean(probe.value) || (probe.validity && !probe.validity.valid)) return '格式不被页面接受，请手动填写';
    setValue(el, value);
    if (el.value !== value) {
      if (!el.value) setValue(el, previous);
      return '页面未保留填写内容，请手动确认';
    }
    return note;
  }

  // ---------- 6. 标记与提示 ----------
  function mark(node, kind) {
    if (!node.hasAttribute('data-ws-mark')) {
      for (const prop of ['outline', 'outline-offset']) {
        node.setAttribute(`data-ws-prev-${prop}`, node.style.getPropertyValue(prop));
        node.setAttribute(`data-ws-priority-${prop}`, node.style.getPropertyPriority(prop));
      }
    }
    node.setAttribute('data-ws-mark', kind);
    node.style.setProperty('outline', `2px solid ${kind === 'ok' ? '#16a34a' : '#f59e0b'}`, 'important');
    node.style.setProperty('outline-offset', '1px');
  }

  function clearMarks() {
    for (const n of document.querySelectorAll('[data-ws-mark]')) {
      for (const prop of ['outline', 'outline-offset']) {
        n.style.setProperty(prop, n.getAttribute(`data-ws-prev-${prop}`) || '', n.getAttribute(`data-ws-priority-${prop}`) || '');
        n.removeAttribute(`data-ws-prev-${prop}`);
        n.removeAttribute(`data-ws-priority-${prop}`);
      }
      n.removeAttribute('data-ws-mark');
    }
  }

  function toast(msg) {
    let host = document.getElementById('__ws_toast');
    if (!host) {
      host = document.createElement('div');
      host.id = '__ws_toast';
      host.setAttribute('data-ws-ui', '');
      host.attachShadow({ mode: 'open' }).innerHTML = `<style>
        .t{position:fixed;z-index:2147483647;top:16px;right:16px;max-width:360px;padding:12px 16px;border-radius:10px;
        background:#111827;color:#fff;font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;
        box-shadow:0 8px 24px rgba(0,0,0,.25)}</style><div class="t"></div>`;
      document.documentElement.appendChild(host);
    }
    host.shadowRoot.querySelector('.t').textContent = msg;
    clearTimeout(host._timer);
    host._timer = setTimeout(() => host.remove(), 5000);
  }

  function where(m, idx) {
    if (m.custom) return `常见问答·${String(m.custom.keywords).split(/[|,，、]/)[0]}`;
    const sec = SEC[m.sec];
    return `${sec.title}${sec.list ? ' ' + (idx + 1) : ''}·${m.field.label}`;
  }

  // ---------- 主流程 ----------
  function fill(profile = {}, settings = {}) {
    clearMarks();
    const fields = collectFields();
    const markers = collectMarkers(fields);
    const resolved = new Map(fields.map(f => {
      const ctx = contextOf(f.el, markers);
      return [f, ctx === 'family' ? null : resolve(f, SEC[ctx] ? ctx : null, profile)];
    }));
    // 优先按经历容器编号，避免第一段缺少“专业”等字段时第二段错取第一条。
    const entryRoots = new Map();
    const sequence = new Map();
    const listPeers = new Map();
    for (const f of fields) {
      const sec = resolved.get(f)?.sec;
      if (!SEC[sec]?.list) continue;
      if (!listPeers.has(sec)) listPeers.set(sec, []);
      listPeers.get(sec).push(f);
    }
    function entryIndex(f, m) {
      const peers = listPeers.get(m.sec);
      let root = f.el.closest('[data-ws-entry],.entry,.block,fieldset,article,.ant-card,.el-card');
      const hasOtherSection = node => fields.some(p => node.contains(p.el) && resolved.get(p)?.sec && resolved.get(p).sec !== m.sec);
      // 一个大 fieldset 也可能包着多段经历，包含重复字段时继续寻找内层卡片。
      if (root) {
        const keys = peers.filter(p => root.contains(p.el)).map(p => resolved.get(p).key);
        if (hasOtherSection(root) || new Set(keys).size !== keys.length) root = null;
      }
      if (!root) {
        for (let n = f.el.parentElement; n && n !== document.body; n = n.parentElement) {
          const inside = peers.filter(p => n.contains(p.el));
          const keys = inside.map(p => resolved.get(p).key);
          if (new Set(keys).size !== keys.length) break;
          if (hasOtherSection(n)) break;
          if (keys.length >= 2) root = n;
          // 即便第一张卡片只有“学校”，仍可借相邻卡片的同类字段识别边界。
          const siblings = [...(n.parentElement?.children || [])].filter(s => s !== n);
          if (siblings.some(s => peers.some(p => s.contains(p.el) && keys.includes(resolved.get(p).key)))) {
            root = n;
            break;
          }
        }
      }
      if (!entryRoots.has(m.sec)) entryRoots.set(m.sec, new Map());
      const roots = entryRoots.get(m.sec);
      if (root) {
        if (!roots.has(root)) roots.set(root, roots.size);
        return roots.get(root);
      }
      if (!sequence.has(m.sec)) sequence.set(m.sec, { index: 0, keys: new Set() });
      const seq = sequence.get(m.sec);
      if (seq.keys.has(m.key)) { seq.index++; seq.keys.clear(); }
      seq.keys.add(m.key);
      return seq.index;
    }
    const res = { filled: 0, skipped: 0, review: [], items: [] };

    for (const f of fields) {
      const ctx = contextOf(f.el, markers);
      if (ctx === 'family') continue;
      let m = resolved.get(f);
      if (!m) continue;
      if (ctx === 'emergency' && !m.custom) {
        const k = `${m.sec}.${m.key}`;
        if (EMERGENCY_REMAP[k]) m = direct(...EMERGENCY_REMAP[k].split('.'));
        else if (!k.startsWith('basic.emergency')) continue;
      }

      let value;
      let idx = 0;
      if (m.custom) {
        value = m.custom.answer;
      } else if (SEC[m.sec].list) {
        idx = entryIndex(f, m);
        const entry = (profile[m.sec] || [])[idx];
        if (entry && ['拟参与', '待核实', '待确认'].includes(entry.status)) continue;
        value = entry ? entry[m.key] : '';
      } else {
        value = (profile[m.sec] || {})[m.key];
      }
      value = value == null ? '' : String(value);
      if (!S.isAnswer(value)) continue;

      const name = where(m, idx);
      const box = f.box || f.el.closest(SELECT_LIKE) || f.el;
      if (!settings.overwrite && hasValue(f)) { res.skipped++; continue; }
      if (f.manual) {
        mark(box, 'review');
        res.review.push(`${name}：下拉/选择组件，请手动选“${value.slice(0, 20)}”`);
        continue;
      }
      const previous = f.el.value;
      let problem;
      try { problem = apply(f, value, m.field); }
      catch { problem = '页面组件拒绝写入，请手动处理'; }
      // 截断这类“填了但要检查”的情况算已填写；选项没找到、格式不接受算失败
      const failed = problem && (f.kind !== 'text' || f.el.value === previous || !clean(f.el.value));
      mark(box, problem ? 'review' : 'ok');
      if (problem) res.review.push(`${name}：${problem}`);
      if (!failed) {
        res.filled++;
        res.items.push(name);
      }
    }

    // 只在真的做了事时提示；“什么都没找到”由弹窗 / 角标汇总所有 iframe 后再告诉用户
    if (res.filled || res.review.length || res.skipped) {
      const parts = [`已填写 ${res.filled} 项`];
      if (res.review.length) parts.push(`${res.review.length} 项需要你处理（橙色框）`);
      if (res.skipped) parts.push(`跳过 ${res.skipped} 项已有内容`);
      toast('网申助手：' + parts.join('，'));
    }
    return res;
  }

  self.__wsFill = fill;
})();
