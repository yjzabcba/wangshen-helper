/* 首次资料检查只判断准备程度，不阻止保存，也不代表符合某家公司的招聘资格。 */
self.WS_COLLECTION = (() => {
  const S = self.WS_SCHEMA;
  const text = v => String(v ?? '').trim();
  const answered = S.isAnswer;
  const absent = v => ['无', '不适用'].includes(text(v).replace(/^[\[【]|[\]】]$/g, ''));
  const entries = (p, id) => (p[id] || []).filter(e => Object.values(e).some(answered));
  function assess(p) {
    const c = p.collection || {}, b = p.basic || {}, i = p.intention || {};
    const groups = [], issues = [];
    function group(id, title, target, missing) { groups.push({ id, title, target, missing, ready: missing.length === 0 }); }
    function missingFields(data, fields) { return fields.filter(([k]) => !answered(data[k])).map(([, label]) => label); }
    const contact = missingFields(b, [['name', '姓名'], ['phone', '常用手机'], ['email', '常用邮箱'], ['city', '当前城市']]);
    if (answered(b.phone) && !/^\+?[\d\s()-]{7,22}$/.test(text(b.phone))) contact.push('确认手机格式');
    if (answered(b.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(b.email))) contact.push('确认邮箱格式');
    group('contact', '基本联系资料', 'basic', contact);
    group('goal', '申请范围与岗位方向', 'collection', [
      ...missingFields(c, [['applicationType', '申请类型'], ['recruitmentCycle', '招聘年度 / 批次']]),
      ...missingFields(i, [['position', '岗位方向'], ['expectCity', '意向城市']]),
    ]);

    const education = entries(p, 'education');
    const eduMissing = education.length ? [] : ['最高及其他拟展示教育经历'];
    if (education.length && !education.some(e => e.isHighest === '是')) eduMissing.push('确认哪条是最高学历经历');
    if (education.filter(e => e.isHighest === '是').length > 1) issues.push('多条教育经历标记为最高学历，请核对。');
    education.forEach((e, idx) => {
      const fields = [['school', '学校'], ['degree', '学历'], ['degreeName', '学位名称 / 授予安排'], ['status', '学籍状态'], ['major', '专业'], ['studyMode', '培养方式'], ['startDate', '入学时间'], ['endDate', '毕业或预计毕业时间']];
      eduMissing.push(...missingFields(e, fields).map(s => `第 ${idx + 1} 条${s}`));
      if (answered(e.gpa) && !text(e.gpa).includes('/') && !answered(e.gpaScale)) issues.push(`教育经历 ${idx + 1}：GPA 需补满分制。`);
      if (answered(e.rank) && !text(e.rank).includes('/') && !answered(e.rankTotal)) issues.push(`教育经历 ${idx + 1}：排名需补总人数与范围。`);
    });
    group('education', '拟展示的教育经历', 'education', eduMissing);

    const intern = /实习/.test(text(c.applicationType));
    const fulltime = /校招|社招|全职/.test(text(c.applicationType));
    const time = missingFields(i, [['availableDate', intern ? '实习最早到岗时间' : '最早到岗安排']]);
    if (intern) {
      time.push(...missingFields(i, [['internDaysWeek', '每周实习天数'], ['internDuration', '连续实习时长'], ['onsiteDaysWeek', '每周现场办公天数或办公安排']]));
      for (const key of ['internDaysWeek', 'onsiteDaysWeek']) if (answered(i[key]) && !/^[0-7](?:\s*天)?$/.test(text(i[key]))) time.push(key === 'internDaysWeek' ? '确认每周实习天数为 0–7 天' : '确认现场办公天数为 0–7 天');
      const days = parseInt(i.internDaysWeek, 10), onsite = parseInt(i.onsiteDaysWeek, 10);
      if (Number.isFinite(days) && Number.isFinite(onsite) && onsite > days) issues.push('现场办公天数不能多于每周实习天数。');
      if (fulltime && !answered(c.fulltimeStart)) time.push('全职最早到岗时间（与实习分别记录）');
    }
    group('time', '可到岗与工作安排', 'intention', time);

    const experienceMissing = [];
    for (const id of ['experience', 'projects', 'research', 'campus']) {
      const sec = S.sections.find(s => s.id === id), rows = entries(p, id);
      const state = text(c[`${id}Status`]) || (rows.length ? '有' : '');
      if (absent(state)) {
        if (rows.length) { experienceMissing.push(`${sec.title}状态与已有记录冲突`); issues.push(`${sec.title}标记为“${state}”，但仍有记录，请确认保留范围。`); }
        continue;
      }
      if (state !== '有') { experienceMissing.push(`${sec.title}：${state || '选择有、无或其他状态'}`); continue; }
      if (!rows.length) { experienceMissing.push(`${sec.title}：至少补一条记录`); continue; }
      rows.forEach((e, idx) => {
        const needed = id === 'experience' ? [['company', '公司'], ['title', '职位']] : [['name', '名称'], ['role', '本人角色']];
        needed.push(['startDate', '开始时间'], ['endDate', '结束 / 预计时间']);
        if (id === 'research') needed.push(['status', '成果状态']);
        const missing = missingFields(e, needed);
        if (['experience', 'projects'].includes(id) && !answered(e.techStack) && !absent(e.techStack)) missing.push('实际技术 / 方法；不涉及时标记不适用');
        if (!answered(e.actions) && !answered(e.desc)) missing.push('本人具体行动');
        if (!answered(e.results)) missing.push('实际成果或已确认的进展');
        experienceMissing.push(...missing.map(s => `${sec.title} ${idx + 1}：${s}`));
      });
    }
    group('experience', '项目与其他经历事实', 'experience', experienceMissing);

    const skills = p.skills || {}, skillMissing = [];
    for (const [key, title, hasContent] of [
      ['skillsStatus', '技能', answered(skills.skills) || answered(skills.evidence)],
      ['languageStatus', '语言能力', ['english', 'cet4', 'cet6', 'ielts'].some(k => answered(skills[k]))],
      ['awardsStatus', '奖项', entries(p, 'awards').length > 0],
      ['certificatesStatus', '证书', answered(skills.certificates)],
    ]) {
      const state = text(c[key]) || (hasContent ? '有' : '');
      if (absent(state) && hasContent) { skillMissing.push(`${title}状态与已有内容冲突`); issues.push(`${title}标记为“${state}”，但仍有内容，请确认。`); }
      else if (!absent(state) && (state !== '有' || !hasContent)) skillMissing.push(`${title}：${state === '有' ? '补充实际内容' : state || '确认有无或待核实状态'}`);
    }
    entries(p, 'awards').forEach((e, idx) => skillMissing.push(...missingFields(e, [['name', '名称'], ['level', '级别'], ['date', '时间']]).map(v => `奖项 ${idx + 1}：${v}`)));
    group('skills', '技能语言奖项与证书', 'skills', skillMissing);

    const materials = entries(p, 'materials');
    const materialState = text(c.materialsStatus) || (materials.length ? '有' : '');
    const materialMissing = [];
    if (absent(materialState)) {
      if (materials.length) materialMissing.push('材料状态与已有清单冲突');
    } else if (materialState !== '有' || !materials.length) materialMissing.push(materialState === '有' ? '至少一份材料的名称、类别及准备状态' : '确认现有材料状态');
    materials.forEach((e, idx) => {
      materialMissing.push(...missingFields(e, [['name', '材料名称'], ['type', '类别']]).map(v => `材料 ${idx + 1}：${v}`));
      if (!['已有', '待下载', '待开具', '待更新', '不适用'].includes(e.readiness)) materialMissing.push(`材料 ${idx + 1}：确认准备状态`);
    });
    group('materials', '现有材料与准备情况', 'materials', materialMissing);
    group('constraints', '时间地域与使用限制', 'collection', answered(c.restrictions) || absent(c.restrictions) ? [] : ['确认限制；没有可明确填“无”']);

    for (const sec of S.sections.filter(s => s.list && s.id !== 'materials')) {
      entries(p, sec.id).forEach((e, idx) => {
        const date = raw => {
          const match = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(text(raw));
          if (!match) return null;
          const [year, month, day] = [Number(match[1]), Number(match[2] || 1), Number(match[3] || 1)];
          const d = new Date(Date.UTC(year, month - 1, day));
          if (month < 1 || month > 12 || day < 1 || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return NaN;
          return { year, month: match[2] ? month : null, day: match[3] ? day : null };
        };
        const a = date(e.startDate), b = date(e.endDate);
        if (Number.isNaN(a) || Number.isNaN(b)) issues.push(`${sec.title} ${idx + 1}：日期格式或日历日期无效。`);
        // 只比较双方共有的精度；缺失的月份或日期不作为事实补入。
        if (a && b) {
          const from = [a.year, a.month && b.month ? a.month : 0, a.day && b.day ? a.day : 0].join('-');
          const to = [b.year, a.month && b.month ? b.month : 0, a.day && b.day ? b.day : 0].join('-');
          const partsA = from.split('-').map(Number), partsB = to.split('-').map(Number);
          const order = partsA.reduce((v, n, j) => v || Math.sign(n - partsB[j]), 0);
          if (order > 0) issues.push(`${sec.title} ${idx + 1}：开始时间晚于结束时间，请核对。`);
        }
      });
    }
    return { groups, issues, ready: groups.filter(g => g.ready).length, total: groups.length };
  }
  return { assess };
})();
