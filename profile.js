/* 简历数据边界：只接受 schema 中的字段，导入失败不替换现有简历。 */
self.WS_PROFILE = (() => {
  const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  function normalize(data, { strict = false, isNew = false } = {}) {
    if (!isObject(data)) {
      if (strict) throw new Error('简历必须是 JSON 对象');
      data = {};
    }
    const known = [...self.WS_SCHEMA.sections.map(s => s.id), 'custom'];
    if (strict && !known.some(k => Object.hasOwn(data, k))) throw new Error('未找到简历字段，请选择网申助手导出的备份');
    function text(v, path) {
      if (v == null) return '';
      if (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))) return String(v);
      if (strict) throw new Error(`${path} 必须是文本或数字`);
      return '';
    }
    function entry(v, fields, path) {
      if (!isObject(v)) {
        if (strict) throw new Error(`${path} 必须是对象`);
        v = {};
      }
      return Object.fromEntries(fields.map(f => [f.key, text(v[f.key], `${path}.${f.key}`)]));
    }
    const out = {};
    for (const sec of self.WS_SCHEMA.sections) {
      const value = data[sec.id];
      if (sec.list) {
        if (strict && value !== undefined && !Array.isArray(value)) throw new Error(`${sec.title} 必须是数组`);
        out[sec.id] = (Array.isArray(value) ? value : []).map((v, i) => entry(v, sec.fields, `${sec.id}[${i}]`));
        if (isNew && sec.id === 'education' && !out[sec.id].length) out[sec.id].push(entry({}, sec.fields, sec.id));
      } else out[sec.id] = entry(value === undefined ? {} : value, sec.fields, sec.id);
    }
    if (strict && data.custom !== undefined && !Array.isArray(data.custom)) throw new Error('常见问答必须是数组');
    out.custom = (Array.isArray(data.custom) ? data.custom : []).map((v, i) => entry(v, [{ key: 'keywords' }, { key: 'answer' }], `custom[${i}]`));
    return out;
  }
  function forFill(data) {
    const p = normalize(data), out = {}, S = self.WS_SCHEMA, c = p.collection;
    const allowedState = key => !c[key] || c[key] === '有';
    for (const sec of S.sections) {
      if (sec.autoFill === false) continue;
      const project = entry => {
        if (entry.status && ['拟参与', '待核实', '待确认'].includes(entry.status)) return {};
        return Object.fromEntries(sec.fields.filter(f => {
          if (f.autoFill === false || !S.isAnswer(entry[f.key])) return false;
          if (sec.id !== 'skills') return true;
          const stateKey = ['english', 'cet4', 'cet6', 'ielts'].includes(f.key) ? 'languageStatus'
            : f.key === 'certificates' ? 'certificatesStatus' : 'skillsStatus';
          return allowedState(stateKey);
        }).map(f => [f.key, entry[f.key]]));
      };
      if (sec.list) out[sec.id] = p[sec.id].map(e => allowedState(`${sec.id}Status`) ? project(e) : {});
      else out[sec.id] = project(p[sec.id]);
    }
    out.custom = p.custom.filter(q => S.isAnswer(q.keywords) && S.isAnswer(q.answer));
    return out;
  }
  return { normalize, forFill, MAX_FILE_BYTES };
})();
