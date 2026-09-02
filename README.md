# 360 Screenshot

Chrome 扩展，用于 canvas / 无限画布的截图自动拼接

## Demo / 使用演示

<video src="docs/media/360-screenshot-demo.mp4" controls width="100%"></video>

如果当前页面未直接显示播放器，请点击查看演示视频：

[360 Screenshot demo video](docs/media/360-screenshot-demo.mp4)

演示流程：

1. 点击运行插件并完成自定义单位截图大小。
2. 按方向键扩展截图覆盖范围。
3. 导出并查看拼接后的图片。

当前对外入口已经收敛为：

- `Start custom tile`
- `Contact me`

## 在线获取

1. 打开 GitHub 仓库页面。
2. 点击 `Code` 下载 ZIP，或直接 `git clone`。
3. 解压后保留 `extension/` 目录。

## 安装到 Chrome

1. 打开 `chrome://extensions`
2. 打开右上角 `Developer mode`
3. 点击 `Load unpacked`
4. 选择仓库里的 `extension` 文件夹

如果要在本地 `file://` 页面测试，还需要在扩展详情页里允许 `file URLs`。

## 使用方法

1. 打开目标页面。
2. 点击扩展图标。
3. 点击 `Start custom tile`。
4. 在页面上拖出第一块截图区域，这块区域会决定后续 tile 的尺寸。
5. 把页面内容平移到红框里。
6. 用方向键继续推进 tile，直到覆盖完目标区域。
7. 按 `Space` 或 `Enter` 保存 PNG。

右下角浮层会显示当前覆盖情况和坐标信息。绿色表示已捕获，红色表示待捕获，蓝色表示当前 tile。

## Contact me

点击 `Contact me` 会直接打开邮件发送界面，收件人为：

`sensorMaru@163.com`

## 注意事项

- 这个版本主要面向 canvas / 云表格类页面，尤其是需要手动平移画布的场景。
- 浏览器缩放在截图过程中会被尽量拦截，但系统级或浏览器级的缩放仍可能影响结果。
- 如果扩展更新后页面上的浮层行为异常，先在 `chrome://extensions` 里重新加载扩展，再刷新目标页面一次。
- 如果按钮点击没有反应，优先使用键盘：`Space`、`Enter`、方向键和 `Esc`。
- 自定义 tile 需要先拖出第一块区域，后续捕获会沿用这块区域的尺寸。
- 如果最终 PNG 出现重复固定栏或错位，优先查看同名的 `*-diagnostics.json`。

## 已知限制

- Chrome 内部页面不能截图。
- 超大图片会受浏览器 canvas 尺寸限制。

## 本地开发

```bash
npm test
```

推荐在修改扩展后重新执行测试，再到 Chrome 里刷新 `chrome://extensions` 中的 unpacked 扩展。
