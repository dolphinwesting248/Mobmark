# Mobmark

移动端 Markdown 编辑器，React Native (Expo) + TypeScript 构建。

## 功能

- **Markdown 预览** — WebView 渲染，CSS 驱动主题，highlight.js 语法高亮
- **源码编辑** — WebView contentEditable 编辑器，工具栏快捷插入，选中文字包裹格式化
- **大纲导航** — 提取各级标题，点击跳转（预览/编辑双模式）
- **多主题** — CSS 变量驱动，预置暖纸主题，支持导入自定义 CSS，智能映射变量别名
- **文件管理** — 创建/重命名/移动/删除/分享/导入 .md，文件夹层级导航
- **搜索** — 全文/文件名模糊搜索，文档内 `window.find()` 查找（计数 + 前后跳转 + 大小写）
- **最近文件** — 自动记录打开历史，时钟图标快速访问
- **大文件优化** — ref 驱动编辑零 re-render，marked 同步解析，编辑模式卸载 WebView，>128KB 提醒
- **KaTeX 数学渲染** — 行内 `$...$` + 块级 `$$...$$`，与上下标/脚注无冲突

## 支持的 Markdown 语法

标题、粗体、斜体、删除线、链接、图片、代码块（语法高亮）、行内代码、引用块、表格（GFM）、任务列表、有序/无序列表、分隔线、Emoji（`:smile:`）、高亮（`==text==`）、上标（`x^2^`）、下标（`H~2~O`）、脚注（`[^label]`）、KaTeX 公式（`$E=mc^2$` / `$$\sum$$`）

## 技术栈

| 层 | 选型 |
|---|---|
| 框架 | Expo SDK 56 + TypeScript |
| 路由 | expo-router (file-based, tabs + stack) |
| Markdown | marked + highlight.js + katex |
| 预览/编辑 | react-native-webview (双 WebView) |
| 文件 | expo-file-system (legacy) |
| 存储 | @react-native-async-storage/async-storage |
| 图标 | @expo/vector-icons (Ionicons) |

## 开发

```bash
npm install
npx expo start --android
```

## 项目结构

```
app/
  _layout.tsx              # 根 Stack（主题背景 + 无动画导航）
  (tabs)/
    _layout.tsx            # Tab 栏（Files / Settings）
    index.tsx              # 文件列表（目录导航/搜索/最近/FAB/CRUD）
    settings.tsx           # 主题设置（当前主题 + 导入 CSS）
  editor.tsx               # 编辑/预览双模式（大纲/查找/历史栈）
src/
  types/                   # TypeScript 类型
  context/                 # AppContext 全局状态
  services/                # 文件 / 主题 / Markdown 服务
  hooks/                   # useTheme / useAutoSave / useAnimateCSS
  components/              # 20+ UI 组件（模态框/工具栏/大纲/搜索/移动/提示...）
  themes/default.ts        # 预置 CSS 主题
```

## 自定义主题

1. 编写 CSS 文件，支持标准变量名或 Typora 别名即可自动映射
2. 设置页 → 点击当前主题 → 选择主题 → Import CSS theme
3. 导入时自动过滤 无用样式，追加强制排版样式
