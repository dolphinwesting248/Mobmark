# Mobmark MVP Design Spec

> React Native (Expo) + TypeScript — Android 移动端 Markdown 文档查看/编辑器

## 1. Overview

**目标**：仿 Typora 风格的 Android Markdown 查看编辑 app，MVP 聚焦核心阅读与编辑体验。

**核心原则**：
- 本地优先，纯文件系统操作，无后端
- WebView 预览（CSS 驱动渲染），原生 TextInput 编辑，各取其长
- 主题通过 CSS 变量定义，预置 `default.css`，支持导入多套自定义 CSS

## 2. Platform & Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Expo SDK 52+ (managed workflow) | 快速启动，免配 Android 原生模块 |
| Language | TypeScript strict | 类型安全 |
| Navigation | expo-router (file-based) | Expo 官方方案，3 屏路由够用 |
| Markdown → HTML | unified + remark-parse + remark-rehype | AST 级转换，扩展性强 |
| Preview | react-native-webview | CSS 完整支持，Typora 级渲染 |
| File I/O | expo-file-system | 读写 .md，目录扫描 |
| File Picker | expo-document-picker | 选择 .md / .css 文件 |
| Local Storage | @react-native-async-storage/async-storage | 主题列表、用户偏好 |
| CSS Parsing | 手写 parser（正则提取 `:root` 块内变量） | 需求简单，无需第三方 |

**额外依赖**（非 Expo 自带）：`unified`, `remark-parse`, `remark-rehype`, `react-native-webview`, `@react-native-async-storage/async-storage`

## 3. Architecture

```
┌──────────────────────────────────────────┐
│           React Native (Expo)            │
│                                          │
│  ┌─────────┐  ┌──────────┐  ┌────────┐  │
│  │  File    │  │  Editor  │  │WebView │  │
│  │ Picker   │─▶│  Screen  │─▶│Preview │  │
│  │ (入口)   │  │          │  │(渲染)  │  │
│  └─────────┘  │ ┌──────┐ │  └────────┘  │
│               │ │TextIn│ │              │
│               │ │ put   │ │              │
│               │ └──────┘ │              │
│               └──────────┘              │
│                                          │
│  ┌──────────────────────────┐            │
│  │     Theme Manager         │            │
│  │  CSS → JS variables +     │            │
│  │  inject CSS to WebView    │            │
│  └──────────────────────────┘            │
└──────────────────────────────────────────┘
```

### 3 Screens

| Screen | Route | Purpose |
|---|---|---|
| File List | `/` | 目录浏览、文件选择、新建、重命名、删除 |
| Editor | `/editor` | 编辑 + 预览，切换模式 |
| Settings | `/settings` | 主题管理、偏好设置 |

### Data Flow

```
AppState (React Context)
├── currentFile: {uri, name, content}
├── editMode: 'preview' | 'source'
├── themes: Theme[]
├── activeThemeId: string
└── preferences: {defaultDir, fontSize, autoSave}

Flow:
  Picker select file → read file → set currentFile
        ↓
  EditorScreen: TextInput ↔ content (双向绑定)
        ↓ (2s debounce)
  expo-file-system writeAsStringAsync(uri, content)
        ↓
  WebView: content → remark → HTML → inject CSS → render
```

## 4. Feature Spec

### 4.1 File Management

- **入口**：启动 → 文件列表，默认扫描 `Documents/mobmark/` 目录
- **切换目录**：通过系统文件选择器更换扫描目录
- **操作**：点文件打开、长按弹出重命名/删除、底部 `[+]` 新建 `.md`
- **不递归子目录**（MVP），仅当前目录平铺
- **显示**：文件名 + 文件大小

### 4.2 Editor Screen

```
┌──────────────────────────────┐
│  ◀ back   file.md   👁/✏️    │  ← 顶栏：返回 + 文件名 + 切换按钮
├──────────────────────────────┤
│                              │
│   [预览模式] WebView          │
│   HTML 渲染，可滚动           │
│                              │
│          ═══ 切换 ═══         │
│                              │
│   [编辑模式] TextInput        │
│   多行，等宽字体，源码编辑      │
│                              │
├──────────────────────────────┤
│  字数 | 行数    📋 工具栏      │  ← 底栏：统计 + MD 快捷插入
└──────────────────────────────┘
```

- **切换模式**：顶栏右侧按钮，图标区分当前模式（👁 预览 / ✏️ 编辑）
- **状态保留**：切换时记住 scrollY（预览）或 cursor position（编辑）
- **编辑工具**：底栏仅在编辑模式展示，快捷插入 `#`, `**bold**`, `- [ ]`, `` ` `` , `>`, 表格骨架
- **自动保存**：2s 防抖写回原文件，无需手动保存
- **键盘**：系统默认键盘，不做额外拦截

### 4.3 Markdown Syntax Support (MVP)

- 标题 H1–H6
- 段落、粗体、斜体
- 有序/无序列表、嵌套列表
- 任务列表 `- [ ]` / `- [x]`
- 链接、图片
- 代码块（fenced + 语法高亮）、行内代码
- 引用块（blockquote）
- 表格（GFM table）
- 分隔线 `---`

**MVP 不做**：数学公式（LaTeX）、脚注、TOC、Mermaid 图表

### 4.4 Theme System

```
default.css (preset, locked)
custom-theme-1.css (imported)
custom-theme-2.css (imported)
      │
      ▼
┌─────────────────────┐
│  CSS Variable        │
│  Extractor           │
│                      │
│  --bg-color → #...   │
│  --text-color → #... │
│  --heading-color → ..│
│  --accent-color → .. │
│  --border-color → .. │
│  --code-bg-color → ..│
│  --quote-bg-color → .│
│  --muted-color → ..  │
└──┬──────────┬───────┘
   │          │
   ▼          ▼
WebView      RN Theme
(inject CSS) (StyleSheet)
```

- **存储**：AsyncStorage 存主题数组 `[{id, name, cssContent, isPreset}]`
- **预置**：`default.css`（claude-like 暖色调纸张风格），`isPreset: true`，不可删除
- **导入**：设置页 → 选择本地 `.css` → 校验必需 CSS 变量 → 入库新主题，不影响已有
- **校验**：导入时检查 `:root` 块中至少 8 个必需变量存在，缺的取默认值并提示用户
- **切换**：主题列表点选，WebView 重新注入 CSS + RN StyleSheet 同步更新
- **删除**：仅 `isPreset: false` 的主题可删，当前使用中的不可删
- **持久化**：`activeThemeId` 单独存储，启动时加载

### 4.5 Settings Screen

- 主题列表（当前使用标记 ✓）
- 导入 CSS → 调用 expo-document-picker 选 `.css` 文件
- 删除自定义主题（预置不可删）
- 默认目录设置
- 编辑器字体大小

## 5. Edge Cases & Error Handling

| Scenario | Handling |
|---|---|
| 文件已被外部删除 | 打开时检测 → toast 提示 "文件不存在"，返回列表 |
| 文件编码非 UTF-8 | 读取失败 → 提示 "不支持的文件编码" |
| 导入 CSS 无 `:root` 变量 | 校验失败 → 拒绝导入 + 提示缺失变量列表 |
| 超大文件 (>500KB) | 打开时警告 "大文件可能影响性能"，仍允许加载 |
| 空目录 | 显示引导提示 "点击 + 新建文件" |
| 权限拒绝 | expo-file-system 权限被拒 → 提示用户授予存储权限 |
| WebView 加载失败 | fallback 显示纯文本 |

## 6. Out of Scope (MVP)

- WYSIWYG 编辑模式（后续迭代）
- 文件夹嵌套/递归浏览
- 搜索/全文搜索
- 云同步（iCloud/WebDAV/...）
- 数学公式、Mermaid 图表、脚注、TOC
- 导出（PDF/HTML/图片）
- 平板自适应布局
- iOS 适配
- 暗色主题（仅预置亮色 default.css，用户可导入暗色 CSS）
- Git 集成
- 标签/分类系统

## 7. Directory Structure (Project)

```
Mobmark/
├── app/                    # expo-router routes
│   ├── _layout.tsx         # root layout + context provider
│   ├── index.tsx           # file list screen
│   ├── editor.tsx          # editor + preview screen
│   └── settings.tsx        # settings screen
├── src/
│   ├── components/         # shared UI components
│   ├── services/
│   │   ├── file.service.ts       # read/write/scan .md files
│   │   ├── markdown.service.ts   # md → HTML via unified
│   │   └── theme.service.ts      # CSS parse + inject + CRUD
│   ├── context/
│   │   └── AppContext.tsx        # global state
│   ├── hooks/              # custom hooks
│   ├── themes/
│   │   └── default.css     # preset theme
│   └── types/
│       └── index.ts        # TypeScript types
├── assets/                 # images, fonts
├── app.json
├── package.json
└── tsconfig.json
```
