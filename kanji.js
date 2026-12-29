// かな漢字変換。Mozcの公開辞書(軽量化したもの)を使い、すべて端末内で処理する
const Kanji = (() => {
  let map = null, conn = null, N = 0, noun = 0, keys = null;
  const cache = new Map();
  function init(text, bytes) {
    const lines = text.split('\n');
    [N, noun] = lines[0].split(' ').map(Number);
    map = new Map(); keys = [];
    for (let i = 1; i < lines.length; i++) {
      const t = lines[i].indexOf('\t'), k = lines[i].slice(0, t);
      map.set(k, lines[i]); keys.push(k);
    }
    conn = bytes;
  }
  function look(r) {
    let e = cache.get(r);
    if (e) return e;
    const l = map.get(r);
    e = !l ? [] : l.split('\t').slice(1).map(x => {
      const [s, a, b, c] = x.split('|'), lid = parseInt(a, 36);
      return { s: s || r, r, lid, rid: b ? parseInt(b, 36) : lid, c: parseInt(c, 36) };
    });
    if (cache.size > 4000) cache.clear();
    cache.set(r, e);
    return e;
  }
  const link = (l, r) => conn[l * N + r];
  // 全体の変換候補を良い順に返す
  function nbest(yomi, want) {
    const L = yomi.length, ends = Array.from({ length: L + 1 }, () => []);
    const bos = { s: '', r: '', lid: 0, rid: 0, c: 0, f: 0, at: 0 };
    ends[0].push(bos);
    for (let i = 0; i < L; i++) {
      if (!ends[i].length) continue;
      for (let j = i + 1; j <= Math.min(L, i + 12); j++) {
        const r = yomi.slice(i, j);
        let es = look(r);
        if (j === i + 1) es = es.concat({ s: r, r, lid: noun, rid: noun, c: 200 });
        for (const e of es) {
          let f = Infinity;
          for (const p of ends[i]) { const v = p.f + link(p.rid, e.lid); if (v < f) f = v; }
          ends[j].push({ s: e.s, r: e.r, lid: e.lid, rid: e.rid, c: e.c, f: f + e.c, at: i });
        }
      }
    }
    // 後ろから前へ、見込みの良い順にたどる(A*)
    const open = ends[L].map(n => ({ n, g: link(n.rid, 0), h: n.f + link(n.rid, 0), next: null }));
    const out = [], seen = new Set();
    for (let k = 0; k < 1500 && open.length && out.length < want; k++) {
      let b = 0;
      for (let i = 1; i < open.length; i++) if (open[i].h < open[b].h) b = i;
      const q = open[b]; open[b] = open[open.length - 1]; open.pop();
      if (q.n.at === 0) {
        let s = '', w = [];
        for (let p = q; p; p = p.next) { s += p.n.s; w.push(p.n); }
        if (!seen.has(s)) { seen.add(s); out.push({ s, n: L, cost: q.h, words: w }); }
        continue;
      }
      const lim = [];
      for (const p of ends[q.n.at]) lim.push({ n: p, g: q.g + q.n.c + link(p.rid, q.n.lid), next: q });
      for (const o of lim) o.h = o.g + o.n.f;
      lim.sort((x, y) => x.h - y.h);
      open.push(...lim.slice(0, 12));
    }
    return out;
  }
  const kata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
  // 読みが前方一致する語(入力途中の予測)
  function predict(yomi, want) {
    if (yomi.length < 2) return [];
    let a = 0, b = keys.length;
    while (a < b) { const m = (a + b) >> 1; keys[m] < yomi ? a = m + 1 : b = m; }
    const hit = [];
    for (let i = a; i < keys.length && i < a + 1500 && keys[i].startsWith(yomi); i++) {
      if (keys[i] === yomi) continue;
      const e = look(keys[i])[0];
      if (e) hit.push({ s: e.s, n: yomi.length, cost: e.c + (keys[i].length - yomi.length) * 6 });
    }
    return hit.sort((x, y) => x.cost - y.cost).slice(0, want);
  }
  // 候補の一覧。n は、読みの先頭から何文字ぶんを確定するか
  function candidates(yomi) {
    const out = [], seen = new Set();
    const add = (s, n) => { const k = s + '/' + n; if (s && !seen.has(k)) { seen.add(k); out.push({ s, n }); } };
    const L = yomi.length;
    if (map) {
      const best = nbest(yomi, 6);
      best.slice(0, 3).forEach(b => add(b.s, L));
      if (L <= 12) look(yomi).slice(0, 5).forEach(e => add(e.s, L));
      predict(yomi, 3).forEach(p => add(p.s, L));
      best.slice(3).forEach(b => add(b.s, L));
      add(yomi, L); add(kata(yomi), L);
      if (L <= 12) look(yomi).forEach(e => add(e.s, L));
      if (best[0]) {                    // 先頭の文節だけを直すための候補
        const w = best[0].words;
        for (let k = Math.min(3, w.length - 1); k > 0; k--) {
          const h = w.slice(0, k);
          add(h.map(x => x.s).join(''), h.reduce((t, x) => t + x.r.length, 0));
        }
        if (w.length > 1) look(w[0].r).slice(0, 12).forEach(e => add(e.s, w[0].r.length));
      }
    } else { add(yomi, L); add(kata(yomi), L); }
    return out;
  }
  return { init, candidates, get ready() { return !!map; } };
})();
if (typeof module !== 'undefined') module.exports = Kanji;
