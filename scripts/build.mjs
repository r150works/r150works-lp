// 静的ページ生成：src/ → public/*.html と public/assets/site.css
// 使い方: node scripts/build.mjs   （外枠は src/layout.html の1か所だけ）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addBreaks } from './phrase-break.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (...p) => path.join(root, 'src', ...p);
const out = (...p) => path.join(root, 'public', ...p);
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

const layout = read(src('layout.html'));
// 「作ったもの」のカード数（article.flag-card / mini-card）を数えて差し込む
const countCards = (s) => (s.match(/<article[^>]*class="[^"]*\b(?:flag-card|mini-card)\b/g) || []).length;
const include = (s) => s.replace(/\{\{include:([\w./-]+)\}\}/g, (_, f) => {
  const t = read(src(f));
  return f === 'fragments/products.html' ? t.replace('{{count}}', String(countCards(t))) : t;
});

fs.copyFileSync(src('site-base.css'), out('assets', 'site.css'));
// 法定3ページの本文用CSS（本文の見た目を従来どおり保つ。.doc-page 配下だけに効く）
fs.copyFileSync(src('legal-body.css'), out('assets', 'legal-body.css'));

const pages = fs.readdirSync(src('pages')).filter((n) => n.endsWith('.html')).map((n) => ['pages/' + n, n]);
// src/pages/legal/ ＝ 法定3ページ（本文は従来のまま・外枠だけ共有部品）
for (const n of fs.readdirSync(src('pages', 'legal')).filter((n) => n.endsWith('.html'))) pages.push(['pages/legal/' + n, n]);

for (const [rel, f] of pages) {
  const raw = read(src(rel));
  const m = raw.match(/^<!--meta (\{.*\}) -->\n/);
  if (!m) throw new Error(`${f}: 先頭に <!--meta {...} --> がありません`);
  const meta = JSON.parse(m[1]);
  const content = include(raw.slice(m[0].length));
  const name = meta.out || f;
  let html = layout
    // 省略可：robots（未指定=noindex／空文字=出さない）・description（空文字=出さない）・mainClass・headExtra
    .replace('{{robotsmeta}}\n', () => (meta.robots === undefined ? '<meta name="robots" content="noindex">\n' : meta.robots ? meta.robots + '\n' : ''))
    .replace('{{headextra}}', () => meta.headExtra || '')
    .replace('<main{{mainclass}}>', () => (meta.mainClass ? `<main class="${meta.mainClass}">` : '<main>'))
    .replace('{{title}}', meta.title)
    .replace(/<meta name="description" content="\{\{description\}\}" \/>\n/, () => (meta.description === '' ? '' : `<meta name="description" content="${meta.description}" />\n`))
    .replace('{{content}}', () => content);
  // 現在のページのナビに aria-current を付ける
  html = html.replace(new RegExp(`(<nav class="site-nav"[\\s\\S]*?<a href="/${name}")`), '$1 aria-current="page"');
  // お問い合わせページではヘッダーの「相談する」ボタンを出さない（三本線は残す）
  if (name === 'contact.html') html = html.replace(/\n\s*<a href="\/contact.html" class="header-cta">相談する<\/a>/, '');
  fs.writeFileSync(out(name), addBreaks(html), 'utf8');
  console.log('generated public/' + name);
}
