// 从 content/ 读取内容与配置，生成页面内容块并注入所有 HTML。
// 幂等：只替换 <!-- 标记 --> 与 <!-- /标记 --> 之间的内容，可以反复运行。
// 用法：在网站根目录执行  node scripts/build-layout.mjs
import { readdir, readFile, writeFile, unlink, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const content = resolve(root, 'content');
const partials = resolve(root, 'partials');

const esc = v => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const attr = esc;

// 只有这些名字才会被当作「字段: 值」，正文里带冒号的句子不会被误读。
const META_KEYS = new Set([
  '照片', '分组', '研究方向', '所属单位', '卡片',
  '编号', '日期', '栏目', '配图', '摘要',
  '年份', '作者', '发表', '链接',
  '标语', '背景', '英文', '标题', '招募', '招募说明'
]);

// 正文里 **文字** 会渲染成 <b>（加粗），写法见协作说明第十二节。
const bold = s => s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

function parseDoc(text) {
  const doc = { title: '', meta: {}, body: [], sections: [] };
  let cur = null;
  let bodyStarted = false;
  const body = () => cur ? cur.body : doc.body;
  for (const raw of String(text).replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('<!--')) continue;
    if (line === '') {
      const b = body();
      if (b.length && b[b.length - 1] !== '') b.push('');
      continue;
    }
    if (line.startsWith('# ')) { doc.title = line.slice(2).trim(); continue; }
    if (line.startsWith('## ')) {
      cur = { title: line.slice(3).trim(), meta: {}, body: [] };
      doc.sections.push(cur);
      bodyStarted = false;
      continue;
    }
    const kv = line.match(/^([^:：]+)[:：]\s*(.*)$/);
    if (kv && META_KEYS.has(kv[1].trim()) && !bodyStarted) {
      (cur ? cur.meta : doc.meta)[kv[1].trim()] = kv[2].trim();
      continue;
    }
    body().push(line);
    bodyStarted = true;
  }
  const tidy = b => { while (b.length && b[b.length - 1] === '') b.pop(); };
  tidy(doc.body);
  doc.sections.forEach(s => tidy(s.body));
  return doc;
}

function renderBody(lines) {
  const out = [];
  let para = [], list = [];
  const flushP = () => { if (para.length) { out.push(`<p>${bold(esc(para.join(' ')))}</p>`); para = []; } };
  const flushL = () => { if (list.length) { out.push('<ul>' + list.map(x => `<li>${bold(esc(x))}</li>`).join('') + '</ul>'); list = []; } };
  for (const line of lines) {
    if (line === '') { flushP(); flushL(); continue; }
    if (line.startsWith('- ')) { flushP(); list.push(line.slice(2).trim()); }
    else { flushL(); para.push(line); }
  }
  flushP(); flushL();
  return out.join('');
}

function renderTeamCard(doc) {
  const m = doc.meta;
  const name = doc.title;
  const photo = m['照片'] || '';
  const isStudent = m['分组'] === '学生';
  const featured = m['卡片'] === '重点';
  const photoHtml = photo
    ? `<div class="team-card-photo"><img src="${attr(photo)}" alt="${attr(name)}"></div>`
    : `<div class="team-card-photo photo-empty"><span class="sr-only">${attr(name)}本人照片待补充</span></div>`;
  const rows = [];
  if (m['研究方向']) rows.push(`<div><dt>研究方向</dt><dd>${esc(m['研究方向'])}</dd></div>`);
  if (m['所属单位']) rows.push(`<div><dt>所属单位</dt><dd>${esc(m['所属单位'])}</dd></div>`);
  const metaHtml = rows.length ? `<dl class="team-card-meta">${rows.join('')}</dl>` : '';
  let bodyHtml;
  if (doc.sections.length) {
    bodyHtml = doc.sections
      .map(s => `<div class="cv-block"><h4>${esc(s.title)}</h4>${renderBody(s.body)}</div>`)
      .join('\n          ');
  } else {
    bodyHtml = renderBody(doc.body);
    if (/待补充/.test(doc.body.join(''))) bodyHtml = bodyHtml.replace('<p>', '<p class="cv-empty">');
  }
  return `<article class="team-card${isStudent ? ' team-card--sm' : ''}${featured ? ' team-card--lg' : ''}">
      ${photoHtml}
      <div class="team-card-body">
        <div class="team-card-head">
          <h3>${esc(name)}</h3>
        </div>
        <div class="team-card-scrollwrap"><div class="team-card-scroll" tabindex="0">
          ${metaHtml}
          ${bodyHtml}
        </div></div>
      </div>
    </article>`;
}

// 新闻详情页网址名：优先用「编号」，没写就用日期，再兜底 news-序号。
function newsSlug(section, index, used) {
  const raw = section.meta['编号'] || section.meta['日期'] || `news-${index + 1}`;
  let slug = String(raw).toLowerCase().trim().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '');
  if (!slug) slug = `news-${index + 1}`;
  let unique = slug, n = 2;
  while (used.has(unique)) unique = `${slug}-${n++}`;
  used.add(unique);
  return unique;
}

// 首页新闻区是整屏布局，只放最新 5 条；完整列表在 news.html（由 renderNewsArchive 输出）。
function renderNews(doc, slugs, limit = 5) {
  return doc.sections.slice(0, limit).map((s, i) => {
    const m = s.meta;
    const [y, mo, d] = (m['日期'] || '').split('-');
    const dateHtml = (y && mo && d) ? `${y}<br>${mo}.${d}` : esc(m['日期'] || '');
    return `<a class="news-item${i === 0 ? ' active' : ''}" href="news/${slugs[i]}.html" data-image="${attr(m['配图'] || '')}" data-kicker="${attr(m['栏目'] || '')}" data-title="${attr(s.title)}" data-summary="${attr(m['摘要'] || '')}"><span class="news-date">${dateHtml}</span><b>${esc(s.title)}</b></a>`;
  }).join('\n            ');
}

// 新闻列表页：卡片式条目，左侧日期放大成「日 / 月」两行，搜索用 data-search。
function renderNewsArchive(doc, slugs) {
  return doc.sections.map((s, i) => {
    const m = s.meta;
    const date = m['日期'] || '';
    const [y, mo, d] = date.split('-');
    const month = mo ? `${Number(mo)}月` : '';
    const dateHtml = (y && mo && d)
      ? `<span class="news-row-day">${esc(d)}</span><span class="news-row-month">${esc(month)}</span>`
      : `<span class="news-row-day">--</span><span class="news-row-month">${esc(date || '待补充')}</span>`;
    const search = [s.title, m['栏目'] || '', date, month, m['摘要'] || ''].join(' ');
    return `<a class="news-row" href="news/${slugs[i]}.html" data-search="${attr(search)}"><time class="news-row-date" datetime="${attr(date)}">${dateHtml}</time><div class="news-row-body"><h3>${esc(s.title)}</h3><p>${esc(m['摘要'] || '')}</p></div></a>`;
  }).join('\n        ');
}

// 研究所页：整页单页介绍。标语 / 简介 / 研究方向全部来自 content/institute.md。
function renderInstBackground(doc) {
  const src = doc.meta['背景'] || '';
  return src ? `<img class="inst-bg" src="${attr(src)}" alt="" aria-hidden="true">` : '';
}
function renderInstIntro(doc) {
  return `<p class="inst-tagline">${esc(doc.meta['标语'] || '')}</p>
          <div class="inst-intro-text">${renderBody(doc.body)}</div>`;
}
// 研究所页是单屏封面：研究方向压成贴底信息带里的紧凑标签，只显示名称（不带编号）。
function renderInstDirections(doc) {
  return doc.sections.map(s => `<span class="inst-chip">${esc(s.title)}</span>`)
    .join('\n            ');
}
// 「欢迎加入我们」：原独立网页 join.html 的内容浓缩成一条信息带（2026-11-23 合并进研究所页）。
// 招募方式写在 content/institute.md 的「招募」字段，用 · 分隔；「招募说明」是可选的补充一句。
function renderInstJoin(doc) {
  const items = (doc.meta['招募'] || '').split(/\s*[·、,，]\s*/).filter(Boolean);
  if (!items.length) return '';
  const chips = items.map(t => `<span class="inst-chip">${esc(t)}</span>`).join('\n            ');
  const note = (doc.meta['招募说明'] || '').trim();
  return chips + (note ? `\n            <span class="inst-join-note">${esc(note)}</span>` : '');
}

// 研究体系：首页 02 屏专用，输出结构与首页原有 .fusion-research-grid article 一致。
function renderResearchSystem(doc) {
  return doc.sections.map(s => `<article><span>${esc(s.meta['编号'] || '')}</span><h3>${esc(s.title)}</h3>${renderBody(s.body)}</article>`)
    .join('\n          ');
}

function renderNewsHero(doc) {
  const s = doc.sections[0];
  if (!s) return '';
  const m = s.meta;
  return `<article class="news-visual"><img src="${attr(m['配图'] || '')}" alt="新闻动态示例图"><div class="news-visual-copy"><h3 id="newsTitle">${esc(s.title)}</h3><p id="newsSummary">${esc(m['摘要'] || '')}</p></div></article>`;
}

function renderPapers(doc) {
  return doc.sections.map(s => {
    const m = s.meta;
    const text = [esc(m['作者'] || ''), esc(m['发表'] || '')].filter(Boolean).join('<br>');
    const link = m['链接'] || '';
    const a = link ? `<a class="paper-link" href="${attr(link)}" target="_blank" rel="noreferrer">DBLP</a>` : '';
    // 年份字段形如「2024 / JOURNAL」：年份大号横排，类型竖排列开
    const slash = (m['年份'] || '').indexOf('/');
    const year = slash >= 0 ? (m['年份'] || '').slice(0, slash).trim() : (m['年份'] || '').trim();
    const type = slash >= 0 ? (m['年份'] || '').slice(slash + 1).trim() : '';
    const date = `<span><b>${esc(year)}</b>${type ? `<i>/ ${esc(type)}</i>` : ''}</span>`;
    return `<article class="paper-row">${date}<div><h3>${esc(s.title)}</h3><p>${text}</p></div>${a}</article>`;
  }).join('\n              ');
}

function renderDetails(doc) {
  // 不再折叠：每个 ## 小节渲染成一张独立小卡片，放在滑动窗口里滚动
  return doc.sections.map(s => `<article class="result-card">
                <b>${esc(s.title)}</b>
                <div class="result-card-body">${renderBody(s.body)}</div>
              </article>`).join('\n              ');
}

function renderNav(items, prefix = '') {
  return items.map(item => {
    if (item.children) {
      const children = item.children
        .map(c => `<a href="${attr(prefix + c.url)}"><b>${esc(c.name)}</b><span>${esc(c.desc)}</span></a>`)
        .join('\n          ');
      return `<div class="nav-group">
        <a class="nav-parent" href="${attr(prefix + item.url)}">${esc(item.name)} <span>⌄</span></a>
        <div class="nav-dropdown">
          <small>PRODUCT MATRIX</small>
          ${children}
        </div>
      </div>`;
    }
    if (item.cta) return `<a class="nav-cta" href="${attr(prefix + item.url)}">${esc(item.name)}</a>`;
    return `<a href="${attr(prefix + item.url)}">${esc(item.name)}</a>`;
  }).join('\n      ');
}

function fill(tpl, vars) {
  return tpl.replace(/\{\{\s*([\w.]+)\s*\}\}/g,
    (_, key) => Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : `{{${key}}}`);
}

const read = async (...parts) => readFile(resolve(...parts), 'utf8');

// ══ 缓存击穿：site.css / site.js 内容一变，引用自动带新版本号，浏览器就会重新下载 ══
const assetHash = async name => createHash('sha1')
  .update(await readFile(resolve(root, name))).digest('hex').slice(0, 8);
const assetVersion = { css: await assetHash('site.css'), js: await assetHash('site.js') };
// 图片版本号：按图片内容逐个哈希（懒计算 + 缓存），图片文件一变引用自动带新 ?v=。
const imgVersionCache = new Map();
const imgVersion = async src => {
  const key = src.replace(/^\.\.\//, '');
  if (!imgVersionCache.has(key)) {
    let v = '';
    try {
      v = createHash('sha1').update(await readFile(resolve(root, key))).digest('hex').slice(0, 8);
    } catch { /* 图片不存在时保持原样 */ }
    imgVersionCache.set(key, v);
  }
  return imgVersionCache.get(key);
};
// 匹配 href/src="site.css"（可带 ../ 前缀、可带旧 ?v=），统一替换成当前版本号。
const versionize = html => html
  .replace(/((?:href|src)="(?:\.\.\/)?site\.css)(?:\?v=[0-9a-f]+)?"/g, `$1?v=${assetVersion.css}"`)
  .replace(/((?:src)="(?:\.\.\/)?site\.js)(?:\?v=[0-9a-f]+)?"/g, `$1?v=${assetVersion.js}"`);

// imgs/ 与 assets/ 下的图片引用也统一加内容版本号（异步，需在写入前整体处理）。
// 覆盖 src= 与首页新闻悬停切换用的 data-image=。
const versionizeImages = async html => {
  const srcs = [...new Set([...html.matchAll(/(?:src|data-image)="((?:\.\.\/)?(?:imgs|assets)\/[^"?]+?)(?:\?v=[0-9a-f]+)?"/g)].map(m => m[1]))];
  for (const src of srcs) {
    const v = await imgVersion(src);
    if (!v) continue;
    const safe = src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    html = html.replace(
      new RegExp(`((?:src|data-image)="${safe})(?:\\?v=[0-9a-f]+)?"`, 'g'),
      `$1?v=${v}"`
    );
  }
  return html;
};

let site;
try {
  site = JSON.parse(await read(content, 'site.json'));
} catch (err) {
  throw new Error(`content/site.json 读取或格式出错：${err.message}（检查引号、逗号是否是英文符号）`);
}

const news = parseDoc(await read(content, 'news.md'));
const institute = parseDoc(await read(content, 'institute.md'));
const researchSystem = parseDoc(await read(content, 'research-system.md'));
const papers = parseDoc(await read(content, 'achievements', 'papers.md'));
const patents = parseDoc(await read(content, 'achievements', 'patents.md'));
const projects = parseDoc(await read(content, 'achievements', 'projects.md'));
const awards = parseDoc(await read(content, 'achievements', 'awards.md'));
const teamFiles = (await readdir(resolve(content, 'team'))).filter(f => f.endsWith('.md')).sort();
const team = [];
for (const file of teamFiles) team.push(parseDoc(await read(content, 'team', file)));

const f = site.footer;
// prefix 用于子目录页面（如 news/xxx.html）：站内链接补 ../ 前缀。
const buildVars = (prefix = '') => ({
  'site.name': esc(site.institute.name),
  'site.nameEn': esc(site.institute.nameEn),
  'site.shortName': esc(site.institute.shortName),
  'site.logo': attr(prefix + site.institute.logo),
  'site.logoAlt': esc(site.institute.logoAlt),
  'site.tagline': esc(site.institute.tagline),
  'site.indexUrl': attr(prefix + 'index.html'),
  navigation: renderNav(site.navigation, prefix),
  friends: f.friends.map(x => `<a href="${attr(x.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(x.name)}</span><i>↗</i></a>`).join('\n        '),
  'footer.email': esc(f.email),
  'footer.phone': esc(f.phone),
  'footer.address': esc(f.address),
  'footer.copyright': esc(f.copyright),
  'footer.icp': esc(f.icp),
  'footer.police': esc(f.police),
  'footer.beianUrl': attr(f.beianUrl)
});
const header = fill(await read(partials, 'header.html'), buildVars());
const footer = fill(await read(partials, 'footer.html'), buildVars());
const dock = fill(await read(partials, 'dock.html'), buildVars());
const left = (header + footer + dock).match(/\{\{[\w.]+\}\}/g);
if (left) throw new Error(`模板里还有没填上的占位符：${[...new Set(left)].join(', ')}`);

// 右侧浮动快捷入口：第一次自动插到页脚标记之前，之后按 SITE_DOCK 标记幂等替换。
function applyDock(html, markup) {
  const block = `<!-- SITE_DOCK -->\n${String(markup).trim()}\n<!-- /SITE_DOCK -->`;
  const existing = /<!-- SITE_DOCK -->[\s\S]*?<!-- \/SITE_DOCK -->/;
  if (existing.test(html)) return html.replace(existing, () => block);
  const index = ['<!-- SITE_FOOTER -->', '<footer class="site-footer"']
    .map(a => html.indexOf(a))
    .filter(i => i >= 0)
    .sort((a, b) => a - b)[0];
  if (index === undefined) return html;
  return html.slice(0, index) + block + '\n' + html.slice(index);
}

const teachers = team.filter(d => d.meta['分组'] !== '学生').map(renderTeamCard).join('\n\n    ');
const students = team.filter(d => d.meta['分组'] === '学生').map(renderTeamCard).join('\n\n      ');
// 每条新闻的详情页文件名（news/<编号>.html），全站引用保持一致。
const slugs = [];
const usedSlugs = new Set();
news.sections.forEach((s, i) => slugs.push(newsSlug(s, i, usedSlugs)));

const system = renderResearchSystem(researchSystem);
const systemTitle = esc(researchSystem.meta['标题'] || '');
const systemLead = esc(researchSystem.meta['标语'] || '');
const blocks = {
  'index.html': {
    NEWS_HERO: renderNewsHero(news),
    NEWS_LIST: renderNews(news, slugs),
    RESEARCH_TITLE: systemTitle,
    RESEARCH_SYSTEM: system
  },
  'institute.html': {
    INST_BACKGROUND: renderInstBackground(institute),
    INST_INTRO: renderInstIntro(institute),
    INST_DIRECTIONS: renderInstDirections(institute),
    INST_JOIN: renderInstJoin(institute)
  },
  'news.html': { NEWS_ARCHIVE: renderNewsArchive(news, slugs) },
  'team.html': { TEAM_TEACHERS: teachers, TEAM_STUDENTS: students },
  'achievements.html': {
    PAPERS_COUNT: `${papers.sections.length} 项`,
    PAPERS_LIST: renderPapers(papers),
    PATENTS_LIST: renderDetails(patents),
    PROJECTS_LIST: renderDetails(projects),
    AWARDS_LIST: renderDetails(awards)
  }
};

function applyBlock(html, marker, markup, { legacy, inline = false } = {}) {
  const pattern = new RegExp(`<!-- ${marker} -->[\\s\\S]*?<!-- /${marker} -->`);
  const block = inline
    ? `<!-- ${marker} -->${markup}<!-- /${marker} -->`
    : `<!-- ${marker} -->\n${String(markup).trim()}\n<!-- /${marker} -->`;
  if (pattern.test(html)) return html.replace(pattern, () => block);
  if (legacy) {
    const re = new RegExp(`<${legacy}\\b[\\s\\S]*?<\\/${legacy}>`, 'i');
    if (re.test(html)) return html.replace(re, () => block);
  }
  return null;
}

const pages = (await readdir(root, { withFileTypes: true }))
  .filter(e => e.isFile() && e.name.endsWith('.html'))
  .map(e => e.name);
const missing = [];
let changed = 0;
for (const page of pages) {
  const path = resolve(root, page);
  const before = await readFile(path, 'utf8');
  let after = before;
  for (const [marker, markup, opts] of [
    ['SITE_HEADER', header, { legacy: 'header' }],
    ['SITE_FOOTER', footer, { legacy: 'footer' }],
    ...Object.entries(blocks[page] || {}).map(([k, v]) => [k, v, { inline: /(_COUNT|_TITLE|_LEAD)$/.test(k) }])
  ]) {
    const next = applyBlock(after, marker, markup, opts);
    if (next === null) missing.push(`${page} → ${marker}`);
    else after = next;
  }
  after = await versionizeImages(versionize(applyDock(after, dock)));
  if (after !== before) { await writeFile(path, after, 'utf8'); changed += 1; }
}
if (missing.length) {
  console.error(`以下页面缺少生成标记，相关内容没有更新：\n  ${missing.join('\n  ')}`);
  process.exitCode = 1;
}

// ══ 新闻详情页：news/<编号>.html，由 content/news.md 每个二级小节生成 ══
const newsDir = resolve(root, 'news');
await mkdir(newsDir, { recursive: true });
const detailTpl = await read(partials, 'news-detail.html');
const innerVars = buildVars('../');
const innerHeader = fill(await read(partials, 'header.html'), innerVars);
const innerFooter = fill(await read(partials, 'footer.html'), innerVars);
const innerDock = fill(await read(partials, 'dock.html'), innerVars);
for (const [i, s] of news.sections.entries()) {
  const m = s.meta;
  const body = s.body.length ? renderBody(s.body) : '<p class="news-placeholder">正文内容待补充，正式上线前填写。</p>';
  const page = fill(detailTpl, {
    'page.header': innerHeader,
    'page.footer': innerFooter,
    'page.dock': innerDock,
    'news.title': esc(s.title),
    'news.kicker': esc(m['栏目'] || 'NEWS'),
    'news.date': esc(m['日期'] || '待补充'),
    'news.dateAttr': attr(m['日期'] || ''),
    'news.summary': esc(m['摘要'] || ''),
    'news.image': '<figure class="news-article-figure"><span>配图待补充</span></figure>',
    'news.body': body
  });
  await writeFile(resolve(newsDir, `${slugs[i]}.html`), await versionizeImages(versionize(page)), 'utf8');
}
// 新闻被删掉后，顺手清掉对应的旧详情页，不留死链。
const existing = (await readdir(newsDir)).filter(x => x.endsWith('.html'));
for (const file of existing) {
  if (!slugs.includes(file.replace(/\.html$/, ''))) await unlink(resolve(newsDir, file));
}

console.log(`内容已生成：${pages.length} 个页面，本次更新 ${changed} 个；研究所 ${institute.sections.length} 个方向、研究体系 ${researchSystem.sections.length} 个环节，成员 ${team.length} 人，新闻 ${news.sections.length} 条（详情页 ${slugs.length} 个，见 news/），论文 ${papers.sections.length} 篇，专利 ${patents.sections.length} 类，项目 ${projects.sections.length} 类，奖项 ${awards.sections.length} 类`);
