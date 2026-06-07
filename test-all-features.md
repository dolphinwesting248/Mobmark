# Mobmark 全功能测试

测试日期：2026-06-08

## 基础语法

**粗体** *斜体* ~~删除线~~ ==高亮== x^2^ H~2~O `行内代码`

[链接](https://example.com) ![图片](https://via.placeholder.com/100)

> 引用块
> 多行引用

- 无序列表
- 子项

1. 有序列表
2. 第二项

- [ ] 待办事项
- [x] 已完成

---

:smile: :rocket: :fire:

[^footnote]: 这是一个脚注内容。

## 代码块

```javascript
function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}
console.log(fibonacci(10)); // 55
```

```python
def greet(name: str) -> str:
    return f"Hello, {name}!"
```

```sql
SELECT u.name, COUNT(o.id) as order_count
FROM users u
LEFT JOIN orders o ON u.id = o.user_id
GROUP BY u.name
ORDER BY order_count DESC;
```

## 数学公式

行内公式：$E = mc^2$

勾股定理：$a^2 + b^2 = c^2$

块级公式：

$$\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}$$

$$\int_{-\infty}^{\infty} e^{-x^2} dx = \sqrt{\pi}$$

矩阵：

$$\begin{pmatrix}
a & b \\
c & d
\end{pmatrix}$$

## 化学式

硫酸分子：$\ce{H2SO4}$

化学方程式：

$$\ce{2H2 + O2 ->[\text{燃烧}] 2H2O}$$

离子反应：$\ce{Ba^2+ + SO4^2- -> BaSO4 v}$

有机化学：$\ce{CH3-CH2-OH + 3O2 -> 2CO2 + 3H2O}$

## Mermaid 流程图

```mermaid
graph TD
    A[开始编辑] --> B{内容类型?}
    B -->|Markdown| C[预览模式]
    B -->|纯文本| D[编辑模式]
    C --> E[WebView 渲染]
    D --> E
    E --> F{操作?}
    F -->|保存| G[写入文件]
    F -->|同步| H[推送到云端]
    F -->|导出| I[HTML/PDF]
```

时序图：

```mermaid
sequenceDiagram
    participant U as 用户
    participant E as 编辑器
    participant S as 同步服务
    
    U->>E: 编辑文档
    E->>E: markdownToHTML
    E-->>U: 预览渲染
    U->>E: 点击同步
    E->>S: uploadFile
    S-->>E: 上传成功
    E-->>U: 同步完成
```

## ECharts 图表

```echarts
{
  "title": { "text": "月度访问量" },
  "xAxis": { "data": ["1月", "2月", "3月", "4月", "5月", "6月"] },
  "yAxis": {},
  "series": [{ "type": "bar", "data": [120, 200, 150, 80, 270, 310] }]
}
```

```echarts
{
  "height": 300,
  "series": [{
    "type": "pie",
    "data": [
      { "name": "Markdown", "value": 40 },
      { "name": "Mermaid", "value": 25 },
      { "name": "ECharts", "value": 20 },
      { "name": "Graphviz", "value": 15 }
    ]
  }]
}
```

## Graphviz 有向图

```dot
digraph G {
  rankdir=LR;
  node [shape=box, style=rounded];
  
  Markdown -> HTML [label="marked.js"];
  HTML -> WebView;
  
  Math -> KaTeX [label="渲染"];
  KaTeX -> WebView;
  
  Diagram -> Mermaid [label="SVG"];
  Diagram -> Graphviz [label="SVG"];
  Mermaid -> WebView;
  Graphviz -> WebView;
}
```

## ABC 音乐记谱

```abc
X:1
T:小星星
M:4/4
L:1/4
K:C
C C G G | A A G2 |
F F E E | D D C2 |
G G F F | E E D2 |
G G F F | E E D2 |
C C G G | A A G2 |
F F E E | D D C2 |
```

## CSV 表格

```csv
Name,Age,City,Role
张三,28,北京,前端工程师
李四,32,上海,后端工程师
王五,25,深圳,产品经理
赵六,30,杭州,设计师
```

分号分隔的也支持：

```csv
Product;Price;Stock;Category
iPhone 15;7999;120;Electronics
MacBook Pro;14999;45;Electronics
AirPods Pro;1999;200;Accessories
iPad Air;4999;80;Tablets
```

## 表格

| 功能 | 状态 | 备注 |
|------|------|------|
| Markdown 渲染 | ✅ | marked.js v18 |
| KaTeX 数学 | ✅ | 含 mhchem 化学式 |
| Mermaid 图表 | ✅ | 流程图/时序图/类图 |
| ECharts 图表 | ✅ | 柱状图/饼图/折线图 |
| Graphviz 图表 | ✅ | DOT 有向图 |
| ABC 乐谱 | ✅ | 五线谱渲染 |
| CSV 表格 | ✅ | 自动解析渲染 |
| AI 对话 | ✅ | SSE 流式输出 |
| 同步 | ✅ | WebDAV + REST API |

<!-- page -->

## 第二页

这是第二页的内容，用于测试分页功能。

脚注示例：[^footnote]

分页符 `<!-- page -->` 将文档拆分为独立页面，底部浮动导航栏可翻页。

---

**测试清单：**
- [ ] 预览模式所有图表正常渲染
- [ ] 点击图表可全屏查看
- [ ] 数学公式正确显示
- [ ] 化学式正确显示
- [ ] 代码块语法高亮
- [ ] AI 回复中图表渲染
- [ ] 分页模式翻页正常
- [ ] 主题切换图表颜色跟随
- [ ] 离线缓存资源加载
