importScripts('schema.js', 'profile.js', 'fill.js');

// 注入脚本只接收本次填写的数据，无需直接读取扩展的全部本地存储。
chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
  .catch(e => console.warn('[网申助手] 无法限制存储访问', e));

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});

// 快捷键 Alt+Shift+F：直接填写当前页，结果显示在页面右上角和扩展图标角标上
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'fill-form') return;
  const t = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (!t) return;
  try {
    const r = await wsFillTab(t.id);
    const text = r.filled ? String(r.filled) : r.review.length ? '!' : '0';
    await chrome.action.setBadgeBackgroundColor({ tabId: t.id, color: r.review.length ? '#f59e0b' : '#16a34a' });
    await chrome.action.setBadgeText({ tabId: t.id, text });
  } catch (e) {
    console.warn('[网申助手]', e);
    await chrome.action.setBadgeText({ tabId: t.id, text: '×' });
  }
});
