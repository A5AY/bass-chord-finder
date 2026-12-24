// コード進行 → キー/モード推定・度数・機能・名前のある進行・用語集
// ブラウザ(window.Theory)と Node(require) の両方で使える純粋関数のみ。
(function (root) {
  'use strict';

  const QUALITY_IV = {
    '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
    m7b5: [0, 3, 6, 10], dim: [0, 3, 6], aug: [0, 4, 8], sus4: [0, 5, 7],
  };
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const SHARP_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  const MODES = [
    { id: 'ionian', ja: 'メジャー', en: 'アイオニアン', iv: [0, 2, 4, 5, 7, 9, 11], off: 0, family: 'major', prior: 0 },
    { id: 'dorian', ja: 'ドリアン', en: 'Dorian', iv: [0, 2, 3, 5, 7, 9, 10], off: 2, family: 'minor', prior: -0.12 },
    { id: 'phrygian', ja: 'フリジアン', en: 'Phrygian', iv: [0, 1, 3, 5, 7, 8, 10], off: 4, family: 'minor', prior: -0.2 },
    { id: 'lydian', ja: 'リディアン', en: 'Lydian', iv: [0, 2, 4, 6, 7, 9, 11], off: 5, family: 'major', prior: -0.2 },
    { id: 'mixolydian', ja: 'ミクソリディアン', en: 'Mixolydian', iv: [0, 2, 4, 5, 7, 9, 10], off: 7, family: 'major', prior: -0.12 },
    { id: 'aeolian', ja: 'マイナー', en: 'エオリアン', iv: [0, 2, 3, 5, 7, 8, 10], off: 9, family: 'minor', prior: 0 },
  ];
  const MODE = Object.fromEntries(MODES.map((m) => [m.id, m]));

  const mod = (n) => ((n % 12) + 12) % 12;

  // ---------- 表記 ----------
  // 親メジャーキーの綴り(調号どおり)。F# と Gb は F# を採用
  const MAJOR_SPELL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  function spellMajor(parent) {
    const tonic = MAJOR_SPELL[parent];
    const li = LETTERS.indexOf(tonic[0]);
    return MODE.ionian.iv.map((iv, k) => {
      const letter = LETTERS[(li + k) % 7];
      const target = mod(parent + iv);
      let diff = mod(target - PC[letter]);
      if (diff > 6) diff -= 12;
      return letter + (diff === 1 ? '#' : diff === 2 ? '##' : diff === -1 ? 'b' : diff === -2 ? 'bb' : '');
    });
  }
  // モードのスケール音(綴り付き)。tonic から並べる
  function scaleNotes(tonic, modeId) {
    const m = MODE[modeId];
    const parent = mod(tonic - m.off);
    const names = spellMajor(parent);
    const start = MODE.ionian.iv.indexOf(m.off);
    return m.iv.map((iv, k) => ({ pc: mod(tonic + iv), name: names[(start + k) % 7] }));
  }
  function tonicName(tonic, modeId) { return scaleNotes(tonic, modeId)[0].name; }
  function keyName(tonic, modeId) { return `${tonicName(tonic, modeId)} ${MODE[modeId].ja}`; }

  const ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ'];
  const DEG = [[0, ''], [1, '♭'], [1, ''], [2, '♭'], [2, ''], [3, ''], [4, '♭'], [4, ''], [5, '♭'], [5, ''], [6, '♭'], [6, '']];
  const Q_SUFFIX = { '': '', m: 'm', '7': '7', maj7: 'maj7', m7: 'm7', m7b5: 'm7♭5', dim: 'dim', aug: 'aug', sus4: 'sus4' };
  function numeral(semis, quality) {
    const [d, acc] = DEG[mod(semis)];
    return acc + ROMAN[d] + (Q_SUFFIX[quality] ?? quality);
  }

  function parseChord(name) {
    const m = name.match(/^([A-G])(#|b)?(.*)$/);
    if (!m) return null;
    const rootPc = mod(PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
    return { root: rootPc, quality: m[3] };
  }

  // ---------- コードの分類 ----------
  function chordPcs(c, dropThird) {
    let iv = QUALITY_IV[c.quality] || [0, 4, 7];
    if (dropThird) iv = iv.filter((i) => i !== 3 && i !== 4);
    return iv.map((i) => mod(c.root + i));
  }
  const hasMajorThird = (c) => (QUALITY_IV[c.quality] || []).includes(4);
  const isMinorish = (c) => ['m', 'm7', 'm7b5', 'dim'].includes(c.quality);
  function cls(c) {
    if (c.noThird) return 'x';
    if (c.quality === '7') return '7';
    if (c.quality === 'm' || c.quality === 'm7') return 'm';
    if (c.quality === 'm7b5' || c.quality === 'dim') return 'd';
    return 'M';
  }
  function clsMatch(want, got) {
    if (want === '*') return true;
    if (got === 'x') return want !== 'd';
    if (want === 'M') return got === 'M' || got === '7';
    if (want === '7') return got === '7' || got === 'M';
    return want === got;
  }

  // ---------- キー推定 ----------
  function inScale(pc, tonic, m, chord) {
    if (m.iv.includes(mod(pc - tonic))) return true;
    // マイナーキーの V/V7(和声的短音階): 導音を許す
    if (m.id === 'aeolian' && mod(chord.root - tonic) === 7 && mod(pc - tonic) === 11) return true;
    return false;
  }
  function isTonicChord(c, tonic, m) {
    if (c.root !== tonic) return false;
    if (c.noThird) return true;
    return m.family === 'major' ? hasMajorThird(c) : isMinorish(c);
  }
  function scoreKey(chords, tonic, m) {
    const n = chords.length;
    let fit = 0, out = 0, tonicBars = 0;
    for (const c of chords) {
      const pcs = chordPcs(c, c.noThird);
      const k = pcs.filter((p) => inScale(p, tonic, m, c)).length;
      fit += k / pcs.length; out += pcs.length - k;
      if (isTonicChord(c, tonic, m)) tonicBars++;
    }
    let s = (fit - 0.4 * out) / n;
    if (isTonicChord(chords[0], tonic, m)) s += 0.3;
    const last = chords[n - 1];
    if (n >= 3) { // 2コードの往復では「最後」に意味がない
      if (isTonicChord(last, tonic, m)) s += 0.2;
      else if (mod(last.root - tonic) === 7) s += 0.15; // 最後がⅤ → 頭のⅠへループ
    }
    s += 0.1 * (tonicBars / n) + m.prior;
    return s;
  }
  function detectKeys(chords) {
    const keys = [];
    for (let t = 0; t < 12; t++) for (const m of MODES) {
      keys.push({ tonic: t, mode: m.id, score: scoreKey(chords, t, m), parent: mod(t - m.off) });
    }
    keys.sort((a, b) => b.score - a.score);
    keys.forEach((k) => { k.name = keyName(k.tonic, k.mode); });
    return keys;
  }

  // ---------- 機能・度数 ----------
  function diatonic(c, key) {
    const m = MODE[key.mode];
    return chordPcs(c, c.noThird).every((p) => inScale(p, key.tonic, m, c));
  }
  function resolveThird(c, key) {
    if (!c.noThird) return c;
    const m = MODE[key.mode];
    const maj = m.iv.includes(mod(c.root + 4 - key.tonic));
    const seventh = c.quality === '7' || c.quality === 'm7';
    return { root: c.root, quality: maj ? (seventh ? '7' : '') : (seventh ? 'm7' : 'm'), resolved: true };
  }
  const FN = { T: { short: '安定', name: 'トニック' }, SD: { short: '展開', name: 'サブドミナント' }, D: { short: '緊張', name: 'ドミナント' } };
  function functionOf(c, key) {
    const s = mod(c.root - key.tonic), fam = MODE[key.mode].family;
    if (fam === 'major') {
      if (s === 0 || s === 4 || s === 9) return 'T';
      if (s === 2 || s === 5 || s === 8 || s === 10 || s === 1) return 'SD';
      if (s === 7 || s === 11) return 'D';
      return null;
    }
    if (s === 0 || s === 3) return 'T';
    if (s === 5 || s === 2 || s === 8 || s === 1) return 'SD';
    if (s === 7 || s === 10 || s === 11) return 'D';
    return null;
  }

  // ---------- 名前のある進行 ----------
  const REF_OFF = { major: 0, minor: 9, dorian: 2, mixolydian: 7 };
  const PROGRESSIONS = [
    { id: 'canon', name: 'カノン進行', ref: 'major', seq: [[0, 'M'], [7, 'M'], [9, 'm'], [4, 'm'], [5, 'M'], [0, 'M'], [5, 'M'], [7, 'M']],
      label: 'Ⅰ-Ⅴ-Ⅵm-Ⅲm-Ⅳ-Ⅰ-Ⅳ-Ⅴ',
      desc: 'パッヘルベルの「カノン」が元になった進行です。ベースが1音ずつ下がっていく流れが特徴で、卒業ソングやバラードによく使われます。', terms: ['degree', 'function'] },
    { id: 'canonHalf', name: 'カノン進行（前半）', ref: 'major', seq: [[0, 'M'], [7, 'M'], [9, 'm'], [4, 'm']], label: 'Ⅰ-Ⅴ-Ⅵm-Ⅲm',
      desc: 'カノン進行の前半4つです。ベースが ド→シ→ラ→ソ と下がっていくように聞こえます（Ⅴは3度の音をベースにすることも多い）。', terms: ['degree'] },
    { id: 'oudou', name: '王道進行', ref: 'major', seq: [[5, 'M'], [7, 'M'], [4, 'm'], [9, 'm']], label: 'Ⅳ-Ⅴ-Ⅲm-Ⅵm',
      desc: 'J-POPのサビで非常によく使われる進行です。展開（Ⅳ）から緊張（Ⅴ）へ高まったあと、Ⅰに戻らずにⅢm・Ⅵmへ流れるので、高揚感と切なさが同居します。', terms: ['function', 'relative'] },
    { id: 'komuro', name: '小室進行', ref: 'major', seq: [[9, 'm'], [5, 'M'], [7, 'M'], [0, 'M']], label: 'Ⅵm-Ⅳ-Ⅴ-Ⅰ',
      desc: '90年代のJ-POPで多用された進行です。マイナーのⅥmで始まり、最後にメジャーのⅠへ抜けるので、哀愁から明るさへ向かう流れになります。', terms: ['relative', 'function'] },
    { id: 'fifties', name: '50年代進行（循環コード）', ref: 'major', seq: [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M']], label: 'Ⅰ-Ⅵm-Ⅳ-Ⅴ',
      desc: '1950年代のアメリカのポップスで定番になった進行です。安定→展開→緊張と一周してⅠに戻るので、何度でもループできます。', terms: ['function'] },
    { id: 'axis', name: 'アクシス進行', ref: 'major', seq: [[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M']], label: 'Ⅰ-Ⅴ-Ⅵm-Ⅳ',
      desc: '洋楽のポップスやロックでもっとも多い進行のひとつです。開始位置をずらすと Ⅵm-Ⅳ-Ⅰ-Ⅴ にもなり、同じ4つのコードで明るくも切なくも聞こえます。', terms: ['relative'] },
    { id: 'marusa', name: '丸サ進行（Just the Two of Us 進行）', ref: 'major', seq: [[5, 'M'], [4, '7'], [9, 'm'], [0, '*']], label: 'Ⅳmaj7-Ⅲ7-Ⅵm7-Ⅰ7',
      desc: 'シティポップやおしゃれなJ-POPの定番です。Ⅲ7はキーにない音を含むセカンダリードミナントで、次のⅥm7へ強く引っ張ります。', terms: ['secondaryDominant', 'seventh'] },
    { id: 'iiVI', name: 'ツーファイブワン', ref: 'major', seq: [[2, 'm'], [7, 'M'], [0, 'M']], label: 'Ⅱm-Ⅴ-Ⅰ',
      desc: 'ジャズの基本中の基本です。展開（Ⅱm）→緊張（Ⅴ）→安定（Ⅰ）と、ルートが5度ずつ下がって、いちばん強い終わり方を作ります。', terms: ['twoFive', 'dominantMotion'] },
    { id: 'rhythm', name: 'イチロクニーゴー', ref: 'major', seq: [[0, 'M'], [9, '*'], [2, 'm'], [7, 'M']], label: 'Ⅰ-Ⅵm-Ⅱm-Ⅴ',
      desc: 'ジャズのスタンダードやポップスの定番ループです。Ⅵm→Ⅱm→Ⅴ→Ⅰとルートが5度ずつ下がる強い流れが続くので、何周しても自然に戻ってきます。', terms: ['twoFive', 'dominantMotion'] },
    { id: 'andalusian', name: 'アンダルシア進行', ref: 'minor', seq: [[0, 'm'], [10, 'M'], [8, 'M'], [7, 'M']], label: 'Ⅰm-♭Ⅶ-♭Ⅵ-Ⅴ',
      desc: 'スペインのフラメンコ由来の進行です。ベースが ラ→ソ→ファ→ミ と下がり、最後のⅤ（メジャー）がⅠmへ強く戻りたがります。', terms: ['aeolian', 'dominantMotion'] },
    { id: 'aeolianLoop', name: 'エオリアン・ループ', ref: 'minor', seq: [[0, 'm'], [8, 'M'], [10, 'M'], [0, 'm']], label: 'Ⅰm-♭Ⅵ-♭Ⅶ-Ⅰm',
      desc: 'ロックや映画音楽で壮大さを出す定番です。Ⅴを使わずに♭Ⅵ→♭Ⅶ→Ⅰmと上がっていくので、解決感より力強さが前に出ます。', terms: ['aeolian'] },
    { id: 'dorianVamp', name: 'ドリアン・ヴァンプ', ref: 'dorian', seq: [[0, 'm'], [5, 'M']], label: 'Ⅰm-Ⅳ',
      desc: 'マイナーなのにⅣがメジャーになる、ドリアンらしさが詰まった2コードのループです。ファンクやロックのジャムで定番です。', terms: ['dorian', 'mode'] },
    { id: 'mixoLoop', name: 'ミクソリディアン・ループ', ref: 'mixolydian', seq: [[0, 'M'], [10, 'M'], [5, 'M'], [0, 'M']], label: 'Ⅰ-♭Ⅶ-Ⅳ-Ⅰ',
      desc: 'ロックの定番です。メジャーなのに♭Ⅶが出てくることで、明るいけれど少し土臭い響きになります。', terms: ['mixolydian', 'mode'] },
  ];

  function findProgressions(chords, barIdx, key) {
    const n = chords.length, found = [];
    for (const P of PROGRESSIONS) {
      const L = P.seq.length;
      if (L > n) continue;
      if ((P.ref === 'dorian' || P.ref === 'mixolydian') && key.mode !== P.ref) continue;
      const refTonic = mod(key.parent + REF_OFF[P.ref]);
      let hit = null;
      for (const wrap of [false, true]) {
        for (let s = 0; s < n && !hit; s++) {
          if (!wrap && s + L > n) break;
          if (wrap && s + L <= n) continue;
          let ok = true;
          for (let k = 0; k < L && ok; k++) {
            const c = chords[(s + k) % n];
            ok = mod(c.root - refTonic) === P.seq[k][0] && clsMatch(P.seq[k][1], cls(c));
          }
          if (ok) hit = { start: s, wrap };
        }
        if (hit) break;
      }
      if (hit) {
        const bars = [];
        for (let k = 0; k < L; k++) bars.push(barIdx[(hit.start + k) % n] + 1);
        const refMode = P.ref === 'minor' ? 'aeolian' : P.ref === 'major' ? 'ionian' : P.ref;
        found.push({ ...P, bars, wrap: hit.wrap, refTonic, refMode, refKey: keyName(refTonic, refMode) });
      }
    }
    // 前半だけ版は、完全版が見つかったら出さない
    if (found.some((f) => f.id === 'canon')) return found.filter((f) => f.id !== 'canonHalf');
    // ループ扱い(折り返し)の一致は、普通の一致があれば後ろに
    return found.sort((a, b) => a.wrap - b.wrap || b.seq.length - a.seq.length);
  }

  // ---------- 進行内の出来事 ----------
  function findEvents(chords, barIdx, key) {
    const n = chords.length, ev = [];
    const m = MODE[key.mode];
    const loop = n >= 2;
    for (let i = 0; i < (loop ? n : n - 1); i++) {
      const a = chords[i], b = chords[(i + 1) % n];
      if (i === n - 1 && a.root === b.root) continue;
      const where = `${barIdx[i] + 1}→${barIdx[(i + 1) % n] + 1}小節目${i === n - 1 ? '（先頭へループ）' : ''}`;
      const fifthDown = mod(b.root - a.root) === 5;
      const aDom = a.quality === '7' || (hasMajorThird(a) && a.quality !== 'maj7') || (a.noThird && a.quality === '');
      if (fifthDown && aDom && isTonicChord(b, key.tonic, m)) {
        ev.push({ bars: where, title: 'ドミナントモーション', text: `${numeral(mod(a.root - key.tonic), a.quality)} → ${numeral(0, b.quality)}。緊張から安定へ解決する、いちばん強い動きです。`, terms: ['dominantMotion'] });
      } else if (fifthDown && aDom && !diatonic(a, key) && hasMajorThird(a)) {
        ev.push({ bars: where, title: 'セカンダリードミナント', text: `${numeral(mod(a.root - key.tonic), a.quality)} はキーにない音を含み、次の ${numeral(mod(b.root - key.tonic), b.quality)} へ向かう「一時的なⅤ」になっています。`, terms: ['secondaryDominant'] });
      }
      if (fifthDown && isMinorish(a) && (hasMajorThird(b) || b.noThird) && i < n - 1 && !isTonicChord(a, key.tonic, m)) {
        const c = chords[(i + 2) % n];
        const one = n > 2 && mod(c.root - b.root) === 5;
        ev.push({ bars: where, title: one ? 'ツーファイブワン' : 'ツーファイブ', text: `${numeral(mod(a.root - key.tonic), a.quality)} → ${numeral(mod(b.root - key.tonic), b.quality)}${one ? ` → ${numeral(mod(c.root - key.tonic), c.quality)}` : ''}。ルートが5度ずつ下がる、ジャズの基本パターンです。`, terms: ['twoFive'] });
      }
    }
    // 借用和音・モードの特徴
    const seen = new Set();
    chords.forEach((c, i) => {
      const s = mod(c.root - key.tonic);
      if (!c.noThird && !diatonic(c, key) && m.family === 'major' && key.mode === 'ionian') {
        const parallel = { tonic: key.tonic, mode: 'aeolian' };
        if (diatonic(c, parallel) && !seen.has('borrowed' + s)) {
          seen.add('borrowed' + s);
          ev.push({ bars: `${barIdx[i] + 1}小節目`, title: '借用和音', text: `${numeral(s, c.quality)} は ${tonicName(key.tonic, 'ionian')} マイナーから借りてきたコードです。メジャーの中に切なさや陰りが加わります。`, terms: ['borrowed'] });
        }
      }
    });
    const charOf = {
      dorian: { s: 5, q: 'M', text: 'マイナーなのにⅣがメジャー。これがドリアンの特徴音（長6度）です。', term: 'dorian' },
      mixolydian: { s: 10, q: 'M', text: 'メジャーなのに♭Ⅶが出てくる。これがミクソリディアンの特徴音（短7度）です。', term: 'mixolydian' },
      lydian: { s: 2, q: 'M', text: 'メジャーのⅡがメジャーコード。これがリディアンの特徴音（増4度）です。', term: 'lydian' },
      phrygian: { s: 1, q: 'M', text: 'ルートの半音上の♭Ⅱ。これがフリジアンの特徴音（短2度）です。', term: 'phrygian' },
    }[key.mode];
    if (charOf) {
      const i = chords.findIndex((c) => mod(c.root - key.tonic) === charOf.s && clsMatch(charOf.q, cls(c)));
      if (i >= 0) ev.push({ bars: `${barIdx[i] + 1}小節目`, title: `${MODE[key.mode].ja}らしさ`, text: charOf.text, terms: [charOf.term, 'mode'] });
    }
    const uniq = new Map();
    for (const e of ev) { const k = e.title + e.text; if (!uniq.has(k)) uniq.set(k, e); else uniq.get(k).bars += '、' + e.bars; }
    return [...uniq.values()];
  }

  // ---------- まとめ ----------
  // bars: [{root, quality, noThird} | null] (null = N.C.)
  function analyzeProgression(bars) {
    const barIdx = [], chords = [];
    bars.forEach((b, i) => {
      if (!b) return;
      const prev = chords[chords.length - 1];
      if (prev && prev.root === b.root && prev.quality === b.quality && prev.noThird === b.noThird) return; // 同じコードの連続はまとめる
      chords.push({ root: b.root, quality: b.quality, noThird: !!b.noThird });
      barIdx.push(i);
    });
    if (!chords.length) return null;

    const keys = detectKeys(chords);
    let key = keys[0];
    let named = findProgressions(chords, barIdx, key);
    if (!named.length) {
      // 判定キーでは見つからなくても、僅差の候補キーで名前のある進行になるならそちらを採る
      for (const k of keys.slice(1, 4)) {
        if (keys[0].score - k.score > 0.3) break;
        const alt = findProgressions(chords, barIdx, k);
        if (alt.some((p) => p.seq.length >= 3)) { key = k; named = alt; break; }
      }
    }
    const pick = named.find((p) => !p.wrap && p.seq.length >= 3);
    if (pick) {
      // 名前のある進行は、その進行を数える基準のキーで読むほうが分かりやすい
      const k = keys.find((x) => x.tonic === pick.refTonic && x.mode === pick.refMode);
      if (k && k !== key && keys[0].score - k.score <= 0.35) { key = k; named = findProgressions(chords, barIdx, key); }
    }
    keys.splice(keys.indexOf(key), 1); keys.unshift(key);
    const second = keys.find((k) => k !== key && !(k.tonic === key.tonic && k.mode === key.mode));
    const margin = key.score - second.score;
    let ambiguity = null;
    if (margin < 0.2) {
      ambiguity = {
        other: second,
        relative: second.parent === key.parent,
        text: second.parent === key.parent
          ? `${key.name} と ${second.name} は同じ7音を使う関係なので、どの音を中心に感じるかで決まります。進行が短いと、どちらとも取れることがよくあります。`
          : `${second.name} とも取れます。もう何小節か録ると、落ち着く場所がはっきりして判定しやすくなります。`,
        terms: second.parent === key.parent ? (MODE[second.mode].family !== MODE[key.mode].family && (key.mode === 'ionian' || key.mode === 'aeolian') && (second.mode === 'ionian' || second.mode === 'aeolian') ? ['relative'] : ['mode']) : ['key'],
      };
    }

    const nextRoot = bars.map((b, i) => {
      for (let j = 1; j <= bars.length; j++) { const nb = bars[(i + j) % bars.length]; if (nb && nb.root !== (b && b.root)) return nb.root; }
      return null;
    });
    const degrees = bars.map((b, i) => {
      if (!b) return null;
      const c = resolveThird({ root: b.root, quality: b.quality, noThird: !!b.noThird }, key);
      const s = mod(c.root - key.tonic);
      const dia = diatonic(c, key);
      let fn = functionOf(c, key);
      if (!dia && hasMajorThird(c) && nextRoot[i] !== null && mod(nextRoot[i] - c.root) === 5) fn = 'D';
      return {
        numeral: numeral(s, c.quality), fn, fnLabel: fn ? FN[fn].short : null,
        resolvedName: c.resolved ? SHARP_NAMES[c.root] + c.quality : null, diatonic: dia,
      };
    });

    const m = MODE[key.mode];
    const notes = scaleNotes(key.tonic, key.mode);
    const pentIv = m.family === 'major' ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10];
    const scale = {
      name: `${tonicName(key.tonic, key.mode)} ${key.mode === 'ionian' ? 'メジャー' : key.mode === 'aeolian' ? 'ナチュラルマイナー' : m.ja}スケール`,
      notes, tonic: key.tonic,
      pent: { name: `${tonicName(key.tonic, key.mode)} ${m.family === 'major' ? 'メジャー' : 'マイナー'}ペンタトニック`, pcs: pentIv.map((i) => mod(key.tonic + i)) },
      term: key.mode === 'ionian' ? 'ionian' : key.mode === 'aeolian' ? 'aeolian' : key.mode,
    };

    return {
      key: { ...key, mode: key.mode, modeJa: m.ja, modeEn: m.en, family: m.family },
      candidates: keys.slice(1, 4),
      ambiguity, degrees, scale,
      named,
      events: findEvents(chords, barIdx, key),
    };
  }

  // ---------- 用語集 ----------
  const GLOSSARY = {
    key: { title: 'キー（調）',
      short: '曲の「中心になる音」と「使う7つの音のセット」のことです。Cメジャーなら C（ド）が中心で、ドレミファソラシの7音を使います。',
      long: 'キーが分かると、どの音を弾けば外れないか、どのコードが自然につながるかが見えてきます。メジャーキーは明るく、マイナーキーは暗く聞こえるのが基本です。同じ7音でも、中心の音が変わると別のキーになります。',
      example: ['C', 'F', 'G7', 'C'], related: ['degree', 'relative', 'mode'] },
    degree: { title: 'ディグリー（度数）',
      short: 'キーの中心の音を「Ⅰ」として、コードのルートが何番目かをローマ数字で表したものです。Cメジャーなら C=Ⅰ、F=Ⅳ、G=Ⅴ。',
      long: 'コード名ではなく度数で覚えると、キーが変わっても同じ進行だと分かります。たとえば C-Am-F-G も G-Em-C-D も「Ⅰ-Ⅵm-Ⅳ-Ⅴ」です。キーにない音がルートのときは♭や♯を付けます（♭Ⅶ など）。ベースにとっては「ルートがキーの何番目か」なので、指板上の位置関係として覚えやすい考え方です。',
      example: ['C', 'Am', 'F', 'G', '|', 'G', 'Em', 'C', 'D'], related: ['key', 'function', 'diatonic'] },
    function: { title: 'コードの役割（機能）',
      short: 'コードには3つの役割があります。安定（トニック）、展開（サブドミナント）、緊張（ドミナント）です。',
      long: 'トニック（安定）: 落ち着く場所。Ⅰ。代わりにⅥm・Ⅲmも使えます。\nサブドミナント（展開）: 少し動き出す感じ。Ⅳ。代わりにⅡm。\nドミナント（緊張）: 緊張が高まり、トニックに戻りたくなる。Ⅴ・Ⅴ7。\n進行は基本的に 安定 → 展開 → 緊張 → 安定 と回ります。ポップスの多くは「離れて、高まって、戻る」の組み合わせです。',
      example: ['C', 'F', 'G7', 'C'], related: ['dominantMotion', 'degree'] },
    dominantMotion: { title: 'ドミナントモーション',
      short: 'Ⅴ7 → Ⅰ のように、緊張したコードが5度下の安定したコードへ解決する動きです。いちばん強い「戻ってきた感」を作ります。',
      long: 'G7 には B と F という不安定な2音（トライトーン）が入っていて、それぞれ半音動いて C と E に落ち着きたがります。これが解決感の正体です。ベースはルートが5度下がる（G→C）動きになり、もっとも力強いベースラインの基本形です。',
      example: ['G7', 'C', '|', 'G', 'C'], related: ['function', 'twoFive', 'secondaryDominant'] },
    twoFive: { title: 'ツーファイブ',
      short: 'Ⅱm7 → Ⅴ7 の組み合わせです。Ⅰに向かう前の「助走」で、ジャズでは最重要のパターンです。',
      long: '展開（Ⅱm7）→ 緊張（Ⅴ7）→ 安定（Ⅰ）と、ルートが5度ずつ下がっていきます。曲の途中でも、行きたいコードの前にツーファイブを置くと、そこへ自然に移動できます。',
      example: ['Dm7', 'G7', 'Cmaj7'], related: ['dominantMotion', 'seventh'] },
    secondaryDominant: { title: 'セカンダリードミナント',
      short: 'Ⅰ以外のコードに向けて、一時的にドミナントモーションを作るコードです。キーにない音が混ざるので、耳を引く色が付きます。',
      long: 'たとえば Cメジャーで Dm に行く前に A7 を置くと、A7 → Dm がドミナントモーションになり、Dm へ強く引き寄せられます。A7 に含まれる C#（ド♯）はキーにない音で、これが「おっ」と思わせる色になります。丸サ進行の Ⅲ7 もこれです。',
      example: ['C', 'A7', 'Dm', 'G7', 'C'], related: ['dominantMotion', 'diatonic'] },
    borrowed: { title: '借用和音（モーダルインターチェンジ）',
      short: '同じ中心音のマイナーキーからコードを「借りて」くることです。メジャーの曲に切なさや壮大さが加わります。',
      long: 'Cメジャーの曲で、Cマイナーのキーにある Fm、A♭、B♭ などを使うやり方です。特に Ⅳ → Ⅳm（F → Fm）は泣きの定番です。♭Ⅵ → ♭Ⅶ → Ⅰ（A♭ → B♭ → C）は、ロックやゲーム音楽で「勝利のファンファーレ」のように使われます。',
      example: ['C', 'F', 'Fm', 'C', '|', 'Ab', 'Bb', 'C'], related: ['diatonic', 'aeolian'] },
    relative: { title: '平行調',
      short: '同じ7音を使うメジャーキーとマイナーキーのペアです。CメジャーとAマイナーは、どちらもピアノの白鍵だけを使います。',
      long: '使う音が同じなので、短い進行だとどちらのキーか決められないことがよくあります。決め手は「どのコードで落ち着くか」です。C で終われば Cメジャー、Am で終われば Aマイナーに聞こえやすくなります。マイナーキーの曲では Ⅴ をメジャー（E や E7）にして、Ⅰm への解決を強めることがよくあります。',
      example: ['C', 'F', 'G', 'C', '|', 'Am', 'Dm', 'E7', 'Am'], related: ['key', 'mode'] },
    mode: { title: 'モード（教会旋法）',
      short: '同じ7音でも、どの音を中心にするかで響きが変わります。その中心の置き方の種類がモードです。',
      long: 'ドレミファソラシを「ド」から並べるとアイオニアン（＝メジャー）、「レ」からだとドリアン、「ミ」からフリジアン、「ファ」からリディアン、「ソ」からミクソリディアン、「ラ」からエオリアン（＝マイナー）。それぞれ明るさや色が違い、ジャンルの雰囲気を作ります。モードを決めるのは「どこに落ち着くか」と「そのモードだけの特徴音」です。',
      example: ['Dm', 'G', 'Dm', 'G'], related: ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian'] },
    ionian: { title: 'アイオニアン（メジャー）',
      short: '一般的なメジャースケールです。明るく安定した響きです。',
      long: 'C アイオニアン = ドレミファソラシ。ポップスの大半の基本になるモードです。',
      example: ['C', 'F', 'G', 'C'], related: ['mode', 'aeolian'] },
    dorian: { title: 'ドリアン',
      short: 'マイナーだけど暗くなりすぎない、少し明るくておしゃれなマイナーです。',
      long: 'ナチュラルマイナーの6番目の音を半音上げた形です（D ドリアン = レミファソラシド）。マイナーキーなのにⅣがメジャーコードになる（Dm に対して G）のが特徴です。ファンク、フュージョン、ロックのジャムで定番の響きです。',
      example: ['Dm7', 'G', 'Dm7', 'G'], related: ['mode', 'aeolian'] },
    phrygian: { title: 'フリジアン',
      short: '2番目の音がルートから半音しか離れていない、エキゾチックで重いマイナーです。',
      long: 'E フリジアン = ミファソラシドレ。ルートの半音上（♭Ⅱ）が特徴で、フラメンコやメタルのリフでよく聞く響きです。',
      example: ['Em', 'F', 'Em', 'F'], related: ['mode'] },
    lydian: { title: 'リディアン',
      short: '4番目の音が半音高い、浮遊感のあるメジャーです。',
      long: 'F リディアン = ファソラシドレミ。メジャーなのにⅡがメジャーコードになる（F → G）のが特徴です。映画音楽や夢見心地なサウンドで使われます。',
      example: ['F', 'G', 'F', 'G'], related: ['mode', 'ionian'] },
    mixolydian: { title: 'ミクソリディアン',
      short: '7番目の音が半音低い、少し土臭くロックなメジャーです。',
      long: 'G ミクソリディアン = ソラシドレミファ。メジャーなのに♭Ⅶがメジャーコードで出てくる（G → F）のが特徴です。ブルース、ロック、ファンクで多用されます。',
      example: ['G', 'F', 'C', 'G'], related: ['mode', 'ionian'] },
    aeolian: { title: 'エオリアン（ナチュラルマイナー）',
      short: '一般的なマイナースケールです。暗く切ない響きです。',
      long: 'A エオリアン = ラシドレミファソ。マイナーキーの基本形です。実際の曲では、Ⅴをメジャーにして解決感を強めることがよくあります（和声的短音階）。',
      example: ['Am', 'F', 'G', 'Am', '|', 'Am', 'Dm', 'E7', 'Am'], related: ['mode', 'relative', 'dorian'] },
    third: { title: '3度（長3度・短3度）',
      short: 'コードの明るい・暗いを決める音です。ルートから半音4つ上が長3度（メジャー）、3つ上が短3度（マイナー）。',
      long: 'C から E が長3度で C メジャー、C から E♭ が短3度で C マイナーです。ルートと5度しか弾かない小節は3度が鳴らないので、このアプリでは「C / Cm」のように両方を表示し、キーから見て自然な方を度数の欄に出しています。ラインに3度を1音入れるだけで、ベースがコードを語りはじめます。',
      example: ['C', 'Cm', 'C', 'Cm'], related: ['seventh'] },
    seventh: { title: 'セブンスコード',
      short: '3和音に、ルートから7番目の音を足した4和音です。響きが豊かになり、役割もはっきりします。',
      long: 'C7（ドミナントセブンス）は緊張感があり、次のコードへ進みたがります。Cmaj7（メジャーセブンス）は都会的で落ち着いた響き。Cm7（マイナーセブンス）はやわらかいマイナーです。ベースラインで7度を弾くと、コードの種類がはっきり伝わります。',
      example: ['C7', 'Cmaj7', 'Cm7'], related: ['third', 'dominantMotion'] },
    pentatonic: { title: 'ペンタトニックスケール',
      short: 'スケールから、ぶつかりやすい2音を抜いた5音のスケールです。どこを弾いても外れにくいのが特長です。',
      long: 'メジャーペンタは 1・2・3・5・6度、マイナーペンタは 1・♭3・4・5・♭7度。ベースのフィルやソロの第一歩に最適です。まずはルートから上下に弾いて、指板上の形を覚えましょう。',
      example: null, related: ['key'] },
    diatonic: { title: 'ダイアトニックコード',
      short: 'キーの7音だけで作れるコードです。Cメジャーなら C, Dm, Em, F, G, Am, Bm7♭5 の7つ。',
      long: 'ポップスの進行の多くは、この7つの組み合わせでできています。ここに含まれないコード（ノンダイアトニック）が出てきたら、セカンダリードミナントや借用和音など、意図的な色付けであることが多いです。',
      example: ['C', 'Dm', 'Em', 'F', 'G', 'Am'], related: ['secondaryDominant', 'borrowed'] },
  };

  const api = { MODES, QUALITY_IV, GLOSSARY, FN, analyzeProgression, parseChord, scaleNotes, keyName, numeral, chordPcs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Theory = api;
})(typeof window !== 'undefined' ? window : globalThis);
