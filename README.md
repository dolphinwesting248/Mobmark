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

### Markdown 语法

标题、粗体、斜体、删除线、高亮（`==text==`）、上标（`x^2^`）、下标（`H~2~O`）、链接、图片、行内代码、代码块（语法高亮、一键复制）、引用块、表格（GFM、横向滚动）、有序/无序列表、任务列表（`- [ ]` / `- [x]`）、分隔线、Emoji（`:smile:`）、脚注（`[^label]`）、KaTeX 行内公式（`$...$`）和块级公式（`$$...$$`）、分页标记（`<!-- page -->`）

### 表格编辑器

- 工具栏按钮打开，自动扫描文档中所有表格
- 多表格时顶部 Tab 栏切换，双击单元格原地编辑，失焦提交
- 添加/删除行和列，行列归零时自动删除表格

### 分页模式

- 编辑模式插入 `<!-- page -->` 或工具栏 `§` 按钮
- 预览模式按分页标记拆分，底部浮动胶囊导航栏
- 滑动翻页动画，页码记忆，大纲跨页跳转

### AI 对话

- 预览模式选中文本 → ctxmenu → Ask AI → 弹出 AI 对话面板
- 支持多轮对话，流式输出，Markdown 渲染（含数学公式）
- 可配置快捷命令按钮（翻译、解释、总结等），一键发送
- 独立 AI 配置（endpoint / key / model），与同步配置分离
- 会话持久化：每个 `.md` 文件附带 `.md.ai.json` sidecar 文件
- 会话管理：新建、切换、重命名、删除

### 查找与替换

- 编辑/预览模式统一搜索栏，大小写敏感切换
- 编辑模式下支持替换和全部替换，替换后自动更新匹配计数
- 替换栏可折叠

### 上下文菜单

- 编辑模式：Cut / Copy / Delete / Select All / Toggle Check
- 预览模式：Copy / Select All / Ask AI
- 点击已选区域触发

### 主题系统

- CSS 变量驱动，`:root` 变量自动映射到 React Native 样式
- 预设 Light 和 Dark 两套主题
- 支持导入自定义 CSS 文件，自动过滤 Typora/桌面专用选择器
- 链式回退变量，移动端强制样式

### 文件管理

- 文件夹树形导航，iOS 风格分组列表（Pinned / Files 分节）
- 创建/重命名/移动/删除/分享/导入 `.md` 文件
- 文件置顶、同步开关、最近文件记录
- 多选模式：长按进入，支持全选、批量操作（同步/移动/删除）
- 硬返回键处理，右滑返回上级目录

### 同步

- **多后端架构** — 统一的 `SyncProvider` 接口，WebDAV + REST API
- **WebDAV** — 坚果云等 WebDAV 服务对接（Basic Auth）
- **REST API** — 自建服务器同步（Bearer Token），配套 Python/Node.js 一键启动脚本
- 文件级同步开关，仅同步已启用文件
- Push to Cloud / Pull from Cloud，冲突检测（`_conflict.md`）
- 离线队列，进度条 + 结果文件列表展示

### 设置页

- iOS 风格分组列表：Appearance / Editing / Cloud 三大分区
- Appearance：主题选择、编辑器字号（10-30 步进调节）
- Editing：工具栏快捷键管理、AI 配置、AI 快捷指令
- Cloud：同步方式选择、连接配置、Test Connection、Push/Pull
- 已配置项以主题色高亮标注

### 其他

- 大纲目录、文档内搜索
- 撤销/重做（↶ ↷ 按钮）
- 图片查看（全屏模态框）
- 阅读进度百分比显示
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

## 本地构建 APK

```bash
# 1. 生成 Android 工程（仅首次）
npx expo prebuild

# 2. 编译 release APK
cd android && ./gradlew assembleRelease

# 3. 安装到设备
adb install -r app/build/outputs/apk/release/app-release.apk
```

**签名配置**：首次需生成 keystore 并修改 `android/app/build.gradle` 的 `signingConfigs.release`。

**体积优化**：APK ~28MB（arm64 only + minify + shrinkResources + Hermes + 关闭 NewArch）。

## 技术栈

| 层 | 选型 |
|---|---|
| 框架 | Expo SDK 56 + TypeScript |
| 路由 | expo-router (file-based, tabs + stack) |
| Markdown | marked v18 + highlight.js (tree-shaken) + katex |
| 预览/编辑 | react-native-webview（双 WebView） |
| 文件 | expo-file-system/legacy |
| 存储 | @react-native-async-storage/async-storage |
| 图标 | @expo/vector-icons (Ionicons) |
| AI | DeepSeek / OpenAI 兼容 API（SSE 流式） |
| 同步 | WebDAV + REST API（多后端 provider 架构） |

## 项目结构

```
app/
  _layout.tsx                    # 根 Stack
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
    theme.service.ts             # 主题引擎（CSS 变量解析）
    file.service.ts              # 文件系统操作
    ai.service.ts                # AI 聊天流式接口
    ai-sessions.service.ts       # AI 会话持久化（sidecar）
    webdav.service.ts            # WebDAV 客户端
    sync.provider.ts             # 同步接口定义
    sync.webdav.ts               # WebDAV provider
    sync.rest.ts                 # REST API provider
    sync.service.ts              # 同步引擎
    katex-css.ts                 # KaTeX CSS 嵌入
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
  pull-adb.sh                    # ADB 文件拉取脚本
```

## 许可证

MIT
