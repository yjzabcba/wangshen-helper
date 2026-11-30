const $ = id => document.getElementById(id);
let windowId = null;

const panelButton = $('panel');
panelButton.disabled = true;
chrome.windows.getCurrent().then(w => {
  windowId = w.id;
  panelButton.disabled = false;
}).catch(() => { panelButton.textContent = '无法打开复制面板'; });

(async () => {
  try {
    const { profile, settings = {} } = await chrome.storage.local.get(['profile', 'settings']);
    const name = self.WS_PROFILE.normalize(profile).basic.name;
    $('who').textContent = name ? `当前简历：${name}` : '还没有填写简历，先点“编辑简历”';
    $('overwrite').checked = settings?.overwrite === true;
  } catch { $('who').textContent = '读取简历失败，请重新打开扩展'; }
})();

$('overwrite').addEventListener('change', async e => {
  const checked = e.target.checked;
  try {
    const { settings = {} } = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({ settings: { ...settings, overwrite: checked } });
  } catch {
    e.target.checked = !checked;
    $('who').textContent = '设置保存失败，请重试';
  }
});

$('edit').addEventListener('click', () => chrome.runtime.openOptionsPage());

$('panel').addEventListener('click', () => {
  // sidePanel.open 必须在用户点击的同步调用栈里执行，所以 windowId 提前取好
  chrome.sidePanel.open({ windowId }).then(() => window.close()).catch(() => {
    $('who').textContent = '打开复制面板失败，请重试';
  });
});

$('fill').addEventListener('click', async () => {
  const btn = $('fill');
  const box = $('result');
  btn.disabled = true;
  btn.textContent = '填写中…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('没有找到可填写的标签页');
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
