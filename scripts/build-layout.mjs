// 从 content/ 读取内容与配置，生成页面内容块并注入所有 HTML。
// 幂等：只替换 <!-- 标记 --> 与 <!-- /标记 --> 之间的内容，可以反复运行。
// 用法：在网站根目录执行  node scripts/build-layout.mjs
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  '日期', '栏目', '配图', '摘要',
  '年份', '作者', '发表', '链接'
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

function renderNews(doc) {
  return doc.sections.map((s, i) => {
    const m = s.meta;
    const [y, mo, d] = (m['日期'] || '').split('-');
    const dateHtml = (y && mo && d) ? `${y}<br>${mo}.${d}` : esc(m['日期'] || '');
    return `<button class="news-item${i === 0 ? ' active' : ''}" type="button" data-image="${attr(m['配图'] || '')}" data-kicker="${attr(m['栏目'] || '')}" data-title="${attr(s.title)}" data-summary="${attr(m['摘要'] || '')}"><span class="news-date">${dateHtml}</span><b>${esc(s.title)}</b><i>↗</i></button>`;
  }).join('\n            ');
}

function renderNewsHero(doc) {
  const s = doc.sections[0];
  if (!s) return '';
  const m = s.meta;
  return `<article class="news-visual"><img src="${attr(m['配图'] || '')}" alt="新闻动态示例图"><div class="news-visual-copy"><small id="newsKicker">${esc(m['栏目'] || '')}</small><h3 id="newsTitle">${esc(s.title)}</h3><p id="newsSummary">${esc(m['摘要'] || '')}</p></div></article>`;
}

function renderPapers(doc) {
  return doc.sections.map(s => {
    const m = s.meta;
    const text = [esc(m['作者'] || ''), esc(m['发表'] || '')].filter(Boolean).join('<br>');
    const link = m['链接'] || '';
    const a = link ? `<a href="${attr(link)}" target="_blank" rel="noreferrer">DBLP ↗</a>` : '';
    return `<article class="paper-row"><span>${esc(m['年份'] || '')}</span><div><h3>${esc(s.title)}</h3><p>${text}</p></div>${a}</article>`;
  }).join('\n              ');
}

function renderDetails(doc) {
  return doc.sections.map(s => `<details class="result-entry">
                <summary><b>${esc(s.title)}</b><i aria-hidden="true">⌄</i></summary>
                <div class="result-entry-body">${renderBody(s.body)}</div>
              </details>`).join('\n              ');
}

function renderNav(items) {
  return items.map(item => {
    if (item.children) {
      const children = item.children
        .map(c => `<a href="${attr(c.url)}"><b>${esc(c.name)}</b><span>${esc(c.desc)}</span></a>`)
        .join('\n          ');
      return `<div class="nav-group">
        <a class="nav-parent" href="${attr(item.url)}">${esc(item.name)} <span>⌄</span></a>
        <div class="nav-dropdown">
          <small>PRODUCT MATRIX</small>
          ${children}
        </div>
      </div>`;
    }
    if (item.cta) return `<a class="nav-cta" href="${attr(item.url)}">${esc(item.name)}</a>`;
    return `<a href="${attr(item.url)}">${esc(item.name)}</a>`;
  }).join('\n      ');
}

function fill(tpl, vars) {
  return tpl.replace(/\{\{\s*([\w.]+)\s*\}\}/g,
    (_, key) => Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : `{{${key}}}`);
}

const read = async (...parts) => readFile(resolve(...parts), 'utf8');

let site;
try {
  site = JSON.parse(await read(content, 'site.json'));
} catch (err) {
  throw new Error(`content/site.json 读取或格式出错：${err.message}（检查引号、逗号是否是英文符号）`);
}

const news = parseDoc(await read(content, 'news.md'));
const papers = parseDoc(await read(content, 'achievements', 'papers.md'));
const patents = parseDoc(await read(content, 'achievements', 'patents.md'));
const projects = parseDoc(await read(content, 'achievements', 'projects.md'));
const awards = parseDoc(await read(content, 'achievements', 'awards.md'));
const teamFiles = (await readdir(resolve(content, 'team'))).filter(f => f.endsWith('.md')).sort();
const team = [];
for (const file of teamFiles) team.push(parseDoc(await read(content, 'team', file)));

const f = site.footer;
const vars = {
  'site.name': esc(site.institute.name),
  'site.nameEn': esc(site.institute.nameEn),
  'site.shortName': esc(site.institute.shortName),
  'site.logo': attr(site.institute.logo),
  'site.logoAlt': esc(site.institute.logoAlt),
  'site.tagline': esc(site.institute.tagline),
  navigation: renderNav(site.navigation),
  friends: f.friends.map(x => `<a href="${attr(x.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(x.name)}</span><i>↗</i></a>`).join('\n        '),
  'footer.email': esc(f.email),
  'footer.phone': esc(f.phone),
  'footer.address': esc(f.address),
  'footer.copyright': esc(f.copyright),
  'footer.icp': esc(f.icp),
  'footer.police': esc(f.police),
  'footer.beianUrl': attr(f.beianUrl)
};
const header = fill(await read(partials, 'header.html'), vars);
const footer = fill(await read(partials, 'footer.html'), vars);
const dock = fill(await read(partials, 'dock.html'), vars);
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
const blocks = {
  'index.html': { NEWS_HERO: renderNewsHero(news), NEWS_LIST: renderNews(news) },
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
    ...Object.entries(blocks[page] || {}).map(([k, v]) => [k, v, { inline: k.endsWith('_COUNT') }])
  ]) {
    const next = applyBlock(after, marker, markup, opts);
    if (next === null) missing.push(`${page} → ${marker}`);
    else after = next;
  }
  after = applyDock(after, dock);
  if (after !== before) { await writeFile(path, after, 'utf8'); changed += 1; }
}
if (missing.length) {
  console.error(`以下页面缺少生成标记，相关内容没有更新：\n  ${missing.join('\n  ')}`);
  process.exitCode = 1;
}
console.log(`内容已生成：${pages.length} 个页面，本次更新 ${changed} 个；成员 ${team.length} 人，新闻 ${news.sections.length} 条，论文 ${papers.sections.length} 篇，专利 ${patents.sections.length} 类，项目 ${projects.sections.length} 类，奖项 ${awards.sections.length} 类`);
