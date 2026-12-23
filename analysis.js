// ベース録音 → 音程検出(YIN) → 小節ごとのコード推定
// ブラウザ(window.BassAnalysis)と Node(require) の両方で使える純粋関数のみ。
(function (root) {
  'use strict';

  const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  function noteName(midi) {
    return NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  }

  // RBJ biquad lowpass (Q = 0.707)
  function lowpass(x, fs, fc) {
    const w0 = (2 * Math.PI * fc) / fs;
    const cos = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
    const a0 = 1 + alpha;
    const b0 = (1 - cos) / 2 / a0, b1 = (1 - cos) / a0, b2 = b0;
    const a1 = (-2 * cos) / a0, a2 = (1 - alpha) / a0;
    const y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let n = 0; n < x.length; n++) {
      const v = b0 * x[n] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[n]; y2 = y1; y1 = v; y[n] = v;
    }
    return y;
  }

  // ベース帯域だけ残して約12kHzに間引く(YINの計算量削減)
  function downsample(x, fs) {
    const factor = Math.max(1, Math.round(fs / 12000));
    if (factor === 1) return { data: x, fs };
    const y = lowpass(lowpass(x, fs, 1000), fs, 1000);
    const out = new Float32Array(Math.floor(y.length / factor));
    for (let i = 0; i < out.length; i++) out[i] = y[i * factor];
    return { data: out, fs: fs / factor };
  }

  function yin(y, s0, W, tauMin, tauMax, thr, d, dp) {
    for (let tau = 1; tau <= tauMax; tau++) {
      let s = 0;
      for (let j = 0; j < W; j++) {
        const diff = y[s0 + j] - y[s0 + j + tau];
        s += diff * diff;
      }
      d[tau] = s;
    }
    dp[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      running += d[tau];
      dp[tau] = running > 0 ? (d[tau] * tau) / running : 1;
    }
    let tau = -1;
    for (let t = tauMin; t < tauMax; t++) {
      if (dp[t] < thr) {
        while (t + 1 < tauMax && dp[t + 1] < dp[t]) t++;
        tau = t;
        break;
      }
    }
    if (tau < 0) {
      // 減衰中など明瞭度が低い区間: 全体最小が十分低ければ採用
      let best = tauMin;
      for (let t = tauMin; t < tauMax; t++) if (dp[t] < dp[best]) best = t;
      if (dp[best] < 0.3) tau = best; else return null;
    }
    let shift = 0;
    if (tau > 1 && tau < tauMax) {
      const a = dp[tau - 1], b = dp[tau], c = dp[tau + 1];
      const den = a - 2 * b + c;
      if (den !== 0) shift = (a - c) / (2 * den);
      if (Math.abs(shift) > 1) shift = 0;
    }
    return { tau: tau + shift, clarity: 1 - dp[tau] };
  }

  // 戻り値 frames: [{t(秒, サンプル先頭基準), midi|null, freq, rms}]
  function detectPitches(x, fs, opt) {
    opt = opt || {};
    const fmin = opt.fmin || 28, fmax = opt.fmax || 450, thr = opt.threshold || 0.15;
    const ds = downsample(x, fs);
    const y = ds.data, f = ds.fs;
    const tauMax = Math.ceil(f / fmin);
    const tauMin = Math.max(2, Math.floor(f / fmax));
    const W = tauMax;
    const hop = Math.max(1, Math.round(f * 0.012));
    const n = Math.max(0, Math.floor((y.length - W - tauMax - 2) / hop) + 1);

    const rms = new Float32Array(n);
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const s0 = i * hop;
      let s = 0;
      for (let j = 0; j < W; j++) s += y[s0 + j] * y[s0 + j];
      rms[i] = Math.sqrt(s / W);
      if (rms[i] > peak) peak = rms[i];
    }
    const gate = Math.max(0.002, peak * 0.07);

    const d = new Float64Array(tauMax + 2), dp = new Float64Array(tauMax + 2);
    const raw = [];
    for (let i = 0; i < n; i++) {
      const s0 = i * hop;
      const t = (s0 + W / 2) / f;
      let midi = null, freq = 0;
      if (rms[i] >= gate) {
        const r = yin(y, s0, W, tauMin, tauMax, thr, d, dp);
        if (r) {
          freq = f / r.tau;
          if (freq >= fmin && freq <= fmax) midi = Math.round(69 + 12 * Math.log2(freq / 440));
        }
      }
      raw.push({ t, midi, freq, rms: rms[i] });
    }

    // 5フレームのメディアンで単発の誤検出を除去
    const frames = raw.map((fr, i) => {
      const win = [];
      for (let k = i - 2; k <= i + 2; k++) if (raw[k] && raw[k].midi !== null) win.push(raw[k].midi);
      let m = null;
      if (fr.midi !== null && win.length >= 3) {
        win.sort((a, b) => a - b);
        m = win[Math.floor(win.length / 2)];
      }
      return { t: fr.t, midi: m, freq: fr.freq, rms: fr.rms };
    });
    return { frames, hopSec: hop / f };
  }

  function segmentNotes(frames, hopSec) {
    const notes = [];
    let cur = null;
    const flush = () => { if (cur && cur.count >= 3) notes.push({ midi: cur.midi, t0: cur.t0, t1: cur.t1 }); cur = null; };
    for (const fr of frames) {
      if (fr.midi === null) { flush(); continue; }
      if (cur && cur.midi === fr.midi) { cur.t1 = fr.t + hopSec; cur.count++; }
      else { flush(); cur = { midi: fr.midi, t0: fr.t, t1: fr.t + hopSec, count: 1 }; }
    }
    flush();
    return notes;
  }

  const QUALITIES = [
    { q: '', iv: [0, 4, 7], prior: 0 },
    { q: 'm', iv: [0, 3, 7], prior: 0 },
    { q: '7', iv: [0, 4, 7, 10], prior: -0.02 },
    { q: 'maj7', iv: [0, 4, 7, 11], prior: -0.02 },
    { q: 'm7', iv: [0, 3, 7, 10], prior: -0.02 },
    { q: 'm7b5', iv: [0, 3, 6, 10], prior: -0.04 },
    { q: 'dim', iv: [0, 3, 6], prior: -0.05 },
    { q: 'aug', iv: [0, 4, 8], prior: -0.06 },
    { q: 'sus4', iv: [0, 5, 7], prior: -0.05 },
  ];
  const PRESENT = 0.04;
  const THIRD_SWAP = { '': 'm', m: '', '7': 'm7', m7: '7' };

  // hist: 12音の重み, rootEv: 12音のルートらしさ(0..1)
  function estimateChord(hist, rootEv) {
    const total = hist.reduce((a, b) => a + b, 0);
    if (total <= 0) return { candidates: [], best: null };
    const h = hist.map((v) => v / total);
    const cands = [];
    for (let r = 0; r < 12; r++) {
      for (const Q of QUALITIES) {
        let inT = 0, pen = 0;
        for (const i of Q.iv) {
          const v = h[(r + i) % 12];
          inT += v;
          if (v < PRESENT) pen += i === 0 ? 0.2 : (i === 3 || i === 4) ? 0.03 : i === 7 ? 0.02 : 0.15;
        }
        const score = inT - 1.2 * (1 - inT) - pen + Q.prior + 0.35 * (rootEv[r] || 0);
        cands.push({ root: r, quality: Q.q, iv: Q.iv, name: NOTE_NAMES[r] + Q.q, score });
      }
    }
    cands.sort((a, b) => b.score - a.score);
    const best = cands[0];
    const third = best.iv.includes(3) || best.iv.includes(4);
    const noThird = third && h[(best.root + 3) % 12] < PRESENT && h[(best.root + 4) % 12] < PRESENT;
    best.noThird = noThird;
    if (noThird && THIRD_SWAP[best.quality] !== undefined) {
      best.altName = NOTE_NAMES[best.root] + THIRD_SWAP[best.quality];
    }
    // 3度なしで同点になる相方は候補一覧から外す
    const others = cands.slice(1).filter((c) => !(noThird && c.name === best.altName)).slice(0, 3);
    return { best, candidates: others };
  }

  // downbeat: 1小節目頭の時刻(サンプル先頭基準, 秒)
  function analyzeBars(pitch, downbeat, barDur, beatsPerBar, nBars) {
    const { frames, hopSec } = pitch;
    const notes = segmentNotes(frames, hopSec);
    const beatDur = barDur / beatsPerBar;
    const accentWin = Math.min(0.15, beatDur * 0.4);
    const results = [];
    for (let b = 0; b < nBars; b++) {
      const bs = downbeat + b * barDur, be = bs + barDur;
      const hist = new Array(12).fill(0);
      const beat1 = new Array(12).fill(0);
      for (const fr of frames) {
        if (fr.midi === null) continue;
        if (fr.t >= bs - 0.03 && fr.t < bs + 0.2) beat1[fr.midi % 12]++;
        if (fr.t < bs || fr.t >= be) continue;
        const rel = fr.t - bs;
        const k = Math.floor(rel / beatDur);
        let w = 1;
        if (rel - k * beatDur < accentWin) w *= k === 0 ? 3 : 2;
        hist[fr.midi % 12] += w;
      }
      const barNotes = notes
        .map((n) => ({ ...n, a: Math.max(n.t0, bs), z: Math.min(n.t1, be) }))
        .filter((n) => n.z - n.a >= 0.04);
      const seq = [];
      for (const n of barNotes) if (!seq.length || seq[seq.length - 1] !== n.midi) seq.push(n.midi);

      const rootEv = new Array(12).fill(0);
      const b1max = Math.max(...beat1);
      if (b1max > 0) rootEv[beat1.indexOf(b1max)] += 0.6;
      const solid = barNotes.filter((n) => n.z - n.a >= 0.06);
      if (solid.length) rootEv[Math.min(...solid.map((n) => n.midi)) % 12] += 0.4;

      const est = estimateChord(hist, rootEv);
      results.push({ bar: b + 1, notes: seq.map(noteName), noteMidis: seq, hist, ...est });
    }
    return results;
  }

  const api = { NOTE_NAMES, noteName, detectPitches, segmentNotes, estimateChord, analyzeBars };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BassAnalysis = api;
})(typeof window !== 'undefined' ? window : globalThis);
