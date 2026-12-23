/* Udtræk kørekurver fra Vejdirektoratets DWG (køremåde B, Lastvogn LV) til web/korekurver.json.
   Kør:  node korekurver.mjs LV_B.dwg ../brandplan/web/korekurver.json
   Kræver @mlightcad/libredwg-web (npm i @mlightcad/libredwg-web) i samme mappe – kun til dette værktøj, ikke i appen. */
import { Dwg_File_Type, LibreDwg } from '@mlightcad/libredwg-web';
import fs from 'fs';
const [, , SRC, OUT] = process.argv;
const lib = await LibreDwg.create('./node_modules/@mlightcad/libredwg-web/wasm/');
const db = lib.convert(lib.dwg_read_data(fs.readFileSync(SRC), Dwg_File_Type.DWG));
const BR = db.tables.BLOCK_RECORD.entries, B = n => BR.find(b => b.name === n);
const mm = (a, b) => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
const xf = (m, p) => [m[0]*p[0]+m[2]*p[1]+m[4], m[1]*p[0]+m[3]*p[1]+m[5]];
const F = [];
function walk(ents, m, tag, depth, col) {
  for (const e of ents) {
    const c = [0, 256, undefined, null].includes(e.colorIndex) ? col : e.colorIndex;
    if (e.type === 'INSERT') {
      const r = e.rotation || 0, sx = e.xScale || 1, sy = e.yScale || 1, b = B(e.name);
      if (b) walk(b.entities, mm(m, [Math.cos(r)*sx, Math.sin(r)*sx, -Math.sin(r)*sy, Math.cos(r)*sy, e.insertionPoint.x, e.insertionPoint.y]), depth ? tag : e.name, depth + 1, c);
    } else if (e.type === 'LWPOLYLINE') {
      if (e.vertices.some(v => v.bulge)) throw new Error('Buer (bulge) i polylinje understøttes ikke');
      F.push({ tag, c, dash: !!e.lineType, closed: !!(e.flag & 1), pts: e.vertices.map(v => xf(m, [v.x, v.y])) });
    } else if (e.type === 'LINE') {
      F.push({ tag, c, dash: !!e.lineType, pts: [xf(m, [e.startPoint.x, e.startPoint.y]), xf(m, [e.endPoint.x, e.endPoint.y])] });
    } else if (e.type === 'POLYLINE2D' || e.type === 'POLYLINE') {
      F.push({ tag, c, dash: !!e.lineType, closed: !!(e.flag & 1), pts: (e.vertices || []).map(v => xf(m, [v.x, v.y])) });
    } else if (/TEXT/.test(e.type)) F.push({ tag, c, text: e.text, pts: [xf(m, [e.insertionPoint.x, e.insertionPoint.y])] });
  }
}
const ins = db.entities.find(e => e.type === 'INSERT');
walk(B(ins.name).entities, [1, 0, 0, 1, 0, 0], 'top', 0, 7);
const d = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
// køretøjet i startstilling: rød omrids-polylinje + gule hjul i samme indsættelse
const tags = [...new Set(F.map(o => o.tag))].filter(t => t !== 'top');
const vehTag = tags.find(t => F.some(o => o.tag === t && o.c === 1 && o.pts.length >= 4 && !o.text) && F.filter(o => o.tag === t && o.c === 2 && !o.text).length >= 6);
const vehF = F.filter(o => o.tag === vehTag && !o.text);
const body = vehF.find(o => o.c === 1).pts, wheels = vehF.filter(o => o.c !== 1).map(o => o.pts);
const xs = body.map(p => p[0]), ys = body.map(p => p[1]);
const xF = Math.min(...xs), xR = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), yc = (y0 + y1) / 2;
const L = +(xR - xF).toFixed(3), W = +(y1 - y0).toFixed(3);
const T = p => [+(p[0] - xF).toFixed(3), +(-(p[1] - yc)).toFixed(3)];   // lokal: m, origo = forende midt, y nedad
const pls = F.map((o, i) => Object.assign({ i }, o)).filter(o => o.tag === 'top' && !o.text && o.pts.length > 1);
const approach = pls.filter(o => Math.min(...o.pts.map(p => p[0])) > xR - .05);   // tilkørsel bag køretøjet
const turn = pls.filter(o => !approach.includes(o));
// hvert stykke kædes bagud til det stykke, det udspringer af, indtil en rod på køretøjet
function segD(pt, o) { let best = 1e9; for (let k = 1; k < o.pts.length; k++) { const a = o.pts[k-1], b = o.pts[k], ab = [b[0]-a[0], b[1]-a[1]], l2 = ab[0]**2 + ab[1]**2 || 1, t = Math.max(0, Math.min(1, ((pt[0]-a[0])*ab[0] + (pt[1]-a[1])*ab[1]) / l2)); best = Math.min(best, d(pt, [a[0]+ab[0]*t, a[1]+ab[1]*t])); } return best; }
function onPoly(pt, o) { for (let k = 1; k < o.pts.length; k++) { const a = o.pts[k-1], b = o.pts[k], ab = [b[0]-a[0], b[1]-a[1]], l2 = ab[0]**2 + ab[1]**2 || 1, t = Math.max(0, Math.min(1, ((pt[0]-a[0])*ab[0] + (pt[1]-a[1])*ab[1]) / l2)); if (d(pt, [a[0]+ab[0]*t, a[1]+ab[1]*t]) < .02) return k; } return 0; }
const gaps = [];
function chain(o, guard = 0) {
  const s = o.pts[0];
  const par = turn.find(q => q !== o && q.c % 2 === o.c % 2 && q.dash === o.dash && d(q.pts[0], s) > .02 && onPoly(s, q));
  const onVeh = s[0] > xF - .1 && s[0] < xR + .1 && s[1] > y0 - .1 && s[1] < y1 + .1;
  if (!par && !onVeh && guard < 6) {
    // hul i tegningen: fortsæt fra det punkt på en søsterkurve, hvor retningen passer med dette stykkes start
    const h0 = Math.atan2(o.pts[1][1] - s[1], o.pts[1][0] - s[0]);
    let best = null;
    for (const q of turn) {
      if (q === o || q.c % 2 !== o.c % 2 || q.dash !== o.dash || segD(s, q) > .5) continue;
      for (let k = 1; k < q.pts.length; k++) {
        const a = q.pts[k - 1], b = q.pts[k], dd = d(b, s); if (dd > 3) continue;
        let da = Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0]) - h0); da = Math.min(da, 2 * Math.PI - da);
        const toS = Math.atan2(s[1] - b[1], s[0] - b[0]); let db = Math.abs(toS - h0); db = Math.min(db, 2 * Math.PI - db);
        const score = da + db; if (!best || score < best.score) best = { q, k, score, gap: dd };
      }
    }
    if (best) { gaps.push({ fra: best.q.pts[best.k].map(v => +v.toFixed(2)), til: s.map(v => +v.toFixed(2)), m: +best.gap.toFixed(2) });
      return chain(Object.assign({}, best.q, { pts: best.q.pts.slice(0, best.k + 1) }), guard + 1).concat(o.pts); }
  }
  if (!par || guard > 6) return o.pts;
  const k = onPoly(s, par), pre = chain(Object.assign({}, par, { pts: par.pts.slice(0, k).concat([s]) }), guard + 1);
  return pre.concat(o.pts.slice(1));
}
const leaves = turn.filter(o => !turn.some(q => q !== o && d(q.pts[0], o.pts[o.pts.length - 1]) < .02));
const kind = pts => { const s = pts[0], outer = Math.abs(s[1] - y0) < Math.abs(s[1] - y1); return (pts === null ? '' : '') + (outer ? 'o' : 'i'); };
const groups = []; let cur = null;
for (const o of leaves) {
  const pts = chain(o), sp = o.dash ? 's' : 'a', key = sp + kind(pts);
  if (!cur || cur[key]) { cur = {}; groups.push(cur); }
  // tilkørslen lægges foran: lige linje fra x = bagende-tilkørsel til roden
  const ax = Math.max(...approach.flatMap(q => q.pts.map(p => p[0])));
  cur[key] = [[ax, pts[0][1]], ...pts];
}
const heading = p => { const a = p[p.length - 2], b = p[p.length - 1]; return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; };
function dp(p, tol) { if (p.length < 3) return p; let mi = 0, md = 0; const a = p[0], b = p[p.length - 1];
  for (let i = 1; i < p.length - 1; i++) { const q = p[i], l = d(a, b) || 1, dd = Math.abs((b[0]-a[0])*(a[1]-q[1]) - (a[0]-q[0])*(b[1]-a[1])) / l; if (dd > md) { md = dd; mi = i; } }
  return md > tol ? dp(p.slice(0, mi + 1), tol).slice(0, -1).concat(dp(p.slice(mi), tol)) : [a, b]; }
const TILLAEG = .3;
/* parallelforskydning af polylinje i lokale koordinater (y nedad). + = venstre for kørselsretningen = ydersiden ved højresving */
function offset(p, dd) {
  const n = i => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
  return p.map((q, i) => { const v = n(i); return [+(q[0] + v[0] * dd).toFixed(3), +(q[1] + v[1] * dd).toFixed(3)]; });
}
const curves = groups.map(g => {
  if (!(g.ao && g.ai && g.so && g.si)) throw new Error('Ufuldstændig gruppe: ' + Object.keys(g));
  const deg = Math.round(((180 - heading(g.so)) % 360 + 360) % 360 / 18) * 18 || 180;
  const o = { id: 'lv-b-' + deg, deg, gon: Math.round(deg / .9) };
  ['ao', 'ai', 'so', 'si'].forEach(k => o[k] = dp(g[k], .004).map(T));
  // arealtillæg 0,3 m (vejreglerne): ydre arealbehov flyttes udad, indre indad
  o.ao3 = offset(o.ao, TILLAEG); o.ai3 = offset(o.ai, -TILLAEG);
  return o;
}).sort((a, b) => a.deg - b.deg);
const labels = F.filter(o => o.text).map(o => o.text.replace(/\\P/g, ' '));
const out = {
  tillaeg: TILLAEG,
  kilde: 'Vejdirektoratet, kørekurver, køremåde B, Lastvogn (LV), fil ' + SRC.split('/').pop(),
  krav: 'BR18 vejledning kap. 5 (V5-K5), afsnit 5.2.2.2 Svingarealer',
  koeretoej: 'LV 12 m', L, W,
  body: body.map(T), wheels: wheels.map(w => w.map(T)),
  curves
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log('Køretøj', L, '×', W, 'm. Vinkler:', curves.map(c => c.deg + '° (' + c.gon + ' g)').join(', '));
console.log('Huller lukket i tegningen:', JSON.stringify(gaps));
console.log('Tekster på arket:', labels.join(' | '));
console.log('Punkter i alt:', curves.reduce((s, c) => s + c.ao.length + c.ai.length + c.so.length + c.si.length, 0), 'bytes', fs.statSync(OUT).size);
