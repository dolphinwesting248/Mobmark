# Mobmark

移动端 Markdown 编辑器，基于 React Native (Expo) + TypeScript 构建，Android 平台运行。

## 核心功能

### 编辑与预览

- **双 WebView 架构** — 预览（HTML 渲染）和编辑（contentEditable）独立 WebView，状态同步
- **编辑模式** — 源码编辑，工具栏快捷插入格式化语法，选中文字自动包裹，支持撤销/重做
- **预览模式** — marked.js 渲染，highlight.js 语法高亮，KaTeX 数学公式，自定义 CSS 主题
- **模式切换** — 编辑→预览自动同步内容（防 debounce 丢数据），预览→编辑直接切换

### Markdown 语法支持

标题、粗体、斜体、删除线、高亮（`==text==`）、上标（`x^2^`）、下标（`H~2~O`）、链接、图片、行内代码、代码块（语法高亮）、引用块、表格（GFM）、有序/无序列表、任务列表（`- [ ]` / `- [x]`）、分隔线、Emoji（`:smile:`）、脚注（`[^label]`）、KaTeX 行内公式（`$...$`）和块级公式（`$$...$$`）、笔记（`==text=={note}`）、分页标记（`<!-- page -->`）

### 笔记系统

- 语法 `==选中文本=={笔记内容}`，支持多个笔记 `{笔记1}{笔记2}`
- 部分文本选中自动记录 `::{selectedText}`
- 笔记内渲染行内 Markdown（KaTeX、Emoji、列表）
- 详情页查看笔记内容和对应原文，支持编辑/删除
- 编辑模式 ctxmenu → Add Note 添加

### 分页模式

- 编辑模式插入 `<!-- page -->` 或工具栏 `§` 按钮
- 预览模式按分页标记拆分，底部浮动胶囊导航栏
- 滑动翻页动画（水平滑动 60px 触发），页码记忆
- 大纲跨页跳转，搜索当前页内查找
- 翻页自动重置搜索状态

### 翻译

- OpenAI 兼容 API 流式翻译（SSE），支持 DeepSeek/OpenAI 等
- 打字机效果逐字输出，模态框自动扩展高度
- 预览模式选中文本 → ctxmenu → Translate

### 上下文菜单

- 编辑模式：Cut / Copy / Delete / Select All / Toggle Check（任务列表）/ Add Note
- 预览模式：Copy / Select All / Translate
- 点击已选区域触发，非长按

### 主题系统

- CSS 变量驱动，`:root` 变量自动映射到 React Native 样式
- 预设 Light（暖纸色）和 Dark（暗色）两套主题
- 支持导入自定义 CSS 文件（仅 `.css`），自动过滤 Typora/桌面专用选择器
- 链式回退变量（`var(--accent-color, var(--link-color, fallback))`）
- 移动端强制样式（代码块换行、表格滚动、图片自适应等）

### 文件管理

- 文件夹树形导航，进入/退出动画
- 创建/重命名/移动/删除/分享/导入 `.md` 文件
- 新建文件夹、文件置顶
- 最近文件记录，快速访问
- 大文件优化（>128KB 提醒，>100KB 跳过标题 span 包装）

### 设置页

- 主题选择（预设 + 导入自定义 CSS）
- 翻译配置（API Endpoint / Key / Model / 目标语言），自动保存
- 编辑器字体大小（10–30 范围 clamp），自动保存
- 工具栏快捷键管理：启用/禁用 + 排序（单击交换 + 长按禁用）

### 其他

- 大纲目录（提取标题，预览模式跨页跳转）
- 文档内搜索（当前页查找 + 计数 + 前后跳转 + 大小写）
- 文件列表/编辑页面切换动画（Stack slide_from_right + fade）
- Tab 栏浮动胶囊设计，与分页导航栏风格统一
- 硬返回键处理（先关闭弹窗 → 返回上级目录 → 返回文件列表）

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

## 开发

```bash
npm install
npx expo start --android
```

## 项目结构

```
app/
  _layout.tsx                    # 根 Stack（无 header，slide_from_right 动画）
  (tabs)/
    _layout.tsx                  # 浮动胶囊 Tab 栏（Files / Settings）
    index.tsx                    # 文件列表（目录导航/搜索/最近/FAB/CRUD/置顶）
    settings.tsx                 # 设置（主题/翻译/编辑器/工具栏管理）
  editor.tsx                     # 编辑/预览双模式核心页面
src/
  types/index.ts                 # TypeScript 类型定义
  context/AppContext.tsx         # 全局状态管理
  services/
    markdown.service.ts          # Markdown 解析（marked + KaTeX + 笔记 + 脚注 + 分页）
    theme.service.ts             # 主题引擎（CSS 解析/变量映射/HTML 构建）
    file.service.ts              # 文件系统操作
    translate.service.ts         # 翻译 API 流式调用
  hooks/useTheme.ts              # 主题 Hook（CSS 变量 → RN 样式）
  components/                    # UI 组件
    EditorToolbar.tsx            # 编辑工具栏（可配置快捷键）
    OutlineModal.tsx             # 大纲侧边栏
    ContextMenuModal.tsx         # 上下文菜单
    FileListItem.tsx             # 文件列表项（置顶标识）
    FileContextMenu.tsx          # 文件操作菜单（含置顶）
    ThemeList.tsx                # 主题列表
    PromptModal.tsx              # 通用提示弹窗
    SearchModal.tsx              # 文件搜索
    MoveFileModal.tsx            # 文件移动
  themes/
    default.ts                   # Light 预设 CSS
    dark.ts                      # Dark 预设 CSS
```

## 自定义主题

1. 编写 CSS 文件，在 `:root` 中定义主题变量（支持 Typora 变量名自动映射）
2. 设置页 → 导入 CSS 主题（仅 `.css` 文件）
3. 导入时自动过滤桌面端/Typora 专用样式，追加强制排版规则
