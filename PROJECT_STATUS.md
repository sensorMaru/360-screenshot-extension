# PROJECT_STATUS

更新日期：2026-08-17

## 当前目标

开发一款 Chrome Extension MV3 形式的 360 Screenshot 工具，支持两类截图场景：

- 原生 DOM 滚动容器：自动水平、垂直滚动并拼接导出 PNG。
- Canvas 渲染的云表格/无限画布：通过 Manual canvas 模式，让用户用触控板手动平移，扩展负责按步骤截图、检测重叠、裁剪重复区域并拼接导出。

当前阶段重点是 Manual canvas 模式在真实云文档/云表格中的可用性，尤其是表格冻结首行、固定工具栏、页面固定元素导致的拼接重复和错位问题。

## 已完成内容

- 完成 Chrome Extension MVP：
  - popup 入口。
  - popup 已收敛为单一 `Start custom tile` 入口。
  - popup 额外提供 `Contact me`，用于直接打开邮件发送界面（`sensorMaru@163.com`）。
  - content script 页面注入。
  - background 使用 `chrome.tabs.captureVisibleTab` 截图并通过 downloads API 导出 PNG。
- 完成 DOM 两轴截图：
  - 用户点击选择可滚动区域。
  - 自动生成横向和纵向截图网格。
  - 使用实际 scrollLeft/scrollTop 位置裁剪和拼接。
  - 捕获完成后恢复原滚动位置。
- 完成真实场景测试清单：
  - P0/P1/P2 场景、证据保存规则、问题分级、推荐测试顺序。
- 解决 `Could not establish connection. Receiving end does not exist.`：
  - popup 发送消息前会按 manifest 顺序主动注入 content script 依赖。
  - content script 增加重复加载保护。
- 增加 Inspect area：
  - 点击目标区域后复制 DOM/viewport/scrollable 检测报告。
  - 已确认飞书云表格命中 `canvas.faster-single-canvas`，周围没有可用 DOM scrollable 容器。
- 增加 Manual canvas 模式：
  - popup 支持设置 Columns / Rows。
  - popup 支持 Auto pan，无需预先估算 Columns / Rows。
  - popup 支持 Start custom tile：用户先拖拽定义第一块截图尺寸，后续所有截图都沿用该尺寸。
  - content script 生成蛇形步骤。
  - 页面浮层提示当前步骤。
  - Space / Enter 捕获当前步骤，Esc 取消。
  - 自定义尺寸模式支持方向键捕获：用户平移画板内容时，已捕获红框和蓝色参考框按真实拖拽/滚轮位移像贴纸一样跟随画板内容移动；按方向键新增截图时，会先提交本次平移，再在当前取样区域新增红框，旧红框不会因虚拟 tile 坐标变化而重新平移；Space / Enter 保存。
  - 自定义尺寸模式改为“每次方向键/平移都触发一次 capture attempt”：若新区域还没完整显示，红框保持红色；一旦用户把该区域完整平移到可视区，就会在下一次尝试时自动转为绿色并纳入最终拼接。
  - freeform 的坐标锚点已改成首块拖拽区域本身，后续 tile 统一按 `frameRect + 当前平移` 定位，避免所有红框跟着新截图重新漂移。
  - 保存时只拼接 `captured=true` 的 tile，未完整显示的 tile 不会进入最终 PNG。
  - 完成全部步骤后拼接并导出 PNG。
  - 每次成功捕获后在页面显示红色视口边界；固定网格模式会加粗下一步需要衔接的方向边，帮助用户发现漏截区域。
  - 自定义尺寸模式会保留每个已捕获 tile 的绿色线框，并在框内填充半透明浅绿色；用户拖拽/滚轮平移画板时这些覆盖标记会跟随内容移动，帮助用户判断已覆盖区域。
  - 自定义尺寸模式的右下角浮层新增实时局部缩略矩阵：绿色表示已覆盖、红色表示待捕获、蓝色描边表示当前 tile，并显示当前 tile 坐标与画布平移 offset；截图前会优先把浮层保持在不遮挡当前 tile 的角落，避免方向键捕获或红框转绿时闪烁。
  - 自定义尺寸模式会忽略发生在右下角控制浮层上的滚轮/鼠标拖拽，避免操作浮层时误把红绿框当作画布一起平移；浮层事件拦截改到冒泡阶段，避免 Save PNG / Cancel 按钮被 host 捕获拦截。
  - 自定义尺寸模式支持左键和鼠标中键拖动画布时同步移动红绿框。
  - 截图前会隐藏红色边界，避免参考线进入最终 PNG。
  - 自定义尺寸模式保存拼接时，优先按每个 tile 的虚拟坐标落位，不再依赖图像重叠推断，避免所有 tile 被错误拼成第一张截图。
  - 自定义尺寸模式在高 DPI/Retina 内置屏下会按 `devicePixelRatio` 把 CSS tile 坐标转换为设备像素落位，避免外接显示器正常、内置屏拼接错乱。
  - 启动自定义截图时会先采集当前屏幕参数快照（DPR、screen/viewport/visualViewport 等），截图过程中每步都会比对关键参数；若窗口换屏、浏览器缩放或视口尺寸变化，会中止并提示重启本次截图。
  - 截图会话期间拦截常见缩放快捷键、Ctrl/Cmd+滚轮缩放，并用透明 guard 覆盖常见右下角画板缩放按钮；每步捕获前校验 DPR/visualViewport scale 是否改变。
  - popup 会先 ping 当前页面 content script；若扩展重载导致旧 content script 失效，会清理旧浮层并重新注入新版脚本。若截图过程中 Chrome 已经 invalidated 当前扩展上下文，会提示刷新目标页面后重启 Manual canvas。
- 增加 Auto pan 工作流：
  - 启动后自动捕获首屏。
  - 用户真实平移画布并短暂停止后，扩展自动捕获下一屏。
  - 通过四方向图像重叠检测自动推断本次平移方向和距离。
  - 输出尺寸由已捕获截图的实际放置边界推导，不再依赖用户手填 Columns / Rows。
- 改进 Manual canvas 拼接：
  - 使用相邻截图的内容重叠检测估算真实平移距离，不再假设用户正好移动一屏。
  - 对齐时裁掉截图边缘区域，减少固定工具栏、冻结行列对匹配的干扰。
  - 拼接时后续截图只绘制新露出的区域，避免把重叠区域整张重复画入结果。
  - 增加动态固定边缘检测：比较相邻截图同一屏幕位置的像素，识别重复的顶部、底部、左侧、右侧固定区域，再在绘制新增条带时跳过。
  - 针对 2x2/多行多列蛇形路径，改为按所有已放置截图的覆盖范围计算未覆盖区域，避免换行后重复绘制上一行内容。
  - 捕获每个 Manual canvas 步骤时即时校验位移；若用户移动太少或偏离指示方向，会提示继续移动，不把重复 tile 纳入拼接。
- 改进 Manual canvas 浮层定位：
  - 浮层使用 Shadow DOM。
  - 截图会话期间持续用 `requestAnimationFrame` 做视口中心纠偏，降低页面自身滚动/缩放/布局对浮层位置的影响。
- 增加 Manual canvas 诊断导出：
  - 导出 PNG 时同时导出 `*-diagnostics.json`。
  - 记录每一步 detected deltaX/deltaY、fixedTrim、drawRegion、输出尺寸、DPR、URL 和标题，方便真实页面复测后定位错位来源。

## 关键技术决策

- 不直接二次开发现有 GitHub 项目，当前采用自研 Chrome Extension MVP：
  - 现有长截图工具主要面向单方向页面滚动，难以覆盖水平滚动、触控板手动平移、canvas 云表格等场景。
  - MV3 扩展可以直接复用浏览器截图和下载能力，部署成本最低。
- DOM 可滚动区域和 canvas 渲染区域走两条路径：
  - DOM 模式负责可控、自动化、确定性的滚动截图。
  - Manual canvas 模式不尝试控制飞书/WPS 内部 canvas 平移，只采集用户手动平移后的视口截图。
- Manual canvas 采用图像重叠检测，而不是依赖用户精确移动一屏：
  - 触控板平移不可保证精确距离。
  - 拼接依据相邻截图像素相似度估算 deltaX/deltaY。
- 固定元素处理分两层：
  - 匹配层：用裁剪后的内容区域找重叠，避免固定元素主导匹配。
  - 绘制层：只绘制当前截图新出现的条带，并动态跳过屏幕位置不变的固定边缘。

## 修改过的核心文件

- `extension/manifest.json`
  - 增加新的 shared 脚本加载顺序。
- `extension/src/background.js`
  - 负责可见标签页截图和下载。
- `extension/src/content.js`
  - DOM 模式选择、截图、拼接。
  - Inspect area。
  - Manual canvas 会话、浮层、键盘操作、自定义 tile 选择、截图步骤、图像对齐和拼接。
- `extension/src/popup.js`
  - 主动注入 content script 依赖。
  - Pick / Inspect / Manual canvas / Capture 入口。
- `extension/popup.html`
  - 增加 Inspect area 和 Manual canvas 控件。
- `extension/src/popup.css`
  - Manual canvas 控件样式。
- `extension/src/shared/capturePlan.js`
  - DOM 自动滚动截图计划。
- `extension/src/shared/geometry.js`
  - viewport 裁剪和坐标换算。
- `extension/src/shared/scrollTarget.js`
  - 可滚动元素检测，包含部分 programmatic scroll 容器。
- `extension/src/shared/viewportPlan.js`
  - Manual canvas Columns/Rows 蛇形步骤计划和画布预算。
  - Manual canvas 单步位移有效性校验。
  - Manual canvas 自定义截图区域归一化与方向键移动计算。
  - Manual canvas 红色参考边框方向和缩放事件识别辅助函数。
- `extension/src/shared/imageAlign.js`
  - 图像重叠检测。
  - 自动四方向平移识别。
  - 内容区域裁剪。
  - 新增区域条带计算。
  - 固定边缘动态检测。
  - 已覆盖区域扣减，用于二维 Manual canvas 只绘制尚未覆盖的区域。
- `extension/src/shared/viewportDiagnostics.js`
  - Manual canvas 拼接诊断报告生成。
- `tests/*.test.js`
  - 覆盖 capture plan、geometry、manifest、scroll target、viewport plan、image alignment、viewport diagnostics。
- `docs/testing/real-world-scenario-checklist.md`
  - 真实场景测试清单。
- `README.md`
  - 本地加载、Manual canvas、限制和排查说明。

## 测试与验证结果

- 自动化测试：
  - 命令：`npm test`
  - 最近一次结果：51 tests passed，0 failed。
- 已由用户验证：
  - 本地基准测试可正常运行并导出图片。
  - 第一版 MVP 能正常运行并导出图片。
  - 飞书云表格、金山云文档无法通过 DOM Pick 识别 scrollable area，符合 canvas/非 DOM 滚动路径判断。
- 已通过 Inspect area 确认：
  - 飞书云表格点击区域 top element 是 canvas。
  - DOM 祖先链没有可用 scrollable area。
- 最新代码尚未完成真实页面复测：
  - 表格冻结首行/固定元素场景的“动态固定边缘裁剪 + 按已覆盖范围绘制新增区域”已完成单元测试，但还需要在飞书云文档、金山云文档中重新加载扩展后实测。

## 已知问题

- Manual canvas 仍依赖用户手动平移：
  - 工具不能自动控制飞书/WPS canvas 内部的 pan position。
  - Auto pan 只能监听用户真实触控板/滚轮平移后的页面变化，不能合成浏览器信任的触控板手势。
  - Start custom tile 目前需要用户先把画布内容手动平移进固定红框，再按方向键把该截图放到最终拼接图的相邻虚拟位置；已捕获红框会按用户拖拽/滚轮位移跟随画板内容移动，新增红框固定落在当前取样框位置。
  - 自定义尺寸 freeform 的最终效果仍需要在飞书云表格、金山云文档里重新实测，重点确认“红框转绿”和“拼接只保留成功捕获的 tile”在复杂冻结栏场景下是否完全稳定。
  - 若在扩展重载前已经开始的页面里继续操作，Chrome 可能抛出 `Extension context invalidated`；最新代码已改善重新注入和错误提示，但出现该状态时仍需要刷新目标文档页面一次来清掉浏览器保留的失效 content script 上下文。
  - 用户移动过少、移动方向偏离太大、画面内容高度重复时，图像匹配仍可能失败。
- 页面缩放禁用是 best effort：
  - 已拦截页面可见的 Ctrl/Cmd +/-/0、Ctrl/Cmd+滚轮缩放，并覆盖常见右下角画板缩放按钮。
  - 浏览器/系统层面不经过页面事件的缩放仍可能发生；此时下一步捕获会检测 DPR/visualViewport scale 变化并中止。
- Manual canvas 浮层按钮在复杂云文档页面中曾出现点击无反应：
  - Space / Enter 捕获、Esc 取消是当前更可靠的操作方式。
  - 最新浮层做了 Shadow DOM、事件隔离和持续居中纠偏，但按钮点击还需要真实页面复测确认。
- 固定元素裁剪为启发式算法：
  - 已有单元测试覆盖固定边缘检测。
  - 对大面积空白、重复纹理、内容变化很少的页面，仍可能误判重叠。
- DOM 模式不支持：
  - Chrome 内部页面。
  - cross-origin iframe 内部内容。
  - 纯 canvas/虚拟化严重的应用自动滚动截图。
  - 超过浏览器 canvas 尺寸/面积限制的超大图。

## 尝试过但失败或不足的方案

- 只用 DOM scrollable detection 捕获飞书/金山云表格：
  - 失败原因：目标表格由 canvas 渲染，点击区域没有可用 DOM scroll container。
- 假设用户每一步正好平移一屏后直接按 Columns/Rows 网格拼接：
  - 不足原因：触控板无法精确移动一屏，导致重叠或缺口。
- 用整张截图做重叠检测：
  - 不足原因：固定工具栏、冻结首行/列在每张截图中屏幕位置不变，会误导匹配。
- 每张截图整张绘制到输出图：
  - 不足原因：即使对齐正确，固定工具栏和冻结行列仍会在拼接缝重复出现。
- 浮层只在显示时计算一次固定位置：
  - 不足原因：部分云表格页面滚动、缩放或内部布局会让浮层看起来随页面移动。

## 下一步开发顺序

1. 重新加载本地扩展，复测 Manual canvas：
   - 优先测试 Start custom tile：拖出第一块区域，用方向键补齐区域，Space / Enter 保存。
   - 优先测试 Auto pan。
   - 飞书云表格冻结首行。
   - 金山云文档表格冻结首行。
   - 飞书普通文档页面固定顶部栏。
   - 每个场景先测 2x2，再测 2x3 或 3x2。
2. 记录每次导出结果：
   - 是否重复固定栏。
   - 是否缺失内容。
   - 是否错位。
   - Columns/Rows、浏览器 zoom、DPR、页面类型。
3. 若仍有错位，先查看随 PNG 导出的 `*-diagnostics.json`：
   - 每一步截图的 detected deltaX/deltaY。
   - fixedTrim 结果。
   - 每张图实际绘制 drawRegion。
4. 若按钮仍无反应：
   - 优先保留键盘工作流。
   - 再考虑把 Manual canvas 控制面板迁移到扩展侧窗口或 popup 外部控制，减少页面事件系统干扰。
5. 若固定元素仍重复：
   - 增加可配置裁剪边距高级选项。
   - 允许用户在 Manual canvas 开始前设置忽略顶部/底部/左右像素比例。
6. 将稳定复现的问题转换为本地 fixture 和自动化测试。
7. 完成真实场景 P0 后，再决定是否进入：
   - 更强的图像匹配算法。
   - 用户可视化预览/重排步骤。
   - 更完整的诊断报告和可视化预览。
