// 日本語の改行位置の指定：文節の切れ目に <wbr> を入れる（CSS の word-break:keep-all と対）。
// 文字は変えない。足すのは <wbr> <x-ph>（flex の中で文を1かたまりに保つ） <x-nb>（途中で割らない）の3つだけ。
const seg = new Intl.Segmenter('ja', { granularity: 'word' });

const SKIP = new Set(['script', 'style', 'svg', 'title', 'option', 'textarea', 'select', 'head']);
const BLOCK = new Set('address article aside body br button dd div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 header hr label legend li main nav ol p section table tbody td th thead tr ul'.split(' '));

// 途中で切らない語（分かち書きが割ってしまうもの）
const KEEP = /お問い合わせ|問い合わせ|お申し込み|申し込み|お知らせ|組み合わせ|打ち合わせ|取り扱い|受け付け|支払い|切り替え|立ち上げ|取り組み|振り込み|読み取り|書き出し|見直し|手書き|振込|困りごと|受け|見守り|取り引き|繰り返し|引き続き|引き落とし|問い|お試し|お返事|ご覧|ご利用|ご相談|ご登録|ご契約|ご請求|ご負担|お客様|お手続き|お支払|お気軽|連絡網|一つずつ|一時|一括|一部|二丁目|配食事業者|所属先|在り処|お困りごと|お受け|お墓|あおぞらネット銀行|つながって|第\d+条の\d+/g;
// 分かち書きでは出ないが、改行してよい位置
const EXTRA = /(?<=ご利用|ご登録)(?=いただ)|(?<=これまで)(?=どおり)|(?<=して)(?=おりません)|(?<=クレジット)(?=カード)/g;
// 1行に収めたいまとまり（名称と読み、数と単位）
const NOWRAP = /[A-Za-z][A-Za-z0-9]*（[ぁ-んァ-ヶー]+）|[+＋]?\d[\d,]* (?:円|件|問|通|席|名|分|日間|か月)(?:／月・?)?|○○法第○条|月額 \d[\d,]* 円/g;

const NO_HEAD = /^[、。，．！？）」』】〕｝〉》・ー…々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョ：；%％〜～)\]}.,!?:;/]/;
const OPEN = /[（「『【〔｛〈《(\[{]$/;
const OPEN_HEAD = /^[（「『【〔｛〈《(\[{]/;
const END_PUNCT = /[」）』】]$/;
const HIRA_HEAD = /^[ぁ-ん]/;
const HIRA_END = /[ぁ-ん]$/;
const PREFIX = /^(お|ご|御|各|全|未|再|約|第|当|本|毎|新|非)$/;
// ひらがな始まりでも、前で改行してよい語
const INDEP = /^(この|その|あの|どの|これ|それ|どこ|いつ|いつでも|まず|また|なお|ただし|すでに|もっと|しっかり|すぐ|ぜひ|うまく|まとめ|さまざま|ばらばら|いただ.*|お(?![りら]).*|ご(?!と|ざ).*|これから|これまで.*|このまま|ここ.*|もう|いまの|いきなり)$/;
// 助詞の後ろに来たときだけ、前で改行してよい語
const AFTER_PARTICLE = /^(でき.*|あり.*|いり.*|かか.*|わから.*|わかり.*|つなが.*|ください|いら.*|なり.*|なる|する|します|して|され.*|お.+|ご.+)$/;
const PARTICLE = /^(は|が|を|に|で|も|と|へ|から|まで|より|て|には|では|とは|にも|でも)$/;
const kind = (s) => (/^[A-Za-z0-9@._+\-]+$/.test(s) ? 'latin' : /^[ァ-ヶー]+$/.test(s) ? 'kata' : 'other');

function canBreak(p, n) {
  if (/\s$/.test(p) || /^\s/.test(n)) return false; // 空白はもともと改行できる
  if (NO_HEAD.test(n) || OPEN.test(p)) return false;
  if (OPEN_HEAD.test(n) || /[、。！？：]$/.test(p)) return true;
  if (END_PUNCT.test(p)) return !HIRA_HEAD.test(n) || INDEP.test(n); // 」は などの助詞は離さない
  if (PREFIX.test(p)) return false;
  if (p === '・' || p === '〜') return true;
  if (HIRA_HEAD.test(n)) return INDEP.test(n) || (PARTICLE.test(p) && AFTER_PARTICLE.test(n));
  if (HIRA_END.test(p)) return true; // 助詞などの後ろの自立語
  // 熟語どうし：1文字の接辞は離さない。カタカナ同士・英数字同士・数字と単位は割らない
  const a = kind(p), b = kind(n);
  if (a === b && a !== 'other') return false;
  if (/\d$/.test(p)) return false;
  const core = (x) => x.replace(/[ぁ-ん]+$/, '').length;
  return core(p) >= 2 && core(n) >= 2;
}

export function breakPoints(text) {
  const parts = [...seg.segment(text)].map((s) => ({ s: s.segment, i: s.index }));
  const keep = [...text.matchAll(KEEP), ...text.matchAll(NOWRAP)].map((m) => [m.index, m.index + m[0].length]);
  const out = new Set();
  for (let k = 1; k < parts.length; k++) {
    const at = parts[k].i;
    if (keep.some(([a, b]) => at > a && at < b)) continue;
    // KEEP の語の頭は、前が空白・開き括弧でなければ切れ目にする
    const kept = keep.some(([a]) => a === at) && !/\s$|[（「『]$/.test(text.slice(0, at)) && !PREFIX.test(parts[k - 1].s);
    if (kept || canBreak(parts[k - 1].s, parts[k].s)) out.add(at);
  }
  // 長い言い回しは、行の右端が大きく空かないよう切れ目を足す
  for (const m of text.matchAll(EXTRA)) out.add(m.index);
  return out;
}

export function addBreaks(html) {
  const tokens = html.split(/(<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<\/?[A-Za-z][^\s/>]*(?:\s+(?:"[^"]*"|'[^']*'|[^'">])*)?\/?>)/i);
  const groups = [[]];
  let skip = null;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (i % 2) {
      const m = t.match(/^<(\/?)([A-Za-z][^\s/>]*)/);
      if (!m) continue;
      const name = m[2].toLowerCase();
      if (skip) { if (m[1] && name === skip) skip = null; continue; }
      if (!m[1] && SKIP.has(name) && !t.endsWith('/>')) skip = name;
      if (BLOCK.has(name) || SKIP.has(name)) groups.push([]);
    } else if (!skip && t) groups.at(-1).push(i);
  }
  const marks = new Map(); // token番号 → その中の <wbr> 位置
  const mark = (i, at) => (marks.get(i) || marks.set(i, new Set()).get(i)).add(at);
  for (const g of groups) {
    // 実体参照（&copy; など）は1文字として扱う
    const chars = [];
    const owner = [];
    for (const i of g) {
      let pos = 0;
      for (const c of tokens[i].match(/&#?\w+;|[\s\S]/g)) {
        chars.push(c.length > 1 && c[0] === '&' ? '&' : c);
        owner.push([i, pos, c.length]);
        pos += c.length;
      }
    }
    if (!chars.join('').trim()) continue;
    const units = [];
    chars.forEach((c, k) => { for (let u = 0; u < c.length; u++) units.push(k); });
    for (const at of breakPoints(chars.join(''))) {
      const [i, pos] = owner[units[at]];
      if (pos > 0) { mark(i, pos); continue; }
      // 文の切れ目がタグの境目にあるとき：閉じタグをまたぐなら次の文の頭、そうでなければ前の文の末尾
      const [j] = owner[units[at] - 1];
      const closes = tokens.slice(j + 1, i).some((t) => t.startsWith('</'));
      if (closes) mark(i, 0); else mark(j, tokens[j].length);
    }
  }
  for (const g of groups) for (const i of g) {
    const t = tokens[i];
    const nb = [...t.matchAll(NOWRAP)].map((m) => [m.index, m.index + m[0].length]);
    const w = marks.get(i) || new Set();
    if (!w.size && !nb.length) continue;
    let s = '';
    for (let p = 0; p <= t.length; p++) {
      if (nb.some(([, b]) => b === p)) s += '</x-nb>';
      if (w.has(p)) s += '<wbr>';
      if (nb.some(([a]) => a === p)) s += '<x-nb>';
      s += t[p] ?? '';
    }
    // 前後の改行・字下げは外に残す
    const [, head, body, tail] = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    tokens[i] = `${head}<x-ph>${body}</x-ph>${tail}`;
  }
  return tokens.join('');
}
