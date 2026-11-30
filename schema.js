/* 网申助手 · 简历字段定义
 * 选项页（编辑简历）、侧边栏（复制面板）、页面填写引擎共用这一份定义。
 * aliases：网申页面上可能出现的字段名；exclude：标签里出现这些词时不匹配该字段；
 * markers：区块标题（用于判断“开始时间”这类通用字段属于哪段经历）。
 * 想支持新的写法，直接往 aliases 里加词即可。
 */
self.WS_SCHEMA = self.WS_SCHEMA || (() => {
  const START = ['开始时间', '起始时间', '开始日期', '起始日期', '开始年月', '起始年月'];
  const END = ['结束时间', '截止时间', '结束日期', '截止日期', '结束年月', '终止时间'];
  const DESC = ['描述', '内容', '详情', '职责', '介绍'];
  const MONTH_HINT = '如 2021-09';

  const local = (key, label, extra = {}) => ({ key, label, aliases: [], autoFill: false, copy: false, ...extra });
  const sections = [
      {
        id: 'basic', title: '基本信息',
        markers: ['基本信息', '个人信息', '个人资料', '基础信息', '个人基本信息'],
        fields: [
          { key: 'name', label: '姓名', aliases: ['姓名', '真实姓名', '中文名', '中文姓名'], exclude: ['紧急', '联系人', '家庭', '父亲', '母亲', '推荐人', '英文', '拼音', '内推'] },
          { key: 'nameEn', label: '英文名/拼音', aliases: ['英文名', '英文姓名', '姓名拼音', '拼音', 'english name'] },
          { key: 'gender', label: '性别', aliases: ['性别', 'gender'], options: ['男', '女'] },
          { key: 'birthday', label: '出生日期', type: 'date', hint: '如 2003-05-12', aliases: ['出生日期', '出生年月', '生日', '出生时间'] },
          { key: 'phone', label: '手机号', type: 'tel', aliases: ['手机', '手机号', '手机号码', '联系电话', '电话', '联系方式', '移动电话'], exclude: ['紧急', '家庭', '父亲', '母亲', '联系人', '推荐人'] },
          { key: 'email', label: '邮箱', type: 'email', aliases: ['邮箱', '电子邮箱', '电子邮件', '邮件', 'email', 'e-mail', 'mail'], exclude: ['紧急', '推荐人'] },
          { key: 'wechat', label: '微信号', aliases: ['微信', '微信号'] },
          { key: 'idNumber', label: '身份证号', hint: '仅保存在本机浏览器', aliases: ['身份证', '身份证号', '身份证号码', '证件号', '证件号码'] },
          { key: 'nation', label: '民族', aliases: ['民族'], options: ['汉族'] },
          { key: 'political', label: '政治面貌', aliases: ['政治面貌'], options: ['中共党员', '中共预备党员', '共青团员', '群众'] },
          { key: 'hometown', label: '籍贯', aliases: ['籍贯', '祖籍'] },
          { key: 'hukou', label: '户籍所在地', aliases: ['户口所在地', '户籍所在地', '户籍', '户口'] },
          { key: 'studentOrigin', label: '生源地', aliases: ['生源地'] },
          { key: 'city', label: '现居城市', aliases: ['现居城市', '现居住地', '现居住城市', '所在城市', '居住地', '当前城市', '现住址', '现居地', '常住地'] },
          { key: 'address', label: '通讯地址', aliases: ['通讯地址', '联系地址', '邮寄地址'] },
          { key: 'familyAddress', label: '家庭地址', aliases: ['家庭住址', '家庭地址'] },
          { key: 'emergencyName', label: '紧急联系人', aliases: ['紧急联系人', '紧急联系人姓名'] },
          { key: 'emergencyPhone', label: '紧急联系人电话', type: 'tel', aliases: ['紧急联系人电话', '紧急联系电话', '紧急联系人手机', '紧急联系方式', '紧急联系人联系方式'] },
        ],
      },
      {
        id: 'intention', title: '求职意向',
        markers: ['求职意向', '应聘信息', '意向信息', '职位意向', '求职信息'],
        fields: [
          { key: 'position', label: '意向岗位', aliases: ['意向岗位', '意向职位', '应聘岗位', '应聘职位', '期望职位', '期望岗位', '申请职位', '申请岗位', '求职意向'] },
          { key: 'expectCity', label: '期望城市', aliases: ['期望城市', '意向城市', '期望工作地', '意向工作地', '工作地点', '期望地点', '意向地点'] },
          { key: 'salary', label: '期望薪资', aliases: ['期望薪资', '期望月薪', '期望年薪', '薪资要求', '期望薪酬'] },
          { key: 'availableDate', label: '可到岗时间', type: 'month', hint: '如 2025-07，或 随时', aliases: ['到岗时间', '可到岗', '入职时间', '最快到岗', '可入职'] },
          { key: 'internDuration', label: '实习时长', aliases: ['实习时长', '实习周期', '连续实习时长'] },
          { key: 'internDaysWeek', label: '每周可实习天数', aliases: ['每周实习天数', '每周可实习天数', '每周出勤天数'] },
          { key: 'onsiteDaysWeek', label: '每周可现场办公天数', aliases: ['每周现场办公天数', '每周到岗天数'] },
          local('internEndDate', '实习最晚结束时间', { hint: '按已知精度填写；不知道具体日时不补造', phase: 'detail' }),
          local('workMode', '办公形式与安排限制', { hint: '现场 / 混合 / 远程，以及课程或地点限制', type: 'textarea' }),
          { key: 'source', label: '信息来源', aliases: ['信息来源', '获知渠道', '了解渠道', '招聘渠道', '从何处得知'] },
        ],
      },
      {
        id: 'education', title: '教育经历', list: true,
        markers: ['教育经历', '教育背景', '学习经历', '教育信息', '学历信息'],
        fields: [
          { key: 'school', label: '学校', aliases: ['学校', '院校', '学校名称', '院校名称', '毕业院校', '就读院校', '就读学校', 'school', 'university'], exclude: ['高中'] },
          { key: 'college', label: '学院/院系', aliases: ['学院', '院系', '所在院系', '所在学院'] },
          { key: 'major', label: '专业', aliases: ['专业', '所学专业', '专业名称', 'major'], exclude: ['技能', '排名', '证书', '能力', '相关'] },
          { key: 'degree', label: '学历', aliases: ['学历', '学历层次', '培养层次', '最高学历'], options: ['本科', '硕士', '博士', '大专'] },
          { key: 'degreeName', label: '学位名称', aliases: ['学位', '学位名称', '所获学位'], hint: '与学历层次分开，例如工学学士；未授予请说明' },
          local('status', '学籍 / 毕业状态', { options: ['在读', '已毕业', '结业', '肄业', '待核实'], control: 'select' }),
          local('isHighest', '是否为最高学历经历', { options: ['是', '否', '待核实'], control: 'select' }),
          { key: 'studyMode', label: '培养方式', aliases: ['培养方式', '学习形式', '就读方式'], options: ['全日制', '非全日制'] },
          { key: 'startDate', label: '入学时间', type: 'month', hint: MONTH_HINT, aliases: ['入学时间', '入学日期', '入学年月', ...START] },
          { key: 'endDate', label: '毕业时间', type: 'month', hint: MONTH_HINT, aliases: ['毕业时间', '毕业日期', '毕业年月', '预计毕业', ...END] },
          { key: 'gpa', label: 'GPA/绩点', aliases: ['gpa', '绩点', '平均学分绩', '学分绩', '平均成绩'] },
          local('gpaScale', 'GPA 满分制', { hint: '如 4、4.3、5；以学校材料为准', phase: 'detail' }),
          { key: 'rank', label: '专业排名', aliases: ['专业排名', '成绩排名', '排名', '年级排名'] },
          local('rankTotal', '排名总人数与范围', { hint: '总人数、专业 / 年级，以及统计时间', phase: 'detail' }),
          { key: 'courses', label: '主修课程', type: 'textarea', aliases: ['主修课程', '核心课程', '主要课程', '相关课程'] },
        ],
      },
      {
        id: 'experience', title: '实习/工作经历', list: true,
        markers: ['实习经历', '工作经历', '实践经历', '实习经验', '工作经验', '实习信息', '职业经历'],
        fields: [
          { key: 'company', label: '公司', aliases: ['公司', '公司名称', '单位', '单位名称', '实习单位', '工作单位', '企业名称', '实习公司', 'company'], exclude: ['意向'] },
          { key: 'department', label: '部门', aliases: ['部门', '所在部门', '任职部门'] },
          { key: 'title', label: '职位', aliases: ['职位', '职位名称', '岗位', '岗位名称', '职务', '实习岗位', '实习职位', '担任职务'], exclude: ['应聘', '意向', '期望', '申请', '描述', '职责', '内容'] },
          { key: 'startDate', label: '开始时间', type: 'month', hint: MONTH_HINT, aliases: ['入职时间', '实习开始', ...START] },
          { key: 'endDate', label: '结束时间', type: 'month', hint: '如 2024-08，或 至今', aliases: ['离职时间', '实习结束', ...END] },
          { key: 'desc', label: '工作内容', type: 'textarea', aliases: ['工作内容', '工作描述', '实习内容', '实习描述', '工作职责', '岗位职责', '主要职责', '经历描述', '工作业绩', ...DESC], exclude: ['项目'] },
        ],
      },
      {
        id: 'projects', title: '项目经历', list: true,
        markers: ['项目经历', '项目经验', '科研经历', '项目信息', '科研项目'],
        fields: [
          { key: 'name', label: '项目名称', aliases: ['项目名称', '项目名', '课题名称'] },
          { key: 'role', label: '担任角色', aliases: ['项目角色', '担任角色', '角色', '项目职务', '担任职务'] },
          { key: 'startDate', label: '开始时间', type: 'month', hint: MONTH_HINT, aliases: [...START] },
          { key: 'endDate', label: '结束时间', type: 'month', hint: MONTH_HINT, aliases: [...END] },
          { key: 'link', label: '项目链接', aliases: ['项目链接', '项目地址', '链接'] },
          { key: 'desc', label: '项目描述', type: 'textarea', aliases: ['项目描述', '项目内容', '项目职责', '项目简介', '项目介绍', '项目成果', ...DESC] },
        ],
      },
      {
        id: 'awards', title: '获奖经历', list: true,
        markers: ['获奖经历', '获奖情况', '荣誉奖励', '奖项荣誉', '获奖信息', '荣誉信息', '校内荣誉', '奖励情况', '获奖荣誉'],
        fields: [
          { key: 'name', label: '奖项名称', aliases: ['奖项', '奖项名称', '获奖名称', '荣誉名称', '奖励名称', '获奖项目', '荣誉称号'], exclude: ['级别', '时间', '日期'] },
          { key: 'level', label: '级别', aliases: ['奖项级别', '获奖级别', '级别', '奖励级别'], options: ['国家级', '省级', '市级', '校级', '院级'] },
          { key: 'date', label: '获奖时间', type: 'month', hint: MONTH_HINT, aliases: ['获奖时间', '获奖日期', '获得时间', '颁发时间'] },
          { key: 'desc', label: '说明', aliases: ['获奖描述', '奖项描述', '说明', ...DESC] },
        ],
      },
      {
        id: 'skills', title: '技能与证书',
        markers: ['技能特长', '语言能力', '技能证书', '证书信息', '技能信息', '技能与证书', '外语能力', '语言水平'],
        fields: [
          { key: 'english', label: '英语水平', aliases: ['英语水平', '外语水平', '英语能力', '外语能力', '语言能力', '英语等级', '外语等级'] },
          { key: 'cet4', label: 'CET-4 成绩', aliases: ['四级', 'cet4', 'cet-4', '英语四级'] },
          { key: 'cet6', label: 'CET-6 成绩', aliases: ['六级', 'cet6', 'cet-6', '英语六级'] },
          { key: 'ielts', label: '雅思/托福', aliases: ['雅思', '托福', 'ielts', 'toefl'] },
          { key: 'computer', label: '计算机水平', aliases: ['计算机水平', '计算机等级', '计算机能力', '计算机'] },
          { key: 'skills', label: '专业技能', type: 'textarea', aliases: ['专业技能', '技能', '技能特长', '个人技能', '掌握技能', '特长'] },
          { key: 'certificates', label: '证书', type: 'textarea', aliases: ['证书', '资格证书', '职业证书', '证书名称', '所获证书'] },
        ],
      },
      {
        id: 'self', title: '自我评价',
        markers: ['自我评价', '个人评价', '自我介绍', '其他信息', '附加信息'],
        fields: [
          { key: 'selfIntro', label: '自我评价', type: 'textarea', aliases: ['自我评价', '自我介绍', '个人评价', '个人优势', '自我描述', '个人简介', '个人总结', '自我评述'] },
          { key: 'hobbies', label: '兴趣爱好', aliases: ['兴趣爱好', '爱好', '兴趣'] },
          { key: 'github', label: 'GitHub/个人主页', aliases: ['github', '个人主页', '个人网站', '博客', '作品链接', '作品集'] },
        ],
      },
  ];

  const states = ['有', '无', '不适用', '待核实', '不愿提供'];
  const moduleStatus = (key, label, module) => local(key, label, { options: states, control: 'select', module });
  sections.unshift({
    id: 'collection', title: '资料范围与申请安排', markers: [], autoFill: false, copy: false,
    description: '先明确申请范围；这里的采集状态和备注不会自动填写到招聘网页。',
    fields: [
      local('applicationType', '申请类型', { hint: '可同时填写校招、实习等', options: ['校招', '实习', '校招、实习', '社招', '其他'] }),
      local('recruitmentCycle', '目标招聘年度 / 批次', { hint: '以实际目标填写，与毕业年份分开' }),
      local('resumeLanguages', '简历语言', { hint: '中文 / 英文 / 其他，可多种' }),
      local('targetRegions', '目标招聘国家 / 地区', { hint: '用于决定是否补充境外申请资料' }),
      local('fulltimeStart', '全职最早到岗时间', { hint: '全职与实习同时申请时分别记录，不补造具体日' }),
      local('restrictions', '时间、地域与工作安排限制', { type: 'textarea', hint: '课程、答辩、地域或工作安排冲突；没有可明确填“无”' }),
      local('restrictedUse', '限定用途的资料', { type: 'textarea', hint: '如某内容仅供特定公司。记录限制后自动填写暂停，请按当前申请核对后手动复制；没有可填“无”' }),
      moduleStatus('experienceStatus', '实习 / 工作资料状态', 'experience'),
      moduleStatus('projectsStatus', '项目资料状态', 'projects'),
      moduleStatus('researchStatus', '科研资料状态', 'research'),
      moduleStatus('campusStatus', '校园 / 实践资料状态', 'campus'),
      moduleStatus('skillsStatus', '技能资料状态', 'skills'),
      moduleStatus('languageStatus', '语言能力资料状态', 'skills'),
      moduleStatus('awardsStatus', '奖项资料状态', 'awards'),
      moduleStatus('certificatesStatus', '证书资料状态', 'skills'),
      moduleStatus('materialsStatus', '现有材料状态', 'materials'),
    ],
  });
  const sec = id => sections.find(s => s.id === id);
  sec('education').description = '至少录入最高学历及其他拟展示经历。学历与学位分开；日期按已知精度填写。';
  sec('experience').description = '先记录时间、角色、本人行动和成果；无经历请明确选择“无”，不要新增虚构记录。';
  sec('projects').description = '保存真实项目事实，区分本人贡献、团队成果与计划。不同字数的文案后续再准备。';
  sec('self').description = '初期可先记录真实事例与要点；通用自我评价和不同字数文案在后续申请时完善，不是首次必填。';
  sec('self').fields.unshift(local('rawNotes', '原始事实与开放题素材', { type: 'textarea', hint: '优势及事例、挫折、协作、职业方向等真实要点；此处不会自动填入网页' }));
  for (const id of ['experience', 'projects']) {
    sec(id).fields.push(
      local('status', '经历 / 项目状态', { options: ['进行中', '已完成', '拟参与', '待核实'], control: 'select', phase: 'detail' }),
      local('actions', '本人负责内容与关键行动', { type: 'textarea', copy: true }),
      local('techStack', '实际使用的技术 / 方法', { copy: true }),
      local('results', '实际成果与个人贡献', { type: 'textarea', copy: true }),
      local('evidence', '指标口径与证据备注', { type: 'textarea', hint: '有数字时说明基线、单位、测试条件和个人 / 团队归属；没有则留空或待核实', phase: 'detail' }),
    );
  }
  sec('skills').fields.push(local('evidence', '技能掌握程度与实践依据', { type: 'textarea', hint: '写实际能完成的任务、对应项目和能力边界', copy: true }));
  sections.push({
    id: 'research', title: '科研与成果', list: true, markers: [], autoFill: false,
    description: '按实际经历逐条记录。投稿、录用、发表、受理、授权分别填写，不视为同一状态。',
    fields: [local('name', '成果 / 课题名称', { copy: true }), local('type', '成果类型', { options: ['论文', '专利', '软件著作权', '科研课题', '其他'] }),
      local('startDate', '开始时间'), local('endDate', '结果时间 / 预计时间'),
      local('role', '本人角色 / 作者排序', { copy: true }), local('status', '实际成果状态', { options: ['在研', '投稿', '录用', '发表', '受理', '授权', '登记', '待核实'] }),
      local('actions', '本人行动与技术方法', { type: 'textarea', copy: true }), local('results', '成果与证明线索', { type: 'textarea', copy: true })],
  }, {
    id: 'campus', title: '校园与社会实践', list: true, markers: [], autoFill: false,
    description: '可记录校园任职、社团、志愿服务和社会实践；区分组织整体成果与本人实际行动。',
    fields: [local('name', '组织 / 活动名称', { copy: true }), local('type', '经历类型', { options: ['校园任职', '社团', '志愿服务', '社会实践', '其他'] }),
      local('role', '实际职务 / 角色', { copy: true }), local('startDate', '开始时间'), local('endDate', '结束时间'),
      local('actions', '本人职责与具体行动', { type: 'textarea', copy: true }), local('results', '成果与证明线索', { type: 'textarea', copy: true })],
  }, {
    id: 'materials', title: '现有材料清单', list: true, markers: [], autoFill: false, copy: false,
    description: '只记录材料清单和可用位置，不读取或上传附件。路径和备注不进入自动填写或复制面板。',
    fields: [local('name', '材料名称'), local('type', '材料类别', { options: ['简历', '成绩单', '证书', '作品集', '其他'] }),
      local('location', '本地位置 / 受控链接', { hint: '可留空；不要记录含密码、令牌或授权密钥的链接' }),
      local('language', '语言与版本'), local('readiness', '准备状态', { options: ['已有', '待下载', '待开具', '待更新', '不适用'], control: 'select' }),
      local('allowedUse', '允许使用范围', { hint: '公开展示 / 指定申请 / 仅个人核对等' })],
  });
  const firstBasic = new Set(['name', 'phone', 'email', 'city']);
  for (const f of sec('basic').fields) if (!firstBasic.has(f.key)) f.phase = 'form';
  for (const f of sec('intention').fields) if (['salary', 'source'].includes(f.key)) f.phase = 'form';
  for (const f of sec('education').fields) if (['college', 'gpa', 'rank', 'courses'].includes(f.key)) f.phase = 'detail';
  const isAnswer = value => {
    if (/^[\[【]\s*(待填写|待补充|待核实|待确认|无|不适用|不愿提供)\s*[\]】]/.test(String(value ?? '').trim())) return false;
    const t = String(value ?? '').trim().replace(/^[\[【]\s*|\s*[\]】]$/g, '');
    return !!t && !['待填写', '待补充', '待核实', '待确认', '无', '不适用', '不愿提供'].includes(t)
      && !/^(待填写|待补充|待核实|待确认|不适用|不愿提供)(?:[:：\s])/.test(t);
  };
  return { sections, isAnswer };
})();
