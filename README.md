# 转转星球 · 口袋魔方

一款手机优先、免依赖的魔方 PWA。支持 2–5 阶、触控旋转视角、逐层顺/逆时针转动、自由模式、复原关卡、图案目标、撤销/重做、合成音效和离线缓存。

在线体验：<https://b-iceblue.github.io/mofang/>

## 在 GitHub Pages 发布

本仓库附带 GitHub Actions 自动发布配置：

1. 打开仓库的 **Settings → Pages**。
2. 在 **Build and deployment → Source** 中选择 **GitHub Actions**。
3. 首次启用 Pages 后，打开 **Actions → Deploy to GitHub Pages**，点最新运行右上角 **Re-run all jobs**。之后每次推送到 `main` 都会自动发布。
4. 等 Actions 运行显示绿色勾号后，在手机浏览器访问 <https://b-iceblue.github.io/mofang/>。

## 安装到手机

- **Android：** 用 Chrome 打开上面的 HTTPS 地址，点浏览器菜单，选择“安装应用”或“添加到主屏幕”，再确认安装。若未出现安装提示，先打开网页、等待加载完成，然后从浏览器菜单添加。
- **iPhone / iPad：** 用 Safari 打开上面的 HTTPS 地址，点底部“分享”按钮，选择“添加到主屏幕”，再点“添加”。请使用 Safari，而不是其他浏览器。
- 安装后从手机主屏幕点“转转星球”图标即可像应用一样启动。首次联网打开后，应用文件会缓存在手机，之后可离线使用。

GitHub Pages 发布及 PWA 安装都通过 HTTPS 提供；HTTPS 是服务工作线程和离线安装所必需的。

## 本地运行

从项目目录启动任意静态 HTTP 服务器，例如：

```sh
python3 -m http.server 8000
```

在浏览器打开 `http://localhost:8000` 进行本地预览。项目没有第三方运行时依赖，也不会请求外部字体或音效素材。

## 操作

直接在魔方贴纸上滑动，即可转动手指划过的对应行或列；从魔方外围拖动时旋转观察视角；双指捏合可缩放魔方。4、5 阶会根据手机可用空间自动缩放。顶部撤销、重做和重置按钮可随时使用；下方“使用按钮辅助操作”可展开备用的方向按钮。计时从第一次实际转动开始。

## 开源许可

本项目采用 MIT License，详见 [LICENSE](LICENSE)。
