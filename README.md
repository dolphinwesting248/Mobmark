# Mobmark

移动端 Markdown 编辑器，基于 React Native (Expo) + TypeScript 构建，Android 平台运行。

## 核心功能

### 编辑与预览

- **双 WebView 架构** — 预览（HTML 渲染）和编辑（contentEditable）独立 WebView，状态同步
- **编辑模式** — 源码编辑，工具栏快捷插入格式化语法，选中文字自动包裹，支持撤销/重做、查找替换
- **预览模式** — marked.js 渲染，highlight.js 语法高亮，KaTeX 数学公式，自定义 CSS 主题
- **模式切换** — 编辑→预览自动同步内容（防 debounce 丢数据），预览→编辑直接切换，翻页位置记忆，切换加载遮罩

### 编辑性能优化

- 增量内容更新 — JS 注入 `innerText`，避免完整 HTML 重建
- 预览模式下跳过 editorHTML 重建
- 大纲提取 debounce、统计信息 throttle
- 大文件编辑进度条恢复

### Markdown 语法支持

标题、粗体、斜体、删除线、高亮（`==text==`）、上标（`x^2^`）、下标（`H~2~O`）、链接、图片、行内代码、代码块（语法高亮、一键复制）、引用块、表格（GFM、横向滚动）、有序/无序列表、任务列表（`- [ ]` / `- [x]`）、分隔线、Emoji（`:smile:`）、脚注（`[^label]`）、KaTeX 行内公式（`$...$`）和块级公式（`$$...$$`）、笔记（`==text=={note}`）、分页标记（`<!-- page -->`）

### 表格编辑器

- 工具栏按钮打开，自动扫描文档中所有表格
- 多表格时顶部 Tab 栏切换，独立解析，修改即时自动保存
- 双击单元格原地编辑，失焦提交
- 添加/删除行和列，行列归零时自动删除表格

### 笔记系统

- 语法 `==选中文本=={笔记内容}`，支持多个笔记 `{笔记1}{笔记2}`
- 部分文本选中自动记录 `::{selectedText}`
- 笔记内渲染行内 Markdown（KaTeX、Emoji、列表）
- 详情页查看笔记内容和对应原文，支持编辑/删除
- 编辑模式 ctxmenu → Add Note 添加

### 分页模式

- 编辑模式插入 `<!-- page -->` 或工具栏 `§` 按钮
- 预览模式按分页标记拆分，底部浮动胶囊导航栏
- 滑动翻页动画，页码记忆
- 大纲跨页跳转，搜索当前页内查找

### 翻译

- OpenAI 兼容 API 流式翻译（SSE），支持 DeepSeek/OpenAI 等
- 打字机效果逐字输出，模态框自动扩展高度
- 预览模式选中文本 → ctxmenu → Translate

### 上下文菜单

- 编辑模式：Cut / Copy / Delete / Select All / Toggle Check / Add Note
- 预览模式：Copy / Select All / Translate
- 点击已选区域触发

### 撤销/重做

- 编辑模式顶部 header 栏 ↶ ↷ 按钮，分列文件名两侧
- 实心/空心图标实时反映可撤销/重做状态

### 查找与替换

- 编辑/预览模式统一的搜索栏
- 大小写敏感切换
- 编辑模式下支持替换和全部替换，替换后自动更新匹配计数
- 替换栏可折叠，点击 ⇄ 按钮切换显示

### 图片查看

- 预览模式点击图片进入全屏模态框

### 主题系统

- CSS 变量驱动，`:root` 变量自动映射到 React Native 样式
- 预设 Light 和 Dark 两套主题
- 支持导入自定义 CSS 文件，自动过滤 Typora/桌面专用选择器
- 链式回退变量
- 移动端强制样式（代码块换行、表格滚动、图片自适应等）

### 文件管理

- 文件夹树形导航
- 创建/重命名/移动/删除/分享/导入 `.md` 文件
- 新建文件夹、文件置顶、同步开关
- 最近文件记录，快速访问
- iOS 风格分组列表（Pinned / Files 分节）
- 硬返回键处理，右滑返回上级目录

### 同步

- **多后端架构** — 统一的 `SyncProvider` 接口，独立配置存储
- **WebDAV** — 坚果云等 WebDAV 服务对接（Basic Auth）
- **REST API** — 自建服务器同步（Bearer Token），配套一键启动脚本
- 配置文件级别同步开关，仅同步已启用文件
- Push to Cloud / Pull from Cloud
- 冲突检测 — 双方均有修改时另存为 `_conflict.md`
- 离线队列 — 无网络时暂存操作，恢复后重试
- 进度条 + 结果文件列表展示
- 目录结构 1:1 镜像

### 设置页

- iOS 风格分组列表：Appearance / Editing / Cloud 三大分区
- Appearance：主题选择、编辑器字号（10-30 步进调节）
- Editing：工具栏快捷键管理（启用/禁用 + 点击交换排序）、翻译 API 配置
- Cloud：同步方式选择（WebDAV / REST API）、连接配置、Test Connection、Push/Pull

### 其他

- 大纲目录，跨页跳转
- 文档内搜索
- 文件列表/编辑页面切换动画
- Tab 栏浮动胶囊设计，与分页导航栏风格统一
- 阅读进度百分比显示

## 同步服务端

`scripts/` 目录下提供 Python 和 Node.js 一键启动脚本：

```bash
# Python (零依赖)
python scripts/server.py

# Node.js (零依赖)
node scripts/server.js

# 自定义配置
PORT=9090 TOKEN=mysecret DATA_DIR=/path/to/data LOG=basic python server.py
```

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `8080` | 服务端口 |
| `TOKEN` | `mobmark` | 认证令牌 |
| `DATA_DIR` | `./mobmark-data` | 文件存储目录 |
| `LOG` | `full` | 日志级别：full / basic / none |

Mobmark 中选 REST API provider，填入 `http://<服务器IP>:8080` 和对应 token 即可同步。

## 技术栈

| 层 | 选型 |
|---|---|
| 框架 | Expo SDK 56 + TypeScript |
| 路由 | expo-router (file-based, tabs + stack) |
| Markdown | marked v18 + highlight.js + katex |
| 预览/编辑 | react-native-webview（双 WebView） |
| 文件 | expo-file-system/legacy |
| 存储 | @react-native-async-storage/async-storage |
| 图标 | @expo/vector-icons (Ionicons) |
| 文档选择 | expo-document-picker |
| 分享 | expo-sharing |
| 同步 | WebDAV + REST API（多后端 provider 架构） |

## 开发

```bash
npm install
npx expo start
```

## 项目结构

```
app/
  _layout.tsx                    # 根 Stack
  (tabs)/
    _layout.tsx                  # Tab 栏
    index.tsx                    # 文件列表
    settings.tsx                 # 设置
  editor.tsx                     # 编辑/预览双模式核心页面
src/
  types/index.ts                 # TypeScript 类型定义
  context/AppContext.tsx         # 全局状态管理
  services/
    markdown.service.ts          # Markdown 解析与 HTML 生成
    theme.service.ts             # 主题引擎
    file.service.ts              # 文件系统操作
    translate.service.ts         # 翻译 API 流式调用（SSE）
    webdav.service.ts            # WebDAV 客户端
    sync.provider.ts             # 同步接口定义
    sync.webdav.ts               # WebDAV provider
    sync.rest.ts                 # REST API provider
    sync.service.ts              # 同步引擎（push/pull/冲突检测）
    katex-css.ts                 # KaTeX CSS 嵌入
  hooks/useTheme.ts              # 主题 Hook
  components/                    # UI 组件
    EditorToolbar.tsx            # 编辑工具栏
    OutlineModal.tsx             # 大纲侧边栏
    ContextMenuModal.tsx         # 上下文菜单
    FileListItem.tsx             # 文件列表项
    FileContextMenu.tsx          # 文件操作菜单
    ThemeList.tsx                # 主题列表
    PromptModal.tsx              # 通用提示弹窗
    SearchModal.tsx              # 文件搜索
    MoveFileModal.tsx            # 文件移动
    TableEditorModal.tsx         # 表格编辑器
    EmptyState.tsx               # 空状态占位
  themes/
    default.ts                   # Light 预设 CSS
    dark.ts                      # Dark 预设 CSS
scripts/
  server.py                      # Python REST 同步服务端
  server.js                      # Node.js REST 同步服务端
```

## 许可证

MIT
