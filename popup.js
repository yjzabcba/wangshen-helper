const $ = id => document.getElementById(id);
let windowId = null;

chrome.windows.getCurrent().then(w => { windowId = w.id; });

(async () => {
  const { profile, settings = {} } = await chrome.storage.local.get(['profile', 'settings']);
  const name = profile && profile.basic && profile.basic.name;
  $('who').textContent = name ? `当前简历：${name}` : '还没有填写简历，先点“编辑简历”';
  $('overwrite').checked = !!settings.overwrite;
})();

$('overwrite').addEventListener('change', async e => {
  const { settings = {} } = await chrome.storage.local.get('settings');
  settings.overwrite = e.target.checked;
  await chrome.storage.local.set({ settings });
});

$('edit').addEventListener('click', () => chrome.runtime.openOptionsPage());

$('panel').addEventListener('click', () => {
  // sidePanel.open 必须在用户点击的同步调用栈里执行，所以 windowId 提前取好
  chrome.sidePanel.open({ windowId }).then(() => window.close());
});

$('fill').addEventListener('click', async () => {
  const btn = $('fill');
  const box = $('result');
  btn.disabled = true;
  btn.textContent = '填写中…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    wsRenderResult(box, await wsFillTab(tab.id));
  } catch (e) {
    const msg = wsErrorText(e);
    box.hidden = false;
    box.className = 'result error';
    box.textContent = msg === 'NEED_PERMISSION' ? '没有这个页面的权限，请刷新页面后再点一次。' : msg;
  } finally {
    btn.disabled = false;
    btn.textContent = '再填一次';
  }
});
