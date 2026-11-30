const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');
const sample = JSON.parse(source('sample-profile.json'));
function page(t, html = '') {
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://example.test' });
  t.after(() => dom.window.close());
  const w = dom.window;
  w.structuredClone = structuredClone;
  // jsdom 不计算布局：仅模拟可见性，其余 DOM/表单/事件使用真实实现。
  w.HTMLElement.prototype.getClientRects = function () {
    return this.closest('[hidden],[style*="display:none"],[style*="display: none"]') ? [] : [{}];
  };
  for (const file of ['schema.js', 'profile.js', 'collection.js', 'content.js']) w.eval(source(file));
  return w;
}
const plain = value => JSON.parse(JSON.stringify(value));
const tick = () => new Promise(resolve => setImmediate(resolve));

test('原有模拟表单的 43 项断言继续通过', t => {
  const w = page(t, source('test/index.html'));
  w.__wsFill(sample, {});
  let count = 0;
  for (const el of w.document.querySelectorAll('[data-expect]')) {
    assert.equal(el.value, el.dataset.expect, el.outerHTML); count++;
  }
  for (const g of w.document.querySelectorAll('[data-expect-radio]')) {
    assert.equal(g.querySelector(':checked')?.closest('label').textContent.trim(), g.dataset.expectRadio); count++;
  }
  for (const el of w.document.querySelectorAll('[data-expect-review]')) {
    assert.ok(el.closest('[data-ws-mark="review"]')); count++;
  }
  assert.equal(count, 43);
});

test('缺少可选字段的教育卡片不会让下一段专业错位', t => {
  const w = page(t, '<h2>教育经历</h2><div class="block"><p>学校<input id="a"></p></div><div class="block"><p>学校<input id="b"></p><p>专业<input id="c"></p></div>');
  w.__wsFill(sample);
  assert.equal(w.document.querySelector('#b').value, sample.education[1].school);
  assert.equal(w.document.querySelector('#c').value, sample.education[1].major);
});

test('普通重复容器内缺少可选字段仍按整段经历编号', t => {
  const w = page(t, '<h2>教育经历</h2><div><p>学校<input></p><p>入学时间<input></p></div><div><p>学校<input></p><p>专业<input id="major"></p><p>入学时间<input></p></div>');
  w.__wsFill(sample);
  assert.equal(w.document.querySelector('#major').value, sample.education[1].major);
});

test('同名 radio 按 form 分组，不把两个独立表单合并', t => {
  const form = '<form><div class="el-form-item"><span class="el-form-item__label">性别</span><div class="el-radio-group"><label><input type="radio" name="gender" value="m">男</label><label><input type="radio" name="gender" value="f">女</label></div></div></form>';
  const w = page(t, form + form);
  w.__wsFill(sample);
  assert.equal(w.document.querySelectorAll('input:checked').length, 2);
});

test('无 class 且第一张卡片仅有学校时仍识别经历边界', t => {
  const w = page(t, '<h2>教育经历</h2><div><p>学校<input></p></div><div><p>学校<input></p><p>专业<input id="major"></p></div>');
  w.__wsFill(sample);
  assert.equal(w.document.querySelector('#major').value, sample.education[1].major);
});

test('一个 fieldset 包含多张卡片时不会合并为一段经历', t => {
  const w = page(t, '<h2>教育经历</h2><fieldset><div><p>学校<input></p><p>专业<input></p></div><div><p>学校<input></p><p>专业<input id="major"></p></div></fieldset>');
  w.__wsFill(sample);
  assert.equal(w.document.querySelector('#major').value, sample.education[1].major);
});

test('重新填写后恢复页面原有 outline 与优先级', t => {
  const w = page(t, '<label>姓名<input style="outline: 1px dashed red !important; outline-offset: 4px !important"></label>');
  const el = w.document.querySelector('input');
  w.__wsFill(sample);
  w.__wsFill({});
  assert.equal(el.style.outline, '1px dashed red');
  assert.equal(el.style.getPropertyPriority('outline'), 'important');
  assert.equal(el.style.outlineOffset, '4px');
  assert.equal(el.style.getPropertyPriority('outline-offset'), 'important');
});

test('disabled fieldset 内的控件保持不变', t => {
  const w = page(t, '<fieldset disabled><label>姓名<input value="原内容"></label><label>性别<input type="radio" value="男"></label></fieldset>');
  assert.equal(w.__wsFill(sample, { overwrite: true }).filled, 0);
  assert.equal(w.document.querySelector('input').value, '原内容');
});

test('inert 或隐藏控件不填写', t => {
  const w = page(t, '<div inert><label>姓名<input></label></div><div hidden><label>手机<input></label></div>');
  assert.equal(w.__wsFill(sample).filled, 0);
});

for (const [title, want, options] of [
  ['全日制不能匹配非全日制', '全日制', ['非全日制']],
  ['male 不能匹配 female', 'male', ['female']],
  ['正式党员不能匹配预备党员', '中共党员', ['中共预备党员']],
]) test(title, t => {
  const label = title.includes('日制') ? '培养方式' : title.includes('male') ? '性别' : '政治面貌';
  const w = page(t, `<label>${label}<select><option value="">请选择</option>${options.map(o => `<option>${o}</option>`).join('')}</select></label>`);
  const p = structuredClone(sample);
  p.basic.gender = want; p.basic.political = want; p.education[0].studyMode = want;
  const r = w.__wsFill(p);
  assert.equal(w.document.querySelector('select').value, '');
  assert.equal(r.review.length, 1);
  assert.equal(r.filled, 0);
});

test('受控词典同义词仍可匹配：硕士 → 硕士研究生', t => {
  const w = page(t, '<label>学历<select><option value="">请选择</option><option value="m">硕士研究生</option></select></label>');
  assert.equal(w.__wsFill(sample).filled, 1);
  assert.equal(w.document.querySelector('select').value, 'm');
});

test('首个非空 select 选项也被视为已有内容', t => {
  const w = page(t, '<label>性别<select><option>女</option><option>男</option></select></label>');
  assert.equal(w.__wsFill(sample).skipped, 1);
  assert.equal(w.document.querySelector('select').value, '女');
  assert.equal(w.__wsFill(sample, { overwrite: true }).filled, 1);
  assert.equal(w.document.querySelector('select').value, '男');
});

test('禁用 option 和 optgroup 不参与自动选择', t => {
  for (const option of ['<option disabled>男</option>', '<optgroup disabled><option>男</option></optgroup>']) {
    const w = page(t, `<label>性别<select><option value="">请选择</option>${option}</select></label>`);
    assert.equal(w.__wsFill(sample).filled, 0);
  }
});

test('已有内容的只读下拉按默认策略跳过', t => {
  const w = page(t, '<label>现居城市<input readonly value="北京"></label>');
  const r = w.__wsFill(sample);
  assert.equal(r.skipped, 1); assert.equal(r.review.length, 0);
});

test('未知联系人标签不会因 tel/email 类型而填入本人信息', t => {
  const w = page(t, '<label>推荐人邮箱<input type="email"></label><label>推荐人电话<input type="tel"></label>');
  assert.equal(w.__wsFill(sample).filled, 0);
});

test('纯类型无标签的邮箱与手机仍可识别', t => {
  const w = page(t, '<input type="email"><input type="tel">');
  assert.equal(w.__wsFill(sample).filled, 2);
});

test('数字框不会把 GPA 3.8/4.0 擅自截成 3.8', t => {
  const w = page(t, '<label>GPA<input type="number" value="2"></label>');
  const r = w.__wsFill(sample, { overwrite: true });
  assert.equal(w.document.querySelector('input').value, '2');
  assert.equal(r.filled, 0); assert.equal(r.review.length, 1);
});

test('非法日期和至今不清除已有日期', t => {
  for (const bad of ['至今', '2025-13', '2025-02-31']) {
    const w = page(t, '<label>出生日期<input type="date" value="2000-01-01"></label>');
    const r = w.__wsFill({ basic: { birthday: bad } }, { overwrite: true });
    assert.equal(w.document.querySelector('input').value, '2000-01-01');
    assert.equal(r.filled, 0); assert.equal(r.review.length, 1);
  }
});

test('input/change 事件触发且多次注入保持可用', t => {
  const w = page(t, '<label>姓名<input></label>');
  const seen = [];
  for (const type of ['input', 'change']) w.document.querySelector('input').addEventListener(type, () => seen.push(type));
  w.__wsFill(sample); w.eval(source('content.js'));
  assert.deepEqual(seen, ['input', 'change']);
  assert.equal(w.__wsFill(sample).skipped, 1);
});

test('超长文本截断后明确要求复核', t => {
  const w = page(t, '<label>姓名<input maxlength="1"></label>');
  const r = w.__wsFill(sample);
  assert.equal(r.filled, 1); assert.equal(r.review.length, 1);
  assert.equal(w.document.querySelector('input').value, '张');
});

test('导入只保留 schema 白名单，并把数字转成文本', t => {
  const w = page(t);
  const p = w.WS_PROFILE.normalize({ basic: { name: '张三', phone: 13800000000, unknown: 'x' }, education: [] }, { strict: true });
  assert.equal(p.basic.phone, '13800000000');
  assert.equal(p.basic.unknown, undefined);
  assert.deepEqual(plain(p.education), []);
});

for (const bad of [null, [], 'wrong', {}, { education: {} }, { basic: [] }, { custom: [null] }, { basic: { name: {} } }]) {
  test(`拒绝无效导入：${JSON.stringify(bad)}`, t => {
    const w = page(t);
    assert.throws(() => w.WS_PROFILE.normalize(bad, { strict: true }));
  });
}

test('存储中存在旧版异常结构也能安全归一化', t => {
  const w = page(t);
  const p = w.WS_PROFILE.normalize({ basic: null, education: [null], custom: [null] });
  assert.equal(p.basic.name, ''); assert.equal(p.education[0].school, ''); assert.equal(p.custom[0].answer, '');
});

test('保存排队使用快照，最后一次输入不会被旧写入覆盖', async t => {
  const w = page(t, source('options.html'));
  const writes = [], releases = [];
  w.chrome = { storage: { local: {
    get: async () => ({ profile: sample }),
    set: v => new Promise(resolve => { writes.push(plain(v)); releases.push(resolve); }),
  } } };
  w.eval(source('options.js')); await tick();
  const input = w.document.querySelector('[data-path="basic.name"]');
  input.value = '第一版'; input.dispatchEvent(new w.Event('input', { bubbles: true }));
  input.value = '第二版'; input.dispatchEvent(new w.Event('input', { bubbles: true }));
  await tick();
  assert.equal(writes.length, 1); assert.equal(writes[0].profile.basic.name, '第一版');
  releases.shift()(); await tick();
  assert.equal(writes[1].profile.basic.name, '第二版');
  releases.shift()(); await tick();
  assert.equal(w.document.querySelector('#status').textContent, '已保存到本机');
});

test('保存失败显示重试按钮，不虚报已保存', async t => {
  const w = page(t, source('options.html'));
  let fail = true;
  w.chrome = { storage: { local: { get: async () => ({ profile: sample }), set: async () => { if (fail) throw Error('quota'); } } } };
  w.eval(source('options.js')); await tick();
  const input = w.document.querySelector('[data-path="basic.name"]');
  input.value = '新姓名'; input.dispatchEvent(new w.Event('input', { bubbles: true })); await tick();
  assert.match(w.document.querySelector('#status').textContent, /保存失败/);
  assert.equal(w.document.querySelector('#retry').hidden, false);
  fail = false; w.document.querySelector('#retry').click(); await tick();
  assert.equal(w.document.querySelector('#status').textContent, '已保存到本机');
});

test('初始化读取失败不会让导入或清空按钮覆盖未知存储', async t => {
  const w = page(t, source('options.html'));
  w.chrome = { storage: { local: { get: async () => { throw Error('unavailable'); } } } };
  w.eval(source('options.js')); await tick();
  assert.equal(w.document.querySelector('#reset').disabled, true);
  assert.match(w.document.querySelector('#status').textContent, /读取简历失败/);
});

test('iframe 注入失败退回主页面时返回遗漏警告', async t => {
  const w = page(t);
  let count = 0;
  w.chrome = { storage: { local: { get: async () => ({ profile: sample }) } }, scripting: {
    executeScript: async args => {
      if (++count === 1) throw Error('Cannot access frame');
      if (args.files) return [];
      return [{ result: { filled: 1, skipped: 0, review: [], items: ['姓名'] } }];
    },
  } };
  w.eval(source('fill.js'));
  const r = await w.wsFillTab(1);
  assert.equal(r.filled, 1); assert.equal(r.warnings.length, 1);
});

test('侧边栏剪贴板失败提示手动复制，搜索不匹配显示空状态', async t => {
  const w = page(t, source('sidepanel.html'));
  w.chrome = { storage: { local: { get: async () => ({ profile: sample }) }, onChanged: { addListener() {} } } };
  w.navigator.clipboard = { writeText: async () => { throw Error('denied'); } };
  w.eval(source('sidepanel.js')); await tick();
  w.document.querySelector('.copy').click(); await tick();
  assert.match(w.document.querySelector('#toast').textContent, /复制失败/);
  const search = w.document.querySelector('#search');
  search.value = '不存在的字段xyz'; search.dispatchEvent(new w.Event('input'));
  assert.equal(w.document.querySelector('#no-matches').hidden, false);
});

function initialProfile(w) {
  return w.WS_PROFILE.normalize({
    basic: sample.basic,
    collection: { applicationType: '校招', recruitmentCycle: '目标批次', restrictions: '无',
      experienceStatus: '无', projectsStatus: '无', researchStatus: '无', campusStatus: '无',
      skillsStatus: '有', languageStatus: '无', awardsStatus: '无', certificatesStatus: '无', materialsStatus: '无' },
    intention: sample.intention,
    education: [{ ...sample.education[0], degreeName: '理学硕士（拟授予）', status: '在读', isHighest: '是' }],
    skills: { skills: '示例技能' },
  });
}

test('初期资料明确无经历时可完成八组检查，不强制索取证件与家庭资料', t => {
  const w = page(t), p = initialProfile(w);
  p.basic.idNumber = ''; p.basic.address = ''; p.basic.emergencyName = ''; p.basic.gender = '';
  const r = w.WS_COLLECTION.assess(p);
  assert.equal(r.ready, 8); assert.equal(r.total, 8); assert.equal(r.issues.length, 0);
});

test('空白、无、待核实、不愿提供不会混为已经就绪', t => {
  const w = page(t), p = initialProfile(w);
  for (const state of ['', '待核实', '不愿提供']) {
    p.collection.projectsStatus = state;
    assert.equal(w.WS_COLLECTION.assess(p).groups.find(g => g.id === 'experience').ready, false);
  }
  p.collection.projectsStatus = '无';
  assert.equal(w.WS_COLLECTION.assess(p).groups.find(g => g.id === 'experience').ready, true);
});

test('校招与实习同时申请时分别检查两种到岗安排', t => {
  const w = page(t), p = initialProfile(w);
  p.collection.applicationType = '校招、实习';
  let g = w.WS_COLLECTION.assess(p).groups.find(g => g.id === 'time');
  assert.equal(g.ready, false); assert.ok(g.missing.some(v => v.includes('全职')));
  p.intention.internDaysWeek = '4'; p.intention.onsiteDaysWeek = '3'; p.collection.fulltimeStart = '毕业后到岗，具体时间待确认';
  assert.equal(w.WS_COLLECTION.assess(p).groups.find(g => g.id === 'time').ready, true);
  p.intention.onsiteDaysWeek = '5';
  assert.ok(w.WS_COLLECTION.assess(p).issues.some(v => v.includes('现场办公天数')));
});

test('声明无经历却保留记录时显示冲突，不静默删除事实', t => {
  const w = page(t), p = initialProfile(w);
  p.projects = [sample.projects[0]];
  const r = w.WS_COLLECTION.assess(p);
  assert.ok(r.issues.some(v => v.includes('项目经历')));
  assert.equal(r.groups.find(g => g.id === 'experience').ready, false);
  assert.equal(p.projects.length, 1);
});

test('初期资料检查提示 GPA 满分制、排名口径和倒置时间线', t => {
  const w = page(t), p = initialProfile(w);
  p.education[0].gpa = '3.8'; p.education[0].rank = '5'; p.education[0].startDate = '2028-06'; p.education[0].endDate = '2025-09';
  const r = w.WS_COLLECTION.assess(p);
  assert.ok(r.issues.some(v => v.includes('满分制')));
  assert.ok(r.issues.some(v => v.includes('排名')));
  assert.ok(r.issues.some(v => v.includes('开始时间晚于')));
});

test('混合精度日期只比较已知部分，不改写存储值', t => {
  const w = page(t), p = initialProfile(w);
  p.education[0].startDate = '2025-09'; p.education[0].endDate = '2025';
  assert.equal(w.WS_COLLECTION.assess(p).issues.some(v => v.includes('开始时间晚于')), false);
  assert.equal(p.education[0].endDate, '2025');
});

test('日期字段要求具体日时不把年月资料补成 01 日', t => {
  const w = page(t, '<label>入学日期<input type="date" value="2000-01-02"></label>');
  const r = w.__wsFill(sample, { overwrite: true });
  assert.equal(w.document.querySelector('input').value, '2000-01-02');
  assert.equal(r.filled, 0); assert.equal(r.review.length, 1);
});

test('学历与学位、户籍与生源地、实习月数与每周天数分别映射', t => {
  const w = page(t, '<h2>基本信息</h2><label>户籍所在地<input id="hukou"></label><label>生源地<input id="origin"></label><h2>求职意向</h2><label>实习时长<input id="months"></label><label>每周实习天数<input id="days"></label><h2>教育经历</h2><div class="block"><label>学历<input id="level"></label><label>学位名称<input id="degree"></label></div>');
  const p = structuredClone(sample);
  p.basic.studentOrigin = '示例生源城市'; p.intention.internDaysWeek = '4'; p.education[0].degreeName = '理学硕士';
  w.__wsFill(p);
  for (const [id, value] of [['hukou', p.basic.hukou], ['origin', '示例生源城市'], ['months', p.intention.internDuration], ['days', '4'], ['level', p.education[0].degree], ['degree', '理学硕士']]) assert.equal(w.document.querySelector('#' + id).value, value);
});

test('待填写和待核实等占位状态不会写入网页', t => {
  for (const status of ['[待填写]', '[无]', '不适用', '[待核实]', '不愿提供', '待核实：证书尚未确认']) {
    const w = page(t, '<label>姓名<input></label>');
    assert.equal(w.__wsFill({ basic: { name: status } }).filled, 0);
    assert.equal(w.document.querySelector('input').value, '');
  }
});

test('待核实和拟参与经历保留列表位置并排除自动填写', t => {
  const w = page(t), p = initialProfile(w);
  p.collection.projectsStatus = '有';
  p.projects = [{ ...sample.projects[0], status: '拟参与' }, { ...sample.projects[0], status: '已完成' }];
  const output = w.WS_PROFILE.forFill(p);
  assert.deepEqual(plain(output.projects[0]), {});
  assert.equal(output.projects[1].name, sample.projects[0].name);
  p.collection.projectsStatus = '待核实';
  assert.deepEqual(plain(w.WS_PROFILE.forFill(p).projects), [{}, {}]);
});

test('采集备注、材料位置和状态不进入填写参数', async t => {
  const w = page(t), p = initialProfile(w);
  p.materials = [{ name: '本地材料', location: 'local-only-reference', readiness: '已有' }];
  let passed;
  w.chrome = { storage: { local: { get: async () => ({ profile: p }) } }, scripting: { executeScript: async args => {
    if (args.files) return [];
    passed = args.args[0];
    return [];
  } } };
  w.eval(source('fill.js')); await w.wsFillTab(1);
  assert.equal(passed.collection, undefined); assert.equal(passed.materials, undefined);
  assert.equal(passed.education[0].status, undefined); assert.equal(passed.education[0].isHighest, undefined);
  assert.equal(JSON.stringify(passed).includes('local-only-reference'), false);
});

test('存在限定用途资料时暂停注入，改由用户核对后手动复制', async t => {
  const w = page(t), p = initialProfile(w);
  p.collection.restrictedUse = '部分内容仅用于指定申请';
  let called = false;
  w.chrome = { storage: { local: { get: async () => ({ profile: p }) } }, scripting: { executeScript: async () => { called = true; } } };
  w.eval(source('fill.js'));
  await assert.rejects(w.wsFillTab(1), /自动填写已暂停/);
  assert.equal(called, false);
});

test('新采集字段与旧简历可归一化往返，不预填来源文件的候选人资料', t => {
  const w = page(t), p = w.WS_PROFILE.normalize(sample);
  assert.equal(p.basic.name, sample.basic.name);
  assert.equal(p.collection.applicationType, '');
  assert.equal(p.education[0].degree, sample.education[0].degree);
  assert.equal(p.education[0].degreeName, '');
  assert.deepEqual(plain(p.materials), []);
  p.materials.push({ name: '本地材料', location: 'local-only-reference' });
  p.collection.projectsStatus = '不愿提供';
  const restored = w.WS_PROFILE.normalize(JSON.parse(JSON.stringify(p)), { strict: true });
  assert.equal(restored.collection.projectsStatus, '不愿提供');
  assert.equal(restored.materials[0].location, 'local-only-reference');
});

test('编辑器实时检查、条件字段和敏感字段折叠正常工作', async t => {
  const w = page(t, source('options.html')), p = initialProfile(w);
  w.chrome = { storage: { local: { get: async () => ({ profile: p }), set: async () => {} } } };
  w.eval(source('options.js')); await tick();
  assert.match(w.document.querySelector('#collection-progress').textContent, /8 \/ 8/);
  const sensitive = w.document.querySelector('[data-path="basic.idNumber"]');
  assert.equal(sensitive.closest('details').open, false);
  const type = w.document.querySelector('[data-path="collection.applicationType"]');
  type.value = '实习'; type.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.match(w.document.querySelector('#collection-tasks').textContent, /每周实习天数/);
  const state = w.document.querySelector('[data-path="collection.projectsStatus"]');
  assert.equal(state.value, '无');
  const add = w.document.querySelector('[data-action="add"][data-sec="projects"]');
  w.scrollTo = () => {}; add.click();
  assert.equal(w.document.querySelector('[data-path="collection.projectsStatus"]').value, '有');
  await tick();
});

test('复制面板不展示本地材料路径、采集备注和占位符', async t => {
  const w = page(t, source('sidepanel.html')), p = initialProfile(w);
  p.materials = [{ name: '材料示例', location: 'local-only-reference', readiness: '已有' }];
  p.collection.restrictions = 'collection-only-note'; p.basic.wechat = '[待填写]';
  w.chrome = { storage: { local: { get: async () => ({ profile: p }) }, onChanged: { addListener() {} } } };
  w.eval(source('sidepanel.js')); await tick();
  const content = w.document.querySelector('#list').textContent;
  assert.equal(content.includes('local-only-reference'), false);
  assert.equal(content.includes('collection-only-note'), false);
  assert.equal(content.includes('[待填写]'), false);
});
