# Lumen Tab — Minimalist Chrome New Tab

极简质感（Raycast / Arc 风格）的 Chrome Manifest V3 新标签页扩展，基于 **React + TypeScript + Vite + Tailwind CSS**。

## 核心功能

- **极简时钟、日期与问候语**：支持 24/12 小时制、可选秒数、自定义称呼与自动时段问候。
- **多引擎搜索框**：内置 Google / Bing / 百度 / DuckDuckGo / GitHub / Bilibili 品牌矢量 Logo，支持自定义搜索引擎（自动抓取 Favicon）、`Tab` 快速切换、前缀触发（如 `gh react`）以及网址自动识别直达。
- **常用网站快捷方式**：自动抓取 Favicon（支持自定义 Emoji / 回退色标）、拖拽排序、增删改。
- **壁纸系统**：支持明暗自适应极简渐变、纯色、精选在线壁纸 / Bing 每日一图 / 自定义 URL、本地上传（自动压缩本地缓存），并支持背景模糊与暗度遮罩调节。
- **可配置字体排版**：内置 5 套跨平台字体预设（系统默认 / 现代几何 / 优雅衬线 / 极客等宽 / 柔和圆体）与自定义本机字体，支持时钟独立字体与字号比例调节。
- **天气与氛围动画**：
  - 多源自动降级天气（`wttr.in` → `Open-Meteo` → `MET Norway`），免 API Key，支持城市搜索、浏览器定位与未来 3 天预报。
  - 动态矢量天气图标（明暗高对比度适配）+ 电影景深感全屏天气氛围画布（3 层渐隐雨丝与涟漪、散景雪花、丁达尔体积光、丝绸雾带、远景云闪），可在设置中独立开关。
- **待办（Todo）与便签（Notes）**：右侧抽屉，支持筛选、清除已完成与多便签自动保存。
- **番茄钟**：专注 / 短休 / 长休循环、环形进度、自定义时长、柔和 Web Audio 结束提示音与标签页标题实时倒计时。
- **数据同步与备份**：使用 `chrome.storage.sync` + `chrome.storage.local` 持久化（浏览器直接预览自动降级 `localStorage`），支持 JSON 导入/导出备份。

## 安装使用

### 方式一：直接下载 Release 安装（推荐）

1. 前往 [Releases](../../releases/latest) 下载 `lumen-tab-v1.0.0.zip` 并解压。
2. 打开 Chrome 访问 `chrome://extensions/`。
3. 开启右上角 **开发者模式**。
4. 点击 **加载已解压的扩展程序**，选择解压后的文件夹即可。

### 方式二：本地源码构建

```bash
# 安装依赖
pnpm install

# 本地开发预览
pnpm dev

# 构建 Chrome 扩展产物（输出到 dist/）
pnpm build
```

构建完成后，在 `chrome://extensions/` 中加载 `dist/` 目录即可。

## 键盘快捷键

- `/` 或 `Ctrl/Cmd + K`：聚焦搜索框
- `Tab`（搜索框内）：切换搜索引擎
- `T`：打开/关闭待办与便签
- `P`：打开/关闭番茄钟
- `W`：打开/关闭天气
- `,`：打开设置
- `?`：查看快捷键列表
- `Esc`：关闭浮层
