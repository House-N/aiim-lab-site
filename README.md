# 南京航空航天大学 · 空天智能与智造研究所网站

静态网站，共 9 个页面，无需安装任何依赖即可在本地打开。

## 本地预览

最简单：直接双击 `index.html`。

或者在本目录起一个静态服务（任选其一）：

```bash
python -m http.server 8000
```

然后浏览器打开 `http://localhost:8000`。

## 改网站文案

**只改 `content/` 里的文件，改完必须跑一次构建命令**：

```bash
node scripts/build-layout.mjs
```

跑完 9 个 HTML 自动更新。需要本机装有 Node.js（任意较新版本即可），无需 npm install。

| 想改的内容 | 打开这个文件 |
|---|---|
| 机构名、导航菜单、页脚邮箱/地址/备案、友情链接 | `content/site.json` |
| 首页新闻（标题、日期、摘要、配图） | `content/news.md` |
| 老师和学生的姓名、照片、研究方向、个人简介 | `content/team/` 里对应的 md，一人一个 |
| 论文成果 | `content/achievements/papers.md` |
| 专利成果 | `content/achievements/patents.md` |
| 科研项目 | `content/achievements/projects.md` |
| 奖项与荣誉 | `content/achievements/awards.md` |

md 文件里 `#` 是姓名/标题，`##` 是一条内容或一个简介段落的开头，开头几行 `照片: `、`研究方向: ` `日期: ` 是基本信息，下面直接写正文。详细的写法和规矩见 [`协作说明.md`](协作说明.md) 第十二节。

## 目录说明

```
content/          内容源：以后改文字只进这里（md 长文 + site.json 公共配置）
partials/         导航与页脚的版式模板
scripts/          构建脚本（build-layout.mjs 读 content 生成页面）
assets/ imgs/     图片资源
site.css site.js  样式与交互
*.html            生成物：被 <!-- 标记 --> 包住的内容请勿手改
```

## 三条规矩

1. 不要直接改 HTML 里被 `<!-- ... -->` 标记包住的内容，下次构建会被覆盖。版式、class 和样式仍由前端维护。
2. `content/site.json` 只改引号里的字，别动引号、逗号、括号。
3. 改完 `content/` 必须跑一次构建命令，否则网页还是旧的。

## 还没接进内容系统的部分

研究所页正文、产品页正文、首页各板块介绍、首页 4 条轮播文案仍写在 HTML 里，改动方式照旧。
