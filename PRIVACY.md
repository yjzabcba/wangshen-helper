# 隐私政策 / Privacy Policy

**网申助手（校招简历一键填写）** 不建立用户账号，不收集、不上传、不出售、不共享你的简历数据。适用版本：1.1.0。

- 简历与设置保存在本机浏览器的 `chrome.storage.local`，不通过扩展上传或云同步。扩展没有服务器，不发起网络请求，也不包含统计或追踪代码。
- 只有在你点击填写或使用快捷键时，扩展才在获得临时访问权限的当前页面及可访问的 iframe 中识别表单并填写；不会读取或保存浏览历史。
- **填入招聘网页后，该网页可以读取这些表单值，并可能在正式提交前自动保存或发送到其服务器。** 此阶段由目标网站的隐私政策约束，扩展不能保证数据仍只在本机。请只在你信任的招聘网站触发填写，并在提交前核对。
- 复制面板仅在点击字段时将相应内容写入系统剪贴板。剪贴板由操作系统及其同步设置管理；其他有权限的应用可能读取它。
- 导出的 JSON 是明文备份，可能包含身份证、联系方式等信息，请妥善保管，勿提交到公开仓库。
- “清空”会清除扩展当前保存的简历内容，保留偏好设置；卸载扩展会删除扩展本地存储。上述操作不会删除你已导出的备份、剪贴板记录或已填入网站的数据。
- 本地存储只允许扩展的可信上下文直接读取；填写脚本通过本次执行参数获得简历数据。本地存储和 JSON 备份并未加密。

初期资料中的材料名称、准备情况和可选本地位置也仅保存在本机；扩展不会根据位置读取或上传文件。材料位置、采集备注和状态不会传给网页填写脚本或显示在复制面板。“限定用途的资料”有内容且未明确为无 / 不适用时，自动填写暂停，需按本次申请人工核对。

权限用途：

| 权限 | 用途 |
| --- | --- |
| `storage` | 在本机保存简历与设置 |
| `activeTab`、`scripting` | 在点击工具栏图标或快捷键后，临时访问当前页面并按需注入填写脚本 |
| `sidePanel` | 显示复制面板 |

1.1.0 不再声明或申请可选的“所有网站”权限。单独点击侧边栏不会自动授予 `activeTab`；遇到权限提示时，请通过工具栏图标进行填写。复制功能不需要网页访问权限。

---

This extension stores resumes and settings locally, has no server, and makes no network requests or analytics calls. It runs the filling engine only after a user action on an accessible page. **Once inserted into a website, resume values are readable by that website, which may transmit or autosave them before submission.** Website privacy policies apply at that point. Clicking a copy row writes its value to the system clipboard. JSON exports are unencrypted local backups. Clearing a resume preserves preferences and does not remove exported files, clipboard history, or data already supplied to websites. Version 1.1.0 does not request all-sites host access.
