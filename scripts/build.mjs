// 静的ページ生成：src/ → public/*.html と public/assets/site.css
// 使い方: node scripts/build.mjs   （外枠は src/layout.html の1か所だけ）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

for (const f of fs.readdirSync(src('pages')).filter((n) => n.endsWith('.html'))) {
  const raw = read(src('pages', f));
  const m = raw.match(/^<!--meta (\{.*\}) -->\n/);
  if (!m) throw new Error(`${f}: 先頭に <!--meta {...} --> がありません`);
  const meta = JSON.parse(m[1]);
  const content = include(raw.slice(m[0].length));
  const name = meta.out || f;
  let html = layout
    .replace('{{title}}', meta.title)
    .replace('{{description}}', meta.description)
    .replace('{{content}}', () => content);
  // 現在のページのナビに aria-current を付ける
  html = html.replace(new RegExp(`(<nav class="site-nav"[\\s\\S]*?<a href="/${name}")`), '$1 aria-current="page"');
  fs.writeFileSync(out(name), html, 'utf8');
  console.log('generated public/' + name);
}
