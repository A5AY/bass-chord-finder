const T = require('../theory.js');
const bar = (s) => { if (s === '-') return null; const nt = s.endsWith('?'); const c = T.parseChord(nt ? s.slice(0, -1) : s); return { ...c, noThird: nt }; };
const cases = [
  ['C Am F G7', 'C メジャー', ['fifties']],
  ['Am F C G', null, []],
  ['Dm7 G7 Dm7 G7', 'D ドリアン', []],
  ['Am D Am D', 'A ドリアン', ['dorianVamp']],
  ['G F C G', 'G ミクソリディアン', ['mixoLoop']],
  ['Am G F E', 'A マイナー', ['andalusian']],
  ['F G Em Am', null, ['oudou']],
  ['Am F G C', null, ['komuro']],
  ['C G Am Em F C F G', 'C メジャー', ['canon']],
  ['Fmaj7 E7 Am7 C7', 'C メジャー', ['marusa']],
  ['Dm7 G7 Cmaj7 Cmaj7', 'C メジャー', ['iiVI']],
  ['E A B E', 'E メジャー', []],
  ['C? Am F G', 'C メジャー', ['fifties']],
  ['C F Fm C', 'C メジャー', []],
  ['C A7 Dm G7', 'C メジャー', ['rhythm']],
];
let fail = 0;
for (const [prog, wantKey, wantNamed] of cases) {
  const r = T.analyzeProgression(prog.split(' ').map(bar));
  const named = r.named.map((n) => n.id);
  const okKey = !wantKey || r.key.name === wantKey;
  const okNamed = wantNamed.every((id) => named.includes(id));
  if (!okKey || !okNamed) fail++;
  console.log(`${okKey && okNamed ? 'ok  ' : 'FAIL'} ${prog.padEnd(20)} key=${r.key.name}${r.ambiguity ? ` (or ${r.ambiguity.other.name})` : ''}`);
  console.log(`      deg=${r.degrees.map((d) => d ? d.numeral + '/' + d.fnLabel + (d.resolvedName ? '[' + d.resolvedName + ']' : '') : '-').join(' ')}`);
  console.log(`      named=${named.join(',') || '-'} events=${r.events.map((e) => e.title + '@' + e.bars).join(' | ') || '-'}`);
  console.log(`      scale=${r.scale.name}: ${r.scale.notes.map((n) => n.name).join(' ')}`);
}
process.exit(fail ? 1 : 0);
