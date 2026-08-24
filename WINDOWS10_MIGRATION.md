# Windows 10 新电脑从零迁移清单

这份清单用于把 `360 Screenshot` Chrome 插件项目，从当前公司 MacBook 迁移到个人 Windows 10 电脑。后续可以在新电脑上让 Codex 先阅读本文件，再按步骤执行迁移。

> 重要：离职前请确认公司合规要求。只迁移你有权带走的项目代码和公开依赖，不迁移公司账号、公司 SSH key、浏览器登录态、Cookie、内部文档、下载目录里的诊断文件或任何公司机密数据。

## 0. 项目信息

- GitHub 仓库：`https://github.com/sensorMaru/360-screenshot-extension.git`
- 默认分支：`main`
- Chrome 扩展目录：`extension`
- 测试命令：`npm test`
- 主要状态文档：`PROJECT_STATUS.md`

## 1. 旧 MacBook 离职前最后同步

在旧 MacBook 的项目目录执行：

```bash
cd "/Users/xy/Documents/ChatGPT/画板截图工具"
git status --short --branch
npm test
```

如果 `git status` 显示有未提交改动，先确认这些改动都可以迁移，然后提交并推送：

```bash
git add -A
git commit -m "Prepare project for Windows migration"
git push origin main
```

确认远端地址和最新提交：

```bash
git remote -v
git log -1 --oneline
git status --short --branch
```

期望结果：

- `origin` 指向 `https://github.com/sensorMaru/360-screenshot-extension.git`
- `git status` 没有未提交文件
- 本地 `main` 已同步到 `origin/main`

## 2. Windows 10 安装基础工具

在 Windows 10 上打开 PowerShell，建议用普通用户权限即可。先检查 `winget` 是否可用：

```powershell
winget --version
```

如果能显示版本号，安装 Git、Node.js LTS、Chrome：

```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Google.Chrome -e
```

安装完成后，关闭当前 PowerShell，重新打开一个新的 PowerShell，再检查版本：

```powershell
git --version
node --version
npm --version
```

如果 `winget` 不可用，手动下载安装：

- Git for Windows: https://git-scm.com/download/win
- Node.js LTS: https://nodejs.org/
- Google Chrome: https://www.google.com/chrome/

安装后重新打开 PowerShell，再执行：

```powershell
git --version
node --version
npm --version
```

## 3. 配置 Git 身份

把下面的姓名和邮箱改成你自己的 GitHub 身份：

```powershell
git config --global user.name "sensorMaru"
git config --global user.email "sensorMaru@163.com"
git config --global init.defaultBranch main
```

确认配置：

```powershell
git config --global --list
```

## 4. 克隆项目到 Windows

建议放在个人电脑的文档目录：

```powershell
mkdir "$HOME\Documents\ChatGPT" -Force
cd "$HOME\Documents\ChatGPT"
git clone https://github.com/sensorMaru/360-screenshot-extension.git
cd 360-screenshot-extension
```

确认仓库状态：

```powershell
git remote -v
git branch --show-current
git status --short --branch
```

期望结果：

- 当前分支是 `main`
- 工作区干净
- 远端是 `https://github.com/sensorMaru/360-screenshot-extension.git`

## 5. 安装依赖并运行测试

当前项目没有第三方 npm 依赖，但仍建议执行一次 npm 初始化检查和测试：

```powershell
npm test
```

期望结果：

- 所有测试通过
- 如果测试失败，让 Codex 先阅读 `PROJECT_STATUS.md`，再定位失败原因

## 6. 在 Chrome 加载插件

Chrome 扩展加载需要手动操作：

1. 打开 Chrome。
2. 地址栏输入 `chrome://extensions`。
3. 打开右上角 `Developer mode`。
4. 点击 `Load unpacked`。
5. 选择这个目录：

```text
C:\Users\<你的用户名>\Documents\ChatGPT\360-screenshot-extension\extension
```

加载后，Chrome 扩展列表里应该出现：

```text
360 Screenshot
```

如果之后修改了代码，需要回到 `chrome://extensions`，点击该扩展卡片上的刷新按钮，然后刷新目标网页。

## 7. 快速验证插件可用

用 Chrome 打开一个普通网页或测试页面，然后点击扩展图标。

当前 popup 只应该看到两个入口：

- `Start custom tile`
- `Contact me`

验证 `Contact me`：

```text
点击 Contact me 后，应打开系统默认邮件客户端或浏览器邮件页面，收件人为 sensorMaru@163.com。
```

验证 `Start custom tile`：

1. 打开目标 canvas / 无限画布页面。
2. 点击扩展图标。
3. 点击 `Start custom tile`。
4. 在页面上拖出第一块截图区域。
5. 使用方向键扩展覆盖范围。
6. 按 `Space` 或 `Enter` 保存 PNG。

导出文件通常会出现在 Windows 的下载目录：

```powershell
explorer "$HOME\Downloads"
```

## 8. 后续让 Codex 接手时的第一条指令

在 Windows 新电脑上打开 Codex，并让它进入项目目录：

```text
C:\Users\<你的用户名>\Documents\ChatGPT\360-screenshot-extension
```

然后对 Codex 说：

```text
请先阅读 WINDOWS10_MIGRATION.md 和 PROJECT_STATUS.md，确认当前 Windows 10 迁移状态，然后运行 npm test，并帮我检查 Chrome 插件是否可以在本机继续开发。
```

## 9. 常见问题排查

如果 PowerShell 找不到 `git` / `node` / `npm`：

```powershell
where.exe git
where.exe node
where.exe npm
```

如果找不到，重新安装 Git 或 Node.js，然后重启 PowerShell。

如果 `git clone` 要求登录 GitHub：

- 如果仓库是 public，通常不需要登录。
- 如果仓库改成 private，需要使用 GitHub 账号登录，或配置 GitHub Personal Access Token。

如果 Chrome 提示扩展加载失败：

1. 确认选择的是 `extension` 目录，不是项目根目录。
2. 确认 `extension\manifest.json` 存在。
3. 执行：

```powershell
cd "$HOME\Documents\ChatGPT\360-screenshot-extension"
npm test
```

如果更新代码后页面上旧浮层行为异常：

1. 在 `chrome://extensions` 里刷新扩展。
2. 刷新目标网页。
3. 重新点击 `Start custom tile`。

如果截图结果错位：

1. 确认截图过程中没有改变浏览器缩放、系统缩放、窗口所在屏幕或窗口尺寸。
2. 查看下载目录中同名的 `*-diagnostics.json`。
3. 让 Codex 阅读诊断文件和 `PROJECT_STATUS.md` 后继续排查。

## 10. 不需要迁移的内容

不要从公司 MacBook 手动复制这些内容到个人电脑：

- `node_modules`
- Chrome 浏览器用户数据目录
- 公司账号登录态、Cookie、证书、VPN 配置
- 公司 SSH key 或 Git 凭据
- 下载目录里的临时截图、诊断 JSON，除非它们不含公司信息并且确实需要作为测试样例

这个项目的可迁移来源应以 GitHub 仓库为准。
