# Mobmark

移动端 Markdown 编辑器，基于 React Native (Expo) + TypeScript 构建，Android 平台运行。

## 核心功能

### 编辑与预览

- **双 WebView 架构** — 预览（HTML 渲染）和编辑（contentEditable）独立 WebView，状态同步
- **编辑模式** — 源码编辑，工具栏快捷插入格式化语法，选中文字自动包裹，支持撤销/重做、查找替换
- **预览模式** — marked.js 渲染，highlight.js 语法高亮，KaTeX 数学公式，自定义 CSS 主题
- **模式切换** — 编辑→预览自动同步内容，翻页位置记忆，切换加载遮罩
- **增量内容更新** — JS 注入 `innerText`，避免完整 HTML 重建
- 大纲提取 debounce、统计信息 throttle

### 语法支持

| 类别 | 语法 | 说明 |
|------|------|------|
| 标题 | `# H1` `## H2` `### H3` | 六级标题 |
| 粗体 | `**text**` | 粗体 |
| 斜体 | `*text*` | 斜体 |
| 删除线 | `~~text~~` | 删除线 |
| 高亮 | `==text==` | 自定义 marked 扩展 |
| 上标 | `x^2^` | 上标 |
| 下标 | `H~2~O` | 下标 |
| 行内代码 | `` `code` `` | highlight.js 语法高亮 |
| 代码块 | ` ```lang ` | 语法高亮 + 一键复制按钮 |
| 引用块 | `> text` | 多行引用 |
| 表格 (GFM) | `\| col \| col \|` | 横向滚动 |
| 无序列表 | `- item` | 嵌套支持 |
| 有序列表 | `1. item` | 嵌套支持 |
| 任务列表 | `- [ ]` / `- [x]` | 复选框渲染 |
| 分隔线 | `---` | 水平线 |
| 链接 | `[text](url)` | 自动换行 |
| 图片 | `![alt](url)` | 点击全屏双指缩放 |
| Emoji | `:smile:` | ~60 个内置 Emoji |
| 脚注 | `[^label]` | 自动编号 + 双向跳转 |
| 行内公式 | `$E=mc^2$` | KaTeX 渲染 |
| 块级公式 | `$$\n...\n$$` | KaTeX 渲染 |
| 化学式 | `\ce{H2SO4}` | KaTeX mhchem 扩展 |
| 分页 | `<!-- page -->` | 底部浮动胶囊翻页 |

**图表与可视化** — 全部支持主题色适配 + 点击全屏查看：

| 语法 | 说明 | 示例 |
|------|------|------|
| ` ```mermaid ` | 流程图、时序图、状态图、类图、甘特图、饼图 | `graph TD\n  A-->B` |
| ` ```echarts ` | 柱状图、折线图、饼图等交互式图表 | `{"xAxis":{"data":[...]}}` |
| ` ```dot ` | 有向图/无向图 (Graphviz) | `digraph { a->b }` |
| ` ```abc ` | 音乐五线谱 (ABC notation) | `X:1\nK:C\nC D E F` |
| ` ```csv ` | CSV 自动解析为表格 | `Name,Age\nAlice,22` |

### 离线资源管理

- 首次启动检测缺失资源 → 弹窗询问是否下载（~5MB 总计）
- 下载进度条实时显示文件计数，之后不再弹窗
- 设置页 RESOURCES：查看缓存大小，按资源单独下载/删除
- Mermaid / ECharts / Graphviz / ABC 的 JS 库本地缓存，完全离线可用
- KaTeX CSS + 字体本地缓存
- CSS 变量链式回退，适配第三方主题

### 表格编辑器

- 工具栏按钮打开，自动扫描文档中所有表格
- 多表格时顶部 Tab 栏切换，双击单元格原地编辑，失焦提交
- 添加/删除行和列，行列归零时自动删除表格

### 分页模式

- 编辑模式插入 `<!-- page -->` 或工具栏 `§` 按钮
- 预览模式按分页标记拆分，底部浮动胶囊导航栏
- 滑动翻页动画，页码记忆，大纲跨页跳转

### AI 对话

- 预览/编辑模式选中文本 → ctxmenu → Ask AI → 弹出 AI 对话面板
- 支持多轮对话，流式输出，Markdown 渲染
- AI 回复中支持：KaTeX 数学、化学式、Mermaid 图表、ECharts、Graphviz、ABC 记谱、CSV 表格、代码语法高亮
- 可配置快捷命令按钮（翻译、解释、总结等），一键发送
- 会话持久化：每个 `.md` 文件附带 `.md.ai.json` sidecar 文件
- 会话管理：新建、切换、重命名、删除

### 查找与替换

- 编辑/预览模式统一搜索栏，大小写敏感切换
- 编辑模式下支持替换和全部替换，替换后自动更新匹配计数
- 替换栏可折叠

### 上下文菜单

- 编辑模式：Cut / Copy / Delete / Select All / Toggle Check
- 预览模式：Copy / Select All / Ask AI
- 文件列表长按：Pin / Sync / Sync now / Rename / Move / Share / Select / Delete
- 多选长按：Toggle Sync / Sync now / Move / Delete

### 主题系统

- CSS 变量驱动，`:root` 变量自动映射到 React Native 样式
- 预设 Light 和 Dark 两套主题
- 支持导入自定义 CSS 文件，自动过滤 Typora/桌面专用选择器
- 链式回退变量（如 `--bg-color` → `--background-color` → `--background`）
- 图表主题色自动适配（Mermaid themeVariables / ECharts textStyle / DOT node 属性 / ABC staffColor）

### 文件管理

- 文件夹树形导航，iOS 风格分组列表（Pinned / Files 分节）
- 创建/重命名/移动/删除/分享/导入 `.md` 文件
- 文件置顶、单文件/批量同步、最近文件记录
- 排序：名称 / 日期 / 大小，升序/降序切换（长按）
- 多选模式：长按进入，支持全选、批量操作（同步/移动/删除）
- 硬返回键处理，右滑返回上级目录

### 同步

- **多后端架构** — 统一的 `SyncProvider` 接口，WebDAV + REST API
- **WebDAV** — 坚果云等 WebDAV 服务对接（Basic Auth）
- **REST API** — 自建服务器同步（Bearer Token），配套 Python/Node.js 一键启动脚本
- 文件级同步开关，仅同步已启用文件
- 单文件即时同步（Sync now）、批量同步
- Push to Cloud / Pull from Cloud，冲突检测（`_conflict.md`）
- 进度条 + 结果文件列表展示

### 设置页

- iOS 风格分组列表：Appearance / Editing / Cloud / Resources
- Appearance：主题选择、编辑器字号（10-30 步进调节）
- Editing：工具栏快捷方式管理（Enabled / Basic / Extensions 三行布局，点按排序，长按禁用）
- Cloud：同步方式选择、连接配置、Test Connection、Push/Pull
- Resources：缓存大小查看，按资源单独下载/删除
- AI 配置（endpoint、key、model）+ 快捷指令管理
- 已配置项以主题色高亮标注

### 其他

- 大纲目录、文档内搜索
- 字符/单词/行数统计
- 撤销/重做
- 图片/图表点击全屏查看（WebView 双指缩放）
- 阅读进度百分比显示
- FAB 按钮（新建文件/文件夹/导入）
- Tab 栏浮动胶囊设计

## 同步服务端

`scripts/` 目录下提供 Python 和 Node.js 一键启动脚本：

```bash
python scripts/server.py    # Python (零依赖)
node scripts/server.js      # Node.js (零依赖)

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

## 开发

### 构建

```bash
# Debug APK
cd android && .\gradlew assembleDebug

# Release APK
cd android && .\gradlew assembleRelease
```

## 技术栈

| 层 | 选型 |
|---|---|
| 框架 | Expo SDK 56 + TypeScript |
| 路由 | expo-router (file-based, tabs + stack) |
| Markdown | marked v18 + highlight.js (tree-shaken) + katex + mhchem |
| 预览/编辑 | react-native-webview（双 WebView） |
| 图表 | mermaid, echarts, @viz-js/viz, abcjs |
| 文件 | expo-file-system/legacy |
| 存储 | @react-native-async-storage/async-storage |
| 图标 | @expo/vector-icons (Ionicons) |
| AI | DeepSeek / OpenAI 兼容 API（SSE 流式） |
| 同步 | WebDAV + REST API（多后端 provider 架构） |

## 项目结构

```
app/
  _layout.tsx                    # 根 Stack（含首次启动资源下载弹窗）
  (tabs)/
    _layout.tsx                  # Tab 栏
    index.tsx                    # 文件列表
    settings.tsx                 # 设置
  editor.tsx                     # 编辑/预览双模式
src/
  types/index.ts                 # TypeScript 类型定义
  context/AppContext.tsx         # 全局状态管理
  services/
    markdown.service.ts          # Markdown 解析与 HTML 生成
    theme.service.ts             # 主题引擎 + 预览 HTML 构建
    file.service.ts              # 文件系统操作
    ai.service.ts                # AI 聊天流式接口
    ai-sessions.service.ts       # AI 会话持久化
    webdav.service.ts            # WebDAV 客户端
    sync.provider.ts             # 同步接口定义
    sync.webdav.ts               # WebDAV provider
    sync.rest.ts                 # REST API provider
    sync.service.ts              # 同步引擎
    katex-css.ts                 # KaTeX CSS 嵌入
    katex-cache.service.ts       # KaTeX 缓存管理
    mermaid-cache.service.ts     # Mermaid 缓存管理
    echarts-cache.service.ts     # ECharts 缓存管理
    graphviz-cache.service.ts    # Graphviz 缓存管理
    abcjs-cache.service.ts       # ABC 乐谱缓存管理
  hooks/useTheme.ts              # 主题 Hook
  components/
    EditorToolbar.tsx            # 编辑工具栏
    AIChatPanel.tsx              # AI 对话面板
    OutlineModal.tsx             # 大纲侧边栏
    ContextMenuModal.tsx         # 上下文菜单
    BulkContextMenu.tsx          # 多选批量操作菜单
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
