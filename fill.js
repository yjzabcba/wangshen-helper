/* 网申助手 · 注入并执行填写（弹窗、侧边栏、后台快捷键共用） */

async function wsFillTab(tabId) {
  const { profile = {}, settings = {} } = await chrome.storage.local.get(['profile', 'settings']);
  const safeProfile = self.WS_PROFILE.normalize(profile);
  const restricted = String(safeProfile.collection.restrictedUse || '').trim();
  if (restricted && !['无', '不适用', '[无]', '[不适用]'].includes(restricted)) {
    throw new Error('资料设有限定用途或尚未确认使用范围。请按当前申请核对后使用复制面板手动填写；自动填写已暂停。');
  }
  if (!Number.isInteger(tabId)) throw new Error('没有找到可填写的标签页');
  const files = ['schema.js', 'content.js'];
  let target = { tabId, allFrames: true };
  try {
    await chrome.scripting.executeScript({ target, files });
  } catch (e) {
    // 有跨域 iframe 没权限时，退回只填主页面
    target = { tabId };
    await chrome.scripting.executeScript({ target, files });
  }
  const results = await chrome.scripting.executeScript({
    target,
    func: (p, s) => (self.__wsFill ? self.__wsFill(p, s) : null),
    args: [self.WS_PROFILE.forFill(safeProfile), { overwrite: settings?.overwrite === true }],
  });
  const sum = { filled: 0, skipped: 0, review: [], items: [] };
  if (!target.allFrames) sum.warnings = ['本次仅检查主页面，嵌入的 iframe 表单可能需要单独打开后填写。'];
  for (const r of results) {
    const v = r && r.result;
    if (!v) continue;
    sum.filled += v.filled;
    sum.skipped += v.skipped;
    sum.review.push(...v.review);
    sum.items.push(...v.items);
  }
  return sum;
}

function wsErrorText(e) {
  const msg = String((e && e.message) || e);
  if (/chrome:\/\/|edge:\/\/|chrome-extension:|cannot be scripted|extensions gallery|webstore/i.test(msg)) {
    return '这个页面不允许扩展填写（浏览器设置页、扩展商店页等）。';
  }
  if (/permission|Cannot access/i.test(msg)) return 'NEED_PERMISSION';
  return '填写失败：' + msg;
}

// 把结果渲染到弹窗 / 侧边栏里的一个容器
function wsRenderResult(box, r) {
  box.hidden = false;
  box.className = 'result';
  box.textContent = '';
  const head = document.createElement('div');
  head.className = 'result-head';
  if (!r.filled && !r.review.length && !r.skipped) {
    head.textContent = '这个页面没有找到能匹配的字段。可以打开复制面板手动粘贴。';
  } else head.textContent = `✅ 已填写 ${r.filled} 项` + (r.skipped ? `，跳过 ${r.skipped} 项已有内容` : '');
  box.append(head);
  for (const warning of r.warnings || []) {
    const p = document.createElement('p');
    p.className = 'result-warn';
    p.textContent = warning;
    box.append(p);
  }
  if (r.review.length) {
    const t = document.createElement('div');
    t.className = 'result-warn';
    t.textContent = `⚠️ ${r.review.length} 项需要你处理（页面上橙色框）：`;
    const ul = document.createElement('ul');
    for (const s of r.review) {
      const li = document.createElement('li');
      li.textContent = s;
      ul.append(li);
    }
    box.append(t, ul);
  }
  if (r.items.length) {
    const d = document.createElement('details');
    const s = document.createElement('summary');
    s.textContent = '查看已填写的字段';
    const p = document.createElement('p');
    p.textContent = r.items.join('、');
    d.append(s, p);
    box.append(d);
  }
  const tip = document.createElement('p');
  tip.className = 'muted';
  tip.textContent = '提交前请务必逐项核对。';
  box.append(tip);
}
