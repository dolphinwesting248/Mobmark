# Mobmark

移动端 Markdown 编辑器，React Native (Expo) + TypeScript 构建。

## 功能

- **Markdown 预览** — WebView 渲染，CSS 驱动主题，支持语法高亮
- **源码编辑** — 原生 TextInput，工具栏快捷插入，光标记忆
- **大纲导航** — 提取各级标题，点击跳转（预览/编辑双模式）
- **多主题** — CSS 变量驱动，预置暖纸主题，支持导入自定义 CSS
- **文件管理** — 创建/重命名/删除/分享/导入 .md，文件夹层级导航

## 支持的 Markdown 语法

标题、粗体、斜体、删除线、链接、图片、代码块（语法高亮）、行内代码、引用块、表格（GFM）、任务列表、有序/无序列表、分隔线

## 技术栈

| 层 | 选型 |
|---|---|
| 框架 | Expo SDK 56 + TypeScript |
| 路由 | expo-router (file-based) |
| Markdown | marked + highlight.js |
| 预览 | react-native-webview |
| 文件 | expo-file-system (legacy) |
| 存储 | @react-native-async-storage/async-storage |
| 图标 | @expo/vector-icons (Ionicons) |

## 开发

```bash
# 安装依赖
npm install

# 启动
npx expo start

# Android 真机/模拟器
npx expo start --android
```

## 项目结构

```
app/                  # expo-router 页面
  _layout.tsx         # 根布局
  index.tsx           # 文件列表
  editor.tsx          # 编辑/预览
  settings.tsx        # 主题设置
src/
  types/              # TypeScript 类型
  context/            # 全局状态 (AppContext)
  services/           # 文件 / 主题 / Markdown 服务
  hooks/              # 自定义 hooks
  components/         # UI 组件
  themes/default.ts   # 预置 CSS 主题
```

## 自定义主题

1. 编写 CSS 文件，`:root` 块中定义以下变量：
   `--bg-color` `--text-color` `--heading-color` `--accent-color`
   `--border-color` `--code-bg-color` `--quote-bg-color` `--control-text-color`
   `--font-body` `--font-mono`
2. 设置页 → Import CSS theme → 选择文件
3. 主题列表中点击激活
