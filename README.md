# FretForge 指板工坊

面向吉他初学者至高阶乐手的全阶段指板探索、乐理推演与持琴听音交互式训练应用。纯前端 SPA/PWA 架构，零后端依赖，支持离线运行与本地进度持久化。

## 核心功能

- **全阶段三档渐进体系（L1 新手 / L2 进阶 / L3 高阶）**：顶栏实时切换，按水平动态过滤音阶、和弦、训练包与提示脚手架；内置暖黑琴房（默认）与乐谱浅色双主题，以及持琴大字模式（`18.5px` 根字号与放大指板）。
- **指板探索工坊**：
  - 覆盖 12 种音阶、15 种和弦（含 26 条标准调弦 0–3 品开放和弦与 26 条 CAGED 平移模板）。
  - 支持 `CAGED` / `3NPS` 把位体系、音名 / 简谱 / 双显标注、静音弦 `×` 提示、左手镜像与自定义调弦。
  - 内置可折叠乐理速解卡：白话释义、简谱公式、同根音一键听觉对比与半音差异高亮。
- **调内顺阶和弦与级数带**：
  - 全部 9 种七声音阶按音程与字母步进严格拼写 7 级顺阶三/七和弦，五声与布鲁斯音阶自动映射母调。
  - 标注罗马数字、`T / SD / D` 和声功能、新手通俗标签与调式特征音包含标记。
  - 非主音级数自动在当前 CAGED 把位盒内就近匹配并独立着色，支持 `2拍 / 4拍` 按全局 BPM 驱动的经典进行轮播。
- **交互式训练工坊**：
  - 覆盖单音、音程（含强制跨 3–2 弦 B 弦偏移）、和弦（含 L1–L3 **CAGED 同和弦多指型** 串练/随机模式与 4 弦高把位精简实用把位）、音阶特征音狙击与把位盲填。
  - 内置 15 个分档阶梯练习包（每档 5 个），支持无琴点击与持琴麦克风（YIN 实时音高检测）双模式、两级渐进提示、题内乐理速解、答对可调停留时间（`1s / 2.5s / 4s / 手动`）。
  - 基于本地 SRS 记忆算法自动归因薄弱品格，提供热力图分析与一键薄弱专攻。
- **音频与设备管理**：
  - 内置 Karplus-Strong 拨弦合成器与节拍器。
  - 支持 USB / Type-C / 3.5mm 耳机热插拔自动识别、输入/输出双通道切换（Chromium `AudioContext.setSinkId`）与设备锁定保护。

## 快速开始

### 环境要求

- Node.js 18+（推荐 LTS 版本）
- 浏览器建议使用 Chrome / Edge（支持 Web Audio、`setSinkId` 输出路由与麦克风实时收音）

### Windows 一键启动

双击根目录下的 `start.bat` 即可自动检测依赖并启动开发服务器（`http://localhost:5173`）；如需预览生产构建，可运行：

```bat
start.bat preview
```

### 命令行开发与验证

```bash
npm install          # 安装依赖
npm run dev          # 启动本地开发服务器
npm run typecheck    # TypeScript 类型检查
npm run test:run     # 运行 Vitest 单元测试
npm run build        # 生产构建（含 PWA 预缓存）
npm run preview      # 本地预览 dist 产物
```

## 技术栈

- React 19 + TypeScript 5.7
- Vite 6 + `vite-plugin-pwa`
- Tailwind CSS v4
- Zustand 5
- Web Audio API（Karplus-Strong 合成 + YIN 音高检测）
- Vitest 3 + Testing Library

## 目录结构

```text
src/
├── core/
│   ├── music/       # 音阶、和弦、开放和弦、CAGED/3NPS、顺阶推演与乐理速解
│   ├── audio/       # AudioContext、设备热插拔策略、麦克风采集、YIN 检测与合成器
│   └── training/    # 题库生成、CAGED 串练、练习包、SRS 记忆调度、热力图与本地备份
├── components/
│   ├── audio/       # 音频设备与节拍控制底栏
│   ├── fretboard/   # SVG 交互式指板渲染组件
│   ├── onboarding/  # 首访水平选择弹窗
│   └── theory/      # 调内顺阶和弦带与乐理速解卡
├── store/           # Zustand 全局状态管理
└── views/           # 探索工坊、训练工坊、薄弱热力图三页视图
```
