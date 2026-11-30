# PawSit 爪伴 · 官网 / 品牌叙事站

PawSit 社区宠物寄养平台的官方网站。使用 **Three.js + WebGL + GSAP ScrollTrigger** 打造滚动叙事：从夜晚亮灯的小屋，到上门喂养、宠物档案、服务记录与归家结算，最后引导用户进入业务系统。

- 技术栈：Vite + Three.js + GSAP + 原生 CSS
- 开发端口：`5173`
- 线上地址：<https://pawsitstory.xiaoins.top>
- 业务系统：<https://pawsitapp.xiaoins.top>
- 业务系统：<https://github.com/xiaoins/pawsit-app>
- 后端服务：<https://github.com/xiaoins/pawsit-backend>

## 界面预览

### 首屏：出差三天，谁来喂它？

![官网首屏](docs/images/story-home.png)

### 滚动叙事：每一次添粮，都有迹可循

![服务记录章节](docs/images/story-mid.png)

### 结束页：把下个假期，交给爪伴

![官网结束页](docs/images/story-end.png)

## 交互说明

- 全屏 WebGL 场景 + 滚动章节（`ch0`–`ch4`），GSAP ScrollTrigger 驱动镜头、卡片与文案转场
- 顶部「进入系统」与结束页两个 CTA：
  - 立即预约（宠物主人）→ `https://pawsitapp.xiaoins.top/#/home`
  - 我是服务人员 → `https://pawsitapp.xiaoins.top/#/sitter`
- 业务系统未登录时会自动跳转登录页，并按角色进入对应端
- 页面包含启动加载动画、滚动提示与响应式布局

## 快速开始

```bash
cd D:/soft/tool/code/obsidian/projects/pet-story
npm install
npm run dev
```

打开 <http://localhost:5173>。如需指向其他业务地址：

```bash
# .env.local
VITE_APP_URL=http://localhost:5180
```

## 构建与部署

```bash
npm run build      # 产物在 dist/
npm run preview    # 本地预览构建产物
```

`dist/` 为纯静态文件，可部署到 Nginx、对象存储、Vercel 等。部署后通过 `VITE_APP_URL` 指向正式业务系统地址。

> WebGL 场景依赖浏览器 GPU 渲染，建议使用最新版 Chrome / Edge；低性能设备会自动降级部分效果。

## 目录结构

```text
pet-story
├── docs/images/       # README 截图
├── public/            # 字体、纹理与静态资源
├── src
│   ├── main.js        # Three.js 场景、滚动时间线、CTA 跳转
│   └── style.css      # 章节、卡片、转场与响应式样式
├── index.html         # 章节文案与 DOM 结构
└── tools/             # 截图与检查脚本
```

## 关联仓库

- 业务前端：<https://github.com/xiaoins/pawsit-app>
- 后端：<https://github.com/xiaoins/pawsit-backend>
- Gitee 镜像：<https://gitee.com/xiaoins_07/pawsit-story>