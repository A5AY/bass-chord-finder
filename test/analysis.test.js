const A = require('../analysis.js');
const fs = 48000, bpm = 100, beats = 4, beatDur = 60/bpm, barDur = beatDur*beats;
const m = n => ({C1:24,'C#1':25,D1:26,E1:28,F1:29,G1:31,A1:33,B1:35,C2:36,D2:38,E2:40,F2:41,G2:43,A2:45,B2:47})[n];
const bars = [
  ['C2','E2','G2','E2'],   // C
  ['A1','C2','E2','C2'],   // Am
  ['F1','A1','C2','A1'],   // F
  ['G1','B1','D2','F2'],   // G7
  ['C2','G2','C2','G2'],   // C(3度なし)
  ['E1','E1','B1','E1'],   // E(3度なし) 開放E
  ['D2','F2','A2','C2'],   // Dm7
  ['A1','B1','C2','E2'],   // Am + 経過音
];
const lead = 0.5, total = lead + bars.length*barDur + 0.5;
const x = new Float32Array(Math.ceil(total*fs));
bars.forEach((bar,bi)=>bar.forEach((n,k)=>{
  const f0 = 440*Math.pow(2,(m(n)-69)/12), t0 = lead + bi*barDur + k*beatDur + 0.01, dur = beatDur*0.9;
  const s0 = Math.floor(t0*fs);
  for (let i=0;i<dur*fs;i++){ const t=i/fs; const env=Math.min(1,t/0.005)*Math.exp(-t*2.5)*Math.min(1,(dur-t)/0.01);
    let v=0; for(let h=1;h<=10;h++) v+=Math.sin(2*Math.PI*f0*h*t)/h; x[s0+i]+=0.25*env*v + (Math.random()-0.5)*0.002; }
}));
const t = Date.now();
const p = A.detectPitches(x, fs);
const r = A.analyzeBars(p, lead, barDur, beats, bars.length);
console.log('analysis ms', Date.now()-t);
r.forEach(b=>console.log(b.bar, (b.best.altName? b.best.name+' / '+b.best.altName : b.best.name).padEnd(10), b.notes.join(' ').padEnd(16), 'others:', b.candidates.map(c=>c.name).join(',')));
