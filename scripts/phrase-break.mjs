// 見出し・短いキャッチ・ボタンの改行位置の指定：文節の切れ目に <wbr> を入れる（CSS の word-break:keep-all と対）。
// 本文は通常の折り返しなので何も足さない。文字は変えず、足すのは <wbr> <x-ph>（flex の中で文を1かたまりに保つ） <x-nb>（途中で割らない）だけ。
const seg = new Intl.Segmenter('ja', { granularity: 'word' });

// 対象：h1〜h4 と、下のクラスを持つ要素
const TARGET = /(<(h[1-4])\b[^>]*>|<(a|p|span|button)\b[^>]*\bclass="(?:[^"]* )?(?:btn|flag-link|mini-link|hero-oneline|flag-tagline|mini-tag)(?: [^"]*)?"[^>]*>)([\s\S]*?)(<\/(?:\2|\3)>)/g;

// 途中で切らない語（分かち書きが割ってしまうもの）
const KEEP = /お問い合わせ|問い合わせ|お申し込み|申し込み|お知らせ|組み合わせ|打ち合わせ|取り扱い|受け付け|支払い|切り替え|立ち上げ|取り組み|振り込み|読み取り|書き出し|見直し|手書き|振込|困りごと|受け|見守り|取り引き|繰り返し|引き続き|引き落とし|問い|お試し|お返事|ご覧|ご利用|ご相談|ご登録|ご契約|ご請求|ご負担|お客様|お手続き|お支払|お気軽|連絡網|一つずつ|一時|一括|一部|二丁目|配食事業者|所属先|在り処|お困りごと|お受け|お墓|あおぞらネット銀行|つながって|第\d+条の\d+/g;
// 1行に収めたいまとまり（名称と読み、数と単位）
const NOWRAP = /（[ぁ-んァ-ヶー]+）|いただける理由|提供の基本|[+＋]?\d[\d,]* (?:円|件|問|通|席|名|分|日間|か月)(?:／月・?)?|○○法第○条|月額 \d[\d,]* 円/g;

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

function breakPoints(text) {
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
  // 長いカタカナ語の連なりは、語の間で折れるようにする
  for (const m of text.matchAll(/(?<=プライバシー)(?=ポリシー)/g)) out.add(m.index);
  return out;
}

// 要素の中身（タグ混じり）に <wbr> と <x-nb> を足す。タグをまたぐ文も1続きの文として区切る
function mark(inner) {
  const tokens = inner.split(/(<[^>]*>)/);
  const text = tokens.filter((_, i) => i % 2 === 0).join('');
  const points = breakPoints(text);
  const nb = [...text.matchAll(NOWRAP)].map((m) => [m.index, m.index + m[0].length]);
  let base = 0;
  return tokens.map((t, i) => {
    if (i % 2) return t;
    let s = '';
    for (let p = 0; p < t.length; p++) {
      if (nb.some(([, b]) => b === base + p)) s += '</x-nb>';
      if (points.has(base + p)) s += '<wbr>';
      if (nb.some(([a]) => a === base + p)) s += '<x-nb>';
      s += t[p];
    }
    base += t.length;
    if (nb.some(([, b]) => b === base)) s += '</x-nb>';
    if (s === t) return t;
    // 前後の改行・字下げは外に残す
    const [, head, body, end] = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return `${head}<x-ph>${body}</x-ph>${end}`;
  }).join('');
}

export const addBreaks = (html) => {
  const at = html.indexOf('<body');
  return html.slice(0, at) + html.slice(at).replace(TARGET, (all, open, h, tag, inner, close) => (open.includes('fit-lines') ? all : open + mark(inner) + close));
};
