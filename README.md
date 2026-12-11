# 自然拼读 · 快乐听（配套音频网站）

轻量化纯静态儿童自然拼读音频播放网站，配合纸质自然拼读学习册使用。家长微信扫码即可直接打开，按字母 `A—Z` 切换并播放三个学习板块的音频（支持微信内置浏览器、iPhone Safari 及安卓手机浏览器）。

## 目录结构

```text
phonics-audio/
├── index.html                 # 单页主入口
├── style.css                  # 儿童绘本风移动端样式
├── app.js                     # 原生 HTML5 Audio 播放与交互逻辑
├── audio-manifest.json        # 自动生成的音频资源清单
├── audio/                     # 音频文件夹（A1—Z3，支持 .mp3 / .m4a）
├── assets/                    # 原创 SVG 矢量插画
│   ├── banner.svg
│   ├── vocabulary.svg
│   ├── speaking.svg
│   └── train.svg
├── scripts/
│   └── generate-manifest.py   # 音频扫描与清单生成脚本
└── README.md
```

## 添加或替换音频

1. 按 `字母 + 板块编号` 命名音频（不区分大小写，优先支持 `.mp3`，同时兼容 `.m4a / .wav / .ogg`）：
   - `1`：看图学单词（如 `A1.mp3` / `a1.m4a`）
   - `2`：开口说英语（如 `A2.mp3` / `a2.m4a`）
   - `3`：字母小火车（如 `A3.mp3` / `a3.m4a`）
2. 将文件放入 `audio/` 目录。
3. 在项目根目录运行清单生成脚本（**无需修改任何网页代码**）：

```bash
python scripts/generate-manifest.py
```

脚本会自动更新 `audio-manifest.json`，并对命名异常、重复文件或缺失槽位给出清晰提示。

## 本地预览运行

在 `phonics-audio/` 目录下启动任意静态服务器即可（推荐使用 Python 内置服务器）：

```bash
python -m http.server 8080
```

浏览器打开：
- 默认首页：`http://localhost:8080/`
- 指定字母直达：`http://localhost:8080/index.html?letter=B`

## 部署到 GitHub Pages（或其他静态托管）

1. 将整个 `phonics-audio/` 目录推送到 GitHub 仓库（支持根目录或任意子目录部署，所有路径均为相对路径）。
2. 在仓库 **Settings → Pages** 中选择对应分支与目录并保存，等待生成 HTTPS 链接。
3. 制作二维码：
   - 通用入口二维码：`https://<你的域名>/<项目路径>/`
   - 单字母直达二维码：`https://<你的域名>/<项目路径>/index.html?letter=A`（将 `A` 替换为 `A`—`Z`）。
