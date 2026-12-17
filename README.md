# Folded Atlas Panda

从零复刻交互式立体书《[The Folded Atlas](https://rosy-wisdom-dw86.here.now/)》（作者 [John Lindquist](https://x.com/johnlindquist)）的项目式学习作品。目标是逐项对齐原项目的技术结构与表现手法——纸张折叠几何、翻页动画、场景组织、纸偶角色、交互机关——最终做到「一模一样」，仅在故事文案与角色插画上做替换。

> 本仓库是一个**教学项目**：以「从零复刻原项目」为主线，一边亲手实现、一边穷根究底地理解 Three.js 纸张渲染与交互原理。教学法见 `project-clone-teaching` skill。

## 项目目标与验收标准

最终验收不以「跑通 7 步」为准，而是**完整复现原项目的全部能力**，边界经逐项确认：

| 维度 | 要求 |
|---|---|
| 范围 | 原项目全部能力；7 步只是阶段性里程碑，不是终态 |
| 纸偶角色 | Pip 送信员 + 各章向导动物，含视线追踪、关节动画 |
| 章节 | 5 章故事全部复现（Valley Post / Ribbon Ferry / The Archive / Signal Mill / Gull Point） |
| 替换项 | 仅允许替换故事文案、角色插画与名称、机关主题的叙事包装 |

**铁律**：任何阶段性简化都必须显式标注「这是暂时占位，最终要对齐原项目」，并主动推进，绝不默认「简化版就是终态」。每做一步都要问「原项目这里是怎么做的」。

### 核心数据结构（对齐原项目）

- 纸张几何：`W=5.90`（页宽）、`D=6.88`（页深）、`Y=.036`（页厚）
- 翻页状态：`position = n + p`（`n` 为整数章节页、`p` 为翻页局部进度 0~1）
- 四张纸页：`left(-1)` / `right(1)` 平摊固定，`front(1)` / `back(1,true)` 翻页临时可见
- 道具三层结构：`holder`（定位）→ `hinge`（折缝旋转）→ `art`（纸片本体）

## 当前进度

| 里程碑 | 内容 | 状态 |
|---|---|---|
| 第 1 步 | HTML 骨架 + 空场景 | ✅ 完成 |
| 第 2 步 | 灯光 + 桌面 + 纸片 + 阴影 | ✅ 完成 |
| 第 3 步 | `bent()` 纸张弯曲 + 动态网格 + 索引 | ✅ 完成 |
| 第 4 步 | 翻页状态机 + lerp/smoothstep | ✅ 完成 |
| 第 5 步 | 纸片道具立起（三层铰链） | 🔶 部分（薄纸板 + 贴书页 ✅；立起逻辑反 ❌） |
| 底板书 | 书壳 board + 四张纸 + 翻页切换 | ⬜ 进行中 |
| 第 6 步 | 可交互道具（射线拾取） | ⬜ 待做 |
| 第 7 步 | 视角旋转、响应式、美化 | ⬜ 待做 |
| 对齐原项目 | camber、多页、纹理、puppet、5 章、机关、音效 | ⬜ 持续推进 |

## 运行方式

项目自包含 `vendor/three.js`，无需 npm 依赖。在仓库根目录启动一个静态服务器即可：

```sh
python -m http.server 8080
```

然后访问 `http://localhost:8080/`（或项目所在的子路径，如 `http://localhost:8080/folded_atlas_panda/`）。

> 需通过 HTTP 服务器访问（不是 `file://`），否则 ES Module 的 `import` 会被浏览器拦截。

## 目录结构

```
folded_atlas_panda/
├── index.html            # 页面骨架 + CSS 背景层 + prev/next 按钮
├── core.js               # 3D 场景：相机/灯光/纸张弯曲/翻页状态机/道具
├── vendor/three.js       # Three.js 依赖（自包含）
├── README.md             # 本文件
├── 交接文档.md            # 完整交接：架构图谱 + 进度 + 踩坑 + 待办
├── 从零重建-7步指导.md     # 7 步教学总纲
└── 教材审查与修订建议.md    # 原型审查结论与教材修订项
```

## 项目架构（复刻地图）

原项目 `folded-atlas/` 的模块职责，是本仓库最终要对齐的结构：

| 文件 | 职责 |
|---|---|
| `theatre.js` | 3D 总控：场景/相机/灯光/纸张/翻页/组装 |
| `sets.js` | 道具：5 章场景的东西长什么样、怎么种 |
| `paper.js` | 纸张基础形状 + 材质系统（调色板 `C`、纸纹 shader） |
| `puppets.js` | 纸偶角色（会动的人物/动物） |
| `reader.js` | 阅读器：翻页交互、章节状态、机关逻辑 |
| `story.js` | 5 章故事内容与文案 |
| `stage-life.js` / `prop-cues.js` / `mechanisms.js` / `picking.js` / `sheet-divider.js` | 场景点缀 / 触发提示 / 机关 / 拾取 / 翻页分割 |

## 致谢与许可

本项目复刻自 John Lindquist 的《The Folded Atlas》，仅用于学习。Three.js 使用 [MIT License](https://github.com/mrdoob/three.js/blob/dev/LICENSE)。原项目的权利归原作者所有。
