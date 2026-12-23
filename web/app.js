'use strict';
/* =========================================================================
   Brandr Brandplan 0.2
   Koordinater: "pu" = PDF-punkter i den viste side (pdf.js viewport scale 1,
   y nedad). Verdensmål (m) omregnes med sidens kalibrering ptPerM.
   Papirmål (mm) omregnes med MM = 72/25.4.
   ========================================================================= */
const APPV = 'Brandr Brandplan __VERSION__';  // indsættes af tools/build.py fra package.json
const MM = 72 / 25.4;
const PPM100 = 1000 / 100 * MM;          // pu pr. meter ved 1:100
const M13 = 25.4 / 72 / 1000 * 100;      // 1 pt i bilag 13a (1:100) = 0,03528 m
const FONT = 'Helvetica, Arial, sans-serif';
const SYM = JSON.parse(document.getElementById('symdata').textContent);
const SYMBYID = Object.fromEntries(SYM.map(s => [s.id, s]));
SYM.forEach(s => { if (s.paths.some(p => p.d.includes('2.15 2.15h24.64v6.99'))) s.tf = [2.15, 2.15, 26.79, 9.14]; });
const CUSTOM_CAT = 'Brandr-symboler';

const DOOR_FIXED = { s00: '1', s01: '2', s02: '3' };
/* Dørklassifikationer til nr. 4 og op (forslag i feltet; bilag 13, 2.2). Kan altid skrives frit eller bygges med Byg… */
const DOOR_PRESETS = [
  'Dør klasse CS200 [selvlukkende røgtæt dør]', 'Dør EI2 30-C [BD-dør 30]', 'Dør EI2 60-C / A2-s1,d0 [BS-dør 60]', 'Dør EI2 60 / A2-s1,d0 [BS-dør 60 M]', 'Dør EI2 120-C / A2-s1,d0 [BS-dør 120]',
  'Dør EI2 60-C-S200 / A2-s1,d0 [BS-dør 60]', 'Dør EI2 30-C-S200 [BD-dør 30]', 'Dør EI2 30-C-Sa [BD-dør 30]', 'Dør EI2 60-C-Sa [BD-dør 60]',
  'Dør EI 60', 'Dør EI 60 / A2-s1,d0', 'Dør EI 30', 'Dør E 30', 'Dør E 30-C', 'Dør E 60-C', 'Dør EW 30-C',
  'Skydedør EI2 30-C [BD-dør 30]', 'Skydedør EI2 60-C / A2-s1,d0 [BS-dør 60]', 'Skydeport EI2 60-C / A2-s1,d0 [BS-port 60]', 'Port EI2 60-C / A2-s1,d0 [BS-port 60]',
  'Lem EI2 60-C [BD-lem 60]', 'Lem EI2 60-C / A2-s1,d0 [BS-lem 60]', 'Elevatordør EI 30 iht. DS/EN 81-58', 'Elevatordør E 30 iht. DS/EN 81-58',
  'Røgkontrolspjæld EI 60 iht. DS/EN 12101-8',
];
/* Byg en klassifikation: Dør EI2 60-C-S200 / A2-s1,d0 [BS-dør 60]. Den danske betegnelse ([BD-dør 30], [BS-port 60], M = ikke selvlukkende) gives kun for EI-klasser. */
function doorText(o) {
  if (o.kl === 'CS') return `${o.type} klasse C${o.s || 'S200'} [selvlukkende røgtæt dør]`;   // kun røg, ingen brandmodstand (vejl. kap. 2, tabel 2.5)
  const cls = `${o.kl} ${o.min}` + [o.c, o.s].filter(Boolean).map(x => '-' + x).join('');
  let t = `${o.type} ${cls}`; if (o.a2) t += ' / A2-s1,d0';
  if (o.dk && /^EI/.test(o.kl)) { const kind = /port/i.test(o.type) ? 'port' : /lem/i.test(o.type) ? 'lem' : 'dør'; t += ` [${o.a2 ? 'BS' : 'BD'}-${kind} ${o.min}${o.c ? '' : ' M'}]`; }
  if (o.type === 'Elevatordør') t += ' iht. DS/EN 81-58';
  if (o.type === 'Røgkontrolspjæld') t += ' iht. DS/EN 12101-8';
  return t;
}
function doorDialog(n, cur, done) {
  const sel = (id, label, v, opts) => selectField(id, label, v, opts.map(o => Array.isArray(o) ? o : [o, o || '–']));
  const md = modal(`<div class="card"><h3>Klassifikation for dør nr. ${esc(String(n))}</h3>
    <div class="row2">${sel('dd-type', 'Type', 'Dør', ['Dør', 'Gående dør', 'Skydedør', 'Port', 'Skydeport', 'Lem', 'Elevatordør', 'Røgkontrolspjæld'])}${sel('dd-kl', 'Klasse', 'EI2', ['EI2', 'EI1', 'EI', 'EW', 'E', ['CS', 'Kun røgtæt (CS200)']])}</div>
    <div class="row2">${sel('dd-min', 'Minutter', '60', ['15', '20', '30', '45', '60', '90', '120'])}${sel('dd-c', 'Selvlukkende', 'C', [['', 'Nej'], ['C', 'C'], ['C5', 'C5']])}</div>
    <div class="row2">${sel('dd-s', 'Røgtæthed', '', [['', 'Nej'], ['Sa', 'Sa'], ['S200', 'S200']])}<div class="f"><span>&nbsp;</span><label class="chk"><input type="checkbox" id="dd-a2"> A2-s1,d0 (sektion)</label></div></div>
    <label class="chk"><input type="checkbox" id="dd-dk" checked> Dansk betegnelse i firkantet parentes ([BD-dør 30], [BS-dør 60])</label>
    ${field('dd-out', 'Tekst i signaturforklaringen', cur || '')}
    <p class="muted sm">Teksten kan rettes frit, før du gemmer.</p>
    <div class="acts"><button class="btn" id="dd-x">Annullér</button><span style="flex:1"></span><button class="btn primary" id="dd-ok">Brug</button></div></div>`);
  const v = id => md.querySelector('#' + id), upd = () => { v('dd-out').value = doorText({ type: v('dd-type').value, kl: v('dd-kl').value, min: v('dd-min').value, c: v('dd-c').value, s: v('dd-s').value, a2: v('dd-a2').checked, dk: v('dd-dk').checked }); };
  ['dd-type', 'dd-kl', 'dd-min', 'dd-c', 'dd-s', 'dd-a2', 'dd-dk'].forEach(id => v(id).addEventListener('change', upd));
  if (!cur) upd();
  v('dd-x').onclick = closeModal;
  v('dd-ok').onclick = () => { const t = v('dd-out').value.trim(); closeModal(); done(t); };
}
function doorPresetList() { if (!document.getElementById('doorPresets')) document.body.insertAdjacentHTML('beforeend', `<datalist id="doorPresets">${DOOR_PRESETS.map(t => `<option value="${esc(t)}">`).join('')}</datalist>`); }
const PARAM = { s03: 'door', s04: 'pers', s05: 'flow' };
const GREEN = '#159767';

const LINES = {
  bs120: { name: 'Brandsektionsadskillelse EI 120 / A2-s1,d0 [BS-bygningsdel 120]', c: '#8c5a3c', w: .2 },
  bs120m: { name: 'Tung brandsektionsadskillelse EI 120-M / A2-s1,d0 [Tung BS-bygningsdel 120]', c: '#8c5a3c', w: .3, d: [.8, .4, .4, .4] },
  bs60: { name: 'Brandsektionsadskillelse EI 60 / A2-s1,d0 [BS-bygningsdel 60]', c: '#ff0000', w: .2 },
  bs60m: { name: 'Tung brandsektionsadskillelse EI 60-M / A2-s1,d0 [Tung BS-bygningsdel 60]', c: '#ff0000', w: .3, d: [.8, .4, .4, .4] },
  bd60: { name: 'Brandcelleadskillelse EI 60 [BD-bygningsdel 60]', c: '#1e78be', w: .2 },
  ei30: { name: 'Brandadskillelse EI 30 [BD-bygningsdel 30]', c: '#1e78be', w: .2, d: [.6, .3] },   // supplerende (bilag 13, 1.2.2): bilaget har ingen EI 30; blå som brandcelleadskillelser, stiplet så den ikke ligner EI 60
  e60: { name: 'Passiv brandmæssig adskillelse E 60 eller EW 60', c: '#fab400', w: .2 },
  e30: { name: 'Passiv brandmæssig adskillelse E 30 eller EW 30', c: '#82fadc', w: .2 },
  ei15: { name: 'Passiv brandmæssig adskillelse EI 15', c: '#fac8c8', w: .2 },
  ukl: { name: 'Passiv brandmæssig uklassificeret adskillelse', c: '#ffff00', w: .2 },
  rsp: { name: 'Passiv røgskærm', c: '#fab400', w: .2, d: [.2, .2] },
  rsa: { name: 'Aktiv røgskærm', c: '#fab400', w: .2, d: [.8, .4, .4, .4] },
  flamme: { name: 'Flammeskærm EI 60 / A2-s1,d0 [BS-konstruktion 60]', c: '#ff0000', w: .2, ends: .4 },   // bilag 13, 2.6: skærmen med bøjede ender
  stigror: { name: 'Vandret stigrørsføring', c: '#fa00fa', w: .2, d: [.6, .4] },                       // bilag 13, 2.7: lilla, stiplet
};
const AREAS = {
  flugt: { name: 'Flugtvejsareal, flugtvejspassage eller friareal', c: '#0a9664', sp: .3, lw: .025, ang: [45, -45] },
  kam: { name: 'Brandkamserstatning', c: '#0000ff', sp: .35, lw: .035, ang: [45] },
  hojlav: { name: 'Høj/lav brandsmitte', c: '#0000ff', sp: .35, lw: .035, ang: [45, -45], dash: [.07, .07] },
  /* bilag 13, 2.3 */
  gulv: { name: 'Flugtvej eller flugtvejspassage opmærket på gulv', c: '#1e1e1e', layers: [{ c: '#1e1e1e', sp: .45, lw: .11, ang: [45] }, { c: '#f9ec23', sp: .45, lw: .11, ang: [45], off: .5 }], edge: '#1e1e1e' },
  funk: { name: 'Funktionsområde med fri borde og stoleopsætning', c: '#f0e600', sp: .3, lw: .05, ang: [45], edge: '#d7d700' },
  /* bilag 13, 2.4: kryds over området – rødt = dækket, blåt = ikke dækket */
  abaD: { name: 'Dækket område af ABA-anlæg', c: '#ff0000', x: 'gap', lw: .05 },
  abaI: { name: 'Område ikke dækket af ABA-anlæg', c: '#1e78be', x: 'gap', lw: .05 },
  avsD: { name: 'Dækket område af AVS-anlæg', c: '#ff0000', x: 'full', lw: .05 },
  avsI: { name: 'Område ikke dækket af AVS-anlæg', c: '#1e78be', x: 'full', lw: .05 },
  ataD: { name: 'Dækket område af ATA-anlæg', c: '#8c5a3c', x: 'gap', lw: .05 },
  /* bilag 13, 2.7: redningsberedskabets indsatsforhold */
  brandvej: { name: 'Redningsberedskabets tilkørselsvej (brandvej)', c: '#ee4731', sp: .25, lw: .025, ang: [45, -45] },
  /* bilag 13 har én fælles gul signatur til udstigningsareal og brandredningsareal for bærbare stiger. Brandr skelner med
     udfyldte, let gennemsigtige flader (fo): orange til udstigning, grøn til bærbare stiger. Flugtvejsarealer er skraverede, ikke udfyldte.
     mal = kravets mindstemål i m [langs, på tværs], vejl. kap. 5: 5.2.4 (12 m vej; 3,0 + 2 × 1,5 m), 5.2.3.3 og 5.2.3.1. Ét klik placerer området i de mål. */
  udstig: { name: 'Udstigningsareal', c: '#f0821e', fo: .55, edge: '#c85000', mal: [12, 6] },
  baerbarR: { name: 'Brandredningsareal for bærbare stiger', c: '#0a9664', fo: .5, edge: '#056b45', mal: [5, 5] },
  baerbar: { name: 'Udstigningsareal / brandredningsareal for bærbare stiger', c: '#fafa00', sp: .25, lw: .025, ang: [45, -45], edge: '#c8c800', old: true },   // kun i tegninger fra før 0.21
  koerbar: { name: 'Brandredningsareal for kørbare stiger', c: '#1e78be', sp: .25, lw: .025, ang: [45, -45], mal: [12, 5.5] },
};
/* Områder med faste mål: rektangel om midtpunktet c, drejet r grader. k = punkter pr. meter */
const fixedArea = st => { const A = AREAS[st]; return (A && A.mal) || null; };
function malRect(st, c, r, k) {
  const [l, b] = fixedArea(st), a = r * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), x = l * k / 2, y = b * k / 2;
  return [[-x, -y], [x, -y], [x, y], [-x, y]].map(q => [c[0] + q[0] * ux - q[1] * uy, c[1] + q[0] * uy + q[1] * ux]);
}
/* længste og korteste side i m for et område med fire hjørner; den korteste af to modstående sider tæller */
function areaSides(pts, k) {
  if (!pts || pts.length !== 4) return null;
  const d = pts.map((q, i) => dist(q, pts[(i + 1) % 4]) / k), a = Math.min(d[0], d[2]), b = Math.min(d[1], d[3]);
  return { l: Math.max(a, b), b: Math.min(a, b), first: a >= b };
}
/* Områdets primitiver. f = punkter pr. meter (tegningen) eller fast målestok i signaturforklaringen (lg). */
function areaPrims(A, poly, k, lg) {
  const P = [], f = lg ? 4 * MM : k;
  if (A.x) {   // dækket område: kryds hen over området (fra hjørne til hjørne), uden kant
    const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), c = [(x0 + x1) / 2, (y0 + y1) / 2];
    const w = lg ? .25 * MM : A.lw * k, seg = (a, b) => P.push({ k: 'path', cmds: polyPath([a, b]), s: A.c, w, cap: 'butt' });
    const cs = [[x0, y0], [x1, y1], [x1, y0], [x0, y1]], at = (q, t) => [q[0] + (c[0] - q[0]) * t, q[1] + (c[1] - q[1]) * t];
    if (A.x === 'full') { seg(cs[0], cs[1]); seg(cs[2], cs[3]); }
    else cs.forEach(q => { seg(q, at(q, .55)); seg(at(q, .86), c); });   // lange arme ude ved hjørnerne, lille kryds i midten
    return P;
  }
  if (A.fo) {   // udfyldt flade med tydelig kant
    P.push({ k: 'path', cmds: polyPath(poly, true), f: A.c, fo: A.fo, s: A.edge, w: lg ? .35 * MM : Math.max(.15 * k, .25 * MM), join: 'miter' });
    return P;
  }
  (A.layers || [{ c: A.c, sp: A.sp, lw: A.lw, ang: A.ang, dash: A.dash }]).forEach(L => P.push({ k: 'hatch', poly, c: L.c, sp: L.sp * f, lw: L.lw * f, ang: L.ang, off: L.off, dash: L.dash && L.dash.map(v => v * f) }));
  P.push({ k: 'path', cmds: polyPath(poly, true), s: A.edge || A.c, w: lg ? .2 * MM : (A.lw || .025) * 2 * k });
  return P;
}
/* Linjens primitiver – flammeskærmen får bøjede ender (vinkelret, til venstre for tegneretningen) */
function linePrims(L, pts, k, w) {
  const P = [{ k: 'path', cmds: polyPath(pts), s: L.c, w, dash: L.d && L.d.map(v => v * (w / L.w)), cap: 'butt' }];
  if (L.ends && pts.length > 1) {   // flammeskærm: korte vinkelrette ender, samme side i begge ender
    const e = L.ends * (w / L.w), n = pts.length;
    const tick = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; P.push({ k: 'path', cmds: polyPath([q, [q[0] - dy / l * e, q[1] + dx / l * e]]), s: L.c, w, cap: 'butt' }); };
    tick(pts[0], pts[0], pts[1]); tick(pts[n - 1], pts[n - 2], pts[n - 1]);
  }
  return P;
}
const SCALES = [20, 50, 100, 200, 250, 500, 1000];

/* Stil for kommenteringer. Mål i mm på papir, gennemsigtighed 0–1. */
/* Brandr-fabriksstil: kommentarer i sort og magenta, så de ikke forveksles med
   bilag 13's farvekoder (rød = installationer/BS, grøn = flugtveje, blå = BD). */
const BRANDR_MAGENTA = '#c8187d';
const STYLE_DEF = {
  box: { sc: '#000000', sw: .25, so: 1, fc: '#ffffff', fo: 1, dash: 'solid', tc: '#000000', ts: 2.5, fb: false, fi: false, ta: 'left', head: 'arrow' },
  cloud: { sc: BRANDR_MAGENTA, sw: .5, so: 1, fc: null, fo: .15, dash: 'solid', arc: 4 },
  rect: { sc: BRANDR_MAGENTA, sw: .5, so: 1, fc: null, fo: .15, dash: 'solid' },
  ellipse: { sc: BRANDR_MAGENTA, sw: .5, so: 1, fc: null, fo: .15, dash: 'solid' },
  pen: { sc: BRANDR_MAGENTA, sw: .5, so: 1, dash: 'solid', head: 'none', tail: 'none' },
  arrow: { sc: BRANDR_MAGENTA, sw: .5, so: 1, dash: 'solid', head: 'arrow', tail: 'none' },
  leader: { sc: '#ff0000', sw: .2, so: 1, dash: 'solid', head: 'none', tail: 'dot' },
  text: { tc: '#000000', ts: 2.5, to: 1, fb: false, fi: false, ta: 'left', fc: null, fo: 1, sc: null, sw: .15, so: 1, dash: 'solid' },
  meas: { sc: '#1457a8', sw: .3, so: 1, ts: 2.4 },
};
const STYLE_KEYS = { line: ['sc', 'sw', 'so', 'dash'], fill: ['fc', 'fo'], text: ['tc', 'ts', 'fb', 'fi', 'ta'] };
const SWATCHES = ['#ff0000', '#b41e32', '#f0821e', '#fab400', '#0a9664', '#1e78be', '#0000ff', '#8c5a3c', '#000000', '#7f7f7f', '#ffffff'];
/* Husstil: fælles standardstil pr. markeringstype, gemt i Brandr-biblioteket sammen med symbolerne */
let houseStyles = {};
const STYLE_TYPES = [['box', 'Tekstboks og callout'], ['cloud', 'Sky'], ['arrow', 'Pil'], ['pen', 'Streg'], ['rect', 'Rektangel'], ['ellipse', 'Ellipse'], ['text', 'Fritekst'], ['leader', 'Henvisningsstreg'], ['meas', 'Måling']];

/* ------------------------------ state ------------------------------ */
let pdfBytes = null, pdfDoc = null, pageNo = 0, page = null, PW = 0, PH = 0;
let hl = null; // signatur-id der fremhæves på siden (optælling)
let zoom = 1, dpr = Math.min(window.devicePixelRatio || 1, 2);
let doc = freshDoc();
let tool = 'select', toolArg = null, sel = null, draft = null, drag = null, editing = null;
/* Flervalg (⇧/⌘ + klik, træk en ramme, ⌘A): sel er den primære markering, selX de øvrige.
   selX gælder kun, så længe sel er den samme – al kode, der sætter sel, giver dermed et enkeltvalg. */
let selX = [], selXFor = null;
function selKeys() { if (!sel) return []; if (selXFor !== sel) { selX = withGroups([sel]).slice(1); selXFor = sel; } return [sel, ...selX.filter(k => k !== sel)]; }
function selMarks() { return selKeys().map(k => findMark(k)).filter(Boolean); }
const isMulti = () => selMarks().length > 1;
/* Grupper: markeringer med samme m.grp på siden hører sammen. Vælges én, vælges alle, og de flyttes, drejes og kopieres samlet. */
function groupKeys(m) { return m && m.grp ? pg().marks.filter(x => x.grp === m.grp).map(x => x.key) : m ? [m.key] : []; }
function withGroups(keys) { return [...new Set(keys.concat(...keys.map(k => groupKeys(findMark(k)))))]; }
function isGroup(ms = selMarks()) { return ms.length > 1 && !!ms[0].grp && ms.every(m => m.grp === ms[0].grp); }
const isLockedM = m => !!(m && groupKeys(m).some(k => { const x = findMark(k); return x && x.lock; }));   // låst på sin plads (også hvis en del af gruppen er låst)
const viewLocked = m => viewer && groupKeys(m).some(k => !VIEW_EDIT.includes(findMark(k).t));   // kontroltilstand: planens markeringer – og grupper med dem – er låst
function setSel(keys) { keys = withGroups(keys.filter(k => findMark(k))); sel = keys[0] || null; selX = keys.slice(1); selXFor = sel; }
let undoStack = [], redoStack = [], dirty = false, clip = null;
let lastSym = null, lastLine = 'bs60', lastPersons = '', lastPt = null, ghostRot = 0, ghostFx = false;
let customLib = [];
let ownFile = false;   // den åbne fil er en Brandr-brandplan (har redigerbare data eller er gemt herfra), så ⌘S gemmer direkte i den
/* Indsatte billeder: billeddata holdes uden for doc (id → {src, type, w, h}), så fortryd-historikken ikke fyldes
   med megabytes. Markeringen { t: 'img', img: id, x, y, w, h } peger på billedet. Ved gem følger de brugte
   billeder med i brandr-data.json under "images". */
let IMG = {};
function usedImgs(d = doc) { const o = {}; (d.pages || []).forEach(p => p && p.marks.forEach(m => { if (m.t === 'img' && IMG[m.img]) o[m.img] = IMG[m.img]; })); return o; }
function takeImgs(state) { if (state && state.images) { Object.assign(IMG, state.images); delete state.images; } return state; }
const $ = s => document.querySelector(s);
const stage = $('#stage'), sheet = $('#sheet'), wrap = $('#wrap'), ov = $('#ov');
const cvBase = $('#cvBase'), cvDetail = $('#cvDetail');
const measCtx = document.createElement('canvas').getContext('2d');

function freshDoc() {
  return {
    v: 2, pages: [], symScale: 1, walkLimit: 25, legendAll: true, logo: null, fileName: '', customSyms: [],
    doors: { 4: 'Dør EI2 60-C / A2-s1,d0 [BS-dør 60]', 5: 'Skydedør EI2 30-C [BD-dør 30]' },
    sag: { firma: 'Brandr', emne: '', tegning: 'Brandplan', sagsnr: '', dato: today(), revdato: '', maal: '', udf: '', ktrl: '', cert: '', tegnnr: '', rev: '', stade: '', fri: '' },
    tbl: {},   // egne feltnavne i tegningshovedet (tom = standard)
  };
}
function today() { const d = new Date(); return d.toISOString().slice(0, 10); }
function uid() { return Math.random().toString(36).slice(2, 9); }
function pg() { return doc.pages[pageNo] || (doc.pages[pageNo] = { marks: [], ptPerM: null }); }
function ppm(p = pg()) { return p.ptPerM || PPM100; }
function scaleDen(p = pg()) { return Math.round(PPM100 * 100 / ppm(p)); }
/* Grafisk målestok for bilag 13-markeringer (signaturer, bygningsdele, områder). markK ≠ 1 betyder, at
   målestokken er ændret, efter der blev tegnet, og at markeringerne har beholdt deres størrelse på papiret.
   Længder, arealer og koordinater regnes altid med den rigtige målestok (ppm). */
function markK(p = pg()) { return (p && p.markK) || 1; }
function gppm(p = pg()) { return ppm(p) * markK(p); }
/* Kalibreringen huskes pr. underlag (pdf.js-fingeraftryk) på denne computer. Åbnes samme PDF igen uden
   Brandr-data (fx arkitektens original), bruges målestokken fra sidst. */
const CalibMem = (() => {
  const KEY = 'brandr.calib', MAX = 400;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  const fp = d => (d && d.fingerprints && d.fingerprints[0]) || null;
  return {
    remember() {
      const id = fp(pdfDoc); if (!id) return;
      const pages = {}; doc.pages.forEach((p, i) => { if (p && p.ptPerM) pages[i] = { ptPerM: p.ptPerM, calibBy: p.calibBy }; });
      const all = load();
      if (!Object.keys(pages).length) { if (!all[id]) return; delete all[id]; }
      else all[id] = { pages, t: Date.now() };
      const ids = Object.keys(all);
      if (ids.length > MAX) ids.sort((a, b) => all[a].t - all[b].t).slice(0, ids.length - MAX).forEach(k => delete all[k]);
      try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { }
    },
    apply(d) {
      const e = load()[fp(d)]; if (!e || !e.pages) return false;
      let first = null;
      Object.entries(e.pages).forEach(([i, c]) => {
        if (+i >= d.numPages || !(c.ptPerM > 0)) return;
        const p = doc.pages[i] || (doc.pages[i] = { marks: [], ptPerM: null });
        p.ptPerM = c.ptPerM; p.calibBy = c.calibBy || 'kalibrering'; if (!first) first = c;
      });
      if (first) setTimeout(() => toast(`Kalibreringen fra sidst er brugt (${[...new Set(Object.values(e.pages).filter(c => c.ptPerM > 0).map(c => '1:' + Math.round(PPM100 * 100 / c.ptPerM)))].join(', ')}). Kalibrér igen, hvis den ikke passer.`), 1500);
      return !!first;
    },
  };
})();
const SCALED_MARKS = ['sym', 'line', 'area'];
function hasScaledMarks(p) { return !!(p && p.marks && p.marks.some(m => SCALED_MARKS.includes(m.t))); }
/* Sæt ny målestok (pu pr. meter) på en side. keep = behold markeringernes størrelse på papiret. */
function applyPPM(p, v, by, keep) {
  if (keep && hasScaledMarks(p)) { const k = gppm(p) / v; p.markK = Math.abs(k - 1) < 1e-6 ? undefined : k; }
  else if (!keep) delete p.markK;
  p.ptPerM = v; p.calibBy = by;
}
/* Målestokken hører til siden. Teksten i tegningshovedets felt «Mål» følger sidens målestok, medmindre den er skrevet i hånden (p.maal). */
function maalText(p) { return (p && p.maal) || '1:' + scaleDen(p); }
function pageCount() { return pdfDoc ? pdfDoc.numPages : 1; }
function ensurePage(i) { return doc.pages[i] || (doc.pages[i] = { marks: [], ptPerM: null }); }
function uncalPages() { return Array.from({ length: pageCount() }, (_, i) => i).filter(i => !(doc.pages[i] && doc.pages[i].ptPerM)); }
/* før 0.22 gjaldt «Mål» hele tegningen: læg teksten over på siderne */
function migrateMaal(n) { const t = doc.sag && doc.sag.maal; if (!t) return; for (let i = 0; i < n; i++) { const p = ensurePage(i); if (!p.maal) p.maal = t; } doc.sag.maal = ''; }
function fmt(n, d = 2) { return n.toLocaleString('da-DK', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function newSt(t) { return Object.assign({}, STYLE_DEF[t] || {}, houseStyles[t] || {}); }
function getSt(m) {
  const st = Object.assign({}, STYLE_DEF[m.t] || {}, m.st || {});
  if (!m.st) {             // markeringer fra 0.1
    if (m.t === 'arrow') { if (m.c) st.sc = m.c; if (m.w) st.sw = m.w; }
    if (m.t === 'text') { if (m.c) st.tc = m.c; if (m.size) st.ts = m.size; if (m.bold) st.fb = true; if (m.bg) { st.fc = '#ffffff'; st.sc = m.c || '#000000'; } }
  }
  return st;
}

function snap() { undoStack.push(JSON.stringify(doc)); if (undoStack.length > 150) undoStack.shift(); redoStack = []; dirty = true; Recovery.touch(); }
function undo() { if (!undoStack.length) return; endEdit(); redoStack.push(JSON.stringify(doc)); doc = JSON.parse(undoStack.pop()); sel = null; dirty = true; Recovery.touch(); refresh(); }
function redo() { if (!redoStack.length) return; endEdit(); undoStack.push(JSON.stringify(doc)); doc = JSON.parse(redoStack.pop()); sel = null; dirty = true; Recovery.touch(); refresh(); }

/* ------------------------------ geometry ------------------------------ */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const polyLen = p => p.reduce((s, q, i) => i ? s + dist(p[i - 1], q) : 0, 0);
const signedArea = p => p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0) / 2;
const polyArea = p => Math.abs(signedArea(p));
function segDist(p, a, b) { const q = segProj(p, a, b); return dist(p, q); }
function segProj(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
  return [a[0] + t * dx, a[1] + t * dy];
}
function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function centroid(p) { let x = 0, y = 0; p.forEach(q => { x += q[0]; y += q[1]; }); return [x / p.length, y / p.length]; }
function ortho(prev, p) {
  const dx = p[0] - prev[0], dy = p[1] - prev[1], a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(dx, dy);
  return [prev[0] + Math.cos(a) * L, prev[1] + Math.sin(a) * L];
}
function mat(x, y, rDeg, k) { const r = rDeg * Math.PI / 180, c = Math.cos(r) * k, s = Math.sin(r) * k; return [c, s, -s, c, x, y]; }
function mmul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
function mapp(m, p) { return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]; }
/* Sænkede tal og bogstaver i brandklasser: EI2 → EI₂, S200 → S₂₀₀, Sa → Sₐ, CO2 → CO₂. Teksten gemmes uændret; kun visningen sænkes.
   (Ingen lookbehind i mønsteret: ældre Safari/WebKit kan ikke læse det.) */
const SUB_RE = /\b(EI)([12])(?!\d|[.,]\d)|((?:^|[\s\-\/(]|\bC)S)(200|a)(?![\wæøåÆØÅ])|\b(CO)(2)(?!\d)/g, SUB_K = .68, SUB_DY = .16;
function subParts(t) {   // [[tekst, sænket], …]
  t = String(t ?? ''); if (!/EI[12]|S200|Sa|CO2/.test(t)) return [[t, false]];
  const out = []; let i = 0;
  t.replace(SUB_RE, (m, a, a2, b, b2, c, c2, at) => { const lo = a2 || b2 || c2, k = at + m.length - lo.length; if (k > i) out.push([t.slice(i, k), false]); out.push([lo, true]); i = at + m.length; return m; });
  if (i < t.length || !out.length) out.push([t.slice(i), false]);
  return out;
}
const escSub = t => subParts(t).map(([x, lo]) => lo ? `<sub>${esc(x)}</sub>` : esc(x)).join('');
function textW(t, size, bold, italic) { const P = subParts(t); return P.length === 1 ? textW1(t, size, bold, italic) : P.reduce((w, [x, lo]) => w + textW1(x, lo ? size * SUB_K : size, bold, italic), 0); }
function textW1(t, size, bold, italic) { measCtx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}100px ${FONT}`; return measCtx.measureText(t).width / 100 * size; }
/* Brandr-skrift (IBM Plex Sans) og -logo til tegningshovedet. Filerne ligger i appen (window.BRANDR_ASSETS, se tools/build.py). */
const PLEX = "'Brandr Plex', 'IBM Plex Sans', Helvetica, Arial, sans-serif";
const BRANDR_LOGO = window.BRANDR_ASSETS ? { src: window.BRANDR_ASSETS.logo, w: 900, h: 281, type: 'image/png' } : null;
(function loadPlex() {
  const A = window.BRANDR_ASSETS; if (!A || !window.FontFace) return;
  [[400, 'plex400'], [600, 'plex600'], [700, 'plex700']].forEach(([w, k]) => {
    const f = new FontFace('Brandr Plex', `url(data:font/ttf;base64,${A[k]})`, { weight: String(w) });
    document.fonts.add(f);
    f.load().then(() => { try { if (page) renderMarks(); } catch (e) { } }).catch(() => { });
  });
})();
function plexW(t, size, w = 400, ls = 0) { measCtx.font = `${w} 100px ${PLEX}`; return measCtx.measureText(t).width / 100 * size + ls * Math.max(0, [...String(t)].length - 1); }
/* bredde af en tekst-primitiv, uanset skrift */
const qTextW = q => q.ff === 'plex' ? plexW(q.text, q.size, q.w, q.ls) : textW(q.text, q.size, q.bold, q.italic);
function ellipsePath(cx, cy, rx, ry) {
  const k = .5523;
  return [['M', cx + rx, cy], ['C', cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry], ['C', cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy], ['C', cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry], ['C', cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy], ['Z']];
}
const circlePath = (cx, cy, r) => ellipsePath(cx, cy, r, r);
function rectPath(x, y, w, h) { return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']]; }
function polyPath(p, close) { const c = p.map((q, i) => [i ? 'L' : 'M', q[0], q[1]]); if (close) c.push(['Z']); return c; }
function rectPts(a, b) { const x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]); return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }

/* revisionssky: halvbuer udad langs hver kant */
function cloudPath(pts, r) {
  const out = [], sgn = signedArea(pts) >= 0 ? 1 : -1;
  out.push(['M', pts[0][0], pts[0][1]]);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], L = dist(a, b); if (L < 1e-6) continue;
    const n = Math.max(1, Math.round(L / (2 * r))), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    const nx = uy * sgn, ny = -ux * sgn;        // udadgående normal
    for (let j = 0; j < n; j++) {
      const p0 = [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n], p1 = [a[0] + (b[0] - a[0]) * (j + 1) / n, a[1] + (b[1] - a[1]) * (j + 1) / n];
      const c = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], rr = dist(p0, p1) / 2;
      const t0 = Math.atan2(p0[1] - c[1], p0[0] - c[0]);
      let phi = Math.PI; const mid = t0 + phi / 2;
      if (Math.cos(mid) * nx + Math.sin(mid) * ny < 0) phi = -Math.PI;
      for (let q = 0; q < 2; q++) {
        const th = t0 + q * phi / 2, d = phi / 2, k = 4 / 3 * Math.tan(d / 4);
        const P0 = [c[0] + rr * Math.cos(th), c[1] + rr * Math.sin(th)], P3 = [c[0] + rr * Math.cos(th + d), c[1] + rr * Math.sin(th + d)];
        out.push(['C', P0[0] - k * rr * Math.sin(th), P0[1] + k * rr * Math.cos(th), P3[0] + k * rr * Math.sin(th + d), P3[1] - k * rr * Math.cos(th + d), P3[0], P3[1]]);
      }
    }
  }
  out.push(['Z']);
  return out;
}

/* parse compact symbol path data (M L C h v z) to absolute commands */
const parsedSym = {};
function symCmds(d) {
  if (parsedSym[d]) return parsedSym[d];
  const out = [], re = /([MLCHVhvz])([^MLCHVhvz]*)/g; let m, x = 0, y = 0, sx = 0, sy = 0;
  while ((m = re.exec(d))) {
    const n = m[2].trim() ? m[2].trim().split(/[\s,]+/).map(Number) : [];
    switch (m[1]) {
      case 'M': x = n[0]; y = n[1]; sx = x; sy = y; out.push(['M', x, y]); for (let i = 2; i < n.length; i += 2) { x = n[i]; y = n[i + 1]; out.push(['L', x, y]); } break;
      case 'L': for (let i = 0; i < n.length; i += 2) { x = n[i]; y = n[i + 1]; out.push(['L', x, y]); } break;
      case 'C': for (let i = 0; i < n.length; i += 6) { out.push(['C', ...n.slice(i, i + 6)]); x = n[i + 4]; y = n[i + 5]; } break;
      case 'h': x += n[0]; out.push(['L', x, y]); break;
      case 'v': y += n[0]; out.push(['L', x, y]); break;
      case 'H': x = n[0]; out.push(['L', x, y]); break;
      case 'V': y = n[0]; out.push(['L', x, y]); break;
      case 'z': out.push(['Z']); x = sx; y = sy; break;
    }
  }
  return (parsedSym[d] = out);
}
function cmdsToD(c) { return c.map(q => q[0] + (q.length > 1 ? q.slice(1).map(v => +v.toFixed(3)).join(' ') : '')).join(''); }

/* =========================================================================
   Markup -> primitives. Primitives are drawn both to SVG (screen) and PDF.
   path: {cmds, f, fo, s, so, w, dash, cap}   text: {x,y,size,text,c,o,...}
   ========================================================================= */
function pageSymScale(p) { return (p && p.symScale) || doc.symScale || 1; }
function symK(m, p) { return M13 * gppm(p) * (m.s || 1) * pageSymScale(p); }
/* signaturens egen udstrækning (uden tekst ved siden af) ved en given størrelsesfaktor */
function symExtent(m, s) { return bbox(Object.assign({}, m, { s, note: '' })); }
function dashArr(st) {
  const w = st.sw || .3;
  if (st.dash === 'dash') return { dash: [Math.max(1.6, w * 5) * MM, Math.max(1, w * 3) * MM], cap: 'butt' };
  if (st.dash === 'dot') return { dash: [.01, Math.max(.7, w * 2.4) * MM], cap: 'round' };
  if (st.dash === 'dashdot') return { dash: [Math.max(2.4, w * 7) * MM, Math.max(.9, w * 2.5) * MM, .01, Math.max(.9, w * 2.5) * MM], cap: 'round' };
  return { dash: null, cap: 'round' };
}
function strokeP(cmds, st, extra) {
  const d = dashArr(st);
  return Object.assign({ k: 'path', cmds, s: st.sc, so: st.so ?? 1, w: (st.sw || .3) * MM, dash: d.dash, cap: d.cap }, extra || {});
}
function headPrims(tip, from, kind, st) {
  const P = [], w = (st.sw || .3) * MM, ang = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
  const hl = Math.max(2.2 * MM, w * 5), hw = hl * .42, back = [tip[0] - Math.cos(ang) * hl, tip[1] - Math.sin(ang) * hl];
  const l = [back[0] + Math.sin(ang) * hw, back[1] - Math.cos(ang) * hw], r = [back[0] - Math.sin(ang) * hw, back[1] + Math.cos(ang) * hw];
  if (kind === 'arrow') { P.push({ k: 'path', cmds: polyPath([tip, l, r], true), f: st.sc, fo: st.so ?? 1 }); return { P, cut: hl * .85 }; }
  if (kind === 'open') { P.push({ k: 'path', cmds: polyPath([l, tip, r]), s: st.sc, so: st.so ?? 1, w, cap: 'round' }); return { P, cut: 0 }; }
  if (kind === 'dot') { P.push({ k: 'path', cmds: circlePath(tip[0], tip[1], Math.max(.6 * MM, w * 1.8)), f: st.sc, fo: st.so ?? 1 }); return { P, cut: 0 }; }
  if (kind === 'bar') { const bw = hw * 1.1; P.push({ k: 'path', cmds: polyPath([[tip[0] + Math.sin(ang) * bw, tip[1] - Math.cos(ang) * bw], [tip[0] - Math.sin(ang) * bw, tip[1] + Math.cos(ang) * bw]]), s: st.sc, so: st.so ?? 1, w, cap: 'butt' }); return { P, cut: 0 }; }
  return { P, cut: 0 };
}
/* polyline med pilespidser i begge ender */
function arrowLinePrims(pts, st, headEnd, headStart) {
  const P = [], pts2 = pts.map(q => q.slice());
  const n = pts.length;
  const he = headPrims(pts[n - 1], pts[n - 2], headEnd, st), hs = headPrims(pts[0], pts[1], headStart, st);
  const cut = (i, j, c) => { if (!c) return; const L = dist(pts[i], pts[j]); if (L <= c) return; pts2[i] = [pts[i][0] + (pts[j][0] - pts[i][0]) * c / L, pts[i][1] + (pts[j][1] - pts[i][1]) * c / L]; };
  cut(n - 1, n - 2, he.cut); cut(0, 1, hs.cut);
  P.push(strokeP(polyPath(pts2), st));
  P.push(...he.P, ...hs.P);
  return P;
}
function wrapText(t, size, maxW, bold, italic) {
  const out = [];
  String(t ?? '').split('\n').forEach(par => {
    const words = par.split(' '); let cur = '';
    if (!par) { out.push(''); return; }
    words.forEach(w => { const n = cur ? cur + ' ' + w : w; if (textW(n, size, bold, italic) > maxW && cur) { out.push(cur); cur = w; } else cur = n; });
    out.push(cur);
  });
  return out;
}
/* Forskellig skriftstørrelse i samme tekstboks: m.sz = [[fra, til, mm], …] på tegnpositioner; resten har boksens størrelse */
function szAt(m, i) { const r = (m.sz || []).find(r => i >= r[0] && i < r[1]); return r ? r[2] : getSt(m).ts; }
function setSz(m, a, b, fn) {
  const t = String(m.text || ''), def = getSt(m).ts, S = Array.from({ length: t.length }, (_, i) => szAt(m, i)); for (let i = a; i < b; i++) S[i] = fn(S[i]);
  const out = []; S.forEach((v, i) => { if (Math.abs(v - def) < .001) return; const l = out[out.length - 1]; if (l && l[1] === i && l[2] === v) l[1] = i + 1; else out.push([i, i + 1, v]); });
  if (out.length) m.sz = out; else delete m.sz;
}
/* ny tekst: størrelserne følger de tegn, de hører til */
function retext(m, nv) {
  const ov = String(m.text || ''); if (m.sz && nv !== ov) {
    let p = 0; while (p < ov.length && p < nv.length && ov[p] === nv[p]) p++;
    let q = 0; while (q < ov.length - p && q < nv.length - p && ov[ov.length - 1 - q] === nv[nv.length - 1 - q]) q++;
    const e = ov.length - q, d = nv.length - ov.length, def = getSt(m).ts, ins = p > 0 ? szAt(m, p - 1) : szAt(m, 0);
    const S = Array.from({ length: nv.length }, (_, i) => i < p ? szAt(m, i) : i >= e + d ? szAt(m, i - d) : ins);
    m.text = nv; delete m.sz; const out = []; S.forEach((v, i) => { if (Math.abs(v - def) < .001) return; const l = out[out.length - 1]; if (l && l[1] === i && l[2] === v) l[1] = i + 1; else out.push([i, i + 1, v]); }); if (out.length) m.sz = out;
    return;
  }
  m.text = nv;
}
/* linjer med blandede størrelser: [{ runs: [{ t, size, w }], w, max }] */
function richLines(m, st, maxW) {
  const t = String(m.text || ''), W = (a, b) => { let w = 0, i = a; while (i < b) { let j = i + 1; const z = szAt(m, i); while (j < b && szAt(m, j) === z) j++; w += textW(t.slice(i, j), z * MM, st.fb, st.fi); i = j; } return w; };
  const mk = (a, b) => { const runs = []; let i = a; while (i < b) { let j = i + 1; const z = szAt(m, i); while (j < b && szAt(m, j) === z) j++; const s = t.slice(i, j); runs.push({ t: s, size: z * MM, w: textW(s, z * MM, st.fb, st.fi) }); i = j; } return { runs, w: runs.reduce((x, r) => x + r.w, 0), max: runs.length ? Math.max(...runs.map(r => r.size)) : szAt(m, Math.max(0, a - 1)) * MM }; };
  const out = []; let s = 0;
  t.split('\n').forEach(par => {
    const end = s + par.length; let a = s, br = -1;
    for (let i = s; i <= end; i++) if (i === end || t[i] === ' ') { if (W(a, i) > maxW && br > a) { out.push(mk(a, br)); a = br + 1; } br = i; }
    out.push(mk(a, end)); s = end + 1;
  });
  return out;
}
function boxGeom(m) {
  const st = getSt(m), ts = st.ts * MM, pad = 1.3 * MM + (st.sw || 0) * MM / 2, lh = ts * 1.25;
  if (m.sz && m.sz.length) {
    const rich = richLines(m, st, Math.max(4 * MM, m.w - 2 * pad)), sum = rich.reduce((s, l) => s + l.max * 1.25, 0), last = rich[rich.length - 1].max;
    return { st, ts, pad, lh, rich, lines: [], h: Math.max(m.h || 0, sum + 2 * pad - last * .25 * .6) };
  }
  const lines = wrapText(m.text || '', ts, Math.max(4 * MM, m.w - 2 * pad), st.fb, st.fi);
  const h = Math.max(m.h || 0, lines.length * lh + 2 * pad - (lh - ts) * .6);
  return { st, ts, pad, lh, lines, h };
}
function attachPoint(b, t) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = (t[0] - cx) / (b.w / 2 || 1), dy = (t[1] - cy) / (b.h / 2 || 1);
  if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return [cx, cy];
  return Math.abs(dx) > Math.abs(dy) ? [dx > 0 ? b.x + b.w : b.x, cy] : [cx, dy > 0 ? b.y + b.h : b.y];
}
function linkTarget(m, from, p = pg()) {
  const c = m.link && p.marks.find(x => x.key === m.link);
  if (!c || !c.pts) return null;
  let best = null, bd = 1e12;
  for (let i = 0; i < c.pts.length; i++) { const q = segProj(from, c.pts[i], c.pts[(i + 1) % c.pts.length]), d = dist(q, from); if (d < bd) { bd = d; best = q; } }
  const r = (getSt(c).arc || 4) * MM * .5, L = dist(best, from);
  return L > r ? [best[0] + (from[0] - best[0]) * r / L, best[1] + (from[1] - best[1]) * r / L] : best;
}
/* -------------------------------------------------------------------------
   Rotation og spejling af markeringer (0.16)
   RBOX: markeringer med x/y/w/h – drejes om midten med m.r (grader); billeder kan også spejles (m.fx/m.fy).
   PTS: markeringer med punkter – drejes og spejles ved at flytte punkterne.
   ------------------------------------------------------------------------- */
const RBOX = ['rect', 'ellipse', 'box', 'img'];
const PTS_T = ['line', 'area', 'arrow', 'pen', 'leader', 'cloud', 'meas'];
const isPtsMark = m => PTS_T.includes(m.t) && m.pts && !(m.t === 'meas' && m.kind === 'calib');
const canTurn = m => m && (RBOX.includes(m.t) || isPtsMark(m) || ['sym', 'text', 'kurve'].includes(m.t));
function boxH(m) { return m.t === 'box' ? boxGeom(m).h : m.h; }
function rcenter(m) { return [m.x + m.w / 2, m.y + boxH(m) / 2]; }
function rotPt(q, c, deg) { if (!deg) return q; const a = deg * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), dx = q[0] - c[0], dy = q[1] - c[1]; return [c[0] + dx * cs - dy * sn, c[1] + dx * sn + dy * cs]; }
const unrot = (m, q) => m.r ? rotPt(q, rcenter(m), -m.r) : q;
const rerot = (m, q) => m.r ? rotPt(q, rcenter(m), m.r) : q;
function rotPrim(q, c, deg) {
  if (q.noRot) return q;
  const R = v => rotPt(v, c, deg);
  if (q.k === 'path') return Object.assign({}, q, { cmds: q.cmds.map(cm => { const o = [cm[0]]; for (let i = 1; i + 1 < cm.length; i += 2) o.push(...R([cm[i], cm[i + 1]])); return o; }) });
  if (q.k === 'text') { const [x, y] = R([q.x, q.y]); const o = q.ox != null ? R([q.ox, q.oy]) : [x, y]; return Object.assign({}, q, { x, y, ox: o[0], oy: o[1], r: (q.r || 0) + deg }); }
  if (q.k === 'img') return Object.assign({}, q, { r: (q.r || 0) + deg, cx: c[0], cy: c[1] });
  return q;
}
/* billedets transformation: drejning og spejling om midten (side-koordinater) */
function imgMat(q) {
  const cx = q.cx ?? q.x + q.w / 2, cy = q.cy ?? q.y + q.h / 2, mx = q.x + q.w / 2, my = q.y + q.h / 2;
  const R = mat(0, 0, q.r || 0, 1), S = [q.fx ? -1 : 1, 0, 0, q.fy ? -1 : 1, 0, 0];
  // flyt til drejepunkt · drej · (spejl om billedets egen midte) · tilbage
  return mmul([1, 0, 0, 1, cx, cy], mmul(R, mmul([1, 0, 0, 1, mx - cx, my - cy], mmul(S, [1, 0, 0, 1, -mx, -my]))));
}
function ptsCenter(m) { const b = bbox(m); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
/* drej en markering deg grader (bruges af R-tasten, feltet og håndtaget) */
function turnMark(m, deg, orig) {
  const o = orig || m;
  if (isPtsMark(m)) { const c = ptsCenter(o); m.pts = o.pts.map(q => rotPt(q, c, deg)); return; }
  m.r = ((((o.r || 0) + deg) % 360) + 360) % 360; if (!m.r && RBOX.includes(m.t)) delete m.r;
}
/* spejl vandret (om lodret akse) eller lodret. Tekst forbliver læsbar. */
function mirrorMark(m, vert) {
  const fl = (q, c) => vert ? [q[0], 2 * c[1] - q[1]] : [2 * c[0] - q[0], q[1]];
  if (isPtsMark(m)) { const c = ptsCenter(m); m.pts = m.pts.map(q => fl(q, c)); return; }
  if (m.t === 'sym' || m.t === 'kurve') { if (m.fx) delete m.fx; else m.fx = true; if (vert) m.r = (((m.r || 0) + 180) % 360); return; }
  if (RBOX.includes(m.t) || m.t === 'text') {
    if (m.r) m.r = (360 - m.r) % 360;
    if (m.t === 'img') { const k = vert ? 'fy' : 'fx'; if (m[k]) delete m[k]; else m[k] = true; }
    if (m.t === 'box' && m.leaders) { const c = rcenter(m); m.leaders = m.leaders.map(q => fl(q, c)); }
  }
}
function boxLeaderEnds(m, p = pg()) {
  const g = boxGeom(m), b = { x: m.x, y: m.y, w: m.w, h: g.h }, out = [];
  const att = t => rerot(m, attachPoint(b, unrot(m, t)));   // boksen kan være drejet
  (m.leaders || []).forEach((t, i) => out.push({ a: att(t), t, i }));
  if (m.link) { const c = centroidOfLink(m, p); if (c) { const a = att(c), t = linkTarget(m, a, p); if (t) out.push({ a, t, link: true }); } }
  return out;
}
function centroidOfLink(m, p = pg()) { const c = p.marks.find(x => x.key === m.link); return c && c.pts ? centroid(c.pts) : null; }

/* -------------------------------------------------------------------------
   Kørekurver efter BR18 vejl. kap. 5 (V5-K5), afsnit 5.2.2.2 Svingarealer:
   Vejdirektoratets arealbehovskurver for typekøretøj LV (lastvogn op til 12 m), køremåde B.
   Geometrien ligger i web/korekurver.json (lavet med tools/korekurver.mjs fra Vejdirektoratets DWG) i meter,
   lokalt: origo = køretøjets forende midt i startstillingen (dér svinget begynder), x bagud, y nedad, højresving.
   Kurven tegnes altid i sidens rigtige målestok (ppm), aldrig i "behold størrelse på papiret" (markK).
   ------------------------------------------------------------------------- */
const KURV = (() => { try { const d = JSON.parse(document.getElementById('kurvedata').textContent); return d && d.curves ? d : null; } catch (e) { return null; } })();
const KURVBYID = KURV ? Object.fromEntries(KURV.curves.map(c => [c.id, c])) : {};
const KURV_RED = '#e10600';
const KURV_SRC = 'Vejdirektoratet / BR18 vejl. kap. 5 (V5-K5)';
const kurveName = (c, fx) => `${KURV.koeretoej}, køremåde B, ${c.deg}° ${fx ? 'venstresving' : 'højresving'}`;
/* lokale meter -> sidekoordinater. Venstresving = spejlet om køretøjets længdeakse. */
function kurveTf(m, p = pg()) { const k = ppm(p), base = mat(m.x, m.y, m.r || 0, 1), sv = m.fx ? -1 : 1; return q => mapp(base, [q[0] * k, q[1] * k * sv]); }
function scaleBy(p) { return !p.ptPerM ? 'antaget' : p.calibBy === 'kalibrering' ? 'kalibreret' : p.calibBy === 'tegningshoved' ? 'læst i tegningshovedet' : 'sat manuelt'; }
function kurveLabel(m, c, p) {
  const P = [], T = kurveTf(m, p), k = ppm(p), ts = 2 * MM, lh = ts * 1.32, pad = 1.1 * MM;
  const lines = [kurveName(c, m.fx), 'Kilde: ' + KURV_SRC, `Målestok 1:${scaleDen(p)} (${p.ptPerM ? scaleBy(p) : 'antaget – kalibrér!'})`];
  let a = (((m.r || 0) % 360) + 360) % 360; if (a > 90 && a < 270) a -= 180;   // teksten vender altid, så den kan læses
  const o = T([KURV.L / 2, KURV.W / 2]), mid = T([KURV.L / 2, 0]), ar = a * Math.PI / 180;
  // etiketten står på svingets yderside, forbi bagendeudsvinget
  const down = (o[0] - mid[0]) * -Math.sin(ar) + (o[1] - mid[1]) * Math.cos(ar) > 0;
  const gap = 1.1 * k + 1.2 * MM, H = lines.length * lh, top = down ? gap : -gap - H;
  const w = Math.max(...lines.map((t, i) => textW(t, ts, !i)));
  const cs = Math.cos(ar), sn = Math.sin(ar), C = (u, v) => [o[0] + u * cs - v * sn, o[1] + u * sn + v * cs];
  P.push({ k: 'path', cmds: polyPath([C(-w / 2 - pad, top - pad * .6), C(w / 2 + pad, top - pad * .6), C(w / 2 + pad, top + H + pad * .2), C(-w / 2 - pad, top + H + pad * .2)], true), f: '#ffffff', fo: .85, s: KURV_RED, so: .8, w: .15 * MM, cap: 'butt', join: 'miter', lbl: true });
  lines.forEach((t, i) => P.push({ k: 'text', x: o[0], y: o[1] + top + ts * .95 + i * lh, size: ts, text: t, c: i ? '#6e0a0a' : KURV_RED, bold: !i, anchor: 'middle', r: a, ox: o[0], oy: o[1] }));
  return P;
}
function kurvePrims(m, p) {
  const P = [], c = KURVBYID[m.id];
  if (!c) { P.push({ k: 'path', cmds: rectPath(m.x - 5, m.y - 5, 10, 10), s: '#ff00ff', w: 1 }); return P; }
  const T = kurveTf(m, p), pl = a => a.map(T), ao = pl(c.ao), ai = pl(c.ai);
  P.push({ k: 'path', cmds: polyPath(ao.concat(ai.slice().reverse()), true), f: KURV_RED, fo: .12, nz: true, area: true });   // arealbehovet som let rød flade
  [ao, ai].forEach(a => P.push({ k: 'path', cmds: polyPath(a), s: KURV_RED, so: .85, w: .35 * MM }));                        // arealbehov (karrosseri inkl. udhæng)
  [c.so, c.si].forEach(a => P.push({ k: 'path', cmds: polyPath(pl(a)), s: KURV_RED, so: .85, w: .25 * MM, dash: [1.6 * MM, .9 * MM], cap: 'butt' }));   // sporareal (hjulspor)
  if (m.tl) [c.ao3, c.ai3].forEach(a => P.push({ k: 'path', cmds: polyPath(pl(a)), s: KURV_RED, so: .7, w: .2 * MM, dash: [.01, .8 * MM], cap: 'round' }));   // arealtillæg 0,3 m
  P.push({ k: 'path', cmds: polyPath(pl(KURV.body), true), s: KURV_RED, so: .85, w: .2 * MM, cap: 'butt', join: 'miter' });  // køretøjet i startstilling
  KURV.wheels.forEach(w => P.push({ k: 'path', cmds: polyPath(pl(w)), s: KURV_RED, so: .85, w: .15 * MM }));
  P.push({ k: 'path', cmds: circlePath(m.x, m.y, .7 * MM), f: KURV_RED, fo: .9 });   // drejepunkt: forende, hvor svinget begynder
  if (kurveLabelOn(m, p)) P.push(...kurveLabel(m, c, p));
  return P;
}
/* Etiket på kørekurver (gælder hele tegningen, doc.kurveEt): 'hver' ved hver kurve (standard), 'en' kun ved den første kurve
   på siden, 'forklaring' kun i signaturforklaringen. Den enkelte kurves etiket kan også slås fra (m.lbl = false). */
const KURVE_ET = [['hver', 'Ved hver kørekurve'], ['en', 'Kun én gang pr. side'], ['forklaring', 'Kun i signaturforklaringen']];
function kurveLabelOn(m, p) {
  if (m.lbl === false) return false;
  const mode = doc.kurveEt || 'hver';
  if (mode === 'forklaring') return false;
  if (mode === 'en') { if (!m.key) return false; const first = (p.marks || []).find(x => x.t === 'kurve' && x.lbl !== false); return !first || first.key === m.key; }
  return true;
}
function kurveRotHandle(m) { const a = (m.r || 0) * Math.PI / 180, ux = -Math.cos(a), uy = -Math.sin(a), d1 = 6 / zoom, d2 = 44 / zoom; return { f: [m.x + ux * d1, m.y + uy * d1], h: [m.x + ux * d2, m.y + uy * d2] }; }
function kurveHit(m, pt, tol) {
  let weak = false;
  for (const q of kurvePrims(m, pg())) {
    if (q.k !== 'path') continue;
    const pts = q.cmds.filter(c => c.length > 2).map(c => [c[c.length - 2], c[c.length - 1]]);
    if (q.lbl) { if (inPoly(pt, pts)) return 1; continue; }
    if (q.area) { if (inPoly(pt, pts)) weak = true; continue; }
    for (let j = 1; j < pts.length; j++) if (segDist(pt, pts[j - 1], pts[j]) < tol + (q.w || 0) / 2) return 1;
  }
  if (inPoly(pt, KURV.body.map(kurveTf(m)))) return 1;
  return weak ? 2 : 0;
}
/* Målestok fra tegningens tekst (fx «M 1:500» i tegningshovedet). Bruges kun, når siden ikke er kalibreret. */
async function readScaleFromDrawing(manual) {
  if (!page) return null;
  let items; try { items = (await page.getTextContent()).items || []; } catch (e) { return null; }
  const found = new Map();
  items.forEach((it, i) => {
    const s = String(it.str || ''), re = /(^|[^\d.,:])1\s*:\s*(\d{1,4})(?![\d.,])/g; let r;
    while ((r = re.exec(s))) {
      const den = +r[2]; if (den < 10 || den > 2000) continue;
      const ctx = String((items[i - 1] || {}).str || '') + ' ' + s.slice(0, r.index + 1);
      found.set(den, (found.get(den) || 0) + (/m[åa]l|scale|\bm\.?\s*$/i.test(ctx) ? 3 : 1));
    }
  });
  const list = [...found.entries()].sort((a, b) => b[1] - a[1]);
  if (!list.length) { if (manual) toast('Fandt ingen målestok (fx «1:500») i tegningens tekst. Kalibrér med to punkter.'); return null; }
  if (list.length > 1 && list[0][1] === list[1][1]) { toast(`Fandt flere målestokke i tegningen (${list.map(x => '1:' + x[0]).join(', ')}). Kalibrér med to punkter.`); return null; }
  const den = list[0][0], p = pg();
  snap(); applyPPM(p, PPM100 * 100 / den, 'tegningshoved', true); CalibMem.remember(); refresh();
  toast(`Målestok 1:${den} læst i tegningen${list.length > 1 ? ` (fandt også ${list.slice(1, 4).map(x => '1:' + x[0]).join(', ')})` : ''}. Kalibrering med to punkter går forud – gør det, hvis tegningen kan være skaleret.`);
  return den;
}
async function kurveScaleCheck() {
  const p = pg(); if (!page || p.ptPerM) return;
  if (!ownFile && await readScaleFromDrawing(false)) return;
  toast('Siden er ikke kalibreret, så kørekurven vises i antaget 1:100. Kalibrér med to punkter, før du vurderer vejbredden.');
}

function prims(m, p = pg()) {
  const P = prims0(m, p);
  if (!m.r || !RBOX.includes(m.t)) return P;
  const c = rcenter(m);
  return P.map(q => rotPrim(q, c, m.r));
}
function prims0(m, p) {
  const P = [], k = gppm(p);   // k bruges kun til bilag 13-størrelser (streg, skravering), ikke til mål
  switch (m.t) {
    case 'sym': {
      const s = SYMBYID[m.id];
      if (!s) { P.push({ k: 'path', cmds: rectPath(m.x - 5, m.y - 5, 10, 10), s: '#ff00ff', w: 1 }); break; }
      const kk = symK(m, p), base0 = mat(m.x, m.y, m.r || 0, 1);
      // spejlvendt (m.fx): vendes vandret om sin egen midte, før rotationen. Tekst spejlvendes aldrig.
      const base = m.fx ? mmul(base0, [-1, 0, 0, 1, 0, 0]) : base0;
      const kind = PARAM[m.id];
      if (kind === 'pers') {
        const sz = .6 / .72 * kk / M13;
        P.push({ k: 'text', x: m.x, y: m.y, size: sz, text: m.label || 'XXX', c: GREEN, anchor: 'middle', vcenter: true, r: m.r || 0 });
        break;
      }
      if (kind === 'flow') {
        const sz = .4 / .72 * kk / M13, tw = textW(m.label || 'XXX', sz), L = tw + .5 * kk / M13, lw = .05 * kk / M13, yb = .12 * kk / M13, hh = .14 * kk / M13;
        P.push({ k: 'text', x: m.x, y: m.y - .08 * kk / M13, size: sz, text: m.label || 'XXX', c: GREEN, anchor: 'middle', r: m.r || 0, ox: m.x, oy: m.y });
        P.push({ k: 'path', cmds: polyPath([[-L / 2, yb], [L / 2 - hh * 1.6, yb]].map(q => mapp(base, q))), s: GREEN, w: lw });
        P.push({ k: 'path', cmds: polyPath([[L / 2 - hh * 1.8, yb - hh], [L / 2, yb], [L / 2 - hh * 1.8, yb + hh]].map(q => mapp(base, q)), true), f: GREEN });
        break;
      }
      const tf = mmul(base, mat(-s.w / 2 * kk, -s.h / 2 * kk, 0, kk));
      P.push({ k: 'sym', id: m.id, tf });
      if (kind === 'door' && m.label) P.push({ k: 'text', x: m.x, y: m.y, size: s.h * .58 * kk, text: String(m.label), c: '#030505', anchor: 'middle', vcenter: true, r: m.r || 0 });
      if (s.tf && m.label) {
        const [x0, y0, x1, y1] = s.tf, c = mapp(tf, [(x0 + x1) / 2, (y0 + y1) / 2]);
        const sz = Math.min((y1 - y0) * .72, (x1 - x0) * .9 / Math.max(1, textW(m.label, 1))) * kk;
        P.push({ k: 'text', x: c[0], y: c[1], size: sz, text: m.label, c: '#000', anchor: 'middle', vcenter: true, r: m.r || 0 });
      }
      if (m.note) { const c = mapp(mmul(base0, mat(-s.w / 2 * kk, -s.h / 2 * kk, 0, kk)), [s.w + 1.5, s.h / 2]); P.push({ k: 'text', x: c[0], y: c[1], size: 2 * MM, text: m.note, c: '#000', anchor: 'start', vcenter: true, r: m.r || 0 }); }
      break;
    }
    case 'line': {
      const L = LINES[m.style];
      P.push(...linePrims(L, m.pts, k, L.w * k));
      break;
    }
    case 'area': {
      P.push(...areaPrims(AREAS[m.style], m.pts, k));
      break;
    }
    case 'arrow': case 'pen': case 'leader': {
      const st = getSt(m);
      if (m.pts.length < 2) break;
      if (m.t === 'pen' && m.closed && m.pts.length >= 3) {   // lukket figur: udfyldes og formateres som et rektangel
        const cmds = polyPath(m.pts, true);
        if (st.fc) P.push({ k: 'path', cmds, f: st.fc, fo: st.fo ?? 1 });
        if (st.sc && st.sw > 0) P.push(strokeP(cmds, st, { cap: dashArr(st).cap === 'butt' ? 'butt' : 'round' }));
        break;
      }
      P.push(...arrowLinePrims(m.pts, st, st.head || 'none', st.tail || 'none'));
      break;
    }
    case 'rect': case 'ellipse': {
      const st = getSt(m), cmds = m.t === 'rect' ? rectPath(m.x, m.y, m.w, m.h) : ellipsePath(m.x + m.w / 2, m.y + m.h / 2, Math.abs(m.w / 2), Math.abs(m.h / 2));
      if (st.fc) P.push({ k: 'path', cmds, f: st.fc, fo: st.fo ?? 1 });
      if (st.sc && st.sw > 0) P.push(strokeP(cmds, st, { cap: dashArr(st).cap === 'butt' ? 'butt' : 'round' }));
      break;
    }
    case 'cloud': {
      const st = getSt(m), cmds = cloudPath(m.pts, (st.arc || 4) * MM / 2);
      if (st.fc) P.push({ k: 'path', cmds, f: st.fc, fo: st.fo ?? 1 });
      if (st.sc && st.sw > 0) P.push(strokeP(cmds, st));
      break;
    }
    case 'box': {
      const g = boxGeom(m), st = g.st;
      boxLeaderEnds(m, p).forEach(L => P.push(...arrowLinePrims([L.a, L.t], st, L.link ? (st.linkHead || 'none') : st.head, 'none').map(q => Object.assign(q, { noRot: true }))));
      const cmds = rectPath(m.x, m.y, m.w, g.h);
      if (st.fc) P.push({ k: 'path', cmds, f: st.fc, fo: st.fo ?? 1 });
      if (st.sc && st.sw > 0) P.push(Object.assign(strokeP(cmds, st), { cap: 'butt', join: 'miter' }));
      if (editing !== m.key && g.rich) {
        let y = m.y + g.pad;
        g.rich.forEach(l => {
          let x = st.ta === 'center' ? m.x + m.w / 2 - l.w / 2 : st.ta === 'right' ? m.x + m.w - g.pad - l.w : m.x + g.pad; const by = y + l.max * .8;
          l.runs.forEach(r => { P.push({ k: 'text', x, y: by, size: r.size, text: r.t, c: st.tc, o: st.to ?? 1, bold: st.fb, italic: st.fi, anchor: 'start' }); x += r.w; }); y += l.max * 1.25;
        });
      }
      if (editing !== m.key) g.lines.forEach((l, i) => {
        const x = st.ta === 'center' ? m.x + m.w / 2 : st.ta === 'right' ? m.x + m.w - g.pad : m.x + g.pad;
        P.push({ k: 'text', x, y: m.y + g.pad + g.ts * .8 + i * g.lh, size: g.ts, text: l, c: st.tc, o: st.to ?? 1, bold: st.fb, italic: st.fi, anchor: st.ta === 'center' ? 'middle' : st.ta === 'right' ? 'end' : 'start' });
      });
      break;
    }
    case 'text': {
      const st = getSt(m), size = st.ts * MM, lines = String(m.text ?? '').split('\n'), lh = size * 1.25;
      const w = Math.max(...lines.map(l => textW(l, size, st.fb, st.fi)));
      const ax = st.ta === 'center' ? -w / 2 : st.ta === 'right' ? -w : 0;
      if (st.fc || st.sc) {
        const cm = rectPath(m.x + ax - size * .4, m.y - size * 1.05, w + size * .8, lh * lines.length + size * .3);
        if (st.fc) P.push({ k: 'path', cmds: cm, f: st.fc, fo: st.fo ?? 1 });
        if (st.sc && st.sw > 0) P.push(Object.assign(strokeP(cm, st), { cap: 'butt' }));
      }
      if (editing !== m.key) lines.forEach((l, i) => P.push({ k: 'text', x: m.x, y: m.y + i * lh, size, text: l, c: st.tc, o: st.to ?? 1, anchor: st.ta === 'center' ? 'middle' : st.ta === 'right' ? 'end' : 'start', bold: st.fb, italic: st.fi, r: m.r || 0, ox: m.x, oy: m.y }));
      break;
    }
    case 'meas': {
      if (m.kind === 'calib') break;
      const st = getSt(m), w = st.sw * MM, ts = st.ts * MM, pts = m.pts, close = m.kind === 'area';
      let val, txt, at; const km = ppm(p);   // mål regnes altid med den rigtige målestok
      if (close) { val = polyArea(pts) / km / km; txt = fmt(val) + ' m²'; at = centroid(pts); }
      else { val = polyLen(pts) / km; txt = fmt(val) + ' m'; at = midOfPoly(pts); }
      const over = m.kind === 'walk' && doc.walkLimit && val > doc.walkLimit;
      const col = over ? '#d0021b' : st.sc;
      if (m.kind === 'walk') txt = 'Ganglængde ' + txt + (over ? ' > ' + fmt(doc.walkLimit, 0) + ' m' : '');
      P.push({ k: 'path', cmds: polyPath(pts, close), s: col, so: st.so, w, dash: close ? [1.5 * MM, .8 * MM] : null });
      pts.forEach(q => P.push({ k: 'path', cmds: circlePath(q[0], q[1], .5 * MM), f: col }));
      const tw = textW(txt, ts) + ts * .6;
      if (close) {   // areal: etiketten midt i fladen
        P.push({ k: 'path', cmds: rectPath(at[0] - tw / 2, at[1] - ts * .85, tw, ts * 1.4), f: '#ffffff', s: col, w: .15 * MM });
        P.push({ k: 'text', x: at[0], y: at[1] + ts * .32, size: ts, text: txt, c: col, anchor: 'middle' });
      } else {       // længde og ganglængde: etiketten over målestregen, midt på og parallelt med den
        const L = measLabel(m, tw, ts), c = L.c, cs = Math.cos(L.a * Math.PI / 180), sn = Math.sin(L.a * Math.PI / 180);
        const corner = (u, v) => [c[0] + u * cs - v * sn, c[1] + u * sn + v * cs];
        P.push({ k: 'path', cmds: polyPath([corner(-tw / 2, -L.h / 2), corner(tw / 2, -L.h / 2), corner(tw / 2, L.h / 2), corner(-tw / 2, L.h / 2)], true), f: '#ffffff', s: col, w: .15 * MM, cap: 'butt' });
        P.push({ k: 'text', x: c[0], y: c[1] + ts * .35, size: ts, text: txt, c: col, anchor: 'middle', r: L.a, ox: c[0], oy: c[1] });
      }
      break;
    }
    case 'kurve': P.push(...kurvePrims(m, p)); break;
    case 'title': P.push(...scalePrims(titlePrims(m, p), [m.x, m.y], titleS(m))); break;
    case 'legend': P.push(...legendPrims(m, p)); break;
    case 'img': {
      const I = IMG[m.img];
      if (!I) { P.push({ k: 'path', cmds: rectPath(m.x, m.y, m.w, m.h), s: BRANDR_MAGENTA, w: .3 * MM, dash: [2 * MM, 1 * MM] }); break; }
      P.push({ k: 'img', iid: m.img, src: I.src, x: m.x, y: m.y, w: m.w, h: m.h, o: m.o ?? 1, par: 'none', fx: m.fx, fy: m.fy });
      if (m.frame) P.push({ k: 'path', cmds: rectPath(m.x, m.y, m.w, m.h), s: '#000000', w: .25 * MM, cap: 'butt' });
      break;
    }
  }
  return P;
}
/* Etiket på længdemål: midt på stregen, parallelt med det stykke, midten ligger på, og løftet over stregen,
   så tallet også kan læses på korte mål. Teksten vender altid, så den læses fra venstre eller nedefra. */
function measLabel(m, tw, ts) {
  const p = m.pts, mid = midOfPoly(p), L = polyLen(p) / 2;
  let acc = 0, a = 0;
  for (let i = 1; i < p.length; i++) { const d = dist(p[i - 1], p[i]); if (acc + d >= L && d > 0) { a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]) * 180 / Math.PI; break; } acc += d; }
  if (a >= 90) a -= 180; if (a < -90) a += 180;
  const h = ts * 1.4, st = getSt(m), off = h / 2 + (st.sw || .25) * MM / 2 + .8 * MM, r = a * Math.PI / 180;
  return { c: [mid[0] + Math.sin(r) * off, mid[1] - Math.cos(r) * off], a, h, tw };
}
function midOfPoly(p) {
  const L = polyLen(p) / 2; let acc = 0;
  for (let i = 1; i < p.length; i++) { const d = dist(p[i - 1], p[i]); if (acc + d >= L) { const t = d ? (L - acc) / d : 0; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; } acc += d; }
  return p[0];
}

/* ---------- tegningshoved (bilag 13, figur 1.2) ----------
   Alle tekster kan rettes: værdierne ligger i doc.sag, feltnavnene i doc.tbl (tom = standard).
   Dobbeltklik på et felt på tegningen åbner det i panelet. Lange tekster gøres mindre, så de holder sig i feltet. */
const TB = { w: 170, rows: [11, 9, 9], gr: 5, cols: [17, 33, 26, 30, 36, 28] };
const TB_LABELS = { emne: 'Emne:', tegning: 'Tegning:', sagsnr: 'Sags nr.:', dato: 'Dato:', revdato: 'Rev. dato:', maal: 'Mål:', udf: 'Udførende:', ktrl: 'Kontrollerende:', cert: 'Certificeringsnr.:', fri: '', tegnnr: 'Tegn. nr.', rev: 'Rev. nr.', type: 'BRANDPLAN', revkomb: 'Rev. / dato' };
const TB_GRID = [['sagsnr', 'udf'], ['dato', 'ktrl'], ['revdato', 'cert'], ['maal', 'fri']];
/* Tegningerne i en sag: ét dokument pr. kode (B14). Koden står i tegningsnummeret: 2600000-BPLAN */
const PLAN_TYPES = {
  BPLAN: { navn: 'Brandplaner', type: 'BRANDPLAN', titel: 'Brandplan' },
  SPLAN: { navn: 'Brandsituationsplan', type: 'BRANDSITUATIONSPLAN', titel: 'Situationsplan' },
  EKS: { navn: 'Eksisterende forhold', type: 'EKSISTERENDE FORHOLD', titel: 'Eksisterende forhold' },
};
function planKode(nr = doc.sag.tegnnr, name = '') {
  const re = /^\d{7}-(BPLAN|SPLAN|EKS)(?![A-Za-z0-9])/i, m = re.exec(String(nr || '').normalize('NFC').trim()) || re.exec(String(name || '').normalize('NFC').trim());
  return m ? m[1].toUpperCase() : '';
}
function tbLabel(k) { const o = doc.tbl || {}; if (o[k] != null) return o[k]; if (k === 'type') { const t = PLAN_TYPES[planKode()]; if (t) return t.type; } return TB_LABELS[k]; }
/* Tegningens titel står pr. side (fx "Stueetage"); doc.sag.tegning er standarden for sider uden egen titel */
function pageTitle(p) { return (p && p.tegning) || doc.sag.tegning || ''; }
/* Tegn. nr. med sidetal, når dokumentet har flere sider: "2600000-BPLAN · 2/5" */
function tegnNrOf(p) {
  const S = doc.sag, n = pdfDoc ? pdfDoc.numPages : doc.pages.length, i = p ? doc.pages.indexOf(p) : -1;
  return S.tegnnr && n > 1 && i >= 0 ? `${S.tegnnr} · ${i + 1}/${n}` : (S.tegnnr || '');
}
/* Tegningshovedet findes i to udseender: Brandr (standard, 170 × 42 mm) og Figur 1.2 (klassisk, m.v = 'klassisk') */
const isClassic = m => !!(m && m.v === 'klassisk');
function titleSize0(m) { return isClassic(m) ? [TB.w * MM, (TB.rows.reduce((a, b) => a + b) + TB.gr * 4) * MM] : [BT.w * MM, BT.h * MM]; }
/* Tegningshovedet kan gøres større og mindre (m.s, 40–300 %); alt i det, også skriften, følger med */
const titleS = m => (m && m.s) || 1;
function titleSize(m) { const [w, h] = titleSize0(m), k = titleS(m); return [w * k, h * k]; }
/* skalér primitiver om et punkt (tegningshovedets øverste venstre hjørne) */
function scalePrims(P, o, k) {
  if (k === 1) return P;
  const S = (x, y) => [o[0] + (x - o[0]) * k, o[1] + (y - o[1]) * k];
  return P.map(q => {
    if (q.k === 'path') return Object.assign({}, q, { cmds: q.cmds.map(cm => { const r = [cm[0]]; for (let i = 1; i + 1 < cm.length; i += 2) r.push(...S(cm[i], cm[i + 1])); return r; }), w: q.w != null ? q.w * k : q.w, dash: q.dash && q.dash.map(v => v * k) });
    if (q.k === 'text') { const [x, y] = S(q.x, q.y), r = Object.assign({}, q, { x, y, size: q.size * k, ls: (q.ls || 0) * k }); if (q.ox != null) [r.ox, r.oy] = S(q.ox, q.oy); return r; }
    if (q.k === 'img') { const [x, y] = S(q.x, q.y); return Object.assign({}, q, { x, y, w: q.w * k, h: q.h * k }); }
    return q;
  });
}
/* Brandr-udseendet (forslag C, 15-12-2026), alle mål i mm */
const BT = { w: 170, h: 42, band: 1, pl: 3.2, pt: 2.8, pb: 2.4, pr: 3.2, left: 58, gap: 4.4, colGap: 3.6, lab: 18.4,
  ink: '#1C1F24', grey: '#6B6F76', line: '#D9D4CB', orange: '#E8590C',
  cols: [['sagsnr', 'dato', 'revkomb', 'maal'], ['udf', 'ktrl', 'cert', 'tegnnr']] };
const fmtDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : (v || ''); };
/* emnet deles i sagsnavn og adresse ved første komma (eller linjeskift) */
function emneLines(e) { e = String(e || '').trim(); if (!e) return []; if (e.includes('\n')) return e.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 3); const i = e.indexOf(', '); return i > 0 ? [e.slice(0, i), e.slice(i + 2)] : [e]; }
function btValue(k, p) {
  const S = doc.sag;
  if (k === 'dato') return fmtDate(S.dato);
  if (k === 'maal') return maalText(p);
  if (k === 'revkomb') return (S.rev || S.revdato) ? `${S.rev || '–'} / ${S.revdato ? fmtDate(S.revdato) : '–'}` : '–';
  if (k === 'tegnnr') return tegnNrOf(p);
  return S[k] || '';
}
const btLabel = k => String(tbLabel(k) || '').replace(/:\s*$/, '');
function btGeom(m) {
  const x = m.x, y = m.y, top = y + (BT.band + BT.pt) * MM, bot = y + (BT.h - BT.pb) * MM;
  const lx = x + BT.pl * MM, gx = lx + (BT.left + BT.gap) * MM, gw = (BT.w - BT.pl - BT.left - BT.gap - BT.pr) * MM, cw = (gw - BT.colGap * MM) / 2;
  const addrN = Math.max(1, emneLines(doc.sag.emne).length), aLh = 2.4 * 1.35 * MM;
  const aLast = bot - .6 * MM, aFirst = aLast - (addrN - 1) * aLh, tBase = aFirst - 3.96 * MM, kBase = tBase - 4.6 * MM;
  const logoH = 19.2 * MM * 281 / 900;
  return { x, y, top, bot, lx, gx, gw, cw, rh: (bot - top) / 4, aLh, aFirst, tBase, kBase, logoH };
}
function tbCols() { const cx = [0]; TB.cols.forEach(c => cx.push(cx[cx.length - 1] + c * MM)); return cx; }
/* felternes placering (til dobbeltklik): [nøgle, x0, y0, x1, y1] */
function titleCells(m) {
  if (!isClassic(m)) {
    const G = btGeom(m), out = [];
    out.push(['firma', G.lx, G.top, G.lx + BT.left * MM, G.top + G.logoH + 1 * MM]);
    out.push(['tegning', G.lx, G.top + G.logoH + 1 * MM, G.lx + BT.left * MM, G.aFirst - 2.4 * MM]);
    out.push(['emne', G.lx, G.aFirst - 2.4 * MM, G.lx + BT.left * MM, G.bot]);
    BT.cols.forEach((col, ci) => col.forEach((k, ri) => { const cx = G.gx + ci * (G.cw + BT.colGap * MM); out.push([k === 'revkomb' ? 'rev' : k, cx, G.top + ri * G.rh, cx + G.cw, G.top + (ri + 1) * G.rh]); }));
    return out;
  }
  const x = m.x, y = m.y, W = TB.w * MM, r = TB.rows.map(v => v * MM), g = TB.gr * MM, cx = tbCols(), out = [];
  out.push(['firma', x, y, x + W, y + r[0]]);
  out.push(['emne', x, y + r[0], x + W, y + r[0] + r[1]]);
  out.push(['tegning', x, y + r[0] + r[1], x + W, y + r[0] + r[1] + r[2]]);
  const yy = y + r[0] + r[1] + r[2];
  TB_GRID.forEach((row, i) => { out.push([row[0], x, yy + g * i, x + cx[2], yy + g * (i + 1)]); out.push([row[1], x + cx[2], yy + g * i, x + cx[4], yy + g * (i + 1)]); });
  out.push(['tegnnr', x + cx[4], yy, x + cx[5], yy + g * 2]); out.push(['rev', x + cx[5], yy, x + W, yy + g * 2]);
  return out;
}
function titleFieldAt(m, pt) { const k = titleS(m); pt = [m.x + (pt[0] - m.x) / k, m.y + (pt[1] - m.y) / k]; const c = titleCells(m).find(c => pt[0] >= c[1] && pt[0] <= c[3] && pt[1] >= c[2] && pt[1] <= c[4]); return c ? c[0] : 'emne'; }
function titlePrimsBrandr(m, p) {
  const S = doc.sag, P = [], G = btGeom(m), W = BT.w * MM, H = BT.h * MM;
  const T = (x, y, t, sz, o = {}) => {
    if (!t) return;
    let size = sz * MM; const w = o.w || 400, ls = (o.ls || 0) * size;
    if (o.maxW) { const tw = plexW(String(t), size, w, ls); if (tw > o.maxW) size *= Math.max(.5, o.maxW / tw); }
    P.push({ k: 'text', x, y, size, text: String(t), c: o.c || BT.ink, anchor: 'start', ff: 'plex', w, ls: (o.ls || 0) * size, bold: w >= 600 });
  };
  const L = (x1, y1, x2, y2) => P.push({ k: 'path', cmds: [['M', x1, y1], ['L', x2, y2]], s: BT.line, w: .2 * MM, cap: 'butt' });
  P.push({ k: 'path', cmds: rectPath(G.x, G.y, W, H), f: '#ffffff' });   // hvid baggrund uden ramme
  P.push({ k: 'path', cmds: rectPath(G.x, G.y, W, BT.band * MM), f: BT.orange });
  // venstre: logo, dokumenttype, titel og emne
  const logo = doc.logo || BRANDR_LOGO;
  if (logo) { const lw = 19.2 * MM, lh = Math.min(lw * logo.h / logo.w, 9 * MM); P.push({ k: 'img', x: G.lx, y: G.top, w: lh * logo.w / logo.h, h: lh, src: logo.src, brandr: !doc.logo }); }
  else T(G.lx, G.top + 4.5 * MM, S.firma || 'Firmanavn', 4.2, { w: 700, maxW: BT.left * MM });
  T(G.lx, G.kBase, [tbLabel('type'), S.stade].filter(Boolean).join(' · ').toUpperCase(), 2.0, { w: 600, c: BT.orange, ls: .22, maxW: BT.left * MM });
  T(G.lx, G.tBase, pageTitle(p), 4.8, { w: 700, maxW: BT.left * MM });
  emneLines(S.emne).forEach((l, i) => T(G.lx, G.aFirst + i * G.aLh, l, 2.4, { c: BT.grey, maxW: BT.left * MM }));
  // højre: felter i to kolonner med tynde streger som i Word-skabelonerne
  BT.cols.forEach((col, ci) => {
    const cx = G.gx + ci * (G.cw + BT.colGap * MM);
    L(cx, G.top, cx + G.cw, G.top);
    col.forEach((k, ri) => {
      const y0 = G.top + ri * G.rh, mid = y0 + G.rh / 2;
      T(cx + .4 * MM, mid + 1.9 * MM * .35, btLabel(k), 1.9, { c: BT.grey, maxW: (BT.lab - .8) * MM });
      T(cx + (.4 + BT.lab) * MM, mid + 2.3 * MM * .36, btValue(k, p), 2.3, { w: k === 'tegnnr' ? 700 : 400, maxW: G.cw - (BT.lab + .8) * MM });
      L(cx, y0 + G.rh, cx + G.cw, y0 + G.rh);
    });
  });
  return P;
}
function titlePrims(m, p) {
  if (!isClassic(m)) return titlePrimsBrandr(m, p);
  const S = doc.sag, P = [], x = m.x, y = m.y, W = TB.w * MM, lw = .25 * MM, thin = .15 * MM;
  const [, H] = titleSize0(m);
  const L = (x1, y1, x2, y2, w = thin) => P.push({ k: 'path', cmds: [['M', x1, y1], ['L', x2, y2]], s: '#000000', w, cap: 'butt' });
  const T = (tx, ty, t, sz, bold, maxW) => {
    if (!t) return;
    let size = sz * MM;
    if (maxW) { const w = textW(String(t), size, bold); if (w > maxW) size *= Math.max(.5, maxW / w); }
    P.push({ k: 'text', x: tx, y: ty, size, text: String(t), c: '#000000', anchor: 'start', bold });
  };
  P.push({ k: 'path', cmds: rectPath(x, y, W, H), f: '#ffffff' });
  let yy = y;
  const r0 = TB.rows[0] * MM;
  if (doc.logo) {
    const ih = r0 - 2 * MM, iw = Math.min(ih * doc.logo.w / doc.logo.h, 60 * MM);
    P.push({ k: 'img', x: x + 3 * MM, y: yy + 1 * MM, w: iw, h: iw / doc.logo.w * doc.logo.h, src: doc.logo.src });
  } else T(x + 12 * MM, yy + r0 * .65, S.firma || 'Firmanavn', 4.2, true, W - 14 * MM);
  yy += r0; L(x, yy, x + W, yy, lw);
  T(x + 1.5 * MM, yy + 3 * MM, tbLabel('emne'), 1.8, false, 10 * MM); T(x + 12 * MM, yy + TB.rows[1] * MM * .7, S.emne, 3.4, false, W - 13.5 * MM);
  yy += TB.rows[1] * MM; L(x, yy, x + W, yy, lw);
  T(x + 1.5 * MM, yy + 3 * MM, tbLabel('tegning'), 1.8, false, 10 * MM); T(x + 12 * MM, yy + TB.rows[2] * MM * .7, pageTitle(p), 3.4, false, W - 13.5 * MM);
  yy += TB.rows[2] * MM; L(x, yy, x + W, yy, lw);
  const cx = tbCols();
  const g = TB.gr * MM;
  for (let i = 1; i < 4; i++) L(x, yy + g * i, x + cx[4], yy + g * i);
  [1, 2, 3].forEach(i => L(x + cx[i], yy, x + cx[i], yy + 4 * g));
  L(x + cx[4], yy, x + cx[4], yy + 4 * g, lw);
  const val = k => k === 'maal' ? maalText(p) : S[k];
  TB_GRID.forEach((r, i) => {
    const by = yy + g * i + g * .68;
    T(x + cx[0] + 1.2 * MM, by, tbLabel(r[0]), 1.8, false, cx[1] - cx[0] - 2 * MM); T(x + cx[1] + 1.2 * MM, by, val(r[0]), 2.1, false, cx[2] - cx[1] - 2 * MM);
    T(x + cx[2] + 1.2 * MM, by, tbLabel(r[1]), 1.8, false, cx[3] - cx[2] - 2 * MM); T(x + cx[3] + 1.2 * MM, by, val(r[1]), 2.1, false, cx[4] - cx[3] - 2 * MM);
  });
  T(x + cx[4] + 1.5 * MM, yy + g * .68, tbLabel('tegnnr'), 1.8, false, cx[5] - cx[4] - 2.5 * MM); T(x + cx[5] + 1.5 * MM, yy + g * .68, tbLabel('rev'), 1.8, false, cx[6] - cx[5] - 2.5 * MM);
  T(x + cx[4] + 1.5 * MM, yy + g * 1.75, tegnNrOf(p), 2.6, false, cx[5] - cx[4] - 2.5 * MM); T(x + cx[5] + 1.5 * MM, yy + g * 1.75, S.rev, 2.6, false, cx[6] - cx[5] - 2.5 * MM);
  return P;
}

/* ---------- egne signaturer i forklaringen ----------
   En streg, pil eller figur kommer med i signaturforklaringen, når den har et navn (m.lg). Markeringer med
   samme navn og samme udseende giver én linje. Navnet ligger på markeringen og følger derfor med ved kopi og fletning. */
const OWN_TYPES = ['pen', 'arrow', 'leader', 'rect', 'ellipse', 'cloud'];
const isFill = m => m.t === 'rect' || m.t === 'ellipse' || m.t === 'cloud' || (m.t === 'pen' && !!m.closed);
function ownLook(m) {   // udseendet som nøgle
  const s = getSt(m), f = isFill(m), line = !!s.sc && s.sw > 0;
  return JSON.stringify([m.t === 'pen' && m.closed ? 'rect' : m.t, line ? [s.sc, +s.sw, s.so ?? 1, s.dash || 'solid'] : 0, f ? (s.fc ? [s.fc, s.fo ?? 1] : 0) : [s.head || 'none', s.tail || 'none']]);
}
const ownKey = m => m.lg.trim() + '|' + ownLook(m);
function ownItems(pages = doc.pages.filter(Boolean)) {
  const M = new Map();
  pages.forEach(p => p.marks.forEach(m => {
    if (m.lg == null || !OWN_TYPES.includes(m.t)) return;
    const k = ownKey(m); if (M.has(k)) M.get(k).n++;
    else M.set(k, { kind: 'own', key: k, name: m.lg.trim() || 'Egen signatur (skriv navn)', lg: m.lg.trim(), t: m.t, closed: !!m.closed, st: getSt(m), n: 1 });
  }));
  return [...M.values()];
}
function ownPrims(o, ix, cy, iw, ih) {   // prøven i forklaringen og i venstre panel
  const st = Object.assign({}, o.st, { sw: Math.min(o.st.sw || 0, 1.6) }), P = [];
  if (!isFill(o)) return arrowLinePrims([[ix, cy], [ix + iw, cy]], st, st.head || 'none', st.tail || 'none');
  const x = ix, w = iw * .94, y = cy - ih * .4, h = ih * .8;
  const cmds = o.t === 'ellipse' ? ellipsePath(x + w / 2, cy, w / 2, h / 2) : o.t === 'cloud' ? cloudPath(rectPts([x + ih * .1, y + ih * .1], [x + w - ih * .1, y + h - ih * .1]), ih * .16) : rectPath(x, y, w, h);
  if (st.fc) P.push({ k: 'path', cmds, f: st.fc, fo: st.fo ?? 1 });
  if (st.sc && st.sw > 0) P.push(strokeP(cmds, st));
  return P;
}
const ownArmed = t => { const o = toolArg && tool === t && OWN_TYPES.includes(t) ? ownItems().find(i => i.key === toolArg) : null; return o || null; };
function drawSt(t) { const o = ownArmed(t); return o ? Object.assign({}, o.st) : newSt(t); }   // stil til en ny markering
/* gruppen «Egne signaturer» i venstre panel: klik for at tegne en mere med samme navn og udseende */
let ownSig = null;
function renderOwn(force) {
  const box = document.getElementById('ownGrp'); if (!box) return;
  const its = ownItems(), sig = its.map(i => i.key).join('\n'); if (!force && sig === ownSig) return; ownSig = sig;
  box.querySelector('summary span').textContent = its.length;
  box.querySelector('.lines').innerHTML = its.length
    ? its.map(o => `<button class="line-item${tool === o.t && toolArg === o.key ? ' on' : ''}" data-tool="${o.t}" data-arg="${esc(o.key)}" title="Tegn: ${esc(o.name)}"><svg width="40" height="16" viewBox="0 0 ${40 / 16 * 5 * MM} ${5 * MM}" aria-hidden="true">${ownPrims(o, .5 * MM, 2.5 * MM, 11.5 * MM, 5 * MM).map(primSVG).join('')}</svg><span>${esc(o.name)}</span></button>`).join('')
    : '<p class="muted sm">Tegn fx en streg, vælg den, og sæt flueben i <b>Vis i signaturforklaringen</b>.</p>';
}
/* felter i højre panel */
function ownSection(m, ms = [m]) {
  const on = m.lg != null, names = [...new Set(ownItems().map(o => o.lg).filter(Boolean))];
  let h = `<h4>Signaturforklaring</h4><label class="chk"><input type="checkbox" id="p-lgon" ${on ? 'checked' : ''}> Vis i signaturforklaringen</label>`;
  if (!on) return h;
  h += field('p-lg', 'Navn i signaturforklaringen', m.lg, 'text', 'list="ownNames" placeholder="fx Redningsvej"') + `<datalist id="ownNames">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
  const st = getSt(m), c = String(st.sc || '').toLowerCase(), hit = !isFill(m) && Object.values(LINES).find(L => L.c === c);
  if (hit) h += `<p class="muted sm warnc">Farven bruges i bilag 13 til «${esc(hit.name.replace(/ \/ A2-s1,d0/, ''))}». Vælg en anden farve, hvis stregen kan forveksles.</p>`;
  const look = ownLook(m), n = doc.pages.reduce((a, p) => a + (p ? p.marks.filter(x => !ms.includes(x) && OWN_TYPES.includes(x.t) && ownLook(x) === look && x.lg !== m.lg).length : 0), 0);
  if (n) h += `<div class="acts"><button class="btn" id="p-lgall" title="Giv alle markeringer med samme udseende dette navn, på alle sider">Samme navn på ${n} mere med samme udseende</button></div>`;
  if (!doc.pages.some(p => p && p.marks.some(x => x.t === 'legend'))) h += '<p class="muted sm">Placér signaturforklaringen med <b>Forklaring</b> i værktøjslinjen.</p>';
  return h;
}
function ownList() {   // når signaturforklaringen er valgt: ret navnet for alle på én gang
  const its = ownItems(); if (!its.length) return '<p class="muted sm">Egne signaturer: vælg en streg, pil eller figur på tegningen, og sæt flueben i <b>Vis i signaturforklaringen</b>.</p>';
  return `<h4>Egne signaturer</h4>${its.map((o, i) => `<div class="door ownrow"><svg width="30" height="12" viewBox="0 0 ${12.5 * MM} ${5 * MM}" aria-hidden="true">${ownPrims(o, .5 * MM, 2.5 * MM, 11.5 * MM, 5 * MM).map(primSVG).join('')}</svg><input data-own="${i}" value="${esc(o.lg)}" placeholder="Skriv navn" aria-label="Navn på egen signatur ${i + 1}"><button class="ib" data-ownx="${i}" title="Fjern fra signaturforklaringen (markeringen bliver på tegningen)" aria-label="Fjern fra signaturforklaringen">×</button></div>`).join('')}`;
}
function bindOwnList() {
  const its = ownItems(), each = (o, fn) => { const ms = []; doc.pages.forEach(p => p && p.marks.forEach(m => { if (m.lg != null && OWN_TYPES.includes(m.t) && ownKey(m) === o.key) ms.push(m); })); ms.forEach(fn); };
  document.querySelectorAll('[data-own]').forEach(i => i.addEventListener('change', () => { snap(); each(its[i.dataset.own], m => { m.lg = i.value; }); renderMarks(); renderProps(); }));
  document.querySelectorAll('[data-ownx]').forEach(b => b.addEventListener('click', () => { snap(); each(its[b.dataset.ownx], m => { delete m.lg; }); renderMarks(); renderProps(); }));
}

/* ---------- signaturforklaring (bilag 13, 1.2.2) ---------- */
/* Indhold: kun sidens egne signaturer eller alle siders. Valget ligger på den enkelte forklaring (m.all); ellers tegningens standard */
const legendAllOf = m => m && m.all != null ? m.all : doc.legendAll;
function legendItems(p, m) {
  const pages = legendAllOf(m) ? doc.pages.filter(Boolean) : [p];
  const sy = new Map(), ln = new Set(), ar = new Set(), doors = new Set(), kv = new Set(); let kvTl = false;
  pages.forEach(pp => pp.marks.forEach(m => {
    if (m.t === 'sym') {
      if (DOOR_FIXED[m.id]) doors.add(+DOOR_FIXED[m.id]);
      else if (m.id === 's03') { if (m.label) doors.add(+m.label || m.label); }
      else sy.set(m.id, true);
    }
    if (m.t === 'line') ln.add(m.style);
    if (m.t === 'area') ar.add(m.style);
    if (m.t === 'kurve') { kv.add(m.id); if (m.tl) kvTl = true; }
  }));
  const items = [];
  [...doors].sort((a, b) => a - b).forEach(n => {
    const fixed = { 1: SYMBYID.s00.name, 2: SYMBYID.s01.name, 3: SYMBYID.s02.name }[n];
    items.push({ kind: 'door', n, name: fixed ? fixed.replace('Gående branddør', 'Gående dør') : (doc.doors[n] || 'Dør nr. ' + n + ' (angiv klassifikation)') });
  });
  Object.keys(LINES).filter(k => ln.has(k)).forEach(k => items.push({ kind: 'line', key: k, name: LINES[k].name }));
  Object.keys(AREAS).filter(k => ar.has(k)).forEach(k => items.push({ kind: 'area', key: k, name: AREAS[k].name }));
  SYM.filter(s => sy.has(s.id)).forEach(s => items.push({ kind: 'sym', id: s.id, name: s.name }));
  if (kv.size && KURV) {   // kørekurver: én forklaring uanset antal kurver
    items.push({ kind: 'kurve', name: `Kørekurve, arealbehov: ${KURV.koeretoej}, køremåde B (${KURV_SRC}, afsnit 5.2.2.2)` });
    items.push({ kind: 'kurvespor', name: 'Kørekurve, sporareal (yderste og inderste hjulspor)' });
    if (kvTl) items.push({ kind: 'kurvetl', name: `Kørekurve, arealtillæg ${fmt(KURV.tillaeg, 1)} m (vejreglerne)` });
  }
  items.push(...ownItems(pages));
  return items;
}
const LG = { w: 125, row: 6.5, icon: 16, ts: 2.0, head: 9 };
function legendPrims(m, p) {
  const P = [], items = legendItems(p, m), x = m.x, y = m.y, W = LG.w * MM, ts = LG.ts * MM, k = gppm(p);
  const textX = x + (LG.icon + 4) * MM, maxW = W - (LG.icon + 6) * MM;
  const rows = items.map(it => ({ it, lines: wrapText(it.name, ts, maxW) }));
  const H = LG.head * MM + rows.reduce((s, r) => s + Math.max(LG.row * MM, (r.lines.length * 1.25 * LG.ts + 2.4) * MM), 0) + 2 * MM;
  P.push({ k: 'path', cmds: rectPath(x, y, W, H), f: '#ffffff' });   // hvid baggrund uden ramme
  P.push({ k: 'text', x: x + 3 * MM, y: y + 6 * MM, size: 3 * MM, text: 'Signaturforklaring', c: '#000000', bold: true, anchor: 'start' });
  let yy = y + LG.head * MM;
  rows.forEach(({ it, lines }) => {
    const rh = Math.max(LG.row * MM, (lines.length * 1.25 * LG.ts + 2.4) * MM), cy = yy + rh / 2, ix = x + 3 * MM, iw = LG.icon * MM, ih = (LG.row - 1.5) * MM;
    if (it.kind === 'sym' || it.kind === 'door') {
      const id = it.kind === 'door' ? ({ 1: 's00', 2: 's01', 3: 's02' }[it.n] || 's03') : it.id, s = SYMBYID[id];
      if (PARAM[id] === 'pers' || PARAM[id] === 'flow') {
        const at = x0 => prims({ t: 'sym', id, x: x0, y: cy, s: 1, label: 'XXX' }, { ptPerM: ih * .62 / doc.symScale });
        const left = Math.min(...at(0).flatMap(q => q.k === 'text' ? [q.x - textW(q.text, q.size) / 2] : q.cmds.filter(c => c.length > 2).map(c => c[1])));
        P.push(...at(ix - left));
      } else {
        const kk = Math.min(ih / s.h, iw / s.w);
        P.push({ k: 'sym', id, tf: [kk, 0, 0, kk, ix, cy - s.h * kk / 2] });
        if (id === 's03') P.push({ k: 'text', x: ix + s.w * kk / 2, y: cy, size: s.h * .58 * kk, text: String(it.n), c: '#030505', anchor: 'middle', vcenter: true });
      }
    } else if (it.kind === 'line') {
      const L = LINES[it.key], w = Math.min(L.w * k, 1.6 * MM);
      P.push(...linePrims(L, L.ends ? [[ix + w / 2, cy - ih * .15], [ix + iw * .8, cy - ih * .15]] : [[ix, cy], [ix + iw, cy]], k, w));
    } else if (it.kind === 'kurve') {
      P.push({ k: 'path', cmds: rectPath(ix, cy - ih * .3, iw, ih * .6), f: KURV_RED, fo: .12 });
      [cy - ih * .3, cy + ih * .3].forEach(yv => P.push({ k: 'path', cmds: polyPath([[ix, yv], [ix + iw, yv]]), s: KURV_RED, so: .85, w: .35 * MM }));
    } else if (it.kind === 'kurvespor') {
      P.push({ k: 'path', cmds: polyPath([[ix, cy], [ix + iw, cy]]), s: KURV_RED, so: .85, w: .25 * MM, dash: [1.6 * MM, .9 * MM], cap: 'butt' });
    } else if (it.kind === 'kurvetl') {
      P.push({ k: 'path', cmds: polyPath([[ix, cy], [ix + iw, cy]]), s: KURV_RED, so: .7, w: .2 * MM, dash: [.01, .8 * MM], cap: 'round' });
    } else if (it.kind === 'own') {
      P.push(...ownPrims(it, ix, cy, iw, ih));
    } else if (it.kind === 'area') {
      const poly = [[ix, cy - ih / 2], [ix + iw, cy - ih / 2], [ix + iw, cy + ih / 2], [ix, cy + ih / 2]];
      P.push(...areaPrims(AREAS[it.key], poly, k, true));
    }
    const lh = 1.25 * ts, ty = cy - (lines.length - 1) * lh / 2 + ts * .36;
    lines.forEach((l, i) => P.push({ k: 'text', x: textX, y: ty + i * lh, size: ts, text: l, c: '#000000', anchor: 'start' }));
    yy += rh;
  });
  if (!items.length) P.push({ k: 'text', x: x + 3 * MM, y: yy + 3 * MM, size: ts, text: 'Ingen signaturer placeret endnu', c: '#777777', anchor: 'start' });
  m._h = H;
  return P;
}

/* =========================================================================
   SVG rendering
   ========================================================================= */
let clipN = 0;
function svgSub(t, size) {
  const P = subParts(t); if (P.length === 1) return esc(t);
  let was = false; return P.map(([x, lo]) => { const dy = (lo ? 1 : 0) - (was ? 1 : 0); was = lo; return `<tspan${dy ? ` dy="${+(dy * SUB_DY * size).toFixed(4)}"` : ''}${lo ? ` font-size="${+(size * SUB_K).toFixed(4)}"` : ''}>${esc(x)}</tspan>`; }).join('');
}
function primSVG(q) {
  switch (q.k) {
    case 'path': return `<path d="${cmdsToD(q.cmds)}" fill="${q.f || 'none'}"${q.f && q.fo != null && q.fo < 1 ? ` fill-opacity="${q.fo}"` : ''}${q.s ? ` stroke="${q.s}" stroke-width="${q.w}"${q.so != null && q.so < 1 ? ` stroke-opacity="${q.so}"` : ''}` : ''}${q.dash ? ` stroke-dasharray="${q.dash.join(' ')}"` : ''} stroke-linecap="${q.cap || 'round'}" stroke-linejoin="${q.join || (q.cap === 'butt' ? 'miter' : 'round')}" fill-rule="${q.nz ? 'nonzero' : 'evenodd'}"/>`;
    case 'sym': return `<use href="#S-${q.id}" transform="matrix(${q.tf.map(v => +v.toFixed(4)).join(' ')})"/>`;
    case 'text': {
      const dy = q.vcenter ? q.size * .36 : 0, rot = q.r ? ` transform="rotate(${q.r} ${q.ox ?? q.x} ${q.oy ?? q.y})"` : '';
      const ff = q.ff === 'plex' ? ` font-family="${PLEX}" font-weight="${q.w || 400}"${q.ls ? ` letter-spacing="${q.ls}"` : ''}` : ` font-family="${FONT}"${q.bold ? ' font-weight="bold"' : ''}${q.italic ? ' font-style="italic"' : ''}`;
      return `<text x="${q.x}" y="${q.y + dy}" font-size="${q.size}" fill="${q.c}"${q.o != null && q.o < 1 ? ` fill-opacity="${q.o}"` : ''} text-anchor="${q.anchor || 'start'}"${ff} xml:space="preserve"${rot}>${q.ff === 'plex' ? esc(q.text) : svgSub(q.text, q.size)}</text>`;
    }
    case 'img': return `<image href="${q.src}" x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" preserveAspectRatio="${q.par || 'xMinYMin meet'}"${q.o != null && q.o < 1 ? ` opacity="${q.o}"` : ''}${q.r || q.fx || q.fy ? ` transform="matrix(${imgMat(q).map(v => +v.toFixed(5)).join(' ')})"` : ''}/>`;
    case 'hatch': {
      const id = 'hc' + (clipN++);
      return `<clipPath id="${id}"><path d="${cmdsToD(polyPath(q.poly, true))}"/></clipPath><g clip-path="url(#${id})">${hatchLines(q).map(l => `<path d="M${l[0]} ${l[1]}L${l[2]} ${l[3]}" stroke="${q.c}" stroke-width="${q.lw}"${q.dash ? ` stroke-dasharray="${q.dash.join(' ')}"` : ''}/>`).join('')}</g>`;
    }
  }
  return '';
}
/* lille ikon til værktøjslisten (mønstre, ikke klip – id'erne må ikke støde sammen med tegnebordets) */
function areaIcon(k, A) {
  if (A.x) {
    const l = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${A.c}" stroke-width="1.2"/>`;
    return A.x === 'full' ? l(8, 2, 32, 14) + l(32, 2, 8, 14) : l(8, 2, 16, 6) + l(32, 14, 24, 10) + l(32, 2, 24, 6) + l(8, 14, 16, 10) + l(18, 6, 22, 10) + l(22, 6, 18, 10);
  }
  if (A.fo) return `<rect x="2" y="2" width="36" height="12" fill="${A.c}" fill-opacity="${A.fo}" stroke="${A.edge}" stroke-width="1.5"/>`;
  const Ls = A.layers || [{ c: A.c, ang: A.ang }];
  return `<defs>${Ls.map((L, i) => `<pattern id="pp${k}${i}" width="${A.layers ? 6 : 5}" height="${A.layers ? 6 : 5}" patternUnits="userSpaceOnUse" patternTransform="rotate(${L.ang[0] === 0 ? 90 : 45})"><rect x="${L.off ? 3 : 0}" y="0" width="${A.layers ? 3 : 1}" height="6" fill="${L.c}"/>${L.ang.length > 1 ? `<rect x="0" y="0" width="5" height="1" fill="${L.c}"/>` : ''}</pattern>`).join('')}</defs>${Ls.map((L, i) => `<rect x="2" y="2" width="36" height="12" fill="url(#pp${k}${i})"/>`).join('')}<rect x="2" y="2" width="36" height="12" fill="none" stroke="${A.edge || A.c}"/>`;
}
function hatchLines(q) {
  const xs = q.poly.map(p => p[0]), ys = q.poly.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + q.sp;
  const out = [], n = Math.ceil(R / q.sp), o = (q.off || 0) * q.sp;
  if (n > 3000) return out;
  q.ang.forEach(a => {
    const r = a * Math.PI / 180, ux = Math.cos(r), uy = Math.sin(r), nx = -uy, ny = ux;
    for (let i = -n; i <= n; i++) { const ox = cx + nx * (i * q.sp + o), oy = cy + ny * (i * q.sp + o); out.push([ox - ux * R, oy - uy * R, ox + ux * R, oy + uy * R].map(v => +v.toFixed(2))); }
  });
  return out;
}
function symPathSVG(p) {
  return `<path d="${p.d}" fill="${p.f || 'none'}"${p.fo != null ? ` fill-opacity="${p.fo}"` : ''} fill-rule="${p.nz ? 'nonzero' : 'evenodd'}"${p.s ? ` stroke="${p.s}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"${p.so != null ? ` stroke-opacity="${p.so}"` : ''}` : ''}/>`;
}
function symDefs() { return SYM.map(s => `<g id="S-${s.id}">${s.paths.map(symPathSVG).join('')}</g>`).join(''); }

function renderMarks() {
  clipN = 0;
  const p = pg();
  $('#gMarks').innerHTML = p.marks.map(m => `<g data-id="${m.key}">${prims(m, p).map(primSVG).join('')}</g>`).join('');
  sheet.classList.toggle('sh', !!pg().sh);   // sort/hvidt grundlag
  renderSel(); renderDraft(); renderOwn();
  if (editing) placeEditor();
}

/* ---------------------- handles ---------------------- */
function handles(m) {
  const H = []; if (m.lock) return H;
  if (m.pts) m.pts.forEach((q, i) => H.push({ id: 'p' + i, x: q[0], y: q[1] }));
  if (m.t === 'box') {
    const g = boxGeom(m);
    const br = rerot(m, [m.x + m.w, m.y + g.h]);
    H.push({ id: 'br', x: br[0], y: br[1], sq: true });
    (m.leaders || []).forEach((t, i) => H.push({ id: 'L' + i, x: t[0], y: t[1] }));
  }
  if (m.t === 'rect' || m.t === 'ellipse' || m.t === 'img') { const tl = rerot(m, [m.x, m.y]), br = rerot(m, [m.x + m.w, m.y + m.h]); H.push({ id: 'tl', x: tl[0], y: tl[1], sq: true, cur: 'nwse-resize' }); H.push({ id: 'br', x: br[0], y: br[1], sq: true, cur: 'nwse-resize' }); }
  if (RBOX.includes(m.t) || m.t === 'text' || isPtsMark(m)) { const r = turnHandle(m); if (r) H.push({ id: 'rot', x: r.h[0], y: r.h[1], rot: true, from: r.f }); }
  if (m.t === 'title') { const [w, h] = titleSize(m); [[m.x, m.y], [m.x + w, m.y], [m.x + w, m.y + h], [m.x, m.y + h]].forEach((c, i) => H.push({ id: 'ts' + i, x: c[0], y: c[1], sq: true, cur: i % 2 ? 'nesw-resize' : 'nwse-resize' })); }
  if (m.t === 'kurve') { const r = kurveRotHandle(m); H.push({ id: 'rot', x: r.h[0], y: r.h[1], rot: true, from: r.f }); }
  if (m.t === 'sym' && SYMBYID[m.id]) {
    const e = symExtent(m, m.s || 1), pad = 3 / zoom;
    [[e[0] - pad, e[1] - pad], [e[2] + pad, e[1] - pad], [e[2] + pad, e[3] + pad], [e[0] - pad, e[3] + pad]].forEach((c, i) => H.push({ id: 'sz' + i, x: c[0], y: c[1], sq: true, cur: i % 2 ? 'nesw-resize' : 'nwse-resize' }));
    const r = rotHandle(m);
    H.push({ id: 'rot', x: r.h[0], y: r.h[1], rot: true, from: r.f });
  }
  return H;
}
/* rotationshåndtag for rektangler, tekstbokse, billeder, tekst og stregmarkeringer: over toppen, i markeringens "op"-retning */
/* drej og spejlvend flere markeringer om deres fælles midte, så de beholder deres indbyrdes placering */
function selBox(ms) { const bs = ms.map(bbox); return [Math.min(...bs.map(b => b[0])), Math.min(...bs.map(b => b[1])), Math.max(...bs.map(b => b[2])), Math.max(...bs.map(b => b[3]))]; }
/* midten regnes af punkter og midtpunkter, ikke af rammen: så er den den samme efter hver drejning, og gruppen skrider ikke */
function selCenter(ms) {
  const Q = ms.flatMap(m => isPtsMark(m) ? m.pts : [ownCenter(m)]), xs = Q.map(q => q[0]), ys = Q.map(q => q[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}
const canTurnAll = ms => ms.length > 1 && ms.every(canTurn) && !ms.some(isLockedM);
function ownCenter(m) {
  if (RBOX.includes(m.t)) return rcenter(m);
  if (m.t === 'text') return rotPt(ptsCenter(m), [m.x, m.y], m.r || 0);
  return [m.x, m.y];
}
function shiftTo(m, c) { const a = ownCenter(m); moveMark(m, JSON.parse(JSON.stringify(m)), c[0] - a[0], c[1] - a[1]); }
function turnAbout(m, o, C, deg) {
  if (isPtsMark(m)) { m.pts = o.pts.map(q => rotPt(q, C, deg)); return; }
  const c = ownCenter(o); turnMark(m, deg, o); shiftTo(m, rotPt(c, C, deg));
  if (o.leaders) m.leaders = o.leaders.map(q => rotPt(q, C, deg));
}
function mirrorAbout(m, C, vert) {
  const fl = q => vert ? [q[0], 2 * C[1] - q[1]] : [2 * C[0] - q[0], q[1]];
  if (isPtsMark(m)) { m.pts = m.pts.map(fl); return; }
  const c = ownCenter(m), L = m.leaders && m.leaders.map(fl);
  if (m.t === 'sym' || m.t === 'kurve') { if (m.fx) delete m.fx; else m.fx = true; m.r = ((((vert ? 180 : 0) - (m.r || 0)) % 360) + 360) % 360; }
  else mirrorMark(m, vert);
  shiftTo(m, fl(c)); if (L) m.leaders = L;
}
function turnSel(deg) { const ms = selMarks(); if (lockedStop(ms)) return; if (!canTurnAll(ms)) return toast('Tegningshoved og signaturforklaring kan ikke drejes. Fravælg dem først.'); snap(); const C = selCenter(ms); ms.forEach(m => turnAbout(m, JSON.parse(JSON.stringify(m)), C, deg)); renderMarks(); renderProps(); }
function mirrorSel(vert) { const ms = selMarks(); if (lockedStop(ms)) return; if (!canTurnAll(ms)) return toast('Tegningshoved og signaturforklaring kan ikke spejlvendes. Fravælg dem først.'); snap(); const C = selCenter(ms); ms.forEach(m => mirrorAbout(m, C, vert)); renderMarks(); renderProps(); }
function groupSel() {
  const all = selMarks(), ms = all.filter(m => m.t !== 'title' && m.t !== 'legend');
  if (ms.length < 2) return toast(all.length > ms.length ? 'Tegningshoved og signaturforklaring hører til arket og kan ikke grupperes.' : 'Vælg mindst to markeringer (⇧ + klik), før du grupperer.');
  if (lockedStop(ms)) return;
  if (isGroup(all)) return toast('Markeringerne er allerede en gruppe. ⇧⌘G opløser den.');
  snap(); const id = uid(); ms.forEach(m => { m.grp = id; });
  setSel(ms.map(m => m.key)); renderMarks(); renderProps();
  toast(`${ms.length} markeringer er samlet i en gruppe.${all.length > ms.length ? ' Tegningshoved og signaturforklaring er holdt udenfor.' : ''}`);
}
function ungroupSel() {
  const ms = selMarks().filter(m => m.grp); if (!ms.length) return toast('Der er ingen gruppe i valget.');
  const ks = selKeys(); snap(); ms.forEach(m => { delete m.grp; }); setSel(ks); renderMarks(); renderProps();
  toast('Gruppen er opløst. Markeringerne kan nu flyttes hver for sig.');
}
function regroup(list) { const M = {}; list.forEach(m => { if (m.grp) m.grp = M[m.grp] = M[m.grp] || uid(); }); return list; }   // en kopi bliver sin egen gruppe
function turnHandle(m) {
  if (RBOX.includes(m.t)) { const c = rcenter(m), top = m.y; return { f: rerot(m, [c[0], top - 3 / zoom]), h: rerot(m, [c[0], top - 26 / zoom]) }; }
  if (m.t === 'text') { const sz = getSt(m).ts * MM, a = [m.x, m.y]; return { f: rotPt([m.x, m.y - sz * 1.05 - 3 / zoom], a, m.r || 0), h: rotPt([m.x, m.y - sz * 1.05 - 26 / zoom], a, m.r || 0) }; }
  if (isPtsMark(m) && m.pts.length > 1) { const b = bbox(m), cx = (b[0] + b[2]) / 2; return { f: [cx, b[1] - 3 / zoom], h: [cx, b[1] - 26 / zoom] }; }
  return null;
}
/* rotationshåndtag: over signaturens top, i signaturens egen "op"-retning */
function rotHandle(m) {
  const e0 = symExtent(Object.assign({}, m, { r: 0 }), m.s || 1), top = m.y - e0[1] + 4 / zoom, T = mat(m.x, m.y, m.r || 0, 1);
  return { f: mapp(T, [0, -top]), h: mapp(T, [0, -top - 22 / zoom]) };
}
function applyHandle(m, id, pt, shift) {
  if (m.r && RBOX.includes(m.t) && (id === 'br' || id === 'tl') && drag && drag.orig) {   // drejet: det modsatte hjørne står fast
    const o = drag.orig, a = m.r * Math.PI / 180, ux = [Math.cos(a), Math.sin(a)], uy = [-Math.sin(a), Math.cos(a)];
    const oh = boxH(o), oc = [o.x + o.w / 2, o.y + oh / 2], sg = id === 'br' ? 1 : -1;
    const F = rotPt(id === 'br' ? [o.x, o.y] : [o.x + o.w, o.y + oh], oc, m.r), d = [(pt[0] - F[0]) * sg, (pt[1] - F[1]) * sg];
    const mn = m.t === 'img' ? 3 * MM : m.t === 'box' ? 4 * MM : 2 * MM;
    let w = Math.max(mn, d[0] * ux[0] + d[1] * ux[1]), h = d[0] * uy[0] + d[1] * uy[1];
    h = m.t === 'img' && !shift ? w / (o.w / o.h || 1) : m.t === 'box' ? Math.max(0, h) : Math.max(mn, h);
    m.w = w; m.h = h; const H = boxH(m);
    const c = [F[0] + sg * (ux[0] * w / 2 + uy[0] * H / 2), F[1] + sg * (ux[1] * w / 2 + uy[1] * H / 2)];
    m.x = c[0] - w / 2; m.y = c[1] - H / 2;
    return;
  }
  if (m.t === 'img' && (id === 'br' || id === 'tl')) {   // billeder bevarer forholdet; ⇧ = frit
    const ar = m.w / m.h || 1, x1 = m.x + m.w, y1 = m.y + m.h;
    if (id === 'br') { m.w = Math.max(3 * MM, pt[0] - m.x); m.h = shift ? Math.max(3 * MM, pt[1] - m.y) : m.w / ar; }
    else { const w = Math.max(3 * MM, x1 - pt[0]), h = shift ? Math.max(3 * MM, y1 - pt[1]) : w / ar; m.x = x1 - w; m.y = y1 - h; m.w = w; m.h = h; }
    const k = ppm(); $('#hint').textContent = `Billede ca. ${fmt(m.w / k)} × ${fmt(m.h / k)} m på tegningen${shift ? '' : ' (forholdet bevares, hold ⇧ for frit)'}.`;
    return;
  }
  if (m.t === 'title' && id.startsWith('ts') && drag && drag.orig) {   // tegningshoved: proportionalt, det modsatte hjørne står fast
    const o = drag.orig, i = +id.slice(2), [w0, h0] = titleSize0(o), [W, H] = titleSize(o);
    const F = [[o.x + W, o.y + H], [o.x, o.y + H], [o.x, o.y], [o.x + W, o.y]][i];
    const k = Math.max(.4, Math.min(3, Math.round(Math.max(Math.abs(pt[0] - F[0]) / w0, Math.abs(pt[1] - F[1]) / h0) * 100) / 100));
    if (Math.abs(k - 1) < .005) delete m.s; else m.s = k;
    const [w, h] = titleSize(m);
    m.x = i === 0 || i === 3 ? F[0] - w : F[0]; m.y = i === 0 || i === 1 ? F[1] - h : F[1];
    $('#hint').textContent = `Tegningshoved ${Math.round(k * 100)} % · ${fmt(w / MM, 0)} × ${fmt(h / MM, 0)} mm på papir. Skriften følger med. Slip for at gemme.`;
    return;
  }
  if (id[0] === 'p') { const i = +id.slice(1); if (shift && m.pts.length > 1) pt = ortho(m.pts[i ? i - 1 : 1], pt); m.pts[i] = pt; }
  else if (id[0] === 'L') { m.leaders[+id.slice(1)] = pt; }
  else if (id === 'br') { m.w = Math.max(4 * MM, pt[0] - m.x); m.h = m.t === 'box' ? Math.max(0, pt[1] - m.y) : Math.max(2 * MM, pt[1] - m.y); }
  else if (id.startsWith('sz')) {
    const e = symExtent(m, 1), i = +id.slice(2), c = [[e[0], e[1]], [e[2], e[1]], [e[2], e[3]], [e[0], e[3]]][i];
    const base = dist(c, [m.x, m.y]) || 1;
    m.s = Math.max(.2, Math.min(6, Math.round(dist(pt, [m.x, m.y]) / base * 20) / 20));
    const ex = symExtent(m, m.s), k = ppm();
    $('#hint').textContent = `Størrelse ${fmt(m.s, 2)}× · ca. ${fmt((ex[2] - ex[0]) / k)} × ${fmt((ex[3] - ex[1]) / k)} m på tegningen. Slip for at gemme.`;
  }
  else if (id === 'rot' && isPtsMark(m) && drag && drag.orig) {   // streger, pile, skyer og områder: punkterne drejes om midten
    const c = drag.c || (drag.c = ptsCenter(drag.orig));
    let a = Math.atan2(pt[1] - c[1], pt[0] - c[0]) * 180 / Math.PI + 90;
    a = shift ? Math.round(a) : Math.round(a / 15) * 15;
    turnMark(m, a, drag.orig);
    $('#hint').textContent = `Drejet ${((a % 360) + 360) % 360}°${shift ? '' : ' (spring på 15°, hold ⇧ for frit)'}. Slip for at gemme.`;
  }
  else if (id === 'rot') {
    const c = RBOX.includes(m.t) ? rcenter(m) : [m.x, m.y];
    let a = Math.atan2(pt[1] - c[1], pt[0] - c[0]) * 180 / Math.PI + (m.t === 'kurve' ? 180 : 90);   // kørekurvens håndtag sidder foran køretøjet
    a = shift ? Math.round(a) : Math.round(a / 15) * 15;
    m.r = ((a % 360) + 360) % 360;
    $('#hint').textContent = `Rotation ${m.r}°${shift ? '' : ' (spring på 15°, hold ⇧ for frit)'}. Slip for at gemme.`;
  }
  else if (id === 'tl') { const x1 = m.x + m.w, y1 = m.y + m.h; m.x = Math.min(pt[0], x1 - 2 * MM); m.y = Math.min(pt[1], y1 - 2 * MM); m.w = x1 - m.x; m.h = y1 - m.y; }
}
function hlSVG() {
  if (!hl || !page) return '';
  const pad = 5 / zoom;
  return pg().marks.filter(x => x.t === 'sym' && x.id === hl && x.key !== sel).map(x => { const b = bbox(x); return `<rect x="${b[0] - pad}" y="${b[1] - pad}" width="${b[2] - b[0] + 2 * pad}" height="${b[3] - b[1] + 2 * pad}" rx="${3 / zoom}" fill="#ff8a00" fill-opacity=".12" stroke="#ff8a00" stroke-width="${2 / zoom}"/>`; }).join('');
}
function setHl(id) {
  hl = id || null;
  if (hl) { const n = pg().marks.filter(x => x.t === 'sym' && x.id === hl).length; $('#hint').textContent = `${n} × ${SYMBYID[hl].name} på denne side er markeret med orange. Esc skjuler.`; }
  else $('#hint').textContent = hintFor(tool);
  renderSel();
}
function renderSel() {
  vbarSync();
  const g = $('#gSel'), H0 = hlSVG(); if (!sel) { g.innerHTML = H0; return; }
  const m = findMark(sel); if (!m) { g.innerHTML = H0; return; }
  if (isMulti()) {   // flervalg: en ramme om hver og en samlet ramme, ingen håndtag
    const ms = selMarks(), pad = 3 / zoom, bs = isGroup(ms) ? [] : ms.map(bbox), w = 1.1 / zoom, U = selBox(ms), cx = (U[0] + U[2]) / 2, hs = (COARSE ? 9 : 5) / zoom;
    const lock = viewer && ms.some(viewLocked);
    g.innerHTML = H0 + (canTurnAll(ms) && !lock ? `<line x1="${cx}" y1="${U[1] - 3 * pad}" x2="${cx}" y2="${U[1] - 3 * pad - 22 / zoom}" stroke="var(--sel)" stroke-width="${1.2 / zoom}"/><circle class="vh" data-h="rot" style="cursor:grab" cx="${cx}" cy="${U[1] - 3 * pad - 22 / zoom}" r="${hs * 1.1}" fill="var(--sel)" stroke="#fff" stroke-width="${1.4 / zoom}"><title>Træk for at rotere samlet (⇧ = frit)</title></circle>` : '') + bs.map(b => `<rect x="${b[0] - pad}" y="${b[1] - pad}" width="${b[2] - b[0] + 2 * pad}" height="${b[3] - b[1] + 2 * pad}" fill="rgba(10,108,255,.06)" stroke="var(--sel)" stroke-width="${w}" stroke-dasharray="${4 / zoom} ${3 / zoom}"/>`).join('')
      + `<rect x="${U[0] - 3 * pad}" y="${U[1] - 3 * pad}" width="${U[2] - U[0] + 6 * pad}" height="${U[3] - U[1] + 6 * pad}" fill="none" stroke="var(--sel)" stroke-width="${w}"/>`;
    return;
  }
  const b = bbox(m), pad = 4 / zoom, hs = (COARSE ? 9 : 5) / zoom;
  let h = H0 + `<rect x="${b[0] - pad}" y="${b[1] - pad}" width="${b[2] - b[0] + 2 * pad}" height="${b[3] - b[1] + 2 * pad}" fill="none" stroke="var(--sel)" stroke-width="${1.2 / zoom}" stroke-dasharray="${4 / zoom} ${3 / zoom}"/>`;
  h += handles(m).map(H => H.rot
    ? `<line x1="${H.from[0]}" y1="${H.from[1]}" x2="${H.x}" y2="${H.y}" stroke="var(--sel)" stroke-width="${1.2 / zoom}"/><circle class="vh" data-h="rot" style="cursor:grab" cx="${H.x}" cy="${H.y}" r="${hs * 1.1}" fill="var(--sel)" stroke="#fff" stroke-width="${1.4 / zoom}"><title>Træk for at rotere (⇧ = frit)</title></circle>`
    : H.sq
    ? `<rect class="vh" data-h="${H.id}"${H.cur ? ` style="cursor:${H.cur}"` : ''} x="${H.x - hs}" y="${H.y - hs}" width="${hs * 2}" height="${hs * 2}" fill="var(--sel)" stroke="#fff" stroke-width="${1.2 / zoom}"/>`
    : `<circle class="vh" data-h="${H.id}" cx="${H.x}" cy="${H.y}" r="${hs}" fill="#fff" stroke="var(--sel)" stroke-width="${1.6 / zoom}"/>`).join('');
  g.innerHTML = h;
}
function draftMark() {
  if (!draft) return null;
  if (draft.mode === 'dragrect' || draft.mode === 'corner2') {
    const a = draft.start, b = draft.cur || a, r = rectPts(a, b);
    const t = draft.t === 'cloudbox' ? 'cloud' : draft.t;
    if (t === 'cloud') return { t: 'cloud', pts: r, st: drawSt('cloud') };
    return { t, x: r[0][0], y: r[0][1], w: r[1][0] - r[0][0], h: r[2][1] - r[0][1], text: '', st: drawSt(t) };
  }
  if (draft.stage === 2 && draft.cur) return { t: 'box', key: '__draft', x: draft.cur[0], y: draft.cur[1], w: 45 * MM, h: 0, text: 'Tekst', link: draft.cloudKey, st: newSt('box') };
  if (!draft.pts) return null;
  const pts = draft.cur && draft.mode !== 'press' ? [...draft.pts, draft.cur] : draft.pts;
  if (draft.t === 'callout') {
    if (pts.length < 2) return null;
    return calloutFrom(pts[0], pts[1]);
  }
  if (draft.t === 'calib') return null;
  if (draft.t === 'cloud' || draft.t === 'cloudbox') return pts.length >= 2 ? { t: 'cloud', pts, st: drawSt('cloud') } : null;
  return Object.assign({}, draft.proto, { pts });
}
function calloutFrom(tip, at) {
  const w = 45 * MM, m = { t: 'box', x: at[0], y: at[1], w, h: 0, text: 'Tekst', leaders: [tip], st: newSt('box') };
  const g = boxGeom(m);
  if (at[0] < tip[0]) m.x = at[0] - w;
  m.y = at[1] - g.h / 2;
  return m;
}
function renderDraft() {
  const g = $('#gTemp'); if (!draft) { g.innerHTML = ''; return; }
  let h = '';
  const m = draftMark();
  if (m) {
    clipN = 1e5;
    const tmp = m.key === '__draft' ? m : null;
    if (tmp) pg().marks.push(tmp);
    try { h += prims(m).map(primSVG).join(''); } finally { if (tmp) pg().marks.pop(); }
  }
  const pts = draft.pts ? (draft.cur && draft.mode !== 'press' ? [...draft.pts, draft.cur] : draft.pts) : [];
  if (draft.t === 'calib' || (pts.length && pts.length < 2)) h += `<path d="${cmdsToD(polyPath(pts))}" stroke="var(--sel)" stroke-width="${1.5 / zoom}" fill="none" stroke-dasharray="${5 / zoom} ${3 / zoom}"/>`;
  if (draft.stage !== 2) h += pts.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="${3 / zoom}" fill="var(--sel)"/>`).join('');
  if (draft.cur && draft.pts && draft.pts.length && ['line', 'area', 'mlen', 'walk', 'marea', 'calib', 'pen'].includes(draft.t)) {
    const a = draft.pts[draft.pts.length - 1], d = dist(a, draft.cur) / ppm();
    h += `<text x="${draft.cur[0] + 10 / zoom}" y="${draft.cur[1] - 10 / zoom}" font-size="${12 / zoom}" font-family="${FONT}" fill="var(--sel)" paint-order="stroke" stroke="#fff" stroke-width="${3 / zoom}">${fmt(d)} m</text>`;
  }
  g.innerHTML = h;
}
function renderGhost(pt) {
  const g = $('#gTemp');
  if ((tool !== 'sym' && tool !== 'kurve' && !fixTool()) || !pt || (draft && fixTool())) { if (!draft) g.innerHTML = ''; return; }
  clipN = 2e5;
  if (tool === 'area') { if (!pg().ptPerM) { g.innerHTML = ''; return; } g.innerHTML = `<g opacity=".75">${areaPrims(AREAS[toolArg], malRect(toolArg, pt, ghostRot, ppm()), gppm()).map(primSVG).join('')}</g>`; return; }
  if (tool === 'kurve') { g.innerHTML = `<g opacity=".75">${prims({ t: 'kurve', id: toolArg, x: pt[0], y: pt[1], r: ghostRot, fx: ghostFx || undefined }).map(primSVG).join('')}</g>`; return; }
  g.innerHTML = `<g opacity=".55">${prims({ t: 'sym', id: toolArg, x: pt[0], y: pt[1], r: ghostRot, fx: ghostFx || undefined, label: PARAM[toolArg] === 'door' ? String(nextDoor()) : undefined }).map(primSVG).join('')}</g>`;
}

/* ---------------------- bbox & hit testing ---------------------- */
function bbox(m) {
  if (m.t === 'title') { const [w, h] = titleSize(m); return [m.x, m.y, m.x + w, m.y + h]; }
  if (m.t === 'legend') { if (m._h == null) prims(m); return [m.x, m.y, m.x + LG.w * MM, m.y + (m._h || 20 * MM)]; }
  if (RBOX.includes(m.t) && m.r) {   // drejet: yderpunkterne af de drejede hjørner (og pilespidser)
    const h = boxH(m), P = [[m.x, m.y], [m.x + m.w, m.y], [m.x + m.w, m.y + h], [m.x, m.y + h]].map(q => rerot(m, q)).concat(m.t === 'box' ? (m.leaders || []) : []);
    return [Math.min(...P.map(q => q[0])), Math.min(...P.map(q => q[1])), Math.max(...P.map(q => q[0])), Math.max(...P.map(q => q[1]))];
  }
  if (m.t === 'rect' || m.t === 'ellipse' || m.t === 'img') return [m.x, m.y, m.x + m.w, m.y + m.h];
  if (m.t === 'box') {
    const g = boxGeom(m); let b = [m.x, m.y, m.x + m.w, m.y + g.h];
    (m.leaders || []).forEach(t => { b = [Math.min(b[0], t[0]), Math.min(b[1], t[1]), Math.max(b[2], t[0]), Math.max(b[3], t[1])]; });
    return b;
  }
  if (m.pts) {
    const xs = m.pts.map(p => p[0]), ys = m.pts.map(p => p[1]), e = m.t === 'cloud' ? (getSt(m).arc || 4) * MM / 2 : 0;
    return [Math.min(...xs) - e, Math.min(...ys) - e, Math.max(...xs) + e, Math.max(...ys) + e];
  }
  const P = prims(m); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  P.forEach(q => {
    if (q.k === 'sym') { const s = SYMBYID[q.id];[[0, 0], [s.w, 0], [s.w, s.h], [0, s.h]].forEach(c => add(...mapp(q.tf, c))); }
    else if (q.k === 'text') { const w = qTextW(q), x = q.anchor === 'middle' ? q.x - w / 2 : q.anchor === 'end' ? q.x - w : q.x, y = q.y + (q.vcenter ? q.size * .36 : 0); add(x, y - q.size * .8); add(x + w, y + q.size * .2); }
    else if (q.k === 'path') q.cmds.forEach(c => c.length > 2 && add(c[c.length - 2], c[c.length - 1]));
  });
  if (x0 > x1) return [m.x - 5, m.y - 5, m.x + 5, m.y + 5];
  return [x0, y0, x1, y1];
}
const COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches;
let lastPtrTouch = false;
/* Kontroltilstand (iPad/iPhone): se tegningen og læg en kommentar. Planens markeringer er låst. */
const VIEW_EDIT = ['box', 'cloud', 'text', 'arrow', 'pen', 'rect', 'ellipse'];
let viewer = false;
function setViewer(on, remember) {
  viewer = !!on; document.body.classList.toggle('viewer', viewer); document.body.classList.remove('show-left', 'show-right');
  $('#btnMode').textContent = viewer ? 'Redigér' : 'Kontrol';
  $('#btnMode').title = viewer ? 'Skift til fuld redigering' : 'Skift til kontroltilstand (se og kommentér)';
  $('#btnExport').textContent = exportLabel();
  if (remember) try { localStorage.setItem('brandr.mode', viewer ? 'kontrol' : 'fuld'); } catch (e) {}
  if (viewer && !['select', 'box', 'callout', 'cloudbox'].includes(tool)) setTool('select');
  vbarSync();
  if (page) setTimeout(() => { fitPage(); }, 50);
}
function vbarSync() {
  const d = $('#vDel'); if (d) d.hidden = !(viewer && sel);
}
/* Flader (områder, arealmålinger, udfyldte skyer/rektangler) rammes "svagt" indeni: et klik inde i
   fladen vælger kun fladen, hvis der ikke ligger andet under musen. Kanten rammes altid. */
/* det øverste, der rammes; låste objekter vælges kun, når der ikke ligger noget ulåst samme sted */
function hit(pt) { return hit1(pt, m => !m.lock) || hit1(pt, m => m.lock); }
function hit1(pt, ok) {
  const tol = (lastPtrTouch ? 16 : 6) / zoom, ms = pg().marks;
  let weak = null;
  for (let i = ms.length - 1; i >= 0; i--) {
    const m = ms[i]; if (!ok(m)) continue;
    if (m.t === 'pen' && m.closed && m.pts.length >= 3) {
      const st = getSt(m), w = (st.sw || 0) * MM / 2;
      for (let j = 0; j < m.pts.length; j++) if (segDist(pt, m.pts[j], m.pts[(j + 1) % m.pts.length]) < tol + w) return m;
      if (!weak && st.fc && inPoly(pt, m.pts)) weak = m;
    } else if (['line', 'arrow', 'leader', 'pen'].includes(m.t) || (m.t === 'meas' && m.kind !== 'area')) {
      const w = m.t === 'line' ? LINES[m.style].w * gppm() / 2 : (getSt(m).sw || 0) * MM / 2;
      for (let j = 1; j < m.pts.length; j++) if (segDist(pt, m.pts[j - 1], m.pts[j]) < tol + w) return m;
      if (m.t === 'meas') { const ts = getSt(m).ts * MM, c = measLabel(m, 0, ts).c; if (dist(pt, c) < 14 / zoom + 3 * MM) return m; }
    } else if (m.t === 'area' || m.t === 'cloud' || (m.t === 'meas' && m.kind === 'area')) {
      const st = m.t === 'cloud' ? getSt(m) : null, e = st ? (st.arc || 4) * MM / 2 : 0;
      for (let j = 0; j < m.pts.length; j++) if (segDist(pt, m.pts[j], m.pts[(j + 1) % m.pts.length]) < tol + e) return m;
      if (m.t === 'meas' && dist(pt, centroid(m.pts)) < 14 / zoom + 3 * MM) return m;   // målingens etiket
      if (!weak && (m.t !== 'cloud' || st.fc) && inPoly(pt, m.pts)) weak = m;
    } else if (m.t === 'rect' || m.t === 'ellipse') {
      const q = unrot(m, pt);
      const st = getSt(m), b = [m.x, m.y, m.x + m.w, m.y + m.h], inside = q[0] >= b[0] - tol && q[0] <= b[2] + tol && q[1] >= b[1] - tol && q[1] <= b[3] + tol;
      if (!inside) continue;
      if (st.fc) {
        const onEdge = m.t === 'rect' ? Math.min(Math.abs(q[0] - b[0]), Math.abs(q[0] - b[2]), Math.abs(q[1] - b[1]), Math.abs(q[1] - b[3])) < tol + st.sw * MM
          : (() => { const rx = m.w / 2, ry = m.h / 2, d = Math.hypot((q[0] - m.x - rx) / rx, (q[1] - m.y - ry) / ry); return Math.abs(d - 1) * Math.min(rx, ry) < tol + st.sw * MM; })();
        if (onEdge) return m;
        if (!weak) weak = m;
        continue;
      }
      if (m.t === 'rect') { const r = rectPts([b[0], b[1]], [b[2], b[3]]); for (let j = 0; j < 4; j++) if (segDist(q, r[j], r[(j + 1) % 4]) < tol + st.sw * MM) return m; }
      else { const rx = m.w / 2, ry = m.h / 2, nx = (q[0] - m.x - rx) / rx, ny = (q[1] - m.y - ry) / ry, d = Math.hypot(nx, ny); if (Math.abs(d - 1) * Math.min(rx, ry) < tol + st.sw * MM) return m; }
    } else if (m.t === 'box') {
      const g = boxGeom(m), q = unrot(m, pt);
      if (q[0] >= m.x - tol && q[0] <= m.x + m.w + tol && q[1] >= m.y - tol && q[1] <= m.y + g.h + tol) return m;
      for (const L of boxLeaderEnds(m)) if (segDist(pt, L.a, L.t) < tol + 2) return m;
    } else if (m.t === 'img') {
      const q = unrot(m, pt);
      if (q[0] >= m.x - tol && q[0] <= m.x + m.w + tol && q[1] >= m.y - tol && q[1] <= m.y + m.h + tol) return m;
    } else if (m.t === 'kurve') {   // kun stregerne, etiketten og køretøjet; den røde flade er et svagt træf
      const h = kurveHit(m, pt, tol); if (h === 1) return m; if (h === 2 && !weak) weak = m;
    } else {
      const b = bbox(m);
      if (pt[0] >= b[0] - tol && pt[0] <= b[2] + tol && pt[1] >= b[1] - tol && pt[1] <= b[3] + tol) return m;
    }
  }
  return weak;
}
/* ------------------------- lagrækkefølge ------------------------- */
const FLAT = m => m.t === 'area';   // områder lægges som standard bagerst, så signaturer og streger ligger ovenpå
function zOrder(how) {
  if (isMulti()) {   // flere: de valgte bevarer deres indbyrdes rækkefølge
    const ks = selKeys(), ms = pg().marks, picked = ms.filter(m => ks.includes(m.key)), rest = ms.filter(m => !ks.includes(m.key));
    snap();
    if (how === 'front') pg().marks = rest.concat(picked);
    else if (how === 'back') pg().marks = picked.concat(rest);
    else {
      const a = ms.slice(), up = how === 'fwd', idx = a.map((m, i) => ks.includes(m.key) ? i : -1).filter(i => i >= 0);
      (up ? idx.reverse() : idx).forEach(i => { const j = up ? i + 1 : i - 1; if (j < 0 || j >= a.length || ks.includes(a[j].key)) return; [a[i], a[j]] = [a[j], a[i]]; });
      pg().marks = a;
    }
    renderMarks(); renderProps();
    $('#hint').textContent = { front: 'Lagt forrest.', back: 'Lagt bagerst.', fwd: 'Rykket ét lag frem.', bwd: 'Rykket ét lag tilbage.' }[how];
    return;
  }
  const ms = pg().marks, i = ms.findIndex(m => m.key === sel); if (i < 0) return;
  const j = how === 'front' ? ms.length - 1 : how === 'back' ? 0 : how === 'fwd' ? Math.min(ms.length - 1, i + 1) : Math.max(0, i - 1);
  if (i === j) { toast(how === 'front' || how === 'fwd' ? 'Markeringen ligger allerede forrest.' : 'Markeringen ligger allerede bagerst.'); return; }
  snap(); const [m] = ms.splice(i, 1); ms.splice(j, 0, m);
  renderMarks(); renderProps();
  $('#hint').textContent = { front: 'Lagt forrest.', back: 'Lagt bagerst.', fwd: 'Rykket ét lag frem.', bwd: 'Rykket ét lag tilbage.' }[how];
}
function zPos(key) { const ms = pg().marks, i = ms.findIndex(m => m.key === key); return { i, n: ms.length }; }
/* ------------------------- knækpunkter ------------------------- */
const VERTEX_TYPES = ['line', 'pen', 'arrow', 'leader', 'area', 'cloud', 'meas'];
const closedPts = m => m.t === 'area' || m.t === 'cloud' || (m.t === 'meas' && m.kind === 'area') || (m.t === 'pen' && !!m.closed);
/* ⇧+klik på en valgt streg: nyt punkt der, hvor der klikkes. Returnerer punktets indeks eller -1. */
/* rektangel → figur med knækpunkter: samme udseende, men hvert hjørne kan flyttes, og nye punkter kan sættes ind */
function rectToPoly(m) {
  m.pts = rectPts([m.x, m.y], [m.x + m.w, m.y + m.h]).map(q => rerot(m, q)); m.t = 'pen'; m.closed = true;
  ['x', 'y', 'w', 'h', 'r', 'text'].forEach(k => delete m[k]);
}
function rectVertex(m, pt) {
  const q = unrot(m, pt), C = rectPts([m.x, m.y], [m.x + m.w, m.y + m.h]), tol = (lastPtrTouch ? 16 : 7) / zoom + (getSt(m).sw || 0) * MM / 2; let best = -1, bd = 1e12;
  for (let j = 0; j < 4; j++) { const d = segDist(q, C[j], C[(j + 1) % 4]); if (d < bd) { bd = d; best = j; } }
  if (bd > tol) return -1;
  snap(); rectToPoly(m); const a = m.pts[best], b = m.pts[(best + 1) % 4]; m.pts.splice(best + 1, 0, segProj(pt, a, b)); return best + 1;
}
function insertVertex(m, pt) {
  if (!m || !m.pts || !VERTEX_TYPES.includes(m.t) || (m.t === 'meas' && m.kind === 'calib')) return -1;
  const tol = (lastPtrTouch ? 16 : 7) / zoom, closed = closedPts(m), n = m.pts.length;
  if (m.pts.some(q => dist(q, pt) < tol)) return -1;   // på et eksisterende punkt: træk i det i stedet
  const w = m.t === 'line' ? LINES[m.style].w * gppm() / 2 : m.t === 'area' ? 0 : (getSt(m).sw || 0) * MM / 2;
  let best = -1, bd = 1e12, bq = null;
  for (let j = 0; j < (closed ? n : n - 1); j++) {
    const a = m.pts[j], b = m.pts[(j + 1) % n], q = segProj(pt, a, b), d = dist(q, pt);
    if (d < bd) { bd = d; best = j; bq = q; }
  }
  if (best < 0 || bd > tol + w + (m.t === 'cloud' ? (getSt(m).arc || 4) * MM / 2 : 0)) return -1;
  snap(); m.pts.splice(best + 1, 0, bq);
  return best + 1;
}
/* ⌥+klik på et punkt: fjern det (mindst 2 punkter på en streg, 3 på en flade) */
function removeVertex(m, i) {
  if (!m || !m.pts) return false;
  if (m.pts.length <= (closedPts(m) ? 3 : 2)) { toast(closedPts(m) ? 'En flade skal have mindst tre punkter.' : 'En streg skal have mindst to punkter.'); return false; }
  snap(); m.pts.splice(i, 1); return true;
}
function findMark(k) { return pg().marks.find(m => m.key === k); }
function moveMark(m, orig, dx, dy) {
  if (m.pts) m.pts = orig.pts.map(q => [q[0] + dx, q[1] + dy]);
  if (m.x != null) { m.x = orig.x + dx; m.y = orig.y + dy; }
  if (m.leaders) m.leaders = orig.leaders.map(q => [q[0] + dx, q[1] + dy]);
}

/* =========================================================================
   Inline tekstredigering (tekstboks og fritekst)
   ========================================================================= */
function startEdit(m, fresh) {
  endEdit(); if (!fresh && isLockedM(m)) { lockedStop([m]); return; }
  if (m.sz && m.sz.length && !isMulti()) { sel = m.key; renderSel(); renderProps(); const t = $('#p-text'); if (t) { t.focus(); return; } }   // flere skriftstørrelser: teksten rettes i panelet, hvor størrelserne ses på tegningen imens
  editing = m.key; if (!fresh) snap();
  const ta = document.createElement('textarea');
  ta.id = 'inlineEd'; ta.value = m.text || ''; ta.spellcheck = true; ta.setAttribute('aria-label', 'Rediger tekst');
  sheet.appendChild(ta);
  ta.addEventListener('input', () => { retext(m, ta.value); renderMarks(); });
  ta.addEventListener('keydown', e => { if (m.t === 'box' && szKey(e)) { e.preventDefault(); e.stopPropagation(); return; } if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); endEdit(); } e.stopPropagation(); });
  ta.addEventListener('blur', () => setTimeout(() => { if (editing === m.key && document.activeElement !== ta && document.body.contains(ta)) endEdit(); }, 0));
  renderMarks(); placeEditor();
  try { ta.focus({ preventScroll: true }); } catch (e) {}
  // markér den eksisterende tekst – men kun hvis der ikke allerede er skrevet noget (ellers overskrives de første bogstaver)
  const v0 = ta.value;
  setTimeout(() => { if (!document.body.contains(ta)) return; if (document.activeElement !== ta) ta.focus(); if (v0 && ta.value === v0) ta.select(); }, 30);
}
/* skriftstørrelse på den markerede tekst (panelet eller direkte i boksen); d = ændring i mm, 0 = boksens størrelse */
function szStep(d) {
  const m = findMark(editing || sel), ed = editing && $('#inlineEd'), el = ed || $('#p-text'); if (!m || m.t !== 'box' || !el) return;
  const a = el.selectionStart, b = el.selectionEnd; if (a === b) return toast('Markér først den tekst, der skal have en anden størrelse.');
  snap(); setSz(m, a, b, v => d ? Math.max(1, Math.min(40, Math.round((v + d) * 10) / 10)) : getSt(m).ts);
  if (ed) endEdit(); else renderMarks();
  const t = $('#p-text'); if (t) { t.focus(); t.setSelectionRange(a, b); } szShow();
}
function szKey(e) { if (!(e.metaKey || e.ctrlKey)) return false; if (e.key === '+' || e.key === '=') { szStep(.5); return true; } if (e.key === '-') { szStep(-.5); return true; } return false; }
function szShow() {
  const o = $('#p-szv'), t = $('#p-text'), m = findMark(sel); if (!o || !t || !m) return;
  const a = t.selectionStart, b = t.selectionEnd; if (a === b) { o.textContent = 'Markér tekst'; return; }
  const v = [...new Set(Array.from({ length: b - a }, (_, i) => szAt(m, a + i)))]; o.textContent = v.length > 1 ? 'Blandet' : fmt(v[0], 1) + ' mm'; o.classList.toggle('warnc', Math.min(...v) < 1.8);
}
function placeEditor() {
  const ta = $('#inlineEd'), m = editing && findMark(editing); if (!ta || !m) return;
  const st = getSt(m), size = st.ts * MM * zoom;
  Object.assign(ta.style, { fontSize: size + 'px', lineHeight: '1.25', color: st.tc, fontWeight: st.fb ? 'bold' : 'normal', fontStyle: st.fi ? 'italic' : 'normal', textAlign: st.ta || 'left' });
  if (m.t === 'box') {
    const g = boxGeom(m);
    Object.assign(ta.style, { left: m.x * zoom + 'px', top: m.y * zoom + 'px', width: m.w * zoom + 'px', height: g.h * zoom + 'px', padding: (g.pad * zoom) + 'px', paddingTop: (g.pad * zoom - size * .12) + 'px', whiteSpace: 'pre-wrap', transformOrigin: '50% 50%', transform: m.r ? `rotate(${m.r}deg)` : '' });
  } else {
    const lines = String(m.text || '').split('\n'), w = Math.max(30 * MM, ...lines.map(l => textW(l, st.ts * MM, st.fb, st.fi) + 4 * MM));
    const lx = m.x - (st.ta === 'center' ? w / 2 : st.ta === 'right' ? w : 0), ty = m.y - st.ts * MM * 1.02;
    Object.assign(ta.style, { left: lx * zoom + 'px', top: ty * zoom + 'px', width: w * zoom + 'px', height: (lines.length * 1.25 + .4) * st.ts * MM * zoom + 'px', padding: '0', whiteSpace: 'pre', transformOrigin: `${(m.x - lx) * zoom}px ${(m.y - ty) * zoom}px`, transform: m.r ? `rotate(${m.r}deg)` : '' });
  }
}
function endEdit() {
  const ta = $('#inlineEd'); if (!ta) { editing = null; return; }
  const m = editing && findMark(editing);
  editing = null; ta.remove();
  if (m && m.t === 'text' && !String(m.text || '').trim()) pg().marks = pg().marks.filter(x => x !== m);
  renderMarks(); renderProps();
}

/* =========================================================================
   PDF loading & rendering (base + visible-region detail canvas)
   ========================================================================= */
let baseTask = null, detailTask = null, detailTimer = null, baseScale = 1, renderOpts = {};
const LAYER_NAME = 'Brandr markeringer';
async function openPdfBytes(bytes, name, opts = {}) {
  endEdit();
  let state = null, hadData = false;
  if (pdfDoc) { try { pdfDoc.destroy(); } catch (e) { } pdfDoc = null; page = null; }
  bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let d = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
  renderOpts = {};
  if (!opts.raw) {
    try {
      const att = await d.getAttachments();
      if (att && att['brandr-data.json']) {
        state = JSON.parse(new TextDecoder().decode(att['brandr-data.json'].content));
        if (att['brandr-original.pdf']) {            // format fra 0.2: original vedhæftet
          bytes = new Uint8Array(att['brandr-original.pdf'].content);
          d.destroy();
          d = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
        } else {                                      // format fra 0.3: markeringer i eget PDF-lag, som skjules her
          const occ = await d.getOptionalContentConfig(), groups = occ && occ.getGroups ? occ.getGroups() : null;
          let hidden = 0;
          if (groups) for (const [id, g] of (groups instanceof Map ? groups : Object.entries(groups))) if (g && g.name === LAYER_NAME) { occ.setVisibility(id, false); hidden++; }
          if (hidden) renderOpts = { optionalContentConfigPromise: Promise.resolve(occ) };
        }
        hadData = true;
        if (!opts.restore) toast('Brandplan genåbnet. Markeringerne kan redigeres igen.');
      }
    } catch (e) { console.warn(e); }
  }
  if (opts.restore) state = opts.restore;   // gendannelse: kladdens markeringer vinder over filens egne data
  takeImgs(state);
  pdfBytes = bytes; pdfDoc = d; Recovery.newPdf();
  if (state) { doc = Object.assign(freshDoc(), state); migrateMaal(d.numPages); (doc.customSyms || []).forEach(s => registerSym(s, false)); rebuildSymUI(); }
  else if (!opts.keepDoc) {   // ny PDF uden Brandr-data: sagsdata, logo og døre genbruges – men ikke det, der hører til den enkelte tegning
    const sag = Object.assign({}, doc.sag, { tegnnr: '', rev: '', revdato: '', stade: '', dato: today(), maal: '', tegning: freshDoc().sag.tegning });
    const keep = { sag, tbl: doc.tbl, logo: doc.logo, doors: doc.doors, walkLimit: doc.walkLimit }; doc = Object.assign(freshDoc(), keep, opts.doc || {});
  }
  doc.fileName = name || doc.fileName || 'tegning.pdf';
  ownFile = hadData || !!opts.own;
  if (!state && !opts.doc && !opts.keepDoc) CalibMem.apply(d);   // underlag uden Brandr-data: genbrug kalibreringen fra sidst
  undoStack = []; redoStack = []; dirty = !!opts.dirty; sel = null;
  pageNo = 0; if (tool !== 'select') setTool('select'); await showPage(Math.min(opts.page || 0, d.numPages - 1), true);
  if (Sign.signed) toast('Dokumentet er digitalt underskrevet. Ændringer gemmes som en ny fil, hvor underskriften ikke længere er gyldig.');
}
async function showPage(n, fit) {
  endEdit();
  if (typeof Align !== 'undefined' && Align.active) Align.cancel();
  pageNo = Math.max(0, Math.min(pdfDoc.numPages - 1, n));
  page = await pdfDoc.getPage(pageNo + 1);
  const vp = page.getViewport({ scale: 1 });
  PW = vp.width; PH = vp.height; pg();
  ov.setAttribute('viewBox', `0 0 ${PW} ${PH}`);
  sel = null; draft = null;
  renderBase();
  if (fit) fitPage(); else applyZoom(zoom);
  refresh();
}
async function renderBase() {
  if (baseTask) baseTask.cancel();
  const s = Math.min(2600 / Math.max(PW, PH), Math.sqrt(12e6 / (PW * PH)));
  baseScale = s;
  const vp = page.getViewport({ scale: s });
  const off = document.createElement('canvas'); off.width = Math.round(vp.width); off.height = Math.round(vp.height);
  const ctx = off.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, off.width, off.height);
  baseTask = page.render(Object.assign({ canvasContext: ctx, viewport: vp }, renderOpts));
  try { await baseTask.promise; cvBase.width = off.width; cvBase.height = off.height; cvBase.getContext('2d').drawImage(off, 0, 0); } catch (e) { }
}
function scheduleDetail() { cvDetail.style.visibility = 'hidden'; clearTimeout(detailTimer); detailTimer = setTimeout(renderDetail, 140); }
async function renderDetail() {
  if (!page) return;
  if (detailTask) { detailTask.cancel(); detailTask = null; }
  if (zoom * dpr <= baseScale * 1.02) { cvDetail.style.visibility = 'hidden'; $('#renderState').hidden = true; return; }
  const sr = stage.getBoundingClientRect(), shr = sheet.getBoundingClientRect();
  const x0 = Math.max(0, sr.left - shr.left), y0 = Math.max(0, sr.top - shr.top);
  const x1 = Math.min(shr.width, sr.right - shr.left), y1 = Math.min(shr.height, sr.bottom - shr.top);
  if (x1 <= x0 || y1 <= y0) return;
  const w = x1 - x0, h = y1 - y0, off = document.createElement('canvas');
  off.width = Math.ceil(w * dpr); off.height = Math.ceil(h * dpr);
  const ctx = off.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, off.width, off.height);
  const vp = page.getViewport({ scale: zoom * dpr });
  const myZoom = zoom;
  detailTask = page.render(Object.assign({ canvasContext: ctx, viewport: vp, transform: [1, 0, 0, 1, -x0 * dpr, -y0 * dpr] }, renderOpts));
  const rs = $('#renderState'); rs.hidden = false;
  try {
    await detailTask.promise;
    rs.hidden = true;
    if (myZoom !== zoom) return;
    cvDetail.width = off.width; cvDetail.height = off.height;
    cvDetail.getContext('2d').drawImage(off, 0, 0);
    Object.assign(cvDetail.style, { left: x0 + 'px', top: y0 + 'px', width: w + 'px', height: h + 'px', visibility: 'visible' });
  } catch (e) { if (!e || e.name !== 'RenderingCancelledException') rs.hidden = true; }
}
const PAD = 48;
function applyZoom(z, cx, cy) {
  const sr = stage.getBoundingClientRect();
  if (cx == null) { cx = sr.left + sr.width / 2; cy = sr.top + sr.height / 2; }
  const before = toPage(cx, cy);
  zoom = Math.max(.05, Math.min(40, z));
  const W = PW * zoom, H = PH * zoom;
  wrap.style.width = W + PAD * 2 + 'px'; wrap.style.height = H + PAD * 2 + 'px';
  Object.assign(sheet.style, { width: W + 'px', height: H + 'px' });
  ov.style.width = W + 'px'; ov.style.height = H + 'px';
  if (before) {
    stage.scrollLeft = before[0] * zoom + PAD - (cx - sr.left);
    stage.scrollTop = before[1] * zoom + PAD - (cy - sr.top);
  }
  $('#zoomVal').textContent = Math.round(zoom * 100) + '%';
  renderSel(); renderDraft(); placeEditor();
  scheduleDetail();
}
function fitPage() {
  const sr = stage.getBoundingClientRect();
  const z = Math.min((sr.width - PAD * 2) / PW, (sr.height - PAD * 2) / PH);
  applyZoom(z);
  const W = PW * zoom + PAD * 2, H = PH * zoom + PAD * 2;
  stage.scrollLeft = Math.max(0, (W - sr.width) / 2); stage.scrollTop = Math.max(0, (H - sr.height) / 2);
  scheduleDetail();
}
function toPage(cx, cy) {
  if (!PW) return null;
  const r = sheet.getBoundingClientRect();
  return [(cx - r.left) / zoom, (cy - r.top) / zoom];
}

/* =========================================================================
   Interaction
   ========================================================================= */
const HINTS = {
  select: 'Klik for at vælge, træk for at flytte. ⇧ eller ⌘ + klik vælger flere, træk på tom plads giver en ramme. ⌫ sletter, ⌘D dublerer.',
  pan: 'Træk for at panorere. Mellemrum + træk virker i alle værktøjer.',
  sym: 'Klik for at placere signaturen. R roterer 90° før placering. Esc afslutter.',
  kurve: 'Klik dér, hvor køretøjets forende står, når svinget begynder. R drejer 90°, F skifter højre-/venstresving. Esc afbryder.',
  line: 'Klik punkter langs bygningsdelen. Dobbeltklik eller Enter afslutter. Shift låser til 45°.',
  area: 'Træk for et rektangel (⇧ = kvadrat), eller klik hjørnerne af området. Dobbeltklik eller Enter lukker området.',
  box: 'Træk en tekstboks op, eller klik for standardstørrelse. Skriv direkte i boksen.',
  callout: 'Klik hvor pilen skal pege, og klik derefter hvor tekstboksen skal stå.',
  cloud: 'Træk en rektangulær sky, eller klik hjørnepunkter og dobbeltklik for at lukke.',
  cloudbox: 'Tegn skyen (træk eller klik punkter), og klik derefter hvor tekstboksen skal stå.',
  rect: 'Træk et rektangel op.', ellipse: 'Træk en ellipse op.',
  pen: 'Klik punkter for en streg. Dobbeltklik afslutter, klik på det første punkt lukker den til en figur. Shift låser til 45°.',
  arrow: 'Træk en pil, eller klik start og spids.',
  leader: 'Klik den eksakte placering (kugle) og derefter ved signaturen.',
  text: 'Klik hvor teksten skal stå, og skriv.',
  calib: 'Klik to punkter med kendt afstand, fx en modullinje eller et målsat vægstykke.',
  mlen: 'Klik start og slut for at måle en længde.',
  walk: 'Klik punkter langs ganglinjen. Dobbeltklik afslutter. Rød = over grænsen.',
  marea: 'Træk for et rektangel (⇧ = kvadrat), eller klik hjørnerne af arealet. Dobbeltklik lukker.',
  title: 'Klik for at placere tegningshovedet (bilag 13, figur 1.2). Normalt nederst til højre.',
  legend: 'Klik for at placere signaturforklaringen. Den opdaterer sig selv.',
  sign: 'Klik, hvor underskriften skal stå (øverste venstre hjørne). Esc afbryder.',
  addleader: 'Klik hvor den nye pil skal pege. Esc afbryder.',
};
const VHINTS = {
  select: 'Træk for at panorere, knib for at zoome. Tryk på en kommentar for at vælge den, dobbelttryk for at rette teksten.',
  callout: 'Tryk hvor pilen skal pege, og derefter hvor teksten skal stå.',
  cloudbox: 'Træk en sky op over området, og tryk derefter hvor teksten skal stå.',
  box: 'Tryk hvor tekstboksen skal stå, og skriv.',
};
const malTxt = st => { const [l, b] = fixedArea(st); return `${fmt(l, 1)} × ${fmt(b, 1)} m`; };
function hintFor(t) { if (t === 'area' && fixedArea(toolArg)) return `Klik for at placere området i kravets mindstemål, ${malTxt(toolArg)}. R drejer 90° før placering. Træk i stedet for et andet mål.`; return (viewer && VHINTS[t]) || HINTS[t] || ''; }
const DRAGTOOLS = ['box', 'cloud', 'cloudbox', 'rect', 'ellipse'];
const fixTool = () => tool === 'area' && !!fixedArea(toolArg);   // områdeværktøj med faste mål
const RECTPOLY = ['area', 'marea'];   // arealer: træk = rektangel, klik = polygon
const TWOPT = ['arrow', 'leader', 'mlen', 'calib', 'callout'];
function setTool(t, arg) {
  endEdit();
  if (draft && draft.pts && draft.pts.length >= 2 && ['line', 'area', 'walk', 'marea', 'pen'].includes(draft.t)) finishDraft();
  tool = t; toolArg = arg ?? null; draft = null; ghostRot = 0; ghostFx = false;
  if (t !== 'select' && t !== 'addleader') sel = null;
  document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t && (b.dataset.arg ?? null) === (toolArg ?? null)));
  document.querySelectorAll('.sym-item').forEach(b => b.classList.toggle('on', t === 'sym' && b.dataset.id === toolArg));
  stage.dataset.tool = t;
  $('#hint').textContent = hintFor(t);
  renderSel(); renderDraft(); renderProps();
}
function nextDoor() {
  let max = 3; doc.pages.forEach(p => p && p.marks.forEach(m => { if (m.t === 'sym' && m.id === 's03') max = Math.max(max, +m.label || 0); }));
  return max + 1 > 99 ? 4 : max + 1;
}
function addMark(m) {
  snap(); m.key = uid();
  const own = ownArmed(m.t); if (own) { m.lg = own.lg; if (own.closed && m.pts && m.pts.length >= 3) m.closed = true; }   // tegnet fra «Egne signaturer»
  const ms = pg().marks;
  if (FLAT(m)) { let i = 0; while (i < ms.length && FLAT(ms[i])) i++; ms.splice(i, 0, m); }   // bag alt andet, men foran tidligere områder
  else ms.push(m);
  return m;
}

let spaceDown = false, panning = null;
stage.addEventListener('pointerdown', e => {
  if (!page) return;
  lastPtrTouch = e.pointerType === 'touch';
  if (e.target.id === 'inlineEd') return;
  if (editing) { endEdit(); if (tool === 'select') return; }
  if (e.button === 1 || spaceDown || tool === 'pan') {
    panning = { x: e.clientX, y: e.clientY, sl: stage.scrollLeft, st: stage.scrollTop }; stage.setPointerCapture(e.pointerId); stage.classList.add('panning'); e.preventDefault(); return;
  }
  if (e.button !== 0) return;
  let pt = toPage(e.clientX, e.clientY);
  if (typeof Align !== 'undefined' && Align.active) { Align.click(pt); return; }
  if (tool === 'select') {
    const vh = e.target.closest && e.target.closest('.vh');
    const add = e.shiftKey || e.metaKey || e.ctrlKey, multi = isMulti();
    const selM = !multi && sel && findMark(sel), editable = selM && !(viewer && !VIEW_EDIT.includes(selM.t));
    if (vh && sel && e.altKey && /^p\d+$/.test(vh.dataset.h) && editable) {   // ⌥+klik på et punkt fjerner det
      if (removeVertex(selM, +vh.dataset.h.slice(1))) { renderMarks(); renderProps(); $('#hint').textContent = 'Punktet er fjernet. ⌘Z fortryder.'; }
      return;
    }
    if (vh && multi) {   // drej hele valget om midten
      const ms = selMarks(), C = selCenter(ms), origs = {}; ms.forEach(x => { origs[x.key] = JSON.parse(JSON.stringify(x)); });
      snap(); drag = { kind: 'turnall', id: sel, C, origs, a0: Math.atan2(pt[1] - C[1], pt[0] - C[0]) }; stage.setPointerCapture(e.pointerId); return;
    }
    if (vh && sel) { snap(); drag = { kind: 'handle', id: sel, h: vh.dataset.h, orig: JSON.parse(JSON.stringify(findMark(sel) || {})) }; stage.setPointerCapture(e.pointerId); return; }
    if (e.shiftKey && !e.metaKey && !e.ctrlKey && editable && selM.t === 'rect' && !selM.lock && hit(pt) === selM) {   // ⇧+klik på rektanglets kant: knækpunkt
      const j = rectVertex(selM, pt);
      if (j >= 0) { renderMarks(); renderProps(); drag = { kind: 'handle', id: sel, h: 'p' + j, newPt: true }; stage.setPointerCapture(e.pointerId); $('#hint').textContent = 'Nyt knækpunkt. Træk for at flytte det. Rektanglet er nu en figur, hvor alle punkter kan flyttes.'; return; }
    }
    if (e.shiftKey && !e.metaKey && !e.ctrlKey && editable && !selM.lock && selM.pts && hit(pt) === selM) {   // ⇧+klik på den valgte streg: nyt knækpunkt, som kan trækkes med det samme
      const j = insertVertex(selM, pt);
      if (j >= 0) { renderMarks(); renderProps(); drag = { kind: 'handle', id: sel, h: 'p' + j, newPt: true }; stage.setPointerCapture(e.pointerId); $('#hint').textContent = 'Nyt punkt. Træk for at flytte det, ⌥+klik fjerner det igen.'; return; }
    }
    let m = hit(pt);
    if (m && viewLocked(m)) m = null;   // i kontroltilstand flyttes kun kommentarer
    const cur = selKeys();
    if (add && m) {   // ⇧/⌘ + klik: tilføj eller fjern fra valget
      if (cur.includes(m.key)) { const gk = groupKeys(m); setSel(cur.filter(k => !gk.includes(k))); renderSel(); renderProps(); return; }
      setSel(cur.concat(m.key));
    } else if (m && !(multi && cur.includes(m.key))) setSel([m.key]);
    else if (!m && !add) setSel([]);
    renderSel(); renderProps();
    if (m && isLockedM(m)) { $('#hint').textContent = 'Markeringen er låst på sin plads. ⌘L låser op.'; return; }
    if (m) {
      const keys = selKeys().filter(k => !isLockedM(findMark(k))), origs = {};
      keys.forEach(k => { const x = findMark(k); if (x) origs[k] = JSON.parse(JSON.stringify(x)); });
      drag = { kind: 'move', id: m.key, keys, origs, start: pt, orig: origs[m.key], moved: false }; stage.setPointerCapture(e.pointerId);
    } else if (e.pointerType === 'touch') { panning = { x: e.clientX, y: e.clientY, sl: stage.scrollLeft, st: stage.scrollTop }; stage.classList.add('panning'); }
    else { drag = { kind: 'marquee', start: pt, cur: pt, add, base: add ? cur : [] }; stage.setPointerCapture(e.pointerId); }   // træk en ramme for at vælge flere
    return;
  }
  if (tool === 'addleader') {
    const m = findMark(sel); if (m && m.t === 'box') { snap(); (m.leaders = m.leaders || []).push(pt); }
    setTool('select'); sel = m && m.key; renderMarks(); renderProps(); return;
  }
  if (tool === 'kurve') {
    const m = { t: 'kurve', id: toolArg, x: pt[0], y: pt[1], r: ghostRot };
    if (ghostFx) m.fx = true;
    addMark(m); setTool('select'); sel = m.key; renderMarks(); renderProps();
    $('#hint').textContent = 'Træk i kurven for at flytte den, og i den runde prik foran køretøjet for at dreje (⇧ = frit). F skifter højre-/venstresving.';
    return;
  }
  if (tool === 'sym') {
    const m = { t: 'sym', id: toolArg, x: pt[0], y: pt[1], r: ghostRot };
    if (ghostFx) m.fx = true;
    if (PARAM[toolArg] === 'door') m.label = String(nextDoor());
    if (PARAM[toolArg] === 'pers' || PARAM[toolArg] === 'flow') m.label = lastPersons || '50';
    addMark(m); renderMarks(); renderProps(); return;
  }
  if (tool === 'text') {   // fritekst oprettes, når knappen slippes – ellers tager musens fokus skrivefeltet, før man når at skrive
    draft = { t: 'text', mode: 'textclick', start: pt }; stage.setPointerCapture(e.pointerId); return;
  }
  if (tool === 'sign') { Sign.place(pt); return; }
  if (tool === 'title' || tool === 'legend') {
    const ex = pg().marks.find(m => m.t === tool);
    if (ex && ex.lock) { sel = ex.key; lockedStop([ex]); }
    else if (ex) { snap(); ex.x = pt[0]; ex.y = pt[1]; sel = ex.key; }
    else { const m = addMark({ t: tool, x: pt[0], y: pt[1] }); sel = m.key; }
    setTool('select'); renderMarks(); renderProps(); return;
  }
  if (draft && draft.stage === 2) { placeLinkedBox(pt); return; }
  if (draft && draft.mode === 'corner2') { draft.cur = pt; finishRect(); return; }
  if (DRAGTOOLS.includes(tool) && !(draft && draft.mode === 'poly')) {
    draft = { t: tool, mode: 'press', start: pt, cur: pt, sx: e.clientX, sy: e.clientY };
    stage.setPointerCapture(e.pointerId); return;
  }
  // multi-point tools
  if (!draft) {
    const proto = tool === 'line' ? { t: 'line', style: toolArg } : tool === 'area' ? { t: 'area', style: toolArg }
      : ['arrow', 'pen', 'leader'].includes(tool) ? { t: tool, st: drawSt(tool) }
        : tool === 'mlen' ? { t: 'meas', kind: 'len', st: newSt('meas') } : tool === 'walk' ? { t: 'meas', kind: 'walk', st: newSt('meas') } : tool === 'marea' ? { t: 'meas', kind: 'area', st: newSt('meas') } : { t: 'meas', kind: 'calib' };
    draft = { t: tool, pts: [pt], proto, cur: null, sx: e.clientX, sy: e.clientY, down: true };
    if (TWOPT.includes(tool) || RECTPOLY.includes(tool)) stage.setPointerCapture(e.pointerId);
  } else {
    if (e.shiftKey) pt = ortho(draft.pts[draft.pts.length - 1], pt);
    if (draft.t === 'pen' && draft.pts.length >= 3 && dist(pt, draft.pts[0]) * zoom < 10) { draft.proto = Object.assign({}, draft.proto, { closed: true }); finishDraft(); return; }
    draft.pts.push(pt);
    if (TWOPT.includes(tool) && draft.pts.length === 2) { finishDraft(); return; }
  }
  renderDraft();
});
stage.addEventListener('pointermove', e => {
  if (panning) { stage.scrollLeft = panning.sl - (e.clientX - panning.x); stage.scrollTop = panning.st - (e.clientY - panning.y); return; }
  if (!page) return;
  let pt = toPage(e.clientX, e.clientY); lastPt = pt;
  const k = ppm();
  $('#coords').textContent = `x ${fmt(pt[0] / k, 2)} m · y ${fmt(pt[1] / k, 2)} m`;
  if (drag && drag.kind === 'marquee') { drag.cur = pt; drawMarquee(); return; }
  if (drag && drag.kind === 'turnall') {
    let d = (Math.atan2(pt[1] - drag.C[1], pt[0] - drag.C[0]) - drag.a0) * 180 / Math.PI; d = e.shiftKey ? Math.round(d) : Math.round(d / 15) * 15;
    selMarks().forEach(x => { const o = drag.origs[x.key]; if (o) turnAbout(x, o, drag.C, d); });
    $('#hint').textContent = `Drejet ${((d % 360) + 360) % 360}° (⇧ = frit)`; renderMarks(); return;
  }
  if (drag) {
    const m = findMark(drag.id); if (!m) return;
    if (drag.kind === 'handle') applyHandle(m, drag.h, pt, e.shiftKey && !drag.newPt);
    else {
      let dx = pt[0] - drag.start[0], dy = pt[1] - drag.start[1];
      if (!drag.moved && Math.hypot(dx, dy) * zoom < 3) return;
      if (!drag.moved) { if (drag.keys.length > 1) snap(); else snapWith(m.key, drag.orig); drag.moved = true; }
      if (e.shiftKey && !e.metaKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      drag.keys.forEach(k => { const x = findMark(k); if (x && drag.origs[k]) moveMark(x, drag.origs[k], dx, dy); });
    }
    renderMarks(); return;
  }
  if (draft) {
    if (draft.mode === 'press' && Math.hypot(e.clientX - draft.sx, e.clientY - draft.sy) > 4) draft.mode = 'dragrect';
    if (draft.mode === 'dragrect' || draft.mode === 'corner2') { draft.cur = e.shiftKey ? squareCur(draft.start, pt) : pt; renderDraft(); return; }
    if (draft.stage === 2) { draft.cur = pt; renderDraft(); return; }
    // Areal: hold knappen nede og træk = rektangel (⇧ = kvadrat). Klik-klik giver stadig en polygon.
    if (draft.down && RECTPOLY.includes(draft.t) && (draft.rect || draft.pts.length === 1 && Math.hypot(e.clientX - draft.sx, e.clientY - draft.sy) > 6)) {
      const a = draft.rect || draft.pts[0], b = e.shiftKey ? squareCur(a, pt) : pt;
      draft.rect = a; draft.pts = [a, [b[0], a[1]], b, [a[0], b[1]]]; draft.cur = null; renderDraft(); return;
    }
    if (draft.pts) {
      draft.cur = e.shiftKey && draft.pts.length ? ortho(draft.pts[draft.pts.length - 1], pt) : pt;
      const close = draft.t === 'pen' && draft.pts.length >= 3 && dist(draft.cur, draft.pts[0]) * zoom < 10;
      if (close) draft.cur = draft.pts[0];
      if (close !== !!draft.closeHint) { draft.closeHint = close; $('#hint').textContent = close ? 'Klik for at lukke figuren. Den kan så udfyldes som et rektangel.' : hintFor(tool); }
      renderDraft();
    }
    return;
  }
  renderGhost(pt);
});
function squareCur(a, p) { const d = Math.max(Math.abs(p[0] - a[0]), Math.abs(p[1] - a[1])); return [a[0] + Math.sign(p[0] - a[0] || 1) * d, a[1] + Math.sign(p[1] - a[1] || 1) * d]; }
function snapWith(key, orig) {
  undoStack.push(JSON.stringify(Object.assign({}, doc, { pages: doc.pages.map((p, i) => i === pageNo ? Object.assign({}, p, { marks: p.marks.map(x => x.key === key ? orig : x) }) : p) })));
  redoStack = []; dirty = true;
}
stage.addEventListener('pointerup', e => {
  if (panning) { panning = null; stage.classList.remove('panning'); scheduleDetail(); return; }
  if (drag && drag.kind === 'marquee') { finishMarquee(); return; }
  if (drag) { drag = null; $('#hint').textContent = hintFor(tool); renderSel(); renderProps(); return; }
  if (!draft) return;
  if (draft.mode === 'textclick') {
    const at = draft.start; draft = null;
    const m = addMark({ t: 'text', x: at[0], y: at[1], text: '', st: newSt('text') });
    setTool('select'); sel = m.key; startEdit(m, true); return;
  }
  if (draft.mode === 'dragrect') { finishRect(); return; }
  if (draft.mode === 'press') {
    if (draft.t === 'box') { const m = addMark({ t: 'box', x: draft.start[0], y: draft.start[1], w: 45 * MM, h: 0, text: '', st: newSt('box') }); draft = null; afterCreateBox(m); return; }
    if (draft.t === 'cloud' || draft.t === 'cloudbox') { draft = { t: draft.t, mode: 'poly', pts: [draft.start], cur: null }; renderDraft(); return; }
    draft.mode = 'corner2'; return;
  }
  if (draft.rect) { draft.down = false; finishDraft(); return; }
  if (draft.down && draft.t === 'area' && draft.pts.length === 1 && fixedArea(draft.proto.style)) { placeFixed(draft.proto.style, draft.pts[0]); return; }
  if (draft.down && draft.pts && draft.pts.length === 1 && RECTPOLY.includes(draft.t)) { draft.down = false; return; }
  if (draft.down && draft.pts && draft.pts.length === 1 && TWOPT.includes(draft.t)) {
    draft.down = false;
    if (Math.hypot(e.clientX - draft.sx, e.clientY - draft.sy) > 6) { draft.pts.push(toPage(e.clientX, e.clientY)); finishDraft(); }
  }
});
stage.addEventListener('pointerleave', () => { if ((tool === 'sym' || tool === 'kurve' || fixTool()) && !draft) $('#gTemp').innerHTML = ''; });
function onDouble(e, touch) {
  if (draft && (draft.pts || draft.mode === 'poly')) { e.preventDefault && e.preventDefault(); finishDraft(); return; }
  if (tool === 'select' && !viewer && e.clientX != null) {   // dobbeltklik på tegningshovedet: ret feltet i panelet
    const pt = toPage(e.clientX, e.clientY), t = hit(pt);
    if (t && t.t === 'title') { if (lockedStop([t])) return; sel = t.key; renderSel(); renderProps(); focusTitleField(titleFieldAt(t, pt)); return; }
  }
  if (tool === 'select' && sel) { const m = isMulti() && e.clientX != null ? hit(toPage(e.clientX, e.clientY)) : findMark(sel); if (m && !viewLocked(m) && (m.t === 'text' || m.t === 'box')) { startEdit(m); return; } }
  if (touch && tool === 'select' && !sel) applyZoom(zoom * 2, e.clientX, e.clientY);   // dobbelttryk på tom flade zoomer ind
}
function focusTitleField(k) {
  if (k === 'revkomb') k = 'rev';
  if (isLocked(k)) { toast('Feltet hentes fra BDOK. Ret det i BDOK, så opdateres tegningshovedet, når du kommer tilbage til appen.'); return; }
  const el = document.getElementById('s-' + k); if (!el) return;
  el.scrollIntoView({ block: 'center' }); el.focus(); if (el.select && el.type !== 'date') el.select();
  el.closest('label') && el.closest('label').classList.add('flash'); setTimeout(() => el.closest('label') && el.closest('label').classList.remove('flash'), 1200);
}
stage.addEventListener('dblclick', e => { if (Date.now() - lastTouchUp < 700) return; onDouble(e, false); });

/* ---- Touch og trackpad: knib for zoom, to fingre panorerer, dobbelttryk ----
   Første finger opfører sig som musen. Kommer finger nr. 2, rulles det, den første
   nåede at starte, tilbage, og bevægelsen bliver til zoom/panorering. */
const TP = new Map();
let pinch = null, preTouch = null, lastTap = null, lastTouchUp = 0, lastCtrlWheel = 0;
function tpMid() { const a = [...TP.values()]; return [(a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)]; }
function cancelTouchAction() {
  if (panning) { panning = null; stage.classList.remove('panning'); }
  if (editing) endEdit();
  drag = null;
  let undone = false;
  while (preTouch && undoStack.length > preTouch.undoLen) { doc = JSON.parse(undoStack.pop()); undone = true; }
  if (preTouch) { draft = preTouch.draft ? JSON.parse(preTouch.draft) : null; if (preTouch.tool !== tool) setTool(preTouch.tool, preTouch.arg); }
  if (undone) refresh(); else { renderMarks(); renderDraft(); renderSel(); }
}
stage.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || !page) return;
  TP.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: Date.now() });
  if (TP.size === 1 && !pinch) { preTouch = { draft: draft ? JSON.stringify(draft) : null, undoLen: undoStack.length, tool, arg: toolArg }; return; }
  e.stopImmediatePropagation(); e.preventDefault();
  if (TP.size === 2 && !pinch) { cancelTouchAction(); lastTap = null; }
  if (TP.size >= 2) { const c = tpMid(); pinch = { cx: c[0], cy: c[1], d: c[2] }; }
}, true);
stage.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch' || !TP.has(e.pointerId)) return;
  const q = TP.get(e.pointerId); q.x = e.clientX; q.y = e.clientY;
  if (!pinch) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (TP.size < 2) { stage.scrollLeft -= e.clientX - pinch.cx; stage.scrollTop -= e.clientY - pinch.cy; pinch.cx = e.clientX; pinch.cy = e.clientY; return; }
  const c = tpMid();
  if (pinch.d > 8 && c[2] > 8) applyZoom(zoom * c[2] / pinch.d, c[0], c[1]);
  stage.scrollLeft -= c[0] - pinch.cx; stage.scrollTop -= c[1] - pinch.cy;
  pinch = { cx: c[0], cy: c[1], d: c[2] };
}, true);
function touchEnd(e) {
  if (e.pointerType !== 'touch' || !TP.has(e.pointerId)) return;
  const q = TP.get(e.pointerId); TP.delete(e.pointerId); lastTouchUp = Date.now();
  if (pinch) {
    e.stopImmediatePropagation();
    if (TP.size === 1) { const c = [...TP.values()][0]; pinch = { cx: c.x, cy: c.y, d: 0 }; }   // én finger tilbage: fortsæt som panorering
    if (!TP.size) { pinch = null; scheduleDetail(); }
    return;
  }
  if (e.type !== 'pointerup') return;
  const isTap = Math.hypot(e.clientX - q.x0, e.clientY - q.y0) < 12 && Date.now() - q.t0 < 350;
  if (!isTap) { lastTap = null; return; }
  if (lastTap && Date.now() - lastTap.t < 380 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 36) {
    lastTap = null; const ev = { clientX: e.clientX, clientY: e.clientY };
    setTimeout(() => onDouble(ev, true), 0);   // efter den almindelige pointerup
  } else lastTap = { t: Date.now(), x: e.clientX, y: e.clientY };
}
stage.addEventListener('pointerup', touchEnd, true);
stage.addEventListener('pointercancel', e => { const was = TP.has(e.pointerId); touchEnd(e); if (was && !TP.size) { panning = null; stage.classList.remove('panning'); drag = null; } }, true);
// Trackpad-knib i Safari/Mac-appen (WebKit sender gesture-events) og blokér sidezoom på iPad
let gScale = 1;
document.addEventListener('gesturestart', e => { e.preventDefault(); gScale = 1; });
document.addEventListener('gesturechange', e => {
  e.preventDefault();
  if (!page || TP.size || performance.now() - lastCtrlWheel < 150 || !stage.contains(e.target)) return;
  applyZoom(zoom * e.scale / gScale, e.clientX, e.clientY); gScale = e.scale;
});
document.addEventListener('gestureend', e => { e.preventDefault(); if (page) scheduleDetail(); });
stage.addEventListener('wheel', e => {
  if (!page) return;
  if (e.ctrlKey || e.metaKey) { lastCtrlWheel = performance.now(); e.preventDefault(); const d = Math.max(-40, Math.min(40, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY)); applyZoom(zoom * Math.exp(-d * .0066), e.clientX, e.clientY); }
}, { passive: false });
stage.addEventListener('scroll', () => { if (page) scheduleDetail(); });
window.addEventListener('resize', () => page && scheduleDetail());

function finishRect() {
  const d = draft; draft = null;
  const a = d.start, b = d.cur || a;
  if (Math.abs(b[0] - a[0]) < 1 || Math.abs(b[1] - a[1]) < 1) { renderDraft(); return; }
  const r = rectPts(a, b);
  if (d.t === 'cloud' || d.t === 'cloudbox') return makeCloud(r, d.t);
  if (d.t === 'box') { const m = addMark({ t: 'box', x: r[0][0], y: r[0][1], w: r[1][0] - r[0][0], h: r[2][1] - r[0][1], text: '', st: newSt('box') }); afterCreateBox(m); return; }
  const m = addMark({ t: d.t, x: r[0][0], y: r[0][1], w: r[1][0] - r[0][0], h: r[2][1] - r[0][1], st: drawSt(d.t) });
  sel = m.key; renderMarks(); renderProps();
}
function makeCloud(pts, t) {
  const c = addMark({ t: 'cloud', pts, st: drawSt('cloud') });
  if (t === 'cloudbox') { draft = { t: 'cloudbox', stage: 2, cloudKey: c.key, cur: null }; $('#hint').textContent = 'Klik hvor tekstboksen til skyen skal stå.'; }
  else sel = c.key;
  renderMarks(); renderProps();
}
function placeLinkedBox(pt) {
  const key = draft.cloudKey; draft = null;
  const m = addMark({ t: 'box', x: pt[0], y: pt[1], w: 45 * MM, h: 0, text: '', link: key, st: newSt('box') });
  afterCreateBox(m);
}
function afterCreateBox(m) { setTool('select'); sel = m.key; renderMarks(); startEdit(m, true); }
/* ét klik: området i kravets mål. Kræver en kendt målestok, ellers ville målet være forkert */
function placeFixed(st, c) {
  draft = null; renderDraft();
  if (!pg().ptPerM) { toast(`Siden har ingen målestok. Kalibrér først, så området bliver ${malTxt(st)}.`); return; }
  const m = addMark({ t: 'area', style: st, pts: malRect(st, c, ghostRot, ppm()) });
  setTool('select'); sel = m.key; renderMarks(); renderProps();
  $('#hint').textContent = 'Træk i området for at flytte det, og i den runde prik for at dreje (⇧ = frit). ⌘D laver en kopi.';
}
/* sæt et område til kravets mål: samme midtpunkt og samme retning */
function setFixed(m) {
  const S = areaSides(m.pts, ppm()); if (!S) return;
  const a = m.pts[S.first ? 0 : 1], b = m.pts[S.first ? 1 : 2], n = m.pts.length;
  const c = [m.pts.reduce((x, q) => x + q[0], 0) / n, m.pts.reduce((x, q) => x + q[1], 0) / n];
  m.pts = malRect(m.style, c, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, ppm());
}
function malInfo(m) {
  const M = fixedArea(m.style), S = M && areaSides(m.pts, ppm()); if (!M) return '';
  if (!pg().ptPerM) return '<p class="muted sm warnc">Siden har ingen målestok, så målene kan ikke vurderes.</p>';
  const lille = S && (S.l < M[0] - .01 || S.b < M[1] - .01), ens = S && Math.abs(S.l - M[0]) <= .01 && Math.abs(S.b - M[1]) <= .01;
  return `<p class="muted">${S ? `Mål ${fmt(S.l, 2)} × ${fmt(S.b, 2)} m. ` : ''}Kravets mindstemål er ${malTxt(m.style)}.</p>${lille ? '<p class="muted sm warnc">Området er mindre end kravet.</p>' : ''}${S && !ens ? `<div class="acts"><button class="btn" id="p-mal">Sæt til ${malTxt(m.style)}</button></div>` : ''}`;
}
function finishDraft() {
  const d = draft; draft = null;
  if (!d) return;
  const pts = (d.pts || []).filter((q, i) => !i || dist(q, d.pts[i - 1]) > .5);
  if (d.t === 'calib') { if (pts.length === 2) openCalib(dist(pts[0], pts[1])); renderDraft(); return; }
  if (d.t === 'callout') { if (pts.length === 2) { const m = addMark(calloutFrom(pts[0], pts[1])); m.text = ''; afterCreateBox(m); } renderDraft(); return; }
  if (d.t === 'cloud' || d.t === 'cloudbox') { if (pts.length >= 3) makeCloud(pts, d.t); renderDraft(); return; }
  const need = ['area', 'marea'].includes(d.t) ? 3 : 2;
  if (pts.length >= need) {
    const m = addMark(Object.assign({}, d.proto, { pts }));
    if (['mlen', 'walk', 'marea', 'arrow', 'pen'].includes(d.t)) sel = m.key;
  }
  renderMarks(); renderProps();
}

window.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') { if (e.key === 'Escape') e.target.blur(); return; }
  const cmd = e.metaKey || e.ctrlKey;
  if (typeof Align !== 'undefined' && Align.active && !(e.key === ' ')) { if (e.key === 'Escape') Align.cancel(); if (!cmd) { e.preventDefault(); return; } }
  if (e.key === ' ') { spaceDown = true; stage.classList.add('space'); e.preventDefault(); return; }
  if (cmd && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (cmd && e.key.toLowerCase() === 'l') { e.preventDefault(); if (sel && !viewer) lockSel(); return; }
  if (cmd && e.key.toLowerCase() === 'g') { e.preventDefault(); if (sel) e.shiftKey ? ungroupSel() : groupSel(); return; }
  if (cmd && e.key.toLowerCase() === 'd' && sel) { e.preventDefault(); dup(); return; }
  if (cmd && e.key.toLowerCase() === 'a' && page && !draft) { e.preventDefault(); if (tool !== 'select') setTool('select'); selectAll(); return; }
  if (cmd && e.key.toLowerCase() === 'c' && sel) { e.preventDefault(); copySel(false); return; }
  if (cmd && e.key.toLowerCase() === 'x' && sel) { e.preventDefault(); copySel(true); return; }
  if (cmd && e.key.toLowerCase() === 'v' && !e.shiftKey) {
    if (!page) return;
    if (TCLIP()) { e.preventDefault(); tauriPaste(); return; }
    // browser: paste-hændelsen kommer lige efter; kommer den ikke, sættes den kopierede markering ind
    clearTimeout(pasteFallback); pasteFallback = setTimeout(() => { pasteFallback = 0; paste(); }, 150);
    return;
  }
  if (cmd && e.key.toLowerCase() === 's') { e.preventDefault(); exportPdf(e.shiftKey); return; }
  if (cmd && e.key.toLowerCase() === 'o') { e.preventDefault(); openPdfFlow(); return; }
  if (cmd && e.key.toLowerCase() === 't') { e.preventDefault(); Tabs.newEmpty(); return; }
  if (cmd && e.key.toLowerCase() === 'w') { e.preventDefault(); Tabs.close(); return; }
  if ((e.metaKey && e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) || (e.ctrlKey && e.key === 'Tab')) {
    e.preventDefault(); Tabs.step(e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1); return;
  }
  if (cmd && !e.shiftKey && /^[1-9]$/.test(e.key)) { e.preventDefault(); Tabs.nth(+e.key - 1); return; }
  if (cmd && e.key.toLowerCase() === 'n') { e.preventDefault(); newBlankDialog(); return; }
  if (cmd && (e.key === '=' || e.key === '+')) { e.preventDefault(); applyZoom(zoom * 1.25); return; }
  if (cmd && e.key === '-') { e.preventDefault(); applyZoom(zoom / 1.25); return; }
  if (cmd && e.key === '0') { e.preventDefault(); fitPage(); return; }
  if (cmd && (e.key === '/' || e.code === 'Slash' || e.key === 'k' || e.key === 'K')) { e.preventDefault(); shortcutsDialog(); return; }
  // lagrækkefølge: ⌘↑/⌘↓ ét lag, ⇧⌘↑/⇧⌘↓ forrest/bagerst (⌘] og ⌘[ virker også, som i Bluebeam)
  if (cmd && sel && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.code === 'BracketRight' || e.code === 'BracketLeft')) {
    e.preventDefault();
    const up = e.key === 'ArrowUp' || e.code === 'BracketRight';
    zOrder(e.shiftKey ? (up ? 'front' : 'back') : (up ? 'fwd' : 'bwd')); return;
  }
  if (cmd) return;
  if (e.key === '?') { helpDialog(); return; }
  if (e.key === 'Escape') { if (!$('#modal').hidden) { closeModal(); return; } if (hl) { setHl(null); renderProps(); return; } if (draft) { const d = draft; draft = null; if (d.stage === 2) setTool('select'); renderDraft(); } else if (tool !== 'select') setTool('select'); else { sel = null; renderSel(); renderProps(); } return; }
  if (e.key === 'Enter' && draft) { finishDraft(); return; }
  if (e.key === 'Enter' && sel && !isMulti()) { const m = findMark(sel); if (m && (m.t === 'box' || m.t === 'text')) { e.preventDefault(); startEdit(m); } return; }
  if ((e.key === 'Backspace' || e.key === 'Delete')) {
    if (draft && draft.pts && draft.pts.length > 1) { draft.pts.pop(); renderDraft(); return; }
    if (sel) delSel();
    e.preventDefault(); return;
  }
  if (tool === 'select' && isMulti() && (e.code === 'KeyR' || e.code === 'KeyF')) { e.code === 'KeyR' ? turnSel(e.shiftKey ? -90 : 90) : mirrorSel(e.shiftKey); return; }
  const selM = sel && !isMulti() && findMark(sel);
  if ((e.key === 'r' || e.key === 'R') && (tool === 'sym' || tool === 'kurve' || fixTool() || (tool === 'select' && canTurn(selM)))) {
    const d = e.shiftKey ? -90 : 90;
    if (tool === 'sym' || tool === 'kurve' || fixTool()) { ghostRot = (ghostRot + d + 360) % 360; renderGhost(lastPt); return; }
    if (lockedStop()) return; snap(); turnMark(selM, d); renderMarks(); renderProps(); return;
  }
  if (e.code === 'KeyF' && e.shiftKey && tool === 'select' && canTurn(selM)) { flipSel(true); return; }   // ⇧F spejlvender lodret
  if (e.code === 'KeyF' && !e.shiftKey && (tool === 'sym' || tool === 'kurve' || (tool === 'select' && canTurn(selM)))) {   // F spejlvender (vandret)
    if (tool === 'kurve') { ghostFx = !ghostFx; renderGhost(lastPt); $('#hint').textContent = ghostFx ? 'Venstresving. F skifter til højresving.' : 'Højresving. F skifter til venstresving.'; return; }
    if (tool === 'sym') { ghostFx = !ghostFx; renderGhost(lastPt); $('#hint').textContent = ghostFx ? 'Spejlvendt. F vender tilbage.' : hintFor('sym'); return; }
    flipSel(); return;
  }
  if (e.key.startsWith('Arrow')) {
    if (!sel) { if (e.key === 'ArrowLeft') gotoPage(pageNo - 1); if (e.key === 'ArrowRight') gotoPage(pageNo + 1); return; }
    const st = (e.shiftKey ? 10 : 1) / zoom, dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
    nudgeSel(dx, dy); e.preventDefault(); return;
  }
  const c = e.code;
  if (e.shiftKey) {
    if (c === 'KeyC') return setTool('cloudbox');
    if (c === 'KeyA') return setTool('marea');
    return;
  }
  const map = { KeyV: 'select', KeyH: 'pan', KeyT: 'box', KeyQ: 'callout', KeyC: 'cloud', KeyW: 'text', KeyA: 'arrow', KeyN: 'pen', KeyR: 'rect', KeyE: 'ellipse', KeyK: 'leader', KeyM: 'mlen', KeyG: 'walk' };
  if (map[c]) setTool(map[c]);
  if (c === 'KeyB') setTool('line', lastLine);
  if (c === 'KeyS' && lastSym) setTool('sym', lastSym);
});
window.addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; stage.classList.remove('space'); } });
function flipSel(vert) {
  const m = sel && findMark(sel); if (!canTurn(m) || lockedStop()) return;
  snap(); mirrorMark(m, !!vert);
  renderMarks(); renderProps();
  $('#hint').textContent = m.t === 'kurve' ? (m.fx ? 'Venstresving. F skifter til højresving.' : 'Højresving. F skifter til venstresving.')
    : m.t === 'sym' ? (m.fx ? 'Spejlvendt. F vender tilbage.' : 'Vendt tilbage.')
    : (vert ? 'Spejlvendt lodret. ⇧F igen vender tilbage.' : 'Spejlvendt vandret. F igen vender tilbage.') + (['box', 'text'].includes(m.t) ? ' Teksten spejles ikke, så den kan læses.' : '');
}
/* ramme: fra venstre mod højre vælges det, der ligger helt inde i rammen; fra højre mod venstre også det, den rører */
function marqueeRect() { const a = drag.start, b = drag.cur; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; }
function drawMarquee() {
  const r = marqueeRect(), touch = drag.cur[0] < drag.start[0], w = 1.1 / zoom;
  $('#gTemp').innerHTML = `<rect x="${r[0]}" y="${r[1]}" width="${r[2] - r[0]}" height="${r[3] - r[1]}" fill="rgba(10,108,255,.07)" stroke="var(--sel)" stroke-width="${w}"${touch ? ` stroke-dasharray="${5 / zoom} ${3 / zoom}"` : ''}/>`;
}
function finishMarquee() {
  const d = drag; drag = null; $('#gTemp').innerHTML = '';
  const r = [Math.min(d.start[0], d.cur[0]), Math.min(d.start[1], d.cur[1]), Math.max(d.start[0], d.cur[0]), Math.max(d.start[1], d.cur[1])];
  if ((r[2] - r[0]) * zoom < 4 && (r[3] - r[1]) * zoom < 4) { renderSel(); renderProps(); return; }   // bare et klik
  const touch = d.cur[0] < d.start[0];
  const hits = pg().marks.filter(m => !viewLocked(m) && !isLockedM(m)).filter(m => { const b = bbox(m); return touch ? b[0] <= r[2] && b[2] >= r[0] && b[1] <= r[3] && b[3] >= r[1] : b[0] >= r[0] && b[2] <= r[2] && b[1] >= r[1] && b[3] <= r[3]; }).map(m => m.key);
  setSel(d.base.concat(hits.filter(k => !d.base.includes(k))));
  renderSel(); renderProps();
  if (hits.length) $('#hint').textContent = `${selKeys().length} markering${selKeys().length === 1 ? '' : 'er'} valgt. Træk i en af dem for at flytte alle, ⌫ sletter, ⌘D dublerer.`;
}
function selectAll() { setSel(pg().marks.filter(m => !viewLocked(m) && !isLockedM(m)).map(m => m.key)); renderSel(); renderProps(); }
/* Lås/lås op: låste markeringer kan vælges, men ikke flyttes, ændres eller slettes */
function lockSel(on) {
  const ms = selMarks(); if (!ms.length) return toast('Vælg det, der skal låses, først.');
  if (on == null) on = !ms.every(m => m.lock);
  snap(); ms.forEach(m => { if (on) m.lock = true; else delete m.lock; }); renderMarks(); renderProps();
  toast(on ? `${ms.length === 1 ? 'Markeringen er' : ms.length + ' markeringer er'} låst på plads. ⌘L låser op.` : `${ms.length === 1 ? 'Markeringen er' : ms.length + ' markeringer er'} låst op.`);
}
function lockedStop(ms = selMarks()) { if (!ms.some(isLockedM)) return false; toast('Markeringen er låst. Lås den op (⌘L) først.'); return true; }
function delSel() { const ks = selMarks().filter(m => !isLockedM(m)).map(m => m.key); if (!ks.length) { lockedStop(); return; } if (ks.length < selKeys().length) toast('De låste markeringer er ikke slettet.'); snap(); pg().marks = pg().marks.filter(m => !ks.includes(m.key)); sel = null; renderMarks(); renderProps(); }
function nudgeSel(dx, dy) { const mv = selMarks().filter(m => !isLockedM(m)); if (!mv.length) { lockedStop(); return; } snap(); mv.forEach(m => moveMark(m, JSON.parse(JSON.stringify(m)), dx, dy)); renderMarks(); }
function shifted(m, o) { if (m.pts) m.pts = m.pts.map(q => [q[0] + o, q[1] + o]); if (m.x != null) { m.x += o; m.y += o; } if (m.leaders) m.leaders = m.leaders.map(q => [q[0] + o, q[1] + o]); return m; }
function dup() {
  const ms = selMarks(); if (!ms.length) return;
  snap(); const keep = undoStack.length;
  const ks = regroup(ms.map(x => shifted(JSON.parse(JSON.stringify(x)), 8 * MM))).map(m => { delete m.link; delete m.lock; return addMark(m).key; });
  undoStack.length = keep;   // ét fortryd-trin for hele dubleringen
  setSel(ks); renderMarks(); renderProps();
}
function paste() {
  if (!clip) return;
  const list = (Array.isArray(clip) ? clip : [clip]).map(x => { const m = JSON.parse(JSON.stringify(x)); delete m.link; delete m.lock; return m; }); regroup(list);
  const bs = list.map(bbox), at = pastePoint(), dx = at[0] - Math.min(...bs.map(b => b[0])), dy = at[1] - Math.min(...bs.map(b => b[1]));
  snap(); const keep = undoStack.length;
  const ks = list.map(m => { moveMark(m, JSON.parse(JSON.stringify(m)), dx, dy); return addMark(m).key; });
  undoStack.length = keep;
  setSel(ks); renderMarks(); renderProps();
}

/* ---------- udklipsholder: egne markeringer, billeder og tekst (⌘C / ⌘X / ⌘V) ----------
   ⌘C på en markering lægger også et mærke i systemets udklipsholder. Ved ⌘V vinder det, der senest er
   kopieret: vores egen markering, et billede (skærmklip, udsnit fra Preview/Bluebeam, billede fra en
   hjemmeside) eller tekst (bliver en tekstboks i husstilen). I Mac-appen læses udklipsholderen gennem
   Tauri (clipboard-manager), i browseren gennem paste-hændelsen. */
const CLIP_TAG = '[Brandr-markering]';
let pasteFallback = 0;
const TCLIP = () => (window.__TAURI__ && window.__TAURI__.clipboardManager) || null;
function viewCenter() { const r = stage.getBoundingClientRect(); return toPage(r.left + r.width / 2, r.top + r.height / 2); }
function pastePoint() { return lastPt && lastPt[0] >= 0 && lastPt[1] >= 0 && lastPt[0] <= PW && lastPt[1] <= PH ? lastPt : viewCenter(); }
async function sysWriteText(t) {
  try { const C = TCLIP(); if (C) await C.writeText(t); else if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(t); } catch (e) { }
}
function copySel(cut) {
  const ms = selMarks(); if (!ms.length) return;
  clip = ms.length === 1 ? JSON.parse(JSON.stringify(ms[0])) : JSON.parse(JSON.stringify(ms)); sysWriteText(CLIP_TAG);
  if (cut) delSel();
  $('#hint').textContent = (cut ? 'Klippet' : 'Kopieret') + (ms.length > 1 ? ` (${ms.length} markeringer)` : '') + '. ⌘V sætter ind ved musen, også på en anden side eller i en anden tegning.';
}
const isUrl = t => /^https?:\/\/\S+$/i.test(t.trim());
/* Mac-appen: læs systemets udklipsholder */
async function tauriPaste() {
  const C = TCLIP(); let text = '';
  try { text = (await C.readText()) || ''; } catch (e) { }
  if (text === CLIP_TAG) { if (clip) paste(); else toast('Markeringen blev kopieret i et andet vindue. Kopiér den igen her.'); return; }
  if (!text.trim() || isUrl(text)) {
    try {
      const im = await C.readImage();
      if (im) {
        const [rgba, size] = await Promise.all([im.rgba(), im.size()]);
        if (size && size.width && size.height) { await pasteRgba(rgba, size.width, size.height); return; }
      }
    } catch (e) { /* intet billede i udklipsholderen */ }
  }
  if (text.trim()) { pasteText(text); return; }
  if (clip) { paste(); return; }
  toast('Udklipsholderen er tom, eller indholdet kan ikke sættes ind på tegningen.');
}
/* browseren (og webudgaven på iPad): paste-hændelsen */
document.addEventListener('paste', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable || editing) return;
  if (!page || !$('#modal').hidden || TCLIP()) return;
  clearTimeout(pasteFallback); pasteFallback = 0;
  e.preventDefault();
  const dt = e.clipboardData; if (!dt) { paste(); return; }
  const text = dt.getData('text/plain') || '';
  const it = [...(dt.items || [])].find(i => i.kind === 'file' && /^image\//.test(i.type));
  if (text === CLIP_TAG) { if (clip) paste(); return; }
  if (it && (!text.trim() || isUrl(text))) { pasteImageFile(it.getAsFile()); return; }
  if (text.trim()) { pasteText(text); return; }
  if (it) { pasteImageFile(it.getAsFile()); return; }
  if (clip) paste();
});
function pasteText(t) {
  t = String(t).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').trim(); if (!t) return;
  if (t.length > 5000) { t = t.slice(0, 5000); toast('Teksten var lang og er afkortet til 5.000 tegn.'); }
  const p = pastePoint(), st = newSt('box'), ts = st.ts * MM;
  const w = Math.min(90 * MM, Math.max(30 * MM, Math.max(...t.split('\n').map(l => textW(l, ts, st.fb, st.fi))) + 4 * MM));
  const m = addMark({ t: 'box', x: p[0], y: p[1], w, h: 0, text: t, st });
  sel = m.key; renderMarks(); renderProps();
  $('#hint').textContent = 'Teksten er sat ind som tekstboks i husstilen. Enter redigerer, og Tilføj pil giver en callout.';
}
const IMG_MAX = 4000;   // længste side i pixel; større billeder skaleres ned, så filen ikke vokser unødigt
async function pasteRgba(rgba, w, h, at) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba).slice(0, w * h * 4), w, h), 0, 0);
  return addImageFromCanvas(cv, at);
}
async function pasteImageFile(f, at) {
  if (!f) return;
  if (f.size > 40 * 1048576) { toast('Billedet er for stort (over 40 MB).'); return; }
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const W = img.naturalWidth, H = img.naturalHeight; if (!W || !H) throw new Error('tomt billede');
    // JPEG beholdes som JPEG (mindre fil), når det ikke skal skaleres ned
    if (/jpe?g/i.test(f.type) && Math.max(W, H) <= IMG_MAX) {
      const src = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
      return addImageMark(src, 'image/jpeg', W, H, at);
    }
    const k = Math.min(1, IMG_MAX / Math.max(W, H)), cv = document.createElement('canvas');
    cv.width = Math.round(W * k); cv.height = Math.round(H * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return addImageFromCanvas(cv, at, k);
  } catch (e) { console.warn(e); toast('Billedet kunne ikke læses. Brug PNG eller JPEG.'); }
  finally { URL.revokeObjectURL(url); }
}
function addImageFromCanvas(cv, at, k0 = 1) {
  let c = cv;
  if (Math.max(cv.width, cv.height) > IMG_MAX) {
    const k = IMG_MAX / Math.max(cv.width, cv.height); c = document.createElement('canvas');
    c.width = Math.round(cv.width * k); c.height = Math.round(cv.height * k); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); k0 *= k;
  }
  return addImageMark(c.toDataURL('image/png'), 'image/png', c.width, c.height, at, k0);
}
/* Billedet sættes ind i samme størrelse, som det havde på skærmen (højst halvdelen af siden). */
function addImageMark(src, type, pw, ph, at, k0 = 1) {
  if (!page) return;
  const id = uid(); IMG[id] = { src, type, w: pw, h: ph };
  const css = 1 / (window.devicePixelRatio || 1) / k0;
  let w = pw * css / zoom, h = ph * css / zoom;
  const max = Math.min(PW, PH) * .5, f1 = Math.min(1, max / w, max / h); w *= f1; h *= f1;
  if (Math.max(w, h) < 15 * MM) { const f = 15 * MM / Math.max(w, h); w *= f; h *= f; }
  const p = at || pastePoint();
  if (tool !== 'select') setTool('select');
  const m = addMark({ t: 'img', img: id, x: p[0] - w / 2, y: p[1] - h / 2, w, h });
  sel = m.key; renderMarks(); renderProps();
  $('#hint').textContent = 'Billedet er sat ind. Træk i hjørnerne for at ændre størrelsen (⇧ = frit forhold). ⇧⌘↓ lægger det bagerst.';
}
async function insertImageFlow() {
  if (!page) { toast('Åbn en tegning først.'); return; }
  const f = await Platform.openFile('image/png,image/jpeg', ['png', 'jpg', 'jpeg'], 'Billede'); if (!f) return;
  const type = /png$/i.test(f.name) || f.type === 'image/png' ? 'image/png' : 'image/jpeg';
  pasteImageFile(new File([f.bytes], f.name, { type }), viewCenter());
}
async function gotoPage(n) { if ((typeof Align !== 'undefined' && Align.active) || !pdfDoc || n < 0 || n >= pdfDoc.numPages || n === pageNo) return; await showPage(n, true); }

/* =========================================================================
   Panels
   ========================================================================= */
function symIcon(s, sz = 34) { const k = Math.min(sz / s.w, sz / s.h); return `<svg width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" aria-hidden="true"><use href="#S-${s.id}" transform="matrix(${k} 0 0 ${k} ${(sz - s.w * k) / 2} ${(sz - s.h * k) / 2})"/></svg>`; }
function buildLeft() {
  const cats = {};
  cats[CUSTOM_CAT] = [];
  SYM.forEach(s => (cats[s.cat] = cats[s.cat] || []).push(s));
  const openState = {}; document.querySelectorAll('#lib details').forEach(d => openState[d.dataset.cat] = d.open);
  let h = `<details open class="grp" data-cat="__lines"><summary>Bygningsdele og områder <span>${Object.keys(LINES).length + Object.values(AREAS).filter(A => !A.old).length}</span></summary><div class="lines">` +
    Object.entries(LINES).map(([k, L]) => `<button class="line-item" data-tool="line" data-arg="${k}" title="${esc(L.name)}"><svg width="40" height="12" aria-hidden="true"><line x1="2" y1="6" x2="38" y2="6" stroke="${L.c}" stroke-width="${L.w > .2 ? 6 : 4}" ${L.d ? `stroke-dasharray="${L.d.map(v => v * 10).join(' ')}"` : ''}/></svg><span>${escSub(L.name.replace(/ \/ A2-s1,d0/, '').replace(/ \[.*\]/, ''))}</span></button>`).join('') +
    Object.entries(AREAS).filter(([, A]) => !A.old).map(([k, A]) => `<button class="line-item" data-tool="area" data-arg="${k}" title="${esc(A.name)}"><svg width="40" height="16" aria-hidden="true">${areaIcon(k, A)}</svg><span>${esc(A.name)}</span></button>`).join('') +
    `</div></details><details class="grp" id="ownGrp" data-cat="__own" ${openState.__own === false ? '' : 'open'}><summary>Egne signaturer <span>0</span></summary><div class="lines"></div></details>`;
  if (KURV) {
    const ico = c => { const P = c.ao.concat(c.ai), xs = P.map(q => q[0]), ys = P.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), sc = 14 / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
      const d = a => a.map((q, i) => (i ? 'L' : 'M') + ((q[0] - x0) * sc + 13).toFixed(1) + ' ' + ((q[1] - y0) * sc + 1).toFixed(1)).join('');
      return `<svg width="40" height="16" aria-hidden="true"><path d="${d(c.ao)}${d(c.ai)}" fill="none" stroke="${KURV_RED}" stroke-width="1.2"/></svg>`; };
    h += `<details class="grp" data-cat="__kurver" ${openState.__kurver ? 'open' : ''}><summary>Kørekurver (V5-K5) <span>${KURV.curves.length}</span></summary><div class="lines">` +
      KURV.curves.map(c => `<button class="line-item" data-tool="kurve" data-arg="${c.id}" title="Kørekurve ${esc(KURV.koeretoej)} køremåde B, ${c.deg}° (${c.gon} gon) – brandvej, BR18 vejl. kap. 5, afsnit 5.2.2.2">${ico(c)}<span>LV 12 m · B · ${c.deg}°</span></button>`).join('') +
      `</div></details>`;
  }
  Object.entries(cats).forEach(([c, list]) => {
    const custom = c === CUSTOM_CAT;
    const open = openState[c] ?? (c === 'Døre' || c === 'Flugtveje' || custom);
    h += `<details class="grp" data-cat="${esc(c)}" ${open ? 'open' : ''}><summary>${esc(c)} <span>${list.length}</span></summary><div class="syms">` +
      list.map(s => `<button class="sym-item" data-id="${s.id}" title="${esc(s.name)}${s.custom ? ' (Alt-klik for at redigere)' : ''}">${symIcon(s)}<span>${escSub(s.name)}</span></button>`).join('') +
      (custom ? `<button class="sym-add" id="btnAddSym" title="Importér et nyt symbol fra SVG">＋<span>Nyt</span></button>` : '') + '</div>' +
      (custom ? `<div class="libbar"><button class="lnk" id="btnLib">Brandr-bibliotek og husstil…</button></div>` : '') + '</details>';
  });
  $('#lib').innerHTML = h; renderOwn(true);
  const q = $('#symSearch').value; if (q) filterLib(q);
}
function filterLib(qs) {
  const q = qs.trim().toLowerCase();
  document.querySelectorAll('#lib .sym-item, #lib .line-item').forEach(b => b.hidden = q && !b.title.toLowerCase().includes(q));
  document.querySelectorAll('#lib details').forEach(d => { if (q) d.open = true; d.hidden = q && ![...d.querySelectorAll('.sym-item,.line-item')].some(b => !b.hidden); });
}

function field(id, label, val, type = 'text', extra = '') { return `<label class="f" for="${id}"><span>${label}</span><input id="${id}" type="${type}" value="${esc(val ?? '')}" ${extra}></label>`; }
function colorField(id, label, val, allowNone) {
  return `<div class="f"><span>${label}</span><div class="colrow">
    ${allowNone ? `<label class="chk sm"><input type="checkbox" id="${id}-on" ${val ? 'checked' : ''}> </label>` : ''}
    <input type="color" id="${id}" value="${val || '#ffffff'}" ${allowNone && !val ? 'disabled' : ''} aria-label="${esc(label)}">
    <div class="sw" data-for="${id}">${SWATCHES.map(c => `<button type="button" style="--c:${c}" data-c="${c}" aria-label="Farve ${c}" title="${c}"></button>`).join('')}</div></div></div>`;
}
function rangeField(id, label, val) { return `<label class="f" for="${id}"><span>${label} <output id="${id}-o">${Math.round((val ?? 1) * 100)} %</output></span><input id="${id}" type="range" min="0" max="100" step="5" value="${Math.round((val ?? 1) * 100)}"></label>`; }
function selectField(id, label, val, opts) { return `<label class="f" for="${id}"><span>${label}</span><select id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`; }
const DASHES = [['solid', 'Fuld'], ['dash', 'Stiplet'], ['dot', 'Prikket'], ['dashdot', 'Stiplet-prik']];
const HEADS = [['arrow', 'Pil (udfyldt)'], ['open', 'Åben pil'], ['dot', 'Kugle'], ['bar', 'Tværstreg'], ['none', 'Ingen']];

/* panelet ved flervalg: antal pr. type, fælles handlinger og – er de af samme slags – fælles stil */
function multiSection(m) {
  const ms = selMarks(), by = {};
  ms.forEach(x => { const t = propTitle(x); by[t] = (by[t] || 0) + 1; });
  const same = ms.every(x => x.t === m.t && !!x.closed === !!m.closed && !isLockedM(x)) && STYLE_DEF[m.t];
  const grp = isGroup(ms), anyG = ms.some(x => x.grp), turn = canTurnAll(ms);
  return `<section><h3>${grp ? `Gruppe med ${ms.length} markeringer` : `${ms.length} markeringer valgt`}</h3>
    <p class="muted sm">${Object.entries(by).map(([t, n]) => `${n} × ${esc(t.toLowerCase())}`).join(' · ')}</p>
    <div class="acts"><button class="btn" id="p-mdup" title="Dublér (⌘D)">Dublér</button><button class="btn" id="p-mcopy" title="Kopiér (⌘C)">Kopiér</button><button class="btn" id="p-mdel" title="Slet (⌫)">Slet</button></div>
    <div class="acts">${grp ? '' : '<button class="btn primary" id="p-mgrp" title="Saml de valgte, så de ligger fast i forhold til hinanden">Gruppér <kbd>⌘G</kbd></button>'}${anyG ? '<button class="btn" id="p-mungrp" title="Opløs gruppen, så markeringerne kan flyttes hver for sig">Opløs gruppe <kbd>⇧⌘G</kbd></button>' : ''}<button class="btn" id="p-mlock">${ms.every(x => x.lock) ? 'Lås op' : 'Lås'} <kbd>⌘L</kbd></button></div>
    ${turn ? '<div class="acts"><button class="btn" id="p-mturn" title="Drej 90° med uret (⇧R mod uret)">↻ Drej 90° <kbd>R</kbd></button><button class="btn" id="p-mfh">⇋ Spejlvend <kbd>F</kbd></button><button class="btn" id="p-mfv">⇅ Lodret <kbd>⇧F</kbd></button></div>' : ''}
    <h4>Rækkefølge</h4><div class="acts"><button class="btn" id="p-zback" title="⇧⌘↓">Bagerst</button><button class="btn" id="p-zbwd" title="⌘↓">Tilbage</button><button class="btn" id="p-zfwd" title="⌘↑">Frem</button><button class="btn" id="p-zfront" title="⇧⌘↑">Forrest</button></div>
    ${grp ? '<p class="muted sm">Delene ligger fast i forhold til hinanden. Dobbeltklik på en tekst for at rette den. Opløs gruppen for at ændre delene hver for sig.</p>' : ''}<p class="muted sm">⇧ eller ⌘ + klik tilføjer eller fjerner en markering. Træk i en af dem for at flytte alle, piletaster skubber. Esc fravælger.</p>
  </section>${same ? `<section><h3>Stil <span class="muted sm">for alle ${ms.length}</span></h3>${styleEditor(m).replace(/^<section>|<\/section>$/g, '')}${OWN_TYPES.includes(m.t) ? ownSection(m, ms) : ''}</section>` : `<section><p class="muted sm">Stilen kan rettes samlet, når alle valgte er af samme slags.</p></section>`}`;
}
function bindMulti() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('p-mdup', dup); on('p-mdel', delSel); on('p-mcopy', () => copySel(false)); on('p-mgrp', groupSel); on('p-mlock', () => lockSel()); on('p-mungrp', ungroupSel); on('p-mturn', () => turnSel(90)); on('p-mfh', () => mirrorSel(false)); on('p-mfv', () => mirrorSel(true));   // rækkefølge-knapperne bindes af bindProps
}
function styleEditor(m) {
  const st = getSt(m), t = m.t;
  const hasLine = ['box', 'cloud', 'rect', 'ellipse', 'pen', 'arrow', 'leader', 'text', 'meas'].includes(t);
  const hasFill = ['box', 'cloud', 'rect', 'ellipse', 'text'].includes(t) || (t === 'pen' && !!m.closed);
  const hasText = ['box', 'text'].includes(t);
  let h = '';
  if (hasText) {
    h += `<h4>Tekst</h4><div class="row2">${field('st-ts', 'Højde på print (mm)', st.ts, 'number', 'step="0.1" min="1"')}${selectField('st-ta', 'Justering', st.ta || 'left', [['left', 'Venstre'], ['center', 'Centreret'], ['right', 'Højre']])}</div>
      ${colorField('st-tc', 'Tekstfarve', st.tc)}
      <div class="acts"><label class="chk"><input type="checkbox" id="st-fb" ${st.fb ? 'checked' : ''}> Fed</label><label class="chk"><input type="checkbox" id="st-fi" ${st.fi ? 'checked' : ''}> Kursiv</label></div>
      ${rangeField('st-to', 'Tekst, synlighed', st.to ?? 1)}
      ${st.ts < 1.8 ? '<p class="warn">Bilag 13 kræver mindst 1,8 mm teksthøjde på print.</p>' : ''}`;
  }
  if (hasLine) {
    h += `<h4>${t === 'text' ? 'Ramme' : 'Streg'}</h4>${colorField('st-sc', 'Stregfarve', st.sc, t === 'text' || hasFill)}
      <div class="row2">${field('st-sw', 'Tykkelse (mm)', st.sw, 'number', 'step="0.05" min="0"')}${t !== 'meas' ? selectField('st-dash', 'Stregtype', st.dash || 'solid', DASHES) : ''}</div>
      ${rangeField('st-so', 'Streg, synlighed', st.so ?? 1)}`;
  }
  if (t === 'pen' && m.key) h += `<label class="chk" title="Forbind sidste punkt med det første, så stregen bliver en flade, der kan udfyldes"><input type="checkbox" id="st-closed" ${m.closed ? 'checked' : ''}> Lukket figur</label>`;
  if (['arrow', 'pen', 'leader'].includes(t) && !(t === 'pen' && m.closed)) h += `<div class="row2">${selectField('st-tail', 'Start', st.tail || 'none', HEADS)}${selectField('st-head', 'Slut', st.head || 'none', HEADS)}</div>`;
  if (t === 'box') h += `<div class="row2">${selectField('st-head', 'Pilespids', st.head || 'arrow', HEADS)}${m.link ? selectField('st-linkHead', 'Spids mod sky', st.linkHead || 'none', HEADS) : '<span></span>'}</div>`;
  if (t === 'cloud') h += field('st-arc', 'Buestørrelse (mm)', st.arc || 4, 'number', 'step="0.5" min="1.5"');
  if (hasFill) h += `<h4>Udfyldning</h4>${colorField('st-fc', 'Udfyldningsfarve', st.fc, true)}${rangeField('st-fo', 'Udfyldning, synlighed', st.fo ?? 1)}`;
  h += `<div class="acts"><button class="btn" id="st-def" title="Gemmer stilen som Brandrs standard for denne type i det fælles bibliotek">Gem som husstil</button><button class="btn" id="st-reset" title="Sæt denne markering tilbage til husstilen">Brug husstil</button></div>`;
  return h;
}

function renderProps() {
  const P = $('#props'); const m = sel && findMark(sel);
  let h = '';
  if (m && isMulti()) { P.innerHTML = multiSection(m); bindProps(m); bindMulti(); return; }
  if (m && m.lock) {
    const nm = m.t === 'sym' ? (SYMBYID[m.id] || {}).name : m.t === 'line' ? LINES[m.style].name : m.t === 'area' ? AREAS[m.style].name : m.lg || m.text || '';
    P.innerHTML = `<section><h3>🔒 ${propTitle(m)}</h3>${nm ? `<p class="muted">${esc(nm)}</p>` : ''}<p class="muted sm">Låst på sin plads: kan ikke flyttes, ændres eller slettes.${m.t === 'title' ? ' Sagsfelterne rettes under <b>Sag</b> (klik på et tomt sted).' : ''}</p>
      <div class="acts"><button class="btn" id="p-unlock">Lås op <kbd>⌘L</kbd></button></div></section>`;
    $('#p-unlock').onclick = () => lockSel(false); return;
  }
  if (m) {
    h += `<section><h3>${propTitle(m)}</h3>`;
    if (m.t === 'sym') {
      const s = SYMBYID[m.id] || { name: 'Ukendt symbol' }, kind = PARAM[m.id];
      h += `<p class="muted">${escSub(s.name)}</p>`;
      if (kind === 'door') h += field('p-label', 'Dørnummer (henviser til signaturforklaringen)', m.label, 'text', 'inputmode="numeric"') + (+m.label > 3 ? field('p-doortxt', 'Klassifikation for dør nr. ' + esc(m.label), doc.doors[m.label] || '', 'text', 'list="doorPresets" placeholder="Vælg eller skriv, fx Dør EI 60"') + '<div class="acts"><button class="btn" id="p-doorbuild">Byg klassifikation…</button></div>' : '');
      if (kind === 'pers') h += field('p-label', 'Personbelastning', m.label);
      if (kind === 'flow') h += field('p-label', 'Personantal for flugtvejen', m.label);
      if (s.tf) h += field('p-label', 'Tekstfelt (fx «A 1,2» for automatisk, areal i m²)', m.label);
      h += field('p-note', 'Tekst ved siden af', m.note);
      h += `<div class="row2">${field('p-rot', 'Rotation (°)', m.r || 0, 'number', 'step="15"')}${field('p-s', 'Størrelse (×)', m.s || 1, 'number', 'step="0.05" min="0.2"')}</div>`;
      if (kind !== 'pers') h += `<div class="acts"><button class="btn${m.fx ? ' on' : ''}" id="p-flip" title="Spejlvend vandret (F)">⇋ ${m.fx ? 'Spejlvendt' : 'Spejlvend'} <kbd>F</kbd></button></div>${m.fx && !kind ? '<p class="muted sm">Tekst, der er tegnet ind i selve symbolet, bliver også spejlvendt. Dørnumre og tekstfelter gør ikke.</p>' : ''}`;
      if (SYMBYID[m.id]) {
        const c = symCounts(m.id);
        h += `<div class="cntline"><span><b>${c.page}</b> på siden · <b>${c.all}</b> i alt</span><button class="btn" id="p-hl">${hl === m.id ? 'Skjul' : 'Vis alle på siden'}</button></div>`;
      }
      if (SYMBYID[m.id]) {
        const k = ppm(), e = symExtent(m, m.s || 1), std = (m.s || 1) === 1 && pageSymScale(pg()) === 1 && markK() === 1;
        const e1 = symExtent(Object.assign({}, m), 1), sc = pageSymScale(pg());
        h += `<p class="muted">Ca. ${fmt((e[2] - e[0]) / k)} × ${fmt((e[3] - e[1]) / k)} m på tegningen${std ? ' (bilag 13-størrelse)' : `. Bilag 13: ${fmt((e1[2] - e1[0]) / k / sc / markK())} × ${fmt((e1[3] - e1[1]) / k / sc / markK())} m`}. Træk i et hjørne for at ændre størrelsen, og i den runde prik for at rotere.</p>
        <div class="acts">${(m.s || 1) !== 1 ? '<button class="btn" id="p-s1">Bilag 13-størrelse</button>' : ''}<button class="btn" id="p-sall-same" title="Giv alle signaturer af denne type på siden samme størrelse">Samme på alle af typen</button><button class="btn" id="p-sall" title="Giv alle signaturer på siden samme størrelsesfaktor">Samme på alle på siden</button></div>`;
      }
    }
    if (m.t === 'kurve' && KURV) {
      const p = pg();
      h += `<p class="muted">${esc(KURV.koeretoej)} (${fmt(KURV.L)} × ${fmt(KURV.W)} m), køremåde B. Kilde: Vejdirektoratet. Krav: BR18 vejl. kap. 5, afsnit 5.2.2.2.</p>`;
      h += selectField('p-kid', 'Svingvinkel', m.id, KURV.curves.map(c => [c.id, `${c.deg}° (${c.gon} gon)`]));
      h += `<div class="acts"><button class="btn${m.fx ? '' : ' on'}" id="p-kright">Højresving</button><button class="btn${m.fx ? ' on' : ''}" id="p-kleft">Venstresving</button><kbd>F</kbd></div>`;
      h += field('p-rot', 'Rotation (°)', m.r || 0, 'number', 'step="1"');
      h += `<label class="chk"><input type="checkbox" id="p-ktl" ${m.tl ? 'checked' : ''}> Vis arealtillæg ${fmt(KURV.tillaeg, 1)} m i begge sider (vejreglerne – ikke krav i V5-K5)</label>`;
      h += selectField('p-ket', 'Etiket på kørekurver (hele tegningen)', doc.kurveEt || 'hver', KURVE_ET);
      if ((doc.kurveEt || 'hver') !== 'forklaring') h += `<label class="chk"><input type="checkbox" id="p-klbl" ${m.lbl !== false ? 'checked' : ''}> Vis etiket ved denne kurve</label>`;
      else h += `<p class="muted sm">Kørekurven forklares i signaturforklaringen${pg().marks.some(x => x.t === 'legend') ? '' : ' – placér den med <b>Forklaring</b>'}.</p>`;
      h += p.ptPerM
        ? `<p class="muted">Målestok 1:${scaleDen(p)} (${scaleBy(p)}). Kontrollér med Længde (M): køretøjet er ${fmt(KURV.L)} m langt.</p>`
        : `<p class="muted warnc">Siden er ikke kalibreret – kurven står i antaget 1:100 og kan ikke bruges til at vurdere vejbredden endnu.</p>`;
      if (!p.ptPerM || p.calibBy === 'tegningshoved') h += `<div class="acts"><button class="btn primary" id="p-kcal">Kalibrér…</button>${p.ptPerM ? '' : '<button class="btn" id="p-kread">Læs målestok i tegningen</button>'}</div>`;
      h += `<p class="muted sm">Fuld streg: arealbehov (karrosseri inkl. udhæng og bagendeudsving). Stiplet: sporareal (yderste og inderste hjulspor). Prikken ved køretøjets forende er drejepunktet; svinget begynder dér.</p>`;
    }
    if (m.t === 'line') h += `<label class="f" for="p-style"><span>Bygningsdel</span><select id="p-style">${Object.entries(LINES).map(([k, L]) => `<option value="${k}" ${k === m.style ? 'selected' : ''}>${esc(L.name)}</option>`).join('')}</select></label><p class="muted">Længde ${fmt(polyLen(m.pts) / ppm())} m. Farve og tykkelse følger bilag 13.</p>`;
    if (m.t === 'area') h += `<label class="f" for="p-style"><span>Område</span><select id="p-style">${Object.entries(AREAS).filter(([k, A]) => !A.old || k === m.style).map(([k, A]) => `<option value="${k}" ${k === m.style ? 'selected' : ''}>${esc(A.name)}</option>`).join('')}</select></label><p class="muted">Areal ${fmt(polyArea(m.pts) / ppm() ** 2)} m²</p>${malInfo(m)}${AREAS[m.style] && AREAS[m.style].old ? '<p class="muted sm warnc">Den fælles signatur er delt i to. Vælg <b>Udstigningsareal</b> eller <b>Brandredningsareal for bærbare stiger</b> i listen ovenfor.</p>' : ''}`;
    if (m.t === 'box') {
      h += `<label class="f" for="p-text"><span>Tekst</span><textarea id="p-text" rows="4">${esc(m.text)}</textarea></label>
        <div class="acts szrow" title="Markér noget af teksten ovenfor, og vælg størrelsen (⌘+ / ⌘−)"><span class="sm">Markeret tekst:</span><button class="btn" id="p-szdn" aria-label="Mindre skrift">A−</button><button class="btn" id="p-szup" aria-label="Større skrift">A+</button><button class="btn" id="p-sz0">Nulstil</button><output id="p-szv" class="muted sm">Markér tekst</output></div>
        ${(m.sz || []).some(r => r[2] < 1.8) ? '<p class="warn">Noget af teksten er under 1,8 mm, som bilag 13 kræver på print.</p>' : ''}
        <div class="acts"><button class="btn" id="p-addleader">Tilføj pil</button>${(m.leaders || []).length ? `<button class="btn" id="p-dropleader">Fjern sidste pil</button>` : ''}${m.link ? '<span class="muted">Linket til en sky</span>' : ''}</div>`;
    }
    if (m.t === 'text') h += `<label class="f" for="p-text"><span>Tekst</span><textarea id="p-text" rows="3">${esc(m.text)}</textarea></label>${field('p-rot', 'Rotation (°)', m.r || 0, 'number', 'step="15"')}`;
    if (m.t === 'img') {
      const I = IMG[m.img], k = ppm();
      h += `<p class="muted">${I ? `${I.w} × ${I.h} px · ` : 'Billeddata mangler · '}ca. ${fmt(m.w / k)} × ${fmt(m.h / k)} m på tegningen. Træk i hjørnerne for at ændre størrelsen (⇧ = frit forhold).</p>`
        + rangeField('p-io', 'Uigennemsigtighed', m.o ?? 1)
        + `<label class="chk"><input type="checkbox" id="p-iframe" ${m.frame ? 'checked' : ''}> Tynd ramme om billedet</label>`
        + `<div class="acts">${I ? '<button class="btn" id="p-iar">Oprindeligt forhold</button>' : ''}</div>`;
    }
    if (m.t === 'cloud') h += `<p class="muted">Areal ${fmt(polyArea(m.pts) / ppm() ** 2)} m². Træk i punkterne for at ændre formen.</p>`;
    if (m.t === 'meas') {
      const k = ppm();
      if (m.kind === 'area') h += `<p class="big">${fmt(polyArea(m.pts) / k / k)} m²</p><p class="muted">Omkreds ${fmt((polyLen(m.pts) + dist(m.pts[0], m.pts[m.pts.length - 1])) / k)} m</p>`;
      else h += `<p class="big">${fmt(polyLen(m.pts) / k)} m</p><p class="muted">${m.pts.length - 1} segment${m.pts.length > 2 ? 'er' : ''}</p>`;
      h += selectField('p-kind', 'Type', m.kind, [['len', 'Længde'], ['walk', 'Ganglængde (tjekkes mod grænse)'], ['area', 'Areal']]);
    }
    if (m.t === 'title') h += `<label class="f">Udseende<select id="p-tbv"><option value=""${isClassic(m) ? '' : ' selected'}>Brandr (standard)</option><option value="klassisk"${isClassic(m) ? ' selected' : ''}>Figur 1.2 (klassisk)</option></select></label><p class="muted">Ret teksten her, eller dobbeltklik på et felt i tegningshovedet. Felterne gælder for hele tegningen og vises også under <b>Sag</b>.</p>${sagFields()}${tbLabelFields()}<div class="row2">${field('p-tbs', 'Størrelse (%)', Math.round(titleS(m) * 100), 'number', 'min="40" max="300" step="5"')}<div class="f"><span>&nbsp;</span><button class="btn" id="p-tbsall" title="Giv tegningshovedet på alle sider denne størrelse">Samme på alle sider</button></div></div><p class="muted sm">Træk i et hjørne for at gøre hovedet større eller mindre.</p><div class="acts"><button class="btn" id="p-snapbr">Placér nederst til højre</button><button class="btn" id="p-logo">${doc.logo ? 'Skift logo…' : 'Tilføj logo…'}</button></div>`;
    if (m.t === 'legend') h += `${selectField('p-lall', 'Vis signaturer fra', legendAllOf(m) ? 'alle' : 'side', [['side', 'Kun denne side'], ['alle', 'Alle sider i tegningen']])}${doc.pages.filter(q => q && q.marks.some(x => x.t === 'legend')).length > 1 ? '<div class="acts"><button class="btn" id="p-lsame">Samme valg på alle sider</button></div>' : ''}<p class="muted">${legendItems(pg(), m).length} signaturer på listen. Bilag 13 tillader samme forklaring på alle planer i byggeriet.</p>${ownList()}`;
    if (m.pts && VERTEX_TYPES.includes(m.t) && m.kind !== 'calib') h += `<p class="muted sm">Knækpunkter: <kbd>⇧</kbd>+klik på ${closedPts(m) ? 'kanten' : 'stregen'} tilføjer et punkt, <kbd>⌥</kbd>+klik på et punkt fjerner det.</p>`;
    if (m.t === 'rect') h += `<div class="acts"><button class="btn" id="p-poly" title="Så kan hvert hjørne flyttes for sig, og der kan sættes nye punkter ind">Tilføj knækpunkter</button></div><p class="muted sm">Eller <kbd>⇧</kbd>+klik på kanten, hvor knækpunktet skal være.</p>`;
    if (canTurn(m) && m.t !== 'sym' && m.t !== 'kurve') {
      if (RBOX.includes(m.t)) h += field('p-rot', 'Rotation (°)', m.r || 0, 'number', 'step="1"');
      h += `<div class="acts"><button class="btn" id="p-turn" title="Drej 90° med uret (R) – ⇧R mod uret">↻ Drej 90° <kbd>R</kbd></button><button class="btn" id="p-fh" title="Spejlvend vandret (F)">⇋ Spejlvend <kbd>F</kbd></button><button class="btn" id="p-fv" title="Spejlvend lodret (⇧F)">⇅ Lodret <kbd>⇧F</kbd></button></div>
        <p class="muted sm">Træk i den runde prik over markeringen for at dreje (15°-spring, ⇧ frit).${['box', 'text'].includes(m.t) ? ' Tekst spejles ikke, så den kan læses.' : ''}</p>`;
    }
    if (OWN_TYPES.includes(m.t)) h += ownSection(m);
    if (STYLE_DEF[m.t]) h += styleEditor(m);
    const zp = zPos(m.key);
    h += `<h4>Rækkefølge <span class="muted sm">lag ${zp.i + 1} af ${zp.n}</span></h4><div class="zrow" role="group" aria-label="Rækkefølge">
      <button class="btn" id="p-zback" title="Bagerst (⇧⌘↓)">Bagerst</button><button class="btn" id="p-zbwd" title="Ét lag tilbage (⌘↓)">Tilbage</button><button class="btn" id="p-zfwd" title="Ét lag frem (⌘↑)">Frem</button><button class="btn" id="p-zfront" title="Forrest (⇧⌘↑)">Forrest</button></div>`;
    h += `<div class="acts"><button class="btn" id="p-dup">Dublér</button><button class="btn" id="p-lock" title="Lås på sin plads, så den ikke kan flyttes, ændres eller slettes">Lås <kbd>⌘L</kbd></button><button class="btn danger" id="p-del">Slet</button></div></section>`;
  } else {
    h += pageSection() + (typeof grundSection === 'function' ? grundSection() : '') + libSection() + sagSection() + countSection();
  }
  P.innerHTML = h;
  bindProps(m);
  if (!m && typeof bindGrund === 'function') bindGrund();
}
function propTitle(m) { if (m.t === 'pen' && m.closed) return 'Figur (lukket streg)'; return { kurve: 'Kørekurve', sym: 'Signatur', line: 'Bygningsdel', area: 'Område', text: 'Fritekst', arrow: 'Pil', pen: 'Streg', leader: 'Henvisningsstreg', meas: 'Måling', title: 'Tegningshoved', legend: 'Signaturforklaring', box: 'Tekstboks', cloud: 'Sky', rect: 'Rektangel', ellipse: 'Ellipse', img: 'Billede' }[m.t] || 'Markering'; }
function pageSection() {
  const p = pg(), den = scaleDen(p), cal = p.ptPerM ? (p.calibBy || 'målestok') : null;
  return `<section><h3>Målestok${pageCount() > 1 ? ` <span class="muted sm">side ${pageNo + 1} af ${pageCount()}</span>` : ''}</h3>
    <div class="scale"><b>1:${den}</b><span class="${cal ? 'ok' : 'warnc'}">${cal ? (cal === 'kalibrering' ? 'Kalibreret' : cal === 'tegningshoved' ? 'Læst i tegningshovedet' : 'Sat manuelt') : 'Ikke kalibreret, antager 1:100'}</span></div>
    <div class="row2">${selectField('p-scale', 'Sæt målestok', '', [['', 'Vælg…'], ...SCALES.map(s => [s, '1:' + s])])}
    <div class="f"><span>&nbsp;</span><button class="btn" id="p-calib">Kalibrér…</button></div></div>
    ${cal === 'kalibrering' ? '' : '<div class="acts"><button class="btn" id="p-readscale" title="Find fx «1:500» i tegningens tekst. Kalibrering med to punkter går forud.">Læs målestok i tegningen</button></div>'}
    ${scaleList()}
    <p class="muted">Signaturer og bygningsdele har bilag 13's størrelse i meter (fx dørcirkel ø 0,6 m). Ændres målestokken, efter der er tegnet, kan de beholde deres størrelse på papiret.</p>
    ${markK(p) !== 1 ? `<p class="muted sm warnc">Markeringerne på siden har beholdt størrelsen fra før målestokken blev ændret (vises som ved 1:${Math.round(den / markK(p))}). Længder og arealer regnes i 1:${den}.</p>
    <div class="acts"><button class="btn" id="p-follow" title="Tegn signaturer, streger og skraveringer i bilag 13-størrelse for 1:${den}">Følg målestokken 1:${den}</button></div>` : ''}
    ${lockLine()}
    <div class="row2">${field('p-symscale', 'Signaturer på denne side (×)', pageSymScale(pg()), 'number', 'step="0.05" min="0.2"')}${field('p-walk', 'Grænse ganglængde (m)', doc.walkLimit ?? '', 'number', 'step="1" min="0"')}</div>
  </section>`;
}
/* målestok pr. side: oversigt med klik til siden */
function scaleList() {
  const n = pageCount(); if (n < 2) return '';
  const un = uncalPages(), p = pg();
  const rows = Array.from({ length: n }, (_, i) => { const q = doc.pages[i], ok = q && q.ptPerM; return `<button class="sclrow${i === pageNo ? ' on' : ''}" data-spg="${i}" title="Gå til side ${i + 1}"><span>${i + 1}. ${esc((q && q.tegning) || 'Side ' + (i + 1))}</span><b class="${ok ? '' : 'warnc'}">${ok ? '1:' + scaleDen(q) : 'ikke sat'}</b></button>`; }).join('');
  const rest = un.filter(i => i !== pageNo).length;
  return `<details class="scl" ${n <= 8 || un.length ? 'open' : ''}><summary>Målestok pr. side</summary><div class="scllist">${rows}</div>
    ${p.ptPerM && rest ? `<div class="acts"><button class="btn" id="p-sclrest">Brug 1:${scaleDen(p)} på ${rest === 1 ? 'den side' : 'de ' + rest + ' sider'}, der ikke er sat</button></div>` : ''}</details>`;
}
function lockLine() { const n = pg().marks.filter(m => m.lock).length; return n ? `<div class="cntline"><span>🔒 <b>${n}</b> låst${n === 1 ? '' : 'e'} på siden</span><button class="btn" id="p-unlockall">Lås alle op</button></div>` : ''; }
function libSection() {
  const n = SYM.filter(s => s.custom).length, ns = Object.keys(houseStyles).length;
  const where = Platform.isTauri ? (Platform.libPath() ? 'Fælles fil i OneDrive' : 'Kun på denne Mac') : 'I denne browser';
  return `<section><h3>Husstil og symboler <span class="muted sm">${where}</span></h3>
    <p class="muted">${ns ? ns + (ns === 1 ? ' markeringstype har' : ' markeringstyper har') + ' Brandr-husstil' : 'Brandrs fabriksstil bruges'}${n ? ', ' + n + ' egne symboler' : ''}.</p>
    <div class="acts"><button class="btn" id="p-lib">Åbn Brandr-bibliotek…</button></div></section>`;
}
function sagSection() {
  const ci = caseInfo ? `<p class="casechip">Sag <b>${esc(caseInfo.sagsnr)}</b> ${esc(caseInfo.sagsnavn)}${Platform.isTauri ? `<br><span class="muted sm${caseInfo.bdok && (caseInfo.bdok.err || !caseInfo.bdok.row) ? ' warnc' : ''}">${esc(bdokStatus())}</span>` : ''}</p>`
    + (Platform.isTauri ? `<div class="acts"><button class="btn" id="p-bdok" title="Hent sagsdata, revision og dato fra BDOK igen">Hent fra BDOK</button><button class="btn" id="p-opencase" title="Åbn sagens tegninger i ${esc(DIR_WORK)} i faner">Åbn sagens tegninger</button></div>` : '') : '';
  return `<section><h3>Sag <span class="muted sm">til tegningshoved</span></h3>
  ${ci}
  <div class="acts"><button class="btn primary" id="p-deliver">Aflevér…</button><button class="btn" id="p-sign" title="Digital underskrift: gemmer en ny, låst kopi">Underskriv…</button><button class="btn" id="p-signid">Digitalt ID…</button>${Platform.isTauri ? '<button class="btn" id="p-underlay">Ny fra underlag…</button>' : ''}<button class="btn" id="p-logo">${doc.logo ? 'Skift logo…' : 'Tilføj logo…'}</button></div>
  ${sagFields()}
  ${tbLabelFields()}
  <h4>Døre nr. 4 og op</h4><div id="doorlist">${Object.entries(doc.doors).map(([n, t]) => `<div class="door"><b>${n}</b><input data-door="${n}" value="${esc(t)}" list="doorPresets" placeholder="Vælg eller skriv, fx Dør EI 60" aria-label="Klassifikation dør ${n}"><button class="ib" data-doorb="${n}" title="Byg klassifikation" aria-label="Byg klassifikation for dør ${n}">…</button></div>`).join('')}</div>
  <button class="btn" id="p-adddoor">Tilføj dørtype…</button>
  </section>`;
}
/* felterne i tegningshovedet – bruges både under Sag og, når tegningshovedet er valgt.
   Felter, der kommer fra BDOK, er låst (de rettes i BDOK). Tegningens titel står pr. side. */
const SAG_KEYS = ['firma', 'emne', 'sagsnr', 'tegnnr', 'dato', 'revdato', 'rev', 'stade', 'udf', 'ktrl', 'cert', 'fri'];
function sagFields() {
  const S = doc.sag, lab = (k, d) => esc((tbLabel(k) || '').replace(/[:.]+$/, '') || d);
  const lk = k => isLocked(k) ? 'disabled title="Hentes fra BDOK – ret det i BDOK"' : '';
  const L = (k, t) => isLocked(k) ? t + ' · BDOK' : t;
  const F = (k, t, type = 'text', extra = '') => field('s-' + k, L(k, t), k === 'emne' ? String(S[k] || '').replace(/\n/g, ', ') : S[k], type, (lk(k) + ' ' + extra).trim());
  return `${F('firma', 'Firmanavn (hvis intet logo)')}${F('emne', lab('emne', 'Emne') + ' (sag og adresse)', 'text', 'placeholder="Kontordomicil, Vejnavn 12, 2100 København Ø"')}
  ${field('s-tegning', `${lab('tegning', 'Tegning')} – side ${pageNo + 1}${pdfDoc && pdfDoc.numPages > 1 ? ` af ${pdfDoc.numPages} (kun denne side)` : ''}`, pg().tegning || '', 'text', `placeholder="${esc(doc.sag.tegning || 'fx Stueetage')}"`)}
  <div class="row2">${F('sagsnr', lab('sagsnr', 'Sags nr'))}${F('tegnnr', lab('tegnnr', 'Tegn. nr'))}</div>
  <div class="row2">${F('dato', lab('dato', 'Dato'), 'date')}${F('revdato', lab('revdato', 'Rev. dato'), 'date')}</div>
  <div class="row2">${F('rev', lab('rev', 'Rev. nr'))}${F('stade', 'Stade')}</div>
  <div class="row2">${F('udf', lab('udf', 'Udførende'))}${F('ktrl', lab('ktrl', 'Kontrollerende'))}</div>
  <div class="row2">${F('cert', lab('cert', 'Certificeringsnummer'))}${field('s-maal', `${lab('maal', 'Mål')}${pageCount() > 1 ? ` – side ${pageNo + 1}` : ''} (tom = auto)`, pg().maal || '', 'text', `placeholder="1:${scaleDen()}"`)}</div>
  ${maalWarn()}
  ${F('fri', lab('fri', 'Frit felt'), 'text', 'placeholder="(nederst til højre)"')}`;
}
function maalWarn() {   // håndskrevet «Mål», der ikke passer med sidens målestok
  const p = pg(), r = /1\s*:\s*(\d+)/.exec(p.maal || ''); if (!r || +r[1] === scaleDen(p)) return '';
  return `<p class="muted sm warnc">Der står «${esc(p.maal)}» i tegningshovedet, men siden er sat til 1:${scaleDen(p)}. Tøm feltet for at følge sidens målestok.</p>`;
}
function tbLabelFields() {
  const order = ['type', 'emne', 'tegning', 'sagsnr', 'dato', 'revkomb', 'revdato', 'maal', 'udf', 'ktrl', 'cert', 'fri', 'tegnnr', 'rev'];
  return `<details class="tbl"${doc.tbl && Object.keys(doc.tbl).length ? ' open' : ''}><summary>Feltnavne i tegningshovedet</summary>
    <div class="row2">${order.map(k => field('tl-' + k, ({ type: 'Dokumenttype', revkomb: 'Rev. / dato' })[k] || TB_LABELS[k] || 'Frit felt (navn)', (doc.tbl || {})[k] ?? TB_LABELS[k], 'text', `placeholder="${esc(TB_LABELS[k] || 'fx Projektleder:')}"`)).join('')}</div>
    <div class="acts"><button class="btn" id="tl-reset">Standardnavne</button></div></details>`;
}
function bindSagFields(live, on) {
  SAG_KEYS.forEach(k => live('s-' + k, el => { if (!isLocked(k)) doc.sag[k] = el.value; }, true));
  live('s-maal', el => { const v = el.value.trim(); if (v) pg().maal = v; else delete pg().maal; });
  live('s-tegning', el => { pg().tegning = el.value; if (typeof Sider !== 'undefined') Sider.refresh(); }, true);
  on('s-cert', 'change', e => { const who = (doc.sag.udf || '').trim(), v = e.target.value.trim(); if (who && v && personer[who] !== v) { personer[who] = v; saveLib(); } });
  Object.keys(TB_LABELS).forEach(k => live('tl-' + k, el => { doc.tbl = doc.tbl || {}; if (el.value === TB_LABELS[k]) delete doc.tbl[k]; else doc.tbl[k] = el.value; }, true));
  on('tl-reset', 'click', () => { snap(); doc.tbl = {}; renderMarks(); renderProps(); });
}
function symCounts(id) {
  let page = 0, all = 0;
  doc.pages.forEach((p, i) => p && p.marks.forEach(m => { if (m.t === 'sym' && m.id === id) { all++; if (i === pageNo) page++; } }));
  return { page, all };
}
function countSection() {
  const cur = new Map(), all = new Map();
  doc.pages.forEach((p, i) => p && p.marks.forEach(m => { if (m.t !== 'sym' || !SYMBYID[m.id]) return; all.set(m.id, (all.get(m.id) || 0) + 1); if (i === pageNo) cur.set(m.id, (cur.get(m.id) || 0) + 1); }));
  const ids = [...all.keys()].sort();
  return `<section><h3>Optælling</h3>${ids.length ? `<table class="cnt"><thead><tr><th></th><th>Signatur</th><th>Side</th><th>I alt</th></tr></thead><tbody>${ids.map(id => { const s = SYMBYID[id]; return `<tr class="hlrow${hl === id ? ' on' : ''}" data-hl="${id}" title="Klik for at vise dem på siden"><td>${symIcon(s, 22)}</td><td>${escSub(s.name)}</td><td>${cur.get(id) || 0}</td><td>${all.get(id)}</td></tr>`; }).join('')}</tbody></table><div class="acts"><button class="btn" id="p-count">Fuld optælling…</button><button class="btn" id="p-csv">Gem CSV</button></div>` : '<p class="muted">Placerede signaturer tælles automatisk her.</p>'}</section>`;
}
function bindProps(m) {
  const on = (id, ev, fn) => { const el = document.getElementById(id); el && el.addEventListener(ev, fn); };
  const live = (id, fn, keep) => { let first = true; on(id, 'input', e => { if (first) { snap(); first = false; } fn(e.target); renderMarks(); }); on(id, 'change', () => { first = true; if (!keep) renderProps(); }); };
  if (m) {
    live('p-label', el => { m.label = el.value; if (PARAM[m.id] === 'pers' || PARAM[m.id] === 'flow') lastPersons = el.value; });
    live('p-doortxt', el => { doc.doors[m.label] = el.value; });
    on('p-doorbuild', 'click', () => doorDialog(m.label, doc.doors[m.label], t => { snap(); doc.doors[m.label] = t; renderMarks(); renderProps(); }));
    live('p-note', el => { m.note = el.value; });
    live('p-rot', el => { m.r = (+el.value || 0) % 360; });
    live('p-s', el => { m.s = Math.max(.2, +el.value || 1); });
    live('p-text', el => { retext(m, el.value); }, true);
    if (m.t === 'box') {
      [['p-szup', .5], ['p-szdn', -.5], ['p-sz0', 0]].forEach(([id, d]) => on(id, 'pointerdown', e => { e.preventDefault(); szStep(d); }));
      on('p-text', 'keydown', e => { if (szKey(e)) e.preventDefault(); });
      ['select', 'keyup', 'pointerup'].forEach(ev => on('p-text', ev, szShow));
    }
    on('p-style', 'change', e => { snap(); m.style = e.target.value; if (m.t === 'line') lastLine = m.style; renderMarks(); renderProps(); });
    on('p-mal', 'click', () => { snap(); setFixed(m); renderMarks(); renderProps(); });
    on('p-kind', 'change', e => { snap(); m.kind = e.target.value; renderMarks(); renderProps(); });
    live('p-io', el => { m.o = +el.value / 100; const o = $('#p-io-o'); if (o) o.textContent = el.value + ' %'; }, true);
    on('p-iframe', 'change', e => { snap(); if (e.target.checked) m.frame = true; else delete m.frame; renderMarks(); });
    on('p-iar', 'click', () => { const I = IMG[m.img]; if (!I) return; snap(); m.h = m.w * I.h / I.w; renderMarks(); renderProps(); });
    const legends = fn => doc.pages.forEach(p => p && p.marks.forEach(x => { if (x.t === 'legend') fn(x); }));
    on('p-lall', 'change', e => { snap(); legends(x => { if (x.all == null) x.all = doc.legendAll; }); m.all = e.target.value === 'alle'; doc.legendAll = m.all; renderMarks(); renderProps(); });   // valget er også standard for nye forklaringer
    on('p-lsame', 'click', () => { snap(); let n = 0; legends(x => { x.all = legendAllOf(m); n++; }); renderMarks(); renderProps(); toast(`${n} signaturforklaringer viser nu ${legendAllOf(m) ? 'signaturer fra alle sider' : 'kun deres egen sides signaturer'}.`); });
    if (m.t === 'title') {
      on('p-tbv', 'change', e => { snap(); if (e.target.value) m.v = e.target.value; else delete m.v; renderMarks(); renderProps(); });
      on('p-tbs', 'change', e => {
        const k = Math.max(40, Math.min(300, +e.target.value || 100)) / 100, [w0, h0] = titleSize(m); snap();
        const ax = m.x + w0 > PW - 25 * MM, ay = m.y + h0 > PH - 25 * MM;   // står hovedet ved højre/nederste kant, bliver hjørnet der
        if (Math.abs(k - 1) < .005) delete m.s; else m.s = k;
        const [w, h] = titleSize(m); if (ax) m.x += w0 - w; if (ay) m.y += h0 - h;
        e.target.value = Math.round(k * 100); renderMarks(); renderSel();
      });
      on('p-tbsall', 'click', () => {
        snap(); let n = 0;
        doc.pages.forEach(p => p && p.marks.forEach(t => { if (t.t !== 'title' || t === m || t.lock) return; const [w0, h0] = titleSize(t); if (m.s) t.s = m.s; else delete t.s; const [w, h] = titleSize(t); t.x += w0 - w; t.y += h0 - h; n++; }));
        renderMarks(); toast(n ? `Tegningshovedet har nu ${Math.round(titleS(m) * 100)} % på ${n + 1} sider (hjørnet nederst til højre står fast).` : 'Der er ikke tegningshoveder på andre sider.');
      });
      bindSagFields(live, on);
      on('p-logo', 'click', async () => { const f = await Platform.openFile('image/png,image/jpeg', ['png', 'jpg', 'jpeg'], 'Logo'); f && loadLogo(f); });
    }
    on('p-snapbr', 'click', () => { snap(); const [w, h] = titleSize(m); m.x = PW - w - 10 * MM; m.y = PH - h - 10 * MM; renderMarks(); });
    on('p-del', 'click', delSel);
    on('p-dup', 'click', dup); on('p-lock', 'click', () => lockSel(true));
    on('p-poly', 'click', () => { snap(); rectToPoly(m); renderMarks(); renderProps(); $('#hint').textContent = 'Træk i hjørnerne for at ændre formen. ⇧+klik på kanten tilføjer et punkt, ⌥+klik på et punkt fjerner det.'; });
    on('p-turn', 'click', () => { snap(); turnMark(m, 90); renderMarks(); renderProps(); });
    on('p-fh', 'click', () => flipSel(false));
    on('p-fv', 'click', () => flipSel(true));
    on('p-flip', 'click', () => flipSel(false));
    [['p-zback', 'back'], ['p-zbwd', 'bwd'], ['p-zfwd', 'fwd'], ['p-zfront', 'front']].forEach(([id, how]) => on(id, 'click', () => zOrder(how)));
    on('p-hl', 'click', () => { setHl(hl === m.id ? null : m.id); renderProps(); });
    if (m.t === 'kurve') {
      on('p-kid', 'change', e => { snap(); m.id = e.target.value; renderMarks(); renderProps(); });
      on('p-kright', 'click', () => { if (m.fx) flipSel(false); });
      on('p-kleft', 'click', () => { if (!m.fx) flipSel(false); });
      on('p-ktl', 'change', e => { snap(); if (e.target.checked) m.tl = true; else delete m.tl; renderMarks(); });
      on('p-ket', 'change', e => {
        snap(); if (e.target.value === 'hver') delete doc.kurveEt; else doc.kurveEt = e.target.value; renderMarks(); renderProps();
        if (e.target.value === 'forklaring' && !pg().marks.some(x => x.t === 'legend')) toast('Kørekurverne står nu kun i signaturforklaringen. Placér den med Forklaring i værktøjslinjen.');
      });
      on('p-klbl', 'change', e => { snap(); if (e.target.checked) delete m.lbl; else m.lbl = false; renderMarks(); });
      on('p-kcal', 'click', () => setTool('calib'));
      on('p-kread', 'click', () => readScaleFromDrawing(true));
    }
    on('p-s1', 'click', () => { snap(); m.s = 1; renderMarks(); renderProps(); });
    const sizeAll = same => { snap(); let n = 0; pg().marks.forEach(x => { if (x.t === 'sym' && !isLockedM(x) && (!same || x.id === m.id)) { x.s = m.s || 1; n++; } }); renderMarks(); renderProps(); toast(`Størrelse ${fmt(m.s || 1, 2)}× sat på ${n} signaturer på siden.`); };
    on('p-sall-same', 'click', () => sizeAll(true));
    on('p-sall', 'click', () => sizeAll(false));
    on('p-addleader', 'click', () => setTool('addleader'));
    on('p-dropleader', 'click', () => { snap(); m.leaders.pop(); renderMarks(); renderProps(); });
    // stil
    const stT = isMulti() ? selMarks().filter(x => x.t === m.t) : [m];   // flervalg: stilen gælder alle valgte af samme slags
    const setSt = (k, v) => { stT.forEach(x => { x.st = Object.assign(getSt(x), { [k]: v }); }); };
    const num = (id, k, min) => live(id, el => setSt(k, Math.max(min, parseFloat(String(el.value).replace(',', '.')) || 0)), true);
    num('st-ts', 'ts', .5); num('st-sw', 'sw', 0); num('st-arc', 'arc', 1);
    ['ta', 'dash', 'head', 'tail', 'linkHead'].forEach(k => on('st-' + k, 'change', e => { snap(); setSt(k, e.target.value); renderMarks(); }));
    ['fb', 'fi'].forEach(k => on('st-' + k, 'change', e => { snap(); setSt(k, e.target.checked); renderMarks(); }));
    on('st-closed', 'change', e => {
      if (e.target.checked && m.pts.length < 3) { e.target.checked = false; return toast('En lukket figur skal have mindst tre punkter.'); }
      snap(); stT.forEach(x => { if (e.target.checked && x.pts.length >= 3) x.closed = true; else if (!e.target.checked) delete x.closed; }); renderMarks(); renderProps();
    });
    ['so', 'fo', 'to'].forEach(k => live('st-' + k, el => { setSt(k, +el.value / 100); const o = $('#st-' + k + '-o'); if (o) o.textContent = el.value + ' %'; }, true));
    ['sc', 'fc', 'tc'].forEach(k => {
      live('st-' + k, el => setSt(k, el.value), true);
      on('st-' + k + '-on', 'change', e => { snap(); const cur = getSt(m); setSt(k, e.target.checked ? (k === 'fc' && m.t !== 'box' && m.t !== 'text' && cur.sc ? cur.sc : k === 'sc' ? (cur.tc || '#ff0000') : '#ffffff') : null); renderMarks(); renderProps(); });
      document.querySelectorAll(`.sw[data-for="st-${k}"] button`).forEach(b => b.addEventListener('click', () => { snap(); setSt(k, b.dataset.c); renderMarks(); renderProps(); }));
    });
    if (m.t === 'legend') bindOwnList();
    on('p-lgon', 'change', e => { snap(); stT.forEach(x => { if (e.target.checked) x.lg = x.lg ?? ''; else delete x.lg; }); renderMarks(); renderProps(); const i = $('#p-lg'); if (i) i.focus(); });
    live('p-lg', el => stT.forEach(x => { x.lg = el.value; }), true);
    on('p-lgall', 'click', () => { snap(); const look = ownLook(m); let n = 0; doc.pages.forEach(p => p && p.marks.forEach(x => { if (OWN_TYPES.includes(x.t) && ownLook(x) === look && x.lg !== m.lg) { x.lg = m.lg; n++; } })); renderMarks(); renderProps(); toast(`${n} markering${n === 1 ? '' : 'er'} hedder nu «${m.lg}» i signaturforklaringen.`); });
    on('st-def', 'click', async () => {
      houseStyles[m.t] = getSt(m); await saveLib();
      const what = 'Husstil for ' + propTitle(m).toLowerCase();
      toast(Platform.isTauri ? (Platform.libPath() ? what + ' er gemt i det fælles bibliotek.' : what + ' er gemt på denne Mac. Vælg en fælles fil under Brandr-bibliotek for at dele den.') : what + ' er gemt i denne browser. Gem biblioteket som fil for at dele den.');
    });
    on('st-reset', 'click', () => { snap(); stT.forEach(x => { x.st = newSt(x.t); }); renderMarks(); renderProps(); });
    return;
  }
  on('p-scale', 'change', async e => {
    if (!e.target.value) return;
    const den = +e.target.value, p = pg(), v = PPM100 * 100 / den;
    if (Math.abs(v - ppm(p)) < 1e-9 && p.ptPerM) { refresh(); return; }
    let keep = true;
    if (hasScaledMarks(p)) { keep = await askKeepSize(scaleDen(p), den); if (keep === null) { refresh(); return; } }
    snap(); applyPPM(p, v, 'målestok', keep); CalibMem.remember(); refresh();
    toast('Målestok sat til 1:' + den + (keep && markK(p) !== 1 ? '. Markeringerne har beholdt deres størrelse på papiret.' : ''));
  });
  on('p-follow', 'click', () => { snap(); delete pg().markK; refresh(); toast('Markeringerne følger nu målestokken 1:' + scaleDen() + '.'); });
  on('p-calib', 'click', () => setTool('calib'));
  document.querySelectorAll('[data-spg]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.spg; if (i !== pageNo) showPage(i); }));
  on('p-unlockall', 'click', () => { snap(); let n = 0; pg().marks.forEach(m => { if (m.lock) { delete m.lock; n++; } }); renderMarks(); renderProps(); toast(`${n} markering${n === 1 ? '' : 'er'} er låst op.`); });
  on('p-sclrest', 'click', () => {
    const src = pg(), un = uncalPages(); snap();
    un.forEach(i => applyPPM(ensurePage(i), src.ptPerM, src.calibBy || 'målestok', true)); CalibMem.remember(); refresh();
    toast(`1:${scaleDen(src)} er sat på side ${un.map(i => i + 1).join(', ')}.`);
  });
  on('p-readscale', 'click', () => readScaleFromDrawing(true));
  live('p-symscale', el => { pg().symScale = Math.max(.2, +el.value || 1); });
  live('p-walk', el => { doc.walkLimit = el.value === '' ? null : +el.value; });
  bindSagFields(live, on);
  document.querySelectorAll('[data-door]').forEach(inp => { let first = true; inp.addEventListener('input', () => { if (first) { snap(); first = false; } doc.doors[inp.dataset.door] = inp.value; renderMarks(); }); });
  on('p-adddoor', 'click', () => { const n = Math.max(3, ...Object.keys(doc.doors).map(Number)) + 1; doorDialog(n, '', t => { snap(); doc.doors[n] = t; renderMarks(); renderProps(); }); });
  document.querySelectorAll('[data-doorb]').forEach(b => b.addEventListener('click', () => { const n = b.dataset.doorb; doorDialog(n, doc.doors[n], t => { snap(); doc.doors[n] = t; renderMarks(); renderProps(); }); }));
  on('p-deliver', 'click', deliverDialog); on('p-sign', 'click', () => Sign.start()); on('p-signid', 'click', () => Sign.idDialog());
  on('p-underlay', 'click', underlayDialog);
  on('p-bdok', 'click', async () => { const n = await syncBdok(); if (n) { snap(); renderMarks(); } renderProps(); toast(caseInfo && caseInfo.bdok && !caseInfo.bdok.err ? (n ? `${n} felt${n === 1 ? '' : 'er'} opdateret fra BDOK.` : 'Tegningshovedet svarer allerede til BDOK.') : bdokStatus()); });
  on('p-logo', 'click', async () => { const f = await Platform.openFile('image/png,image/jpeg', ['png', 'jpg', 'jpeg'], 'Logo'); f && loadLogo(f); });
  on('p-csv', 'click', exportCSV);
  on('p-opencase', 'click', () => openCaseDrawings(caseInfo));
  on('p-count', 'click', countDialog);
  document.querySelectorAll('#props [data-hl]').forEach(tr => tr.addEventListener('click', () => { setHl(hl === tr.dataset.hl ? null : tr.dataset.hl); renderProps(); }));
  on('p-lib', 'click', libraryDialog);
}

function refresh() {
  renderMarks(); renderProps();
  $('#pageInfo').textContent = pdfDoc ? `${pageNo + 1} / ${pdfDoc.numPages}` : '–';
  $('#fileName').textContent = doc.fileName || '';
  $('#scaleChip').textContent = '1:' + scaleDen() + (pg().ptPerM ? '' : ' (antaget)');
  $('#scaleChip').classList.toggle('warnc', !pg().ptPerM);
  if (typeof Tabs !== 'undefined') Tabs.render();
  if (typeof Sider !== 'undefined') Sider.refresh();
}

/* ------------------------------ modal / toast ------------------------------ */
function modal(html) { const md = $('#modal'); md.innerHTML = html; md.hidden = false; return md; }
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
/* Spørg, om eksisterende markeringer skal beholde størrelsen på papiret, når målestokken ændres. true/false/null (annullér) */
function askKeepSize(from, to) {
  return new Promise(res => {
    modal(`<div class="card"><h3>Ændr målestok til 1:${to}</h3>
      <p>Der er allerede tegnet signaturer eller bygningsdele på siden (i 1:${from}).</p>
      <p class="muted">Vælg <b>Behold størrelsen</b>, hvis tegningen er lavet, før den blev kalibreret. Ellers bliver signaturer og streger ${to > from ? fmt(to / from, 1) + ' gange mindre' : fmt(from / to, 1) + ' gange større'}.</p>
      <div class="acts"><button class="btn" id="ksNo">Annullér</button><button class="btn" id="ksFollow">Følg 1:${to}</button><button class="btn primary" id="ksKeep">Behold størrelsen</button></div></div>`);
    $('#ksKeep').onclick = () => { closeModal(); res(true); };
    $('#ksFollow').onclick = () => { closeModal(); res(false); };
    $('#ksNo').onclick = () => { closeModal(); res(null); };
  });
}
const SANE_DEN = [5, 2500];   // målestokke uden for dette interval er næsten altid en tastefejl
function openCalib(dpu) {
  const N = pageCount(), others = uncalPages().filter(i => i !== pageNo).length;
  const targets = () => { const v = $('#calScope') ? $('#calScope').value : 'page'; return v === 'all' ? Array.from({ length: N }, (_, i) => i) : v === 'rest' ? [...new Set([pageNo, ...uncalPages()])] : [pageNo]; };
  const anyMarks = (pdfDoc ? Array.from({ length: pdfDoc.numPages }, (_, i) => doc.pages[i]) : [pg()]).some(hasScaledMarks);
  modal(`<form class="card" id="calForm"><h3>Kalibrér målestok</h3><p class="muted">Afstanden mellem de to punkter er ${fmt(dpu / MM, 1)} mm på papiret.</p>
  <label class="f" for="calLen"><span>Kendt længde i virkeligheden (m)</span><input id="calLen" type="text" inputmode="decimal" placeholder="fx 7,20" required></label>
  <p class="muted sm" id="calInfo">&nbsp;</p>
  ${N > 1 ? selectField('calScope', 'Gælder for', 'page', [['page', `Kun denne side (side ${pageNo + 1})`], ...(others ? [['rest', `Denne side og ${others === 1 ? 'den anden side' : 'de ' + others + ' andre sider'} uden målestok`]] : []), ['all', `Alle ${N} sider`]]) : ''}
  ${anyMarks ? `<label class="chk" title="Signaturer, bygningsdele og områder, der allerede er tegnet, beholder deres størrelse på papiret"><input type="checkbox" id="calKeep" checked> Behold størrelsen på det, der allerede er tegnet</label>` : ''}
  <div class="acts"><button type="button" class="btn" id="calCancel">Annullér</button><button class="btn primary" id="calOk">Kalibrér</button></div></form>`);
  setTimeout(() => $('#calLen').focus(), 20);
  const read = () => parseFloat($('#calLen').value.replace(/\s/g, '').replace(',', '.'));
  const denOf = L => Math.round(PPM100 * 100 / (dpu / L));
  let confirmed = null;   // længde, som brugeren har bekræftet trods usædvanlig målestok
  $('#calLen').oninput = () => {
    $('#calLen').setCustomValidity(''); confirmed = null; $('#calOk').textContent = 'Kalibrér';
    const L = read(), info = $('#calInfo');
    if (!(L > 0)) { info.innerHTML = '&nbsp;'; info.className = 'muted sm'; return; }
    const den = denOf(L), odd = den < SANE_DEN[0] || den > SANE_DEN[1];
    info.className = odd ? 'muted sm warnc' : 'muted sm';
    info.innerHTML = odd
      ? `Giver 1:${den.toLocaleString('da-DK')}, som er usædvanligt.${L >= 100 && denOf(L / 1000) >= SANE_DEN[0] && denOf(L / 1000) <= SANE_DEN[1] ? ` Skrev du millimeter? <button type="button" class="btn" id="calMm">Brug ${fmt(L / 1000)} m (1:${denOf(L / 1000)})</button>` : ''}`
      : `Giver målestok 1:${den}.`;
    const b = $('#calMm'); if (b) b.onclick = () => { $('#calLen').value = fmt(L / 1000).replace(/\./g, ''); $('#calLen').oninput(); $('#calLen').focus(); };
  };
  $('#calCancel').onclick = () => { closeModal(); setTool('select'); };
  $('#calForm').onsubmit = e => {
    e.preventDefault();
    const L = read();
    if (!(L > 0)) { $('#calLen').setCustomValidity('Skriv en længde større end 0'); $('#calLen').reportValidity(); return; }
    const den = denOf(L);
    if ((den < SANE_DEN[0] || den > SANE_DEN[1]) && confirmed !== L) {
      confirmed = L; $('#calLen').oninput(); confirmed = L;
      $('#calOk').textContent = 'Kalibrér alligevel'; return;
    }
    const keep = $('#calKeep') ? $('#calKeep').checked : true;
    snap();
    const v = dpu / L;
    const T = targets(); T.forEach(i => applyPPM(ensurePage(i), v, 'kalibrering', keep));
    const kept = keep && T.some(i => markK(doc.pages[i]) !== 1), left = uncalPages();
    CalibMem.remember();
    closeModal(); setTool('select'); refresh();
    toast(`${N > 1 ? (T.length === N ? 'Alle sider' : 'Side ' + T.map(i => i + 1).join(', ')) + ' k' : 'K'}alibreret: 1:${scaleDen()} (${fmt(L)} m = ${fmt(dpu / MM, 1)} mm)${kept ? '. Markeringerne har beholdt deres størrelse på papiret.' : ''}${left.length ? `. Mangler målestok: side ${left.map(i => i + 1).join(', ')}.` : ''}`);
  };
}
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 3600); }
function confirmBox(msg, yes = 'Fortsæt') {
  return new Promise(res => {
    modal(`<div class="card"><p>${esc(msg)}</p><div class="acts"><button class="btn" id="cbNo">Annullér</button><button class="btn primary" id="cbYes">${esc(yes)}</button></div></div>`);
    $('#cbYes').onclick = () => { closeModal(); res(true); }; $('#cbNo').onclick = () => { closeModal(); res(false); };
  });
}

/* ------------------------------ files ------------------------------ */
/* Åbn en tegning. Er der allerede en tegning i fanen, åbnes den nye i en ny fane. */
async function openPdfFlow() {
  const prevPath = Platform.currentPath, prevTab = Tabs.current;
  const f = await Platform.openPdf();
  if (Platform.isTauri) Platform.setCurrent(prevPath);   // openPdf sætter stien; den nuværende fane skal beholde sin egen
  if (!f) return;
  const open = Tabs.byPath(f.path);
  if (open) { await Tabs.switchTo(open); toast('Tegningen er allerede åben.'); return; }
  const made = await Tabs.openNew();
  if (Platform.isTauri && f.path) Platform.setCurrent(f.path);
  busy(`Åbner ${f.name} (${fmt(f.bytes.length / 1048576, 1)} MB)…`);
  try { await openPdfBytes(f.bytes, f.name); showStart(false); if (Platform.isTauri) { await autoCase(f.path); Recent.add(f.path); } else { caseInfo = null; } }
  catch (e) { console.error(e); toast('Filen kunne ikke åbnes som PDF. Prøv at gemme den som PDF igen fra tegneprogrammet.'); if (made) await Tabs.undoNew(prevTab); }
  busy(null); Tabs.render();
}
async function loadDroppedPdf(file) {
  const prevTab = Tabs.current, made = await Tabs.openNew();
  Platform.setDropped();
  busy(`Åbner ${file.name} (${fmt(file.size / 1048576, 1)} MB)…`);
  try { await openPdfBytes(new Uint8Array(await file.arrayBuffer()), file.name); showStart(false); }
  catch (e) { toast('Filen kunne ikke åbnes som PDF.'); if (made) await Tabs.undoNew(prevTab); }
  busy(null); Tabs.render();
}
async function loadLogo(f) {
  const type = /png$/i.test(f.name) || f.type === 'image/png' ? 'image/png' : 'image/jpeg';
  let bin = ''; f.bytes.forEach(b => bin += String.fromCharCode(b));
  const src = `data:${type};base64,` + btoa(bin);
  const img = new Image(); img.onload = () => { snap(); doc.logo = { src, w: img.naturalWidth, h: img.naturalHeight, type }; renderMarks(); renderProps(); }; img.src = src;
}
async function offerFile(name, data, mime, opts) {
  const r = await Platform.save(name, data, mime, opts);
  if (r.needTap) {   // iOS: del-menuen må kun åbnes direkte fra et tryk
    return new Promise(res => {
      const md = modal(`<div class="card"><h3>Filen er klar</h3><p class="muted">${esc(name)}</p><p class="muted sm">Vælg <b>Gem i Arkiver</b> og sagsmappen i OneDrive, eller send den videre.</p><div class="acts"><button class="btn" id="sh-x">Annullér</button><span style="flex:1"></span><button class="btn primary" id="sh-go">Gem / del…</button></div></div>`);
      md.querySelector('#sh-x').onclick = () => { closeModal(); res(false); };
      md.querySelector('#sh-go').onclick = async () => { closeModal(); const ok = await r.share(); toast(ok ? 'Gemt / delt: ' + name : 'Gem annulleret'); res(ok); };
    });
  }
  toast(r.msg); return r.ok ? r : false;
}
/* optælling på tværs af sider: signaturer (stk.), bygningsdele (m), områder (m²) */
function tally() {
  const N = pdfDoc ? pdfDoc.numPages : doc.pages.length, row = () => Array(N).fill(0);
  const sym = new Map(), line = new Map(), area = new Map(), uncal = new Set();
  const add = (map, k, i, v) => { if (!map.has(k)) map.set(k, row()); map.get(k)[i] += v; };
  doc.pages.forEach((p, i) => p && p.marks.forEach(m => {
    if (m.t === 'sym' && SYMBYID[m.id]) add(sym, m.id, i, 1);
    else if (m.t === 'line' && LINES[m.style]) { add(line, m.style, i, polyLen(m.pts) / ppm(p)); if (!p.ptPerM) uncal.add(i); }
    else if (m.t === 'area' && AREAS[m.style]) { add(area, m.style, i, polyArea(m.pts) / ppm(p) ** 2); if (!p.ptPerM) uncal.add(i); }
  }));
  const ord = M => new Map([...M].sort((a, b) => a[0] < b[0] ? -1 : 1));
  return { N, sym: ord(sym), line, area, uncal };
}
function countDialog() {
  const T = tally(), many = T.N > 6, sum = a => a.reduce((x, y) => x + y, 0);
  const heads = many ? '<th class="n">Denne side</th>' : Array.from({ length: T.N }, (_, i) => `<th class="n${i === pageNo ? ' cur' : ''}">Side ${i + 1}</th>`).join('');
  const cells = (a, d) => (many ? [a[pageNo]] : a).map((v, i) => `<td class="n${!many && i === pageNo ? ' cur' : ''}">${v ? fmt(v, d) : '–'}</td>`).join('') + `<td class="n tot">${fmt(sum(a), d)}</td>`;
  const tbl = (title, unit, rows) => rows.length ? `<h4>${title}</h4><table class="cnt cntbig"><thead><tr><th></th><th>${unit}</th>${heads}<th class="n">I alt</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : '';
  const symRows = [...T.sym].map(([id, a]) => `<tr class="hlrow${hl === id ? ' on' : ''}" data-hl="${id}" title="Vis dem på siden"><td>${symIcon(SYMBYID[id], 22)}</td><td>${escSub(SYMBYID[id].name)}</td>${cells(a, 0)}</tr>`);
  const lineRows = [...T.line].map(([k, a]) => `<tr><td><svg width="22" height="22" viewBox="0 0 22 22"><path d="M2 11h18" stroke="${LINES[k].c}" stroke-width="4"/></svg></td><td>${escSub(LINES[k].name)}</td>${cells(a, 1)}</tr>`);
  const areaRows = [...T.area].map(([k, a]) => `<tr><td><svg width="22" height="22" viewBox="0 0 22 22"><rect x="3" y="5" width="16" height="12" fill="${AREAS[k].c}" fill-opacity=".35" stroke="${AREAS[k].edge || AREAS[k].c}"/></svg></td><td>${escSub(AREAS[k].name)}</td>${cells(a, 1)}</tr>`);
  const none = !symRows.length && !lineRows.length && !areaRows.length;
  const md = modal(`<div class="card wide count"><h3>Optælling${doc.fileName ? ' · ' + esc(baseName()) : ''}</h3>
    ${none ? '<p class="muted">Der er ingen signaturer, bygningsdele eller områder på tegningen endnu.</p>' : ''}
    ${tbl('Signaturer', 'Signatur (stk.)', symRows)}${tbl('Bygningsdele', 'Type (m)', lineRows)}${tbl('Områder', 'Type (m²)', areaRows)}
    ${T.uncal.size ? `<p class="muted sm">⚠ Side ${[...T.uncal].map(i => i + 1).join(', ')} er ikke kalibreret, så længder og arealer er regnet i 1:100.</p>` : ''}
    ${symRows.length ? '<p class="muted sm">Klik på en signatur for at se dem på siden med orange.</p>' : ''}
    <div class="acts">${none ? '' : '<button class="btn" id="cd-csv">Gem CSV (Excel)</button>'}<span style="flex:1"></span><button class="btn primary" id="cd-close">Luk</button></div></div>`);
  md.querySelector('#cd-close').onclick = closeModal;
  const c = md.querySelector('#cd-csv'); if (c) c.onclick = exportCSV;
  md.querySelectorAll('[data-hl]').forEach(tr => tr.onclick = () => { closeModal(); setHl(tr.dataset.hl); renderProps(); });
}
function exportCSV() {
  const T = tally(), pages = Array.from({ length: T.N }, (_, i) => 'Side ' + (i + 1)).join(';'), num = (v, d) => String(+v.toFixed(d)).replace('.', ',');
  const sec = (title, M, name, d) => M.size ? `${title};${pages};I alt\n` + [...M].map(([k, a]) => `"${name(k)}";${a.map(v => num(v, d)).join(';')};${num(a.reduce((x, y) => x + y, 0), d)}`).join('\n') + '\n\n' : '';
  const csv = sec('Signatur (stk.)', T.sym, id => SYMBYID[id].name, 0) + sec('Bygningsdel (m)', T.line, k => LINES[k].name, 2) + sec('Område (m²)', T.area, k => AREAS[k].name, 2);
  offerFile(baseName() + '_optaelling.csv', '﻿' + csv, 'text/csv');
}
function baseName() { return (doc.fileName || 'tegning').replace(/\.pdf$/i, '').replace(/_brandplan$/i, ''); }

/* =========================================================================
   Egne symboler
   ========================================================================= */
function registerSym(s, rebuild = true) {
  if (SYMBYID[s.id]) { Object.assign(SYMBYID[s.id], s); }
  else { const c = Object.assign({ custom: true, cat: CUSTOM_CAT }, s); SYM.push(c); SYMBYID[s.id] = c; }
  const g = document.getElementById('S-' + s.id);
  const html = `<g id="S-${s.id}">${s.paths.map(symPathSVG).join('')}</g>`;
  if (g) g.outerHTML = html; else $('#defs').insertAdjacentHTML('beforeend', html);
  if (rebuild) rebuildSymUI();
}
function rebuildSymUI() { buildLeft(); if (tool === 'sym') setTool('sym', toolArg); }
function libEntries() { return SYM.filter(s => s.custom).map(s => ({ id: s.id, name: s.name, cat: s.cat, w: s.w, h: s.h, paths: s.paths, hm: s.hm })); }
function libObject() { return { app: APPV, updated: new Date().toISOString(), styles: houseStyles, symbols: libEntries(), personer }; }
async function saveLib() { customLib = libEntries(); const ok = await Platform.writeLib(libObject()); if (!ok) toast('Biblioteket kunne ikke gemmes i den fælles fil.'); }
function applyLib(lib, mergeStyles) {
  if (!lib) return;
  if (Array.isArray(lib.symbols)) lib.symbols.forEach(s => { if (s.id && s.paths) registerSym(s, false); });
  if (lib.styles && typeof lib.styles === 'object') houseStyles = mergeStyles ? Object.assign({}, houseStyles, lib.styles) : Object.assign({}, lib.styles);
  if (lib.personer && typeof lib.personer === 'object') personer = Object.assign({}, mergeStyles ? personer : {}, lib.personer);
}
async function loadLib() {
  const lib = await Platform.readLib();
  applyLib(lib, false);
  if (!lib || !lib.styles) { try { const old = JSON.parse(Platform.ls.get('brandr.defaults') || 'null'); if (old) houseStyles = old; } catch (e) { } }
  rebuildSymUI();
}
async function addSymbolFlow(existing) {
  let parsed = null, fileName = '';
  if (!existing) {
    const f = await Platform.openFile('image/svg+xml,.svg', ['svg'], 'SVG-symbol'); if (!f) return;
    fileName = f.name;
    try { parsed = SvgImport.parse(new TextDecoder().decode(f.bytes)); }
    catch (e) { toast(e.message || 'SVG\'en kunne ikke læses.'); return; }
  }
  const cats = [...new Set(SYM.map(s => s.cat))];
  const s0 = existing || { name: fileName.replace(/\.svg$/i, '').replace(/[-_]+/g, ' '), cat: CUSTOM_CAT, hm: .6 };
  const preview = hm => {
    const sym = existing && !parsed ? existing : SvgImport.toSymbol(parsed, hm, M13);
    const k = Math.min(150 / sym.w, 110 / sym.h);
    return { sym, svg: `<svg width="160" height="120" viewBox="0 0 160 120" aria-hidden="true"><rect width="160" height="120" fill="#fff"/><g transform="matrix(${k} 0 0 ${k} ${(160 - sym.w * k) / 2} ${(120 - sym.h * k) / 2})">${sym.paths.map(symPathSVG).join('')}</g></svg>` };
  };
  let pv = preview(s0.hm || .6);
  modal(`<form class="card wide" id="symForm"><h3>${existing ? 'Redigér symbol' : 'Nyt symbol'}</h3>
    <div class="symprev"><div id="symPv">${pv.svg}</div><div class="muted" id="symDim"></div></div>
    ${parsed && parsed.warnings.length ? `<p class="warn">${parsed.warnings.map(esc).join(' ')}</p>` : ''}
    ${field('sf-name', 'Navn i signaturforklaringen', s0.name, 'text', 'required')}
    <div class="row2"><label class="f" for="sf-cat"><span>Kategori</span><input id="sf-cat" list="sf-cats" value="${esc(s0.cat)}"><datalist id="sf-cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
    ${existing ? '<span></span>' : field('sf-h', 'Højde i virkeligheden (m)', String(s0.hm || .6).replace('.', ','), 'text', 'inputmode="decimal"')}</div>
    <p class="muted">Bilag 13 bruger fx 0,4 m for tryk, 0,6 m for skilte og 1,0 m for brandventilation. Symbolet skalerer med målestokken som de øvrige.</p>
    <div class="acts">${existing ? '<button type="button" class="btn danger" id="sf-del">Slet symbol</button><span style="flex:1"></span>' : ''}<button type="button" class="btn" id="sf-cancel">Annullér</button><button class="btn primary">${existing ? 'Gem' : 'Tilføj'}</button></div></form>`);
  const dim = () => { $('#symDim').textContent = `${fmt(pv.sym.w * M13)} × ${fmt(pv.sym.h * M13)} m`; };
  dim();
  const hIn = $('#sf-h');
  hIn && hIn.addEventListener('input', () => { const v = parseFloat(hIn.value.replace(',', '.')); if (v > 0) { pv = preview(v); $('#symPv').innerHTML = pv.svg; dim(); } });
  $('#sf-cancel').onclick = closeModal;
  const del = $('#sf-del');
  del && (del.onclick = async () => {
    const used = doc.pages.some(p => p && p.marks.some(m => m.id === existing.id));
    if (used) { toast('Symbolet er brugt på tegningen og kan ikke slettes. Fjern det fra tegningen først.'); return; }
    const i = SYM.findIndex(s => s.id === existing.id); SYM.splice(i, 1); delete SYMBYID[existing.id];
    closeModal(); await saveLib(); rebuildSymUI(); toast('Symbolet er slettet fra biblioteket.');
  });
  $('#symForm').onsubmit = async e => {
    e.preventDefault();
    const name = $('#sf-name').value.trim(); if (!name) return;
    const cat = $('#sf-cat').value.trim() || CUSTOM_CAT;
    const hm = hIn ? parseFloat(hIn.value.replace(',', '.')) || .6 : existing.hm;
    const sym = Object.assign({}, pv.sym, { id: existing ? existing.id : 'u' + uid(), name, cat, hm });
    registerSym(Object.assign({}, sym, { custom: true }));
    if (SYMBYID[sym.id]) SYMBYID[sym.id].cat = cat;
    closeModal(); await saveLib(); rebuildSymUI(); renderMarks();
    lastSym = sym.id; setTool('sym', sym.id);
    toast(existing ? 'Symbolet er opdateret.' : 'Symbolet er tilføjet. Klik på tegningen for at placere det.');
  };
}
function stylePreview(t) {
  const st = newSt(t), w = 34 * MM, P = [];
  const sample = {
    box: { t: 'box', x: 12 * MM, y: 1 * MM, w: 26 * MM, h: 0, text: 'Tekst', leaders: [[2 * MM, 11 * MM]] },
    cloud: { t: 'cloud', pts: [[3 * MM, 2 * MM], [31 * MM, 2 * MM], [31 * MM, 11 * MM], [3 * MM, 11 * MM]] },
    arrow: { t: 'arrow', pts: [[2 * MM, 11 * MM], [32 * MM, 2 * MM]] },
    pen: { t: 'pen', pts: [[2 * MM, 11 * MM], [11 * MM, 2 * MM], [21 * MM, 10 * MM], [32 * MM, 3 * MM]] },
    rect: { t: 'rect', x: 3 * MM, y: 2 * MM, w: 28 * MM, h: 9 * MM },
    ellipse: { t: 'ellipse', x: 3 * MM, y: 2 * MM, w: 28 * MM, h: 9 * MM },
    text: { t: 'text', x: 3 * MM, y: 8 * MM, text: 'Fritekst' },
    leader: { t: 'leader', pts: [[3 * MM, 10 * MM], [31 * MM, 3 * MM]] },
    meas: { t: 'meas', kind: 'len', pts: [[2 * MM, 6 * MM], [32 * MM, 6 * MM]] },
  }[t];
  sample.st = st;
  clipN = 3e5;
  const saved = editing; editing = null;
  const svg = prims(sample, { ptPerM: PPM100, marks: [] }).map(primSVG).join('');
  editing = saved;
  return `<svg width="96" height="38" viewBox="0 0 ${w} ${13 * MM}" aria-hidden="true"><rect width="${w}" height="${13 * MM}" fill="#fff"/>${svg}</svg>`;
}
function libraryDialog() {
  const list = SYM.filter(s => s.custom);
  const lp = Platform.libPath();
  const where = Platform.isTauri ? (lp ? 'Fælles fil: <b>' + esc(lp.split('/').slice(-3).join('/')) + '</b>' : 'Gemmes kun på denne Mac. Vælg en fil i jeres fælles OneDrive, så alle bruger samme husstil og symboler.') : 'Gemmes i denne browser. Gem biblioteket som fil og del det, eller importér en kollegas.';
  modal(`<div class="card wide"><h3>Brandr-bibliotek</h3>
    <p class="muted">${where}</p>
    <h4>Husstil</h4>
    <p class="muted">Nye markeringer tegnes med husstilen. Ændr en markering og vælg <b>Gem som husstil</b> i egenskaberne for at opdatere den.</p>
    <div class="stylelist">${STYLE_TYPES.map(([t, n]) => `<div class="styleitem">${stylePreview(t)}<span>${esc(n)}${houseStyles[t] ? '' : '<small>Fabriksindstilling</small>'}</span>${houseStyles[t] ? `<button class="lnk" data-reset="${t}">Fabriksindstilling</button>` : ''}</div>`).join('')}</div>
    <div class="acts"><button class="btn" id="lb-apply">Anvend husstil på alle kommentarer i tegningen</button></div>
    <h4>Egne symboler <span class="muted sm">${list.length}</span></h4>
    <div class="liblist">${list.map(s => `<button class="libitem" data-id="${s.id}">${symIcon(s, 28)}<span>${esc(s.name)}<small>${esc(s.cat)} · ${fmt(s.h * M13)} m</small></span></button>`).join('') || '<p class="muted">Ingen egne symboler endnu. Brug ＋ under Brandr-symboler.</p>'}</div>
    <div class="acts">${Platform.isTauri ? '<button class="btn" id="lb-path">Vælg fælles fil…</button>' : ''}<button class="btn" id="lb-imp">Importér bibliotek…</button><button class="btn" id="lb-exp">Gem bibliotek som fil…</button><span style="flex:1"></span><button class="btn primary" id="lb-close">Luk</button></div></div>`);
  $('#lb-close').onclick = closeModal;
  document.querySelectorAll('.libitem').forEach(b => b.onclick = () => { closeModal(); addSymbolFlow(SYMBYID[b.dataset.id]); });
  document.querySelectorAll('[data-reset]').forEach(b => b.onclick = async () => { delete houseStyles[b.dataset.reset]; await saveLib(); libraryDialog(); });
  $('#lb-apply').onclick = async () => {
    closeModal();
    if (!(await confirmBox('Alle kommentarer i tegningen (tekstbokse, skyer, pile osv.) får husstilen. Signaturer og bygningsdele ændres ikke. Kan fortrydes med ⌘Z.', 'Anvend'))) return;
    snap(); let n = 0;
    doc.pages.forEach(p => p && p.marks.forEach(m => { if (STYLE_DEF[m.t]) { m.st = newSt(m.t); n++; } }));
    renderMarks(); renderProps(); toast(`Husstil anvendt på ${n} markeringer.`);
  };
  $('#lb-exp').onclick = async () => { await offerFile('brandr-bibliotek.json', JSON.stringify(libObject(), null, 1), 'application/json'); };
  $('#lb-imp').onclick = async () => {
    const f = await Platform.openFile('.json,application/json', ['json'], 'Brandr-bibliotek'); if (!f) return;
    try {
      const j = JSON.parse(new TextDecoder().decode(f.bytes));
      const lib = Array.isArray(j) ? { symbols: j } : j;
      if (!lib.symbols && !lib.styles) throw 0;
      applyLib(lib, true);
      await saveLib(); rebuildSymUI(); closeModal(); toast(`Importerede ${(lib.symbols || []).length} symboler${lib.styles ? ' og husstil' : ''}.`);
    } catch (e) { toast('Filen er ikke et Brandr-bibliotek.'); }
  };
  const lpb = $('#lb-path');
  lpb && (lpb.onclick = async () => {
    const p = await Platform.chooseLibPath(); if (!p) return;
    const ex = await Platform.readLib();
    if (ex && (ex.symbols || ex.styles)) { applyLib(ex, false); toast('Fælles bibliotek indlæst.'); }
    else { await saveLib(); toast('Biblioteket gemmes nu i den fælles fil.'); }
    rebuildSymUI(); closeModal();
  });
}
/* ---------- Sider: behold kun de sider, der skal bruges ---------- */
async function pagesDialog() {
  if (!pdfDoc) return;
  const N = pdfDoc.numPages;
  if (N < 2) return toast('Tegningen har kun én side.');
  endEdit();
  const cnt = i => (doc.pages[i] && doc.pages[i].marks.length) || 0;
  const md = modal(`<div class="card wide pagesdlg"><h3>Sider <span class="muted sm">${N} i alt</span></h3>
    <p class="muted sm">Fjern markeringen ved de sider, der ikke skal med. Markeringerne på de sider, du beholder, følger med. Originalfilen på disken røres ikke, før du gemmer, og gem foreslår et nyt filnavn.</p>
    <div class="pgrid">${Array.from({ length: N }, (_, i) => `<label class="pcard${i === pageNo ? ' cur' : ''}"><input type="checkbox" data-pg="${i}" checked><canvas data-th="${i}" width="1" height="1"></canvas><span>Side ${i + 1}${cnt(i) ? ` · ${cnt(i)} mark.` : ''}${i === pageNo ? ' · vises nu' : ''}</span></label>`).join('')}</div>
    <div class="acts" style="justify-content:flex-start"><button class="btn" id="pg-all">Vælg alle</button><button class="btn" id="pg-cur">Kun den viste side</button></div>
    <div class="acts"><span class="muted sm" id="pg-sum"></span><span style="flex:1"></span><button class="btn" id="pg-x">Annullér</button><button class="btn primary" id="pg-ok">Behold valgte sider</button></div></div>`);
  let alive = true;
  const boxes = [...md.querySelectorAll('[data-pg]')];
  const sum = () => { const k = boxes.filter(b => b.checked).length, lost = boxes.filter(b => !b.checked).reduce((s, b) => s + cnt(+b.dataset.pg), 0); md.querySelector('#pg-sum').textContent = `${k} af ${N} sider beholdes` + (lost ? ` · ${lost} markering${lost === 1 ? '' : 'er'} på fravalgte sider forsvinder` : ''); md.querySelector('#pg-ok').disabled = !k || k === N; };
  boxes.forEach(b => b.onchange = sum); sum();
  md.querySelector('#pg-all').onclick = () => { boxes.forEach(b => b.checked = true); sum(); };
  md.querySelector('#pg-cur').onclick = () => { boxes.forEach(b => b.checked = +b.dataset.pg === pageNo); sum(); };
  md.querySelector('#pg-x').onclick = () => { alive = false; closeModal(); };
  md.querySelector('#pg-ok').onclick = async () => {
    const keep = boxes.filter(b => b.checked).map(b => +b.dataset.pg);
    const lost = boxes.filter(b => !b.checked).reduce((s, b) => s + cnt(+b.dataset.pg), 0);
    alive = false; closeModal();
    if (!(await confirmBox(`${N - keep.length} side${N - keep.length === 1 ? '' : 'r'} fjernes fra den åbne tegning${lost ? `, og ${lost} markering${lost === 1 ? '' : 'er'} på dem forsvinder` : ''}. Det kan ikke fortrydes med ⌘Z, men originalfilen ændres ikke, før du gemmer.`, 'Fjern sider'))) return;
    await keepPages(keep);
  };
  // miniaturer, én ad gangen, så store tegninger ikke låser vinduet
  for (let i = 0; i < N && alive; i++) {
    try {
      const p = await pdfDoc.getPage(i + 1), v0 = p.getViewport({ scale: 1 }), s = 150 / Math.max(v0.width, v0.height), vp = p.getViewport({ scale: s * Math.min(2, dpr) });
      const cv = md.querySelector(`[data-th="${i}"]`); if (!cv || !alive) break;
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await p.render(Object.assign({ canvasContext: ctx, viewport: vp }, renderOpts)).promise;
    } catch (e) { }
  }
}
async function keepPages(keep) {
  busy('Fjerner sider…');
  try {
    const L = PDFLib, out = await L.PDFDocument.load(pdfBytes, { ignoreEncryption: true }), N = out.getPageCount();
    stripBrandr(out, L);   // gamle Brandr-lag og data fjernes; markeringerne tages fra den åbne tegning
    for (let i = N - 1; i >= 0; i--) if (!keep.includes(i)) out.removePage(i);
    const bytes = await out.save();
    const state = JSON.parse(JSON.stringify(Object.assign({}, doc, { pages: keep.map(i => doc.pages[i] || { marks: [], ptPerM: null }) })));
    const at = Math.max(0, keep.indexOf(pageNo));
    await openPdfBytes(bytes, doc.fileName, { restore: state, dirty: true, page: at });
    dirty = true; Recovery.touch(); refresh();
    busy(null); toast(`Tegningen har nu ${keep.length} side${keep.length === 1 ? '' : 'r'}. Gem (⌘S) for at få den som fil.`);
  } catch (e) { console.error(e); busy(null); toast('Siderne kunne ikke fjernes: ' + (e.message || e)); }
}
/* ---------- Genveje: én samlet oversigt (⌘K, knappen ⌘ i toppen, og fra hjælpen) ---------- */
const SHORTCUTS = [
  ['Værktøjer', [['V', 'Vælg og flyt'], ['H', 'Panorér'], ['T', 'Tekstboks'], ['Q', 'Callout (tekstboks med pil)'], ['C', 'Sky'], ['⇧C', 'Sky med tekstboks'], ['W', 'Fritekst'], ['A', 'Pil'], ['N', 'Streg'], ['R', 'Rektangel'], ['E', 'Ellipse'], ['K', 'Henvisningsstreg med kugle'], ['B', 'Bygningsdel (seneste type)'], ['S', 'Seneste signatur'], ['M', 'Mål længde'], ['G', 'Ganglængde'], ['⇧A', 'Mål areal']]],
  ['Mens du tegner', [['Klik', 'Sæt et punkt'], ['Dobbeltklik / Enter', 'Afslut streg eller flade'], ['⌫', 'Fjern sidste punkt'], ['⇧', 'Lås til 0°, 45° og 90°'], ['Klik på første punkt', 'Streg: luk den til en figur, der kan udfyldes'], ['⇧ + træk', 'Kvadrat (rektangel, sky og areal)'], ['Esc', 'Afbryd, og tilbage til Vælg'], ['R / ⇧R', 'Drej signaturen 90°, før den placeres'], ['F', 'Spejlvend signaturen, før den placeres']]],
  ['Vælg flere', [['⇧ + klik / ⌘ + klik', 'Tilføj eller fjern en markering fra valget'], ['Træk på tom plads', 'Vælg med en ramme: mod højre det, der ligger helt inde; mod venstre alt, rammen rører (⇧/⌘ lægger til)'], ['⌘A', 'Vælg alt på siden'], ['⌘G', 'Saml de valgte i en gruppe'], ['⇧⌘G', 'Opløs gruppen'], ['⌘L', 'Lås på plads / lås op'], ['R / F', 'Drej 90° / spejlvend de valgte samlet'], ['Træk i en valgt', 'Flyt alle de valgte'], ['⌫ / ⌘D / ⌘C', 'Slet, dublér eller kopiér alle de valgte'], ['Esc', 'Fravælg']]],
  ['Valgt markering', [['⌫', 'Slet'], ['⌘D', 'Dublér'], ['⌘C / ⌘X / ⌘V', 'Kopiér / klip / sæt ind ved musen'], ['Piletaster', 'Flyt lidt (⇧ = 10 gange så langt)'], ['⇧ + træk', 'Flyt kun vandret eller lodret'], ['Enter / dobbeltklik', 'Redigér tekst'], ['⌘+ / ⌘−', 'I en tekstboks: større / mindre skrift på den markerede tekst'], ['R / ⇧R', 'Drej signatur eller fritekst 90°'], ['F', 'Spejlvend signatur'], ['⇧ + klik på den valgte streg', 'Tilføj et knækpunkt (træk for at flytte det)'], ['⌥ + klik på et punkt', 'Fjern knækpunktet'], ['Træk i hjørne', 'Signaturens eller tegningshovedets størrelse'], ['Træk i rund prik', 'Rotér (spring på 15°, ⇧ = frit)']]],
  ['Sæt ind', [['⌘V', 'Sætter det senest kopierede ind ved musen: en markering, et billede (fx skærmklip ⇧⌃⌘4 eller udsnit fra Preview) eller tekst (bliver en tekstboks)'], ['Træk billedfil ind', 'PNG eller JPEG lægges, hvor den slippes'], ['Træk i hjørne', 'Billedets størrelse (forholdet bevares, ⇧ = frit)']]],
  ['Rækkefølge', [['⌘↑', 'Ét lag frem'], ['⌘↓', 'Ét lag tilbage'], ['⇧⌘↑', 'Forrest'], ['⇧⌘↓', 'Bagerst'], ['', 'Nye områder lægges selv bagerst. Et klik inde i en flade vælger det, der ligger ovenpå.']]],
  ['Visning og sider', [['⌘ + rul / knib', 'Zoom'], ['⌘+ / ⌘−', 'Zoom ind / ud'], ['⌘0', 'Tilpas siden'], ['Mellemrum + træk', 'Panorér i alle værktøjer'], ['← / →', 'Forrige / næste side (når intet er valgt)'], ['Klik på sidetallet', 'Sider: behold kun dem, der skal bruges'], ['Knappen ved sidetallet', 'Sidebjælke: klik på en side for at vise den, træk for at flytte den, × fjerner den. ⋯ giver Skift grundlag og Flet åbne tegninger'], ['Esc', 'Afbryd Justér placering']]],
  ['Faner', [['⌘O', 'Åbn PDF (i ny fane, hvis en tegning er åben)'], ['⌘T', 'Ny fane'], ['⌘W', 'Luk fanen'], ['⌥⌘→ / ⌥⌘←', 'Næste / forrige fane'], ['⌃Tab / ⌃⇧Tab', 'Næste / forrige fane'], ['⌘1–⌘9', 'Gå til fane 1–9'], ['Midterklik på fane', 'Luk fanen'], ['Træk i en fane', 'Flyt fanen (træk i sagens navn for at flytte hele gruppen)']]],
  ['Fil', [['⌘O', 'Åbn PDF'], ['⌘N', 'Ny tom tegning'], ['⌘S', 'Gem'], ['⇧⌘S', 'Gem som'], ['Klik på Brandr-logoet', 'Luk fanen (den sidste fane giver startskærmen)'], ['⌘Z / ⇧⌘Z', 'Fortryd / gentag'], ['?', 'Hjælp og arbejdsgang'], ['⌘K', 'Denne oversigt'], ['', 'Ikke-gemt arbejde gemmes løbende og tilbydes gendannet, hvis programmet lukker uventet.']]],
];
function shortcutsDialog() {
  // taster vises som tangenter, musehandlinger (klik, træk, rul …) som almindelig tekst
  const isKey = x => /^([⌘⇧⌥⌫←→↑↓?]|[⌘⇧⌥]*[A-Z0-9+−]|[⌘⇧⌥]+[↑↓]|Enter|Esc|Mellemrum|Piletaster)+$/.test(x);
  const part = x => x.split(' + ').map(y => isKey(y) ? `<kbd>${esc(y)}</kbd>` : `<span class="kact">${esc(y)}</span>`).join(' + ');
  const row = ([k, t]) => `<tr data-q="${esc((k + ' ' + t).toLowerCase())}"><td>${k ? k.split(' / ').map(part).join(' / ') : ''}</td><td>${esc(t)}</td></tr>`;
  const md = modal(`<div class="card wide keys"><h3>Genveje</h3>
    <input type="search" id="ky-q" class="kq" placeholder="Søg, fx spejl, lag eller punkt" aria-label="Søg i genveje">
    <div class="kcols">${SHORTCUTS.map(([g, rows]) => `<section><h4>${esc(g)}</h4><table>${rows.map(row).join('')}</table></section>`).join('')}</div>
    <p class="muted sm">Værktøjsknapperne viser også deres tast, når du holder musen over dem.</p>
    <div class="acts"><button class="btn" id="ky-help">Arbejdsgang…</button><span style="flex:1"></span><button class="btn primary" id="ky-close">Luk</button></div></div>`);
  md.querySelector('#ky-close').onclick = closeModal;
  md.querySelector('#ky-help').onclick = () => { closeModal(); helpDialog(); };
  const q = md.querySelector('#ky-q');
  q.oninput = () => { const s = q.value.trim().toLowerCase(); md.querySelectorAll('tr[data-q]').forEach(tr => tr.hidden = s && !tr.dataset.q.includes(s)); md.querySelectorAll('.kcols section').forEach(sc => sc.hidden = s && !sc.querySelector('tr:not([hidden])')); };
  setTimeout(() => q.focus(), 30);
}
function helpDialog() {
  const K = (k, t) => `<tr><td><kbd>${k}</kbd></td><td>${t}</td></tr>`;
  modal(`<div class="card wide help"><h3>Sådan laver du en brandplan</h3>
    <ol>
      <li><b>Åbn tegningen</b> (⌘O) eller træk PDF'en ind. En Brandr-PDF åbnes med alle markeringer redigerbare.</li>
      <li><b>Kalibrér</b>: klik to punkter med kendt afstand og skriv længden, eller vælg målestok i panelet. Målestokken gælder den viste side; ved kalibrering kan du vælge flere sider.</li>
      <li><b>Tegn</b> bygningsdele (B), signaturer fra paletten og kommentarer. Signaturerne har bilag 13's faste størrelse i meter.</li>
      <li><b>Placér</b> signaturforklaring og tegningshoved, og udfyld sagsfelterne i højre panel (intet valgt). Egne streger og figurer kommer med, når du vælger dem og sætter flueben i <b>Vis i signaturforklaringen</b>.</li>
      <li><b>Gem</b> (⌘S) gemmer i den åbne brandplan; første gang, og med <b>Gem som</b> (⇧⌘S), vælger du hvor. Et underlag (arkitektens PDF) overskrives aldrig. Markeringerne lægges som vektorer i laget <i>Brandr markeringer</i>, som kan slås til og fra i Bluebeam og Acrobat. Åbnes filen her igen, er alt redigerbart.</li>
    </ol>
    <div class="cols"><table>${K('V', 'Vælg og flyt')}${K('B', 'Bygningsdel')}${K('S', 'Seneste signatur')}${K('F', 'Spejlvend signatur')}${K('⌫', 'Slet valgt')}</table>
    <table>${K('⇧ + klik', 'Knækpunkt på valgt streg')}${K('⌘↑ / ⌘↓', 'Lag frem / tilbage')}${K('⌘S / ⇧⌘S', 'Gem / Gem som')}${K('⌘Z', 'Fortryd')}${K('⌘K', 'Alle genveje')}</table></div>
    <p class="muted sm">Valgt signatur: træk i et hjørne for størrelse og i den runde prik for rotation (spring på 15°, ⇧ = frit). <b>Optæl</b> (under Plan) tæller signaturer, bygningsdele og områder på alle sider. Klik på <b>sidetallet</b> i toppen for at vælge, hvilke sider der skal med.</p>
    <p class="muted sm"><b>Ikke-gemt arbejde</b> gemmes løbende i baggrunden. Lukker programmet uventet, tilbydes det gendannet, næste gang det åbnes.</p>
    <p class="muted sm"><b>Sag:</b> Åbnes en tegning fra en sagsmappe (fx <i>2600000 Eksempelvej 1 - Eksempelby</i>), hentes sagsdata, tegningsnummer, revision, datoer, stade og personer fra sagens BDOK (<i>04 Arbejdsmappe/2600000-BDOK.xlsx</i>) – også igen, når du kommer tilbage til appen efter at have rettet BDOK. De felter er låst og rettes i BDOK. Tegningerne er ét dokument pr. kode: <i>2600000-BPLAN</i> (alle etager som sider i samme PDF), <i>2600000-SPLAN</i> og <i>2600000-EKS</i>, og de gemmes i <i>04 Arbejdsmappe</i>. <b>Aflevér</b> laver <i>2600000-BPLAN rev. A.pdf</i> til dagens mappe i <i>03 Sendt</i> og en kopi af arbejdsfilen i <i>04 Arbejdsmappe/Old</i>. <b>Ny fra underlag</b> samler arkitektens PDF'er til én tegning med tegningshoved og egen titel på hver side.</p>
    <p class="muted sm">iPad/iPhone: knib for at zoome, træk med én eller to fingre for at panorere, dobbelttryk zoomer ind. <b>Kontrol</b> viser kun tegningen og kommentarværktøjerne; planens signaturer og streger er låst.</p>
    <div class="acts"><span class="muted sm">${APPV}${Platform.isTauri ? ' · Mac-app' : ' · webudgave'}</span>${Platform.isTauri ? '<button class="btn" id="hp-upd">Søg efter opdateringer</button>' : ''}<span style="flex:1"></span><button class="btn" id="hp-keys">Alle genveje…</button><button class="btn primary" id="hp-close">Luk</button></div></div>`);
  $('#hp-close').onclick = closeModal;
  $('#hp-keys').onclick = () => { closeModal(); shortcutsDialog(); };
  const u = $('#hp-upd'); u && (u.onclick = () => { closeModal(); Updater.check(true); });
}
/* =========================================================================
   Automatisk opdatering (Mac-app): henter nye versioner fra GitHub Releases
   ========================================================================= */
const Updater = (() => {
  let checking = false, shownFor = null;
  async function check(manual) {
    const T = window.__TAURI__;
    if (!Platform.isTauri || !T.updater) { if (manual) toast('Opdateringer håndteres af Mac-appen.'); return; }
    if (checking) return; checking = true;
    let upd = null;
    try { upd = await T.updater.check(); }
    catch (e) { if (manual) toast('Kunne ikke søge efter opdateringer. Tjek internetforbindelsen.'); console.warn(e); }
    checking = false;
    if (!upd) { if (manual) toast('Du har den nyeste version (' + APPV.replace('Brandr Brandplan ', '') + ').'); return; }
    if (!manual && shownFor === upd.version) return;
    shownFor = upd.version;
    const notes = String(upd.body || '').trim();
    modal(`<div class="card wide"><h3>Ny version: ${esc(upd.version)}</h3>
      <p class="muted">Du har ${esc(upd.currentVersion || APPV.replace('Brandr Brandplan ', ''))}. Opdateringen hentes og installeres, og appen genstarter.</p>
      ${notes ? `<div class="notes">${esc(notes).replace(/\n/g, '<br>')}</div>` : ''}
      ${Tabs.anyDirty() ? '<p class="warn">Du har ændringer, der ikke er gemt. Gem helst først (⌘S). Opdaterer du alligevel, tilbydes arbejdet gendannet efter genstart.</p>' : ''}
      <div class="progress" id="upd-prog" hidden><div id="upd-bar"></div></div>
      <div class="acts"><span class="muted sm" id="upd-msg"></span><span style="flex:1"></span><button class="btn" id="upd-later">Senere</button><button class="btn primary" id="upd-go">${Tabs.anyDirty() ? 'Opdatér alligevel' : 'Opdatér og genstart'}</button></div></div>`);
    $('#upd-later').onclick = closeModal;
    $('#upd-go').onclick = async () => {
      $('#upd-go').disabled = true; $('#upd-later').disabled = true; $('#upd-prog').hidden = false;
      let total = 0, got = 0;
      try {
        await upd.downloadAndInstall(ev => {
          if (ev.event === 'Started') total = ev.data.contentLength || 0;
          if (ev.event === 'Progress') { got += ev.data.chunkLength || 0; if (total) $('#upd-bar').style.width = Math.min(100, got / total * 100) + '%'; $('#upd-msg').textContent = `Henter ${fmt(got / 1048576, 1)}${total ? ' af ' + fmt(total / 1048576, 1) : ''} MB…`; }
          if (ev.event === 'Finished') { $('#upd-bar').style.width = '100%'; $('#upd-msg').textContent = 'Installerer…'; }
        });
        await Recovery.saveNow();   // ikke-gemt arbejde kan hentes tilbage efter genstart
        dirty = false;
        $('#upd-msg').textContent = 'Genstarter…';
        await T.process.relaunch();
      } catch (e) {
        console.error(e);
        $('#upd-msg').textContent = 'Opdateringen fejlede. Prøv igen senere.';
        $('#upd-go').disabled = false; $('#upd-later').disabled = false;
      }
    };
  }
  function start() {
    if (!Platform.isTauri) return;
    setTimeout(() => check(false), 5000);
    setInterval(() => check(false), 6 * 3600 * 1000);
  }
  return { check, start };
})();

/* =========================================================================
   Gendannelse: ikke-gemt arbejde gemmes løbende i appens egen database
   (IndexedDB), så det kan hentes tilbage, hvis programmet lukker eller
   genstarter uden at være gemt. Tegningen gemmes én gang pr. åbnet fil,
   markeringerne højst hvert 10. sekund og kort efter hver ændring.
   ========================================================================= */
const Recovery = (() => {
  const DB = 'brandr-gendan', ST = 'kv';
  let dbp = null, pdfId = null, storedPdf = null, lastJson = '', deb = null, ok = true, lastAt = 0, saving = false;
  // én kladde pr. fane: nøglerne hedder draft:<fane> og pdf:<fane> ('' = nøglerne fra før faner, 0.9)
  let slot = '';
  const kD = (s = slot) => s ? 'draft:' + s : 'draft', kP = (s = slot) => s ? 'pdf:' + s : 'pdf';
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(ST);
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  async function op(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => { const tx = d.transaction(ST, mode), r = fn(tx.objectStore(ST)); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
  }
  const get = k => op('readonly', s => s.get(k)), put = (k, v) => op('readwrite', s => s.put(v, k)), del = k => op('readwrite', s => s.delete(k));
  async function save() {
    if (!ok || saving || !pdfBytes || !dirty) return;
    const json = JSON.stringify(doc); if (json === lastJson) return;
    saving = true;
    try {
      if (storedPdf !== pdfId) {
        try { await put(kP(), { id: pdfId, bytes: pdfBytes }); storedPdf = pdfId; }
        catch (e) { console.warn('Gendannelse: tegningen kunne ikke gemmes', e); }   // så bruges stien på disken
      }
      await put(kD(), { pdfId, hasPdf: storedPdf === pdfId, name: doc.fileName, path: Platform.currentPath, page: pageNo, at: Date.now(), doc: json, images: usedImgs(), app: APPV });
      lastJson = json; lastAt = Date.now(); syncUi();
    } catch (e) { console.warn('Gendannelse er slået fra', e); ok = false; }
    saving = false;
  }
  function syncUi() {
    const f = $('#fileName'); if (!f) return;
    f.classList.toggle('unsaved', !!(dirty && pdfBytes));
    f.title = dirty ? 'Ikke gemt' + (lastAt && ok ? ' · gendannelseskopi ' + new Date(lastAt).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' }) : '') : '';
    if (typeof Tabs !== 'undefined') Tabs.render();
  }
  return {
    /* kaldes ved hver ændring */
    touch() { syncUi(); clearTimeout(deb); deb = setTimeout(save, 2000); },
    /* ny tegning åbnet: den gamle kladde er enten gemt eller bevidst kasseret */
    newPdf() { pdfId = uid(); lastJson = ''; storedPdf = null; if (ok) { del(kD()).catch(() => {}); del(kP()).catch(() => {}); } syncUi(); },
    async clear() { lastJson = ''; syncUi(); if (!ok) return; try { await del(kD()); } catch (e) { } },
    /* faner: hver fane har sin egen kladde */
    getState() { return { slot, pdfId, storedPdf, lastJson, lastAt }; },
    setState(st) { clearTimeout(deb); ({ slot, pdfId, storedPdf, lastJson, lastAt } = st); syncUi(); },
    blankState(id) { return { slot: id, pdfId: uid(), storedPdf: null, lastJson: '', lastAt: 0 }; },
    drop(st) { if (ok && st) { del(kD(st.slot)).catch(() => {}); del(kP(st.slot)).catch(() => {}); } },
    saveNow: save,
    start() {
      if (!window.indexedDB) { ok = false; return; }
      setInterval(() => { save(); syncUi(); }, 10000);
      document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
      window.addEventListener('pagehide', save);
    },
    /* ved opstart: tilbyd at hente ikke-gemt arbejde. Returnerer true, hvis det blev gendannet. */
    async offer() {
      if (!window.indexedDB) { ok = false; return false; }
      let keys = [];
      try { keys = (await op('readonly', st => st.getAllKeys())).filter(k => k === 'draft' || String(k).startsWith('draft:')); } catch (e) { ok = false; return false; }
      let restoredAny = false;
      for (const key of keys) {
        const pk = key === 'draft' ? 'pdf' : 'pdf:' + key.slice(6);
        let d = null, p = null;
        try { d = await get(key); } catch (e) { continue; }
        if (!d || !d.doc) { await del(key).catch(() => {}); await del(pk).catch(() => {}); continue; }
        try { p = await get(pk); } catch (e) { }
        let bytes = p && p.id === d.pdfId ? p.bytes : null;
        if (!bytes && d.path && Platform.isTauri && await Platform.exists(d.path)) { try { bytes = await Platform.readFile(d.path); } catch (e) { } }
        let state; try { state = JSON.parse(d.doc); } catch (e) { continue; }
        if (d.images) state.images = d.images;
        const n = (state.pages || []).reduce((s, q) => s + (q && q.marks ? q.marks.length : 0), 0);
        const when = new Date(d.at), today0 = new Date().toDateString() === when.toDateString();
        const t = when.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' }) + (today0 ? ' i dag' : ' ' + when.toLocaleDateString('da-DK', { day: 'numeric', month: 'long' }));
        const ask = () => new Promise(res => {
          const md = modal(`<div class="card"><h3>Ikke-gemt arbejde fundet</h3>
            <p>Programmet blev lukket, før <b>${esc(d.name || 'tegningen')}</b> var gemt.</p>
            <p class="muted sm">Senest ændret kl. ${esc(t)} · ${n} markering${n === 1 ? '' : 'er'}${d.path ? '<br>' + esc(d.path.split('/').slice(-2).join(' / ')) : ''}</p>
            ${bytes ? '' : '<p class="warn">Selve tegningen kunne ikke findes, så arbejdet kan ikke gendannes.</p>'}
            <div class="acts"><button class="btn" id="rc-no">Kassér</button><span style="flex:1"></span>${bytes ? '<button class="btn primary" id="rc-yes">Gendan</button>' : ''}</div></div>`);
          md.querySelector('#rc-no').onclick = () => { closeModal(); res('no'); };
          const y = md.querySelector('#rc-yes'); if (y) y.onclick = () => { closeModal(); res('yes'); };
        });
        let choice;
        for (;;) {
          choice = await ask();
          if (choice === 'no' && bytes && !(await confirmBox('Kassér det ikke-gemte arbejde? Det kan ikke hentes tilbage bagefter.', 'Kassér'))) continue;
          break;
        }
        if (choice === 'yes') {
          busy('Gendanner…');
          try {
            if (pdfDoc) await Tabs.openNew();          // flere kladder: hver i sin egen fane
            if (d.path && Platform.isTauri) Platform.setCurrent(d.path);
            await openPdfBytes(bytes, d.name, { restore: state, dirty: true, page: d.page || 0 });
            showStart(false);
            if (d.path && Platform.isTauri) await autoCase(d.path);
            dirty = true; refresh();
            await del(key).catch(() => {}); await del(pk).catch(() => {});
            await save();
            busy(null); toast('Arbejdet er gendannet. Husk at gemme (⌘S).');
            restoredAny = true; continue;
          } catch (e) { console.error(e); busy(null); toast('Gendannelsen fejlede.'); continue; }
        }
        await del(key).catch(() => {}); await del(pk).catch(() => {});
      }
      return restoredAny;
    },
  };
})();

/* =========================================================================
   Faner: flere tegninger åbne på én gang i samme vindue. Den aktive tegning
   ligger i de almindelige variable (pdfBytes, doc, …); de andre faner gemmer
   deres tilstand, indtil man skifter til dem. Hver fane har sin egen fortryd,
   gem-status og gendannelseskopi.
   ========================================================================= */
const Tabs = (() => {
  const list = [];   // { id, s } – s er null for den aktive fane
  let cur = null;
  let tdrag = null, dragDone = false;   // træk i faner (se tabDown)
  const keepOf = d => JSON.parse(JSON.stringify({ sag: d.sag, tbl: d.tbl, logo: d.logo, doors: d.doors, walkLimit: d.walkLimit }));
  function capture(pathOverride) {
    return { pdfBytes, pdfDoc, pageNo, doc, undoStack, redoStack, dirty, zoom, sl: stage.scrollLeft, st: stage.scrollTop, renderOpts, caseInfo, path: pathOverride !== undefined ? pathOverride : Platform.currentPath, own: ownFile, hl, rec: Recovery.getState() };
  }
  function blank(id) {
    return { pdfBytes: null, pdfDoc: null, pageNo: 0, doc: Object.assign(freshDoc(), keepOf(doc)), undoStack: [], redoStack: [], dirty: false, zoom: 1, sl: 0, st: 0, renderOpts: {}, caseInfo: null, path: null, own: false, hl: null, rec: Recovery.blankState(id) };
  }
  function apply(s) {
    pdfBytes = s.pdfBytes; pdfDoc = s.pdfDoc; pageNo = s.pageNo; doc = s.doc; undoStack = s.undoStack; redoStack = s.redoStack; dirty = s.dirty;
    zoom = s.zoom; renderOpts = s.renderOpts; caseInfo = s.caseInfo; hl = s.hl; ownFile = !!s.own;
    if (s.path) Platform.setCurrent(s.path); else Platform.setDropped();
    Recovery.setState(s.rec);
    page = null; sel = null; draft = null; drag = null;
  }
  const find = id => list.find(t => t.id === id);
  /* ---- Fanegrupper: faner samles automatisk pr. sag ud fra sagsmappen (Sager/2600000 Navn/…) ---- */
  const GROUP_COLORS = ['#1e78be', '#0a9664', '#c8187d', '#e07b10', '#7a4fc4', '#8c5a3c', '#0f8a9e', '#b41e32'];
  const collapsed = new Set();
  const caseOf = t => { const c = t.id === cur ? (pdfDoc ? caseInfo : null) : (t.s && t.s.pdfDoc ? t.s.caseInfo : null); return c && c.sagsnr ? c : null; };
  const hasPdf = t => t.id === cur ? !!pdfDoc : !!(t.s && t.s.pdfDoc);
  const keyOf = t => { if (!hasPdf(t)) return '#' + t.id; const c = caseOf(t); return c ? c.sagsnr : ''; };   // tom fane: egen plads, ingen gruppe
  const colorOf = k => { let h = 0; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return GROUP_COLORS[h % GROUP_COLORS.length]; };
  const nameOf = t => (t.id === cur ? (pdfDoc ? doc.fileName : '') : (t.s.pdfDoc ? t.s.doc.fileName : '')) || 'Ny fane';
  const dirtyOf = t => t.id === cur ? !!(dirty && pdfBytes) : !!(t.s.dirty && t.s.pdfBytes);
  function clearView() {
    const c = cvBase.getContext('2d'); cvBase.width = cvBase.height = 1; c.clearRect(0, 0, 1, 1);
    cvDetail.style.visibility = 'hidden';
  }
  /* vis den aktive fane */
  async function show(s) {
    if (pdfDoc) {
      showStart(false);
      await showPage(pageNo, false);
      if (s) { stage.scrollLeft = s.sl; stage.scrollTop = s.st; scheduleDetail(); }
    } else { clearView(); refresh(); showStart(true); }
    render();
  }
  async function leave() {
    endEdit(); if (tool !== 'select') setTool('select');
    await Recovery.saveNow();
    find(cur).s = capture();
  }
  return {
    init() { const id = uid(); list.push({ id, s: null }); cur = id; Recovery.setState(Recovery.blankState(id)); render(); },
    get count() { return list.length; },
    anyDirty() { return list.some(dirtyOf); },
    /* Før en fil åbnes: er der allerede en tegning i fanen, laves en ny fane. pathOverride: stien den nuværende tegning havde. */
    async openNew(pathOverride) {
      if (!pdfDoc) return false;
      endEdit(); if (tool !== 'select') setTool('select');
      await Recovery.saveNow();
      find(cur).s = capture(pathOverride);
      const id = uid(); list.splice(list.findIndex(t => t.id === cur) + 1, 0, { id, s: null }); cur = id;
      apply(blank(id)); render();
      return true;
    },
    /* Åbning blev afbrudt eller fejlede: fjern den tomme fane igen og gå tilbage */
    async undoNew(prevId) {
      if (pdfDoc || !prevId || !find(prevId) || prevId === cur) return;
      const i = list.findIndex(t => t.id === cur); list.splice(i, 1);
      const t = find(prevId), s = t.s; t.s = null; cur = prevId; apply(s); await show(s);
    },
    get current() { return cur; },
    /* de andre fanes tegninger (til Flet åbne tegninger), i visningsrækkefølge */
    others() { return ordered().filter(t => t.id !== cur && t.s && t.s.pdfDoc).map(t => ({ id: t.id, name: nameOf(t), n: t.s.pdfDoc.numPages, bytes: t.s.pdfBytes, doc: t.s.doc })); },
    /* flyt faner (træk): ids flyttes før/efter målfanen */
    move(ids, targetId, after) {
      const moving = ids.map(find).filter(Boolean);
      if (!moving.length || ids.includes(targetId)) return;
      moving.forEach(t => list.splice(list.indexOf(t), 1));
      let i = list.findIndex(t => t.id === targetId);
      if (i < 0) i = list.length; else if (after) i++;
      list.splice(i, 0, ...moving); render();
    },
    /* findes filen allerede i en fane? */
    byPath(path) { if (!path) return null; const t = list.find(t => (t.id === cur ? (pdfDoc && Platform.currentPath) : (t.s.pdfDoc && t.s.path)) === path); return t ? t.id : null; },
    async switchTo(id) {
      if (id === cur || !find(id)) return;
      await leave();
      const t = find(id), s = t.s; t.s = null; cur = id; apply(s);
      await show(s);
    },
    async step(d) { if (list.length < 2) return; const L = ordered(), i = L.findIndex(t => t.id === cur); await this.switchTo(L[(i + d + L.length) % L.length].id); },
    async nth(n) { const L = ordered(); if (L[n]) await this.switchTo(L[n].id); },
    /* ny tom fane med startskærmen */
    async newEmpty() {
      if (!pdfDoc) { showStart(true); return; }
      await this.openNew(); clearView(); refresh(); showStart(true); render();
    },
    /* luk en fane (spørger, hvis den ikke er gemt) */
    async close(id = cur) {
      const t = find(id); if (!t) return;
      if (id !== cur) {
        if (dirtyOf(t) && !(await confirmBox(`«${nameOf(t)}» har ændringer, der ikke er gemt. Luk fanen alligevel?`, 'Luk uden at gemme'))) return;
        try { t.s.pdfDoc && t.s.pdfDoc.destroy(); } catch (e) { }
        Recovery.drop(t.s.rec); list.splice(list.indexOf(t), 1); render(); return;
      }
      if (!pdfDoc && list.length === 1) { showStart(true); return; }
      if (dirtyOf(t) && !(await confirmBox('Du har ændringer, der ikke er gemt. Luk tegningen alligevel?', 'Luk uden at gemme'))) return;
      endEdit();
      try { pdfDoc && pdfDoc.destroy(); } catch (e) { }
      Recovery.newPdf();   // kladden for fanen kasseres
      if (list.length > 1) {
        const i = list.indexOf(t); list.splice(i, 1);
        const n = list[Math.min(i, list.length - 1)], s = n.s; n.s = null; cur = n.id; apply(s);
        if (tool !== 'select') setTool('select');
        await show(s); return;
      }
      // sidste fane: tilbage til startskærmen
      const keep = keepOf(doc);
      pdfDoc = null; pdfBytes = null; page = null; PW = PH = 0; renderOpts = {};
      doc = Object.assign(freshDoc(), { tbl: keep.tbl, logo: keep.logo, doors: keep.doors, walkLimit: keep.walkLimit });
      undoStack = []; redoStack = []; dirty = false; sel = null; draft = null; caseInfo = null;
      Platform.setDropped(); Recovery.newPdf(); clearView();
      if (tool !== 'select') setTool('select');
      refresh(); showStart(true); render();
    },
    render,
  };
  /* Træk i en fane (eller en sagsgruppe) for at flytte den. Faner fra samme sag bliver altid sammen. */
  function tabDown(e) {
    if (e.button !== 0 || e.target.closest('.tx, .tgx')) return;
    const el = e.currentTarget, grp = el.classList.contains('tg');
    tdrag = { el, x: e.clientX, on: false, ids: grp ? list.filter(t => keyOf(t) === el.dataset.group).map(t => t.id) : [el.dataset.tab], grp, over: null, after: false };
    el.setPointerCapture(e.pointerId);
    el.onpointermove = tabMove; el.onpointerup = () => tabEnd(true); el.onpointercancel = () => tabEnd(false);
  }
  function tabMove(e) {
    const d = tdrag; if (!d) return;
    if (!d.on && Math.abs(e.clientX - d.x) < 6) return;
    d.on = true; document.body.classList.add('tabdrag'); d.el.classList.add('dragging');
    const bar = document.getElementById('tabs'); bar.querySelectorAll('.drop-b,.drop-a').forEach(x => x.classList.remove('drop-b', 'drop-a'));
    const h = document.elementFromPoint(e.clientX, e.clientY), o = h && h.closest && h.closest('.tab, .tg');
    d.over = null;
    if (o && o !== d.el) {
      const id = o.classList.contains('tg') ? (list.find(t => keyOf(t) === o.dataset.group) || {}).id : o.dataset.tab;
      if (id && !d.ids.includes(id)) { const r = o.getBoundingClientRect(); d.after = o.classList.contains('tg') ? false : e.clientX > r.left + r.width / 2; d.over = id; o.classList.add(d.after ? 'drop-a' : 'drop-b'); }
    }
    const r = bar.getBoundingClientRect(); if (e.clientX < r.left + 30) bar.scrollLeft -= 10; else if (e.clientX > r.right - 30) bar.scrollLeft += 10;
  }
  function tabEnd(ok) {
    const d = tdrag; tdrag = null; if (!d) return;
    d.el.onpointermove = d.el.onpointerup = d.el.onpointercancel = null;
    document.body.classList.remove('tabdrag'); d.el.classList.remove('dragging');
    if (!d.on) return;
    dragDone = true; setTimeout(() => { dragDone = false; }, 0);
    if (ok && d.over) Tabs.move(d.ids, d.over, d.after); else render();
  }
  /* visningsrækkefølge: hver sags faner samlet, gruppen står hvor dens første fane står (listen selv ændres ikke) */
  function ordered() {
    const first = new Map(), idx = new Map(list.map((t, i) => [t, i]));
    list.forEach((t, i) => { const k = keyOf(t); if (!first.has(k)) first.set(k, i); });
    return list.slice().sort((a, b) => (first.get(keyOf(a)) - first.get(keyOf(b))) || (idx.get(a) - idx.get(b)));
  }
  async function closeGroup(k) {
    for (const id of list.filter(t => keyOf(t) === k).map(t => t.id)) { if (find(id)) await Tabs.close(id); }
  }
  function render() {
    const bar = document.getElementById('tabs'); if (!bar) return;
    const show = list.length > 1 || !!pdfDoc;
    bar.hidden = !show; document.body.classList.toggle('hastabs', show);
    if (!show) return;
    const L = ordered(), groups = [];
    L.forEach(t => { const k = keyOf(t); let g = groups[groups.length - 1]; if (!g || g.k !== k) groups.push(g = { k, c: caseOf(t), tabs: [] }); g.tabs.push(t); });
    const grouped = groups.some(g => g.k && g.k[0] !== '#');
    const tabHtml = t => { const i = L.indexOf(t); return `<div class="tab${t.id === cur ? ' on' : ''}" role="tab" aria-selected="${t.id === cur}" data-tab="${t.id}" title="${esc(nameOf(t))}${i < 9 ? ' (⌘' + (i + 1) + ')' : ''}">`
      + `<span class="tn">${esc(nameOf(t).replace(/\.pdf$/i, ''))}</span>${dirtyOf(t) ? '<i class="td" aria-label="ikke gemt"></i>' : ''}`
      + `<button class="tx" data-close="${t.id}" aria-label="Luk ${esc(nameOf(t))}" title="Luk fanen (⌘W)">×</button></div>`; };
    bar.innerHTML = groups.map(g => {
      if (!grouped || g.k[0] === '#') return g.tabs.map(tabHtml).join('');
      const col = g.k ? colorOf(g.k) : 'var(--muted)', coll = collapsed.has(g.k);
      const label = g.k ? `${g.k} ${g.c.sagsnavn}` : 'Uden sag';
      const dirtyN = g.tabs.filter(dirtyOf).length;
      const head = `<div class="tg${coll ? ' coll' : ''}${g.k ? '' : ' none'}" role="button" tabindex="0" data-group="${esc(g.k)}" title="${esc(label)} · ${g.tabs.length} tegning${g.tabs.length === 1 ? '' : 'er'}. Klik for at folde ${coll ? 'ud' : 'sammen'}.">`
        + `<span class="tgn">${esc(label)}</span>${coll ? `<span class="tgc">${g.tabs.length}</span>` : ''}${coll && dirtyN ? '<i class="td" aria-label="ikke gemt"></i>' : ''}`
        + `<button class="tgx" data-gclose="${esc(g.k)}" aria-label="Luk alle faner i ${esc(label)}" title="Luk alle faner i gruppen">×</button></div>`;
      return `<div class="tgrp${coll ? ' coll' : ''}" style="--gc:${col}">${head}${g.tabs.filter(t => !coll || t.id === cur).map(tabHtml).join('')}</div>`;
    }).join('') + `<button class="tab-new" id="tabNew" title="Ny fane: åbn en anden tegning (⌘T)" aria-label="Ny fane">+</button>`;
    bar.querySelectorAll('.tab').forEach(el => el.addEventListener('mousedown', e => { if (e.button === 1) { e.preventDefault(); Tabs.close(el.dataset.tab); } }));
    bar.querySelectorAll('.tab').forEach(el => el.addEventListener('click', e => { if (e.target.closest('.tx') || dragDone) return; Tabs.switchTo(el.dataset.tab); }));
    bar.querySelectorAll('.tab, .tg').forEach(el => el.addEventListener('pointerdown', tabDown));
    bar.querySelectorAll('.tx').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); Tabs.close(b.dataset.close); }));
    bar.querySelectorAll('.tg').forEach(el => {
      const toggle = () => { const k = el.dataset.group; collapsed.has(k) ? collapsed.delete(k) : collapsed.add(k); render(); };
      el.addEventListener('click', e => { if (e.target.closest('.tgx') || dragDone) return; toggle(); });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    });
    bar.querySelectorAll('.tgx').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); closeGroup(b.dataset.gclose); }));
    $('#tabNew').onclick = () => Tabs.newEmpty();
  }
})();

function busy(msg) { const b = $('#busy'); if (!msg) { b.hidden = true; return; } b.querySelector('span').textContent = msg; b.hidden = false; }

/* =========================================================================
   PDF export (pdf-lib): markeringer brændes ind som vektorer + redigerbare
   data og original tegning vedhæftes, så filen kan genåbnes her.
   ========================================================================= */
/* Fjern tidligere Brandr-markeringer (lag, indholdsstrømme, vedhæftninger), så en genåbnet fil kan gemmes igen uden dubletter */
function stripBrandr(out, L) {
  const PN = n => L.PDFName.of(n);
  const txt = st => {
    try {
      const raw = st instanceof L.PDFRawStream ? (st.dict.has(PN('Filter')) ? L.decodePDFRawStream(st).decode() : st.contents) : st.getContents ? st.getContents() : null;
      return raw ? new TextDecoder('latin1').decode(raw.subarray(0, 40)).trim() : '';
    } catch (e) { return ''; }
  };
  out.getPages().forEach(lp => {
    const arr = lp.node.lookup(PN('Contents'));
    if (!(arr instanceof L.PDFArray)) return;
    const items = arr.asArray().map(r => ({ r, t: txt(out.context.lookup(r)) }));
    const hit = items.findIndex(x => x.t.startsWith('/OC /BrandrOC BDC'));
    if (hit < 0) return;
    const drop = new Set(items.filter(x => x.t.startsWith('/OC /BrandrOC BDC')).map(x => x.r));
    if (items.length && items[0].t === 'q') drop.add(items[0].r);
    if (items.length > 1 && items[items.length - 2].t === 'Q') drop.add(items[items.length - 2].r);
    for (let i = arr.size() - 1; i >= 0; i--) if (drop.has(arr.get(i))) arr.remove(i);
    const props = lp.node.Resources().lookup(PN('Properties'));
    if (props instanceof L.PDFDict) props.delete(PN('BrandrOC'));
  });
  const ocp = out.catalog.lookup(PN('OCProperties'));
  if (ocp instanceof L.PDFDict) {
    const isOurs = r => { const o = out.context.lookup(r); const n = o instanceof L.PDFDict ? o.lookup(PN('Name')) : null; return n && n.decodeText && n.decodeText() === LAYER_NAME; };
    const clean = a => { if (!(a instanceof L.PDFArray)) return; for (let i = a.size() - 1; i >= 0; i--) { const v = a.get(i); if (v instanceof L.PDFRef && isOurs(v)) a.remove(i); } };
    clean(ocp.lookup(PN('OCGs')));
    const D = ocp.lookup(PN('D'));
    if (D instanceof L.PDFDict) ['Order', 'ON', 'OFF'].forEach(k => clean(D.lookup(PN(k))));
  }
  const names = out.catalog.lookup(PN('Names'));
  const ef = names instanceof L.PDFDict ? names.lookup(PN('EmbeddedFiles')) : null;
  const na = ef instanceof L.PDFDict ? ef.lookup(PN('Names')) : null;
  if (na instanceof L.PDFArray) {
    const af = out.catalog.lookup(PN('AF'));
    for (let i = na.size() - 2; i >= 0; i -= 2) {
      const n = na.lookup(i), name = n && n.decodeText ? n.decodeText() : '';
      if (name.startsWith('brandr-')) {
        const ref = na.get(i + 1);
        na.remove(i + 1); na.remove(i);
        if (af instanceof L.PDFArray) for (let j = af.size() - 1; j >= 0; j--) if (af.get(j) === ref) af.remove(j);
      }
    }
  }
}
/* Hvor ⌘S gemmer uden at spørge: den åbne fil, når den er en Brandr-brandplan eller ligger i 04 Arbejdsmappe.
   Et rent underlag (fx arkitektens PDF) overskrives aldrig uden at spørge; første gem går til Gem som. */
/* ⌘S gemmer i den fil, der er åben – uanset hvor den ligger. Kun en ny, aldrig gemt tegning giver Gem som. */
function saveTarget() {
  const cur = Platform.isTauri && Platform.currentPath;
  if (Sign.signed) return null;   // et underskrevet dokument overskrives aldrig
  return cur || null;
}
function exportLabel() { return viewer ? 'Gem' : Platform.isTauri ? 'Gem' : 'Eksportér PDF'; }
async function exportPdf(asNew = false) {
  if (!pdfBytes) return;
  if (asNew instanceof Event) asNew = false;
  endEdit();
  const target = asNew ? null : saveTarget();
  const sugg = target ? '' : await suggestName(asNew);
  const btn = $('#btnExport'); btn.disabled = true; btn.textContent = 'Gemmer…';
  busy('Gemmer brandplan…');
  await new Promise(r => setTimeout(r, 30));
  try {
    const bytes = await buildPdfBytes();
    busy(null);
    let saved = false;
    if (target) {
      try {
        await Platform.writeFile(target, bytes); saved = true;
        dirty = false; ownFile = true; Recovery.clear(); Recent.add(target);
        toast('Gemt · ' + target.split('/').slice(-2).join('/'));
      } catch (e) { console.error(e); toast('Filen kunne ikke gemmes (er den åben i et andet program?). Vælg hvor den skal gemmes.'); }
    }
    if (!saved) {
      const r = await offerFile(sugg, bytes, 'application/pdf', { dir: saveDir(), setCurrent: true });
      if (r) {
        dirty = false; Recovery.clear();
        if (r.path) {
          ownFile = true; Recent.add(r.path); doc.fileName = r.path.split('/').pop(); $('#fileName').textContent = doc.fileName;
          await afterSaveAs(r.path);
        }
      }
    }
    CalibMem.remember();
  } catch (e) { console.error(e); toast('Gem fejlede: ' + (e.message || e)); }
  busy(null);
  btn.disabled = false; btn.textContent = exportLabel();
  if (typeof Tabs !== 'undefined') Tabs.render();
}
/* Bygger PDF'en ud fra den åbne tegning (pdfBytes/pdfDoc/doc).
   deliver: afleveringskopi – markeringerne tegnes direkte på siden (intet lag, som modtageren kan slå fra) og uden redigerbare data. */
async function buildPdfBytes(opts = {}) {
  const deliver = !!opts.deliver;
  {
    const L = PDFLib, out = await L.PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const b64 = src => Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0));
    const fonts = {
      r: await out.embedFont(L.StandardFonts.Helvetica), b: await out.embedFont(L.StandardFonts.HelveticaBold),
      i: await out.embedFont(L.StandardFonts.HelveticaOblique), bi: await out.embedFont(L.StandardFonts.HelveticaBoldOblique),
    };
    let logoImg = null, brandrLogoImg = null;
    const brandrLogo = async () => brandrLogoImg || (brandrLogoImg = await out.embedPng(b64(BRANDR_LOGO.src)));
    /* Brandr-skriften indlejres kun, hvis den bruges (tegningshovedet), og kun med de tegn, der bruges */
    const plexFonts = {};
    const plex = async w => {
      if (!plexFonts[w]) {
        if (!window.fontkit || !window.BRANDR_ASSETS) return null;
        if (!out.__fk) { out.registerFontkit(window.fontkit); out.__fk = true; }
        const k = w >= 700 ? 'plex700' : w >= 600 ? 'plex600' : 'plex400';
        const f = await out.embedFont(Uint8Array.from(atob(window.BRANDR_ASSETS[k]), c => c.charCodeAt(0)), { subset: true });
        plexFonts[w] = { f, set: new Set(f.getCharacterSet()) };
      }
      return plexFonts[w];
    };
    if (doc.logo) { const b = Uint8Array.from(atob(doc.logo.src.split(',')[1]), c => c.charCodeAt(0)); logoImg = doc.logo.type === 'image/png' ? await out.embedPng(b) : await out.embedJpg(b); }
    const imgCache = new Map();
    const pdfImg = async id => {
      if (!imgCache.has(id)) { const I = IMG[id]; imgCache.set(id, !I ? null : I.type === 'image/png' ? await out.embedPng(b64(I.src)) : await out.embedJpg(b64(I.src))); }
      return imgCache.get(id);
    };
    const PN = n => L.PDFName.of(n);
    stripBrandr(out, L);
    let ocg = null;
    if (!deliver) {
    // eget lag (Optional Content Group), så markeringerne kan slås til/fra i Bluebeam/Acrobat og skjules ved genåbning her
    ocg = out.context.register(out.context.obj({ Type: 'OCG', Name: L.PDFHexString.fromText(LAYER_NAME) }));
    let ocp = out.catalog.lookup(PN('OCProperties'));
    if (!(ocp instanceof L.PDFDict)) { ocp = out.context.obj({ OCGs: [ocg], D: { Order: [ocg], ON: [ocg] } }); out.catalog.set(PN('OCProperties'), ocp); }
    else {
      let arr = ocp.lookup(PN('OCGs')); if (!(arr instanceof L.PDFArray)) { arr = out.context.obj([]); ocp.set(PN('OCGs'), arr); } arr.push(ocg);
      let D = ocp.lookup(PN('D')); if (!(D instanceof L.PDFDict)) { D = out.context.obj({}); ocp.set(PN('D'), D); }
      const ord = D.lookup(PN('Order')); if (ord instanceof L.PDFArray) ord.push(ocg);
      const on = D.lookup(PN('ON')); if (on instanceof L.PDFArray) on.push(ocg);
    }
    }
    const pages = out.getPages();
    for (let i = 0; i < pages.length; i++) {
      const p = doc.pages[i]; if (!p || (!p.marks.length && !p.sh)) continue;
      const pjs = await pdfDoc.getPage(i + 1), vp = pjs.getViewport({ scale: 1 });
      const lp = pages[i], ops = [], gsCache = {};
      const [a, b, c, d, e, f] = vp.transform, det = a * d - b * c;
      const inv = [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
      const O = (name, ...args) => ops.push(L.PDFOperator.of(name, args.map(v => typeof v === 'number' ? L.PDFNumber.of(+v.toFixed(4)) : v)));
      const N = L.PDFOperatorNames;
      const gs = (fo, so) => {
        fo = +(fo ?? 1).toFixed(3); so = +(so ?? 1).toFixed(3);
        if (fo >= 1 && so >= 1) return;
        const key = fo + '_' + so;
        if (!gsCache[key]) gsCache[key] = lp.node.newExtGState('GS', out.context.register(out.context.obj({ Type: 'ExtGState', ca: fo, CA: so })));
        O(N.SetGraphicsStateParams, gsCache[key]);
      };
      const C = PN('Contents'), raw = lp.node.get(C);
      if (raw && !(lp.node.lookup(C) instanceof L.PDFArray)) lp.node.set(C, out.context.obj([raw]));
      try { lp.node.wrapContentStreams(out.context.register(out.context.stream('q')), out.context.register(out.context.stream('Q'))); } catch (err) { }
      if (ocg) {
        const res = lp.node.Resources();
        let props = res.lookup(PN('Properties')); if (!(props instanceof L.PDFDict)) { props = out.context.obj({}); res.set(PN('Properties'), props); }
        props.set(PN('BrandrOC'), ocg);
        lp.pushOperators(L.PDFOperator.of('BDC', [PN('OC'), PN('BrandrOC')]));
      }
      lp.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...inv));
      if (p.sh) {   // sort/hvidt grundlag: farvemætningen fjernes under markeringerne. Hører til Brandr-laget, så originalen er uændret, når filen åbnes igen
        const g0 = lp.node.newExtGState('SH', out.context.register(out.context.obj({ Type: 'ExtGState', BM: 'Saturation' })));
        lp.pushOperators(L.pushGraphicsState(), L.setGraphicsState(g0), L.setFillingRgbColor(1, 1, 1), L.rectangle(0, 0, vp.width, vp.height), L.fill(), L.popGraphicsState());
      }
      const flush = () => { if (ops.length) { lp.pushOperators(...ops); ops.length = 0; } };
      const col = h => { if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
      const path = cmds => cmds.forEach(q => { if (q[0] === 'M') O(N.MoveTo, q[1], q[2]); else if (q[0] === 'L') O(N.LineTo, q[1], q[2]); else if (q[0] === 'C') O(N.AppendBezierCurve, ...q.slice(1)); else O(N.ClosePath); });
      for (const m of p.marks) {
        for (const q of prims(m, p)) {
          if (q.k === 'path') {
            O(N.PushGraphicsState);
            gs(q.f ? q.fo : 1, q.s ? q.so : 1);
            if (q.f) O(N.NonStrokingColorRgb, ...col(q.f));
            if (q.s) { O(N.StrokingColorRgb, ...col(q.s)); O(N.SetLineWidth, q.w); O(N.SetLineCapStyle, q.cap === 'butt' ? 0 : 1); O(N.SetLineJoinStyle, (q.join || (q.cap === 'butt' ? 'miter' : 'round')) === 'miter' ? 0 : 1); if (q.dash) O(N.SetLineDashPattern, out.context.obj(q.dash.map(v => +v.toFixed(3))), 0); }
            path(q.cmds);
            O(q.f && q.s ? (q.nz ? N.FillNonZeroAndStroke : N.FillEvenOddAndStroke) : q.f ? (q.nz ? N.FillNonZero : N.FillEvenOdd) : N.StrokePath);
            O(N.PopGraphicsState);
          } else if (q.k === 'sym') {
            O(N.PushGraphicsState); O(N.ConcatTransformationMatrix, ...q.tf);
            for (const sp of SYMBYID[q.id].paths) {
              O(N.PushGraphicsState);
              gs(sp.f ? sp.fo : 1, sp.s ? sp.so : 1);
              if (sp.f) O(N.NonStrokingColorRgb, ...col(sp.f));
              if (sp.s) { O(N.StrokingColorRgb, ...col(sp.s)); O(N.SetLineWidth, sp.w); O(N.SetLineCapStyle, 1); O(N.SetLineJoinStyle, 1); }
              path(symCmds(sp.d));
              O(sp.f && sp.s ? (sp.nz ? N.FillNonZeroAndStroke : N.FillEvenOddAndStroke) : sp.f ? (sp.nz ? N.FillNonZero : N.FillEvenOdd) : N.StrokePath);
              O(N.PopGraphicsState);
            }
            O(N.PopGraphicsState);
          } else if (q.k === 'hatch') {
            O(N.PushGraphicsState); path(polyPath(q.poly, true)); O(N.ClipEvenOdd); O(N.EndPath);
            O(N.StrokingColorRgb, ...col(q.c)); O(N.SetLineWidth, q.lw); if (q.dash) O(N.SetLineDashPattern, out.context.obj(q.dash), 0);
            hatchLines(q).forEach(l => { O(N.MoveTo, l[0], l[1]); O(N.LineTo, l[2], l[3]); }); O(N.StrokePath);
            O(N.PopGraphicsState);
          } else if (q.k === 'text') {
            flush();
            const PX = q.ff === 'plex' ? await plex(q.w || 400) : null;
            const F = PX ? PX.f : fonts[(q.bold ? 'b' : '') + (q.italic ? 'i' : '') || 'r'];
            const t = PX ? [...String(q.text)].map(c => PX.set.has(c.codePointAt(0)) ? c : '?').join('') : safeText(q.text);
            const SP = PX ? [[t, false]] : subParts(t), sz = lo => lo ? q.size * SUB_K : q.size;
            const ls = PX && q.ls ? q.ls : 0, w = SP.reduce((x, [u, lo]) => x + F.widthOfTextAtSize(u, sz(lo)), 0) + ls * Math.max(0, [...t].length - 1), dy = q.vcenter ? q.size * .36 : 0;
            const ox = q.ox ?? q.x, oy = q.oy ?? q.y, r = (q.r || 0) * Math.PI / 180;
            lp.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), ox, oy), L.concatTransformationMatrix(1, 0, 0, -1, q.x - ox, q.y - oy + dy));
            const [cr, cg, cb] = col(q.c);
            if (ls) lp.pushOperators(L.setCharacterSpacing(ls));
            let tx = q.anchor === 'middle' ? -w / 2 : q.anchor === 'end' ? -w : 0;
            for (const [u, lo] of SP) { if (!u) continue; lp.drawText(u, { x: tx, y: lo ? -q.size * SUB_DY : 0, size: sz(lo), font: F, color: L.rgb(cr, cg, cb), opacity: q.o ?? 1 }); tx += F.widthOfTextAtSize(u, sz(lo)); }
            lp.pushOperators(L.popGraphicsState());
          } else if (q.k === 'img') {
            const im = q.iid ? await pdfImg(q.iid) : q.brandr && BRANDR_LOGO ? await brandrLogo() : logoImg; if (!im) continue;
            flush();
            lp.pushOperators(L.pushGraphicsState());
            if (q.r || q.fx || q.fy) lp.pushOperators(L.concatTransformationMatrix(...imgMat(q)));   // drejet eller spejlet billede
            lp.pushOperators(L.concatTransformationMatrix(1, 0, 0, -1, q.x, q.y + q.h));
            lp.drawImage(im, { x: 0, y: 0, width: q.w, height: q.h, opacity: q.o ?? 1 });
            lp.pushOperators(L.popGraphicsState());
          }
        }
      }
      flush();
      lp.pushOperators(L.popGraphicsState());
      if (ocg) lp.pushOperators(L.PDFOperator.of('EMC', []));
    }
    const used = new Set(); doc.pages.forEach(p => p && p.marks.forEach(m => m.t === 'sym' && used.add(m.id)));
    doc.customSyms = libEntries().filter(s => used.has(s.id));
    if (!deliver) {
      const data = JSON.stringify(Object.assign({}, doc, { images: usedImgs(), exported: new Date().toISOString(), app: APPV }));
      await out.attach(new TextEncoder().encode(data), 'brandr-data.json', { mimeType: 'application/json', description: 'Redigerbare markeringer (Brandr Brandplan)' });
    }
    out.setProducer(APPV); out.setTitle([doc.sag.tegnnr, doc.sag.tegning].filter(Boolean).join(' ') || baseName());
    if (doc.sag.sagsnr) out.setSubject('Sag ' + doc.sag.sagsnr + (doc.sag.emne ? ' – ' + doc.sag.emne : ''));
    return await out.save();
  }
}
function safeText(t) { return String(t).replace(/[‐-―]/g, '-').replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").replace(/\t/g, '    ').replace(/[^\x20-\x7e\xa0-\xff€]/g, '?'); }

/* =========================================================================
   Sagskobling (Brandr Automatisering: MAPPESTRUKTUR v0.3, BDOK v0.4)
   - Sagen genkendes på mappen "ÅÅMMNNN Navn" i stien.
   - Tegningerne er ét dokument pr. kode (B14): SAGSNR-BPLAN (alle brandplaner i én PDF),
     SAGSNR-SPLAN (brandsituationsplan) og SAGSNR-EKS (eksisterende forhold).
   - Arbejdsfil: 04 Arbejdsmappe/SAGSNR-KODE.pdf. Aflevering: kopi af arbejdsfilen i
     04 Arbejdsmappe/Old/SAGSNR-KODE_B.pdf og en afleveringskopi "SAGSNR-KODE rev. B.pdf"
     i 03 Sendt/ÅÅÅÅ.MM.DD - Beskrivelse.
   - Sagsdata, tegningsnummer, revision, datoer, stade og personer hentes fra
     04 Arbejdsmappe/SAGSNR-BDOK.xlsx, når tegningen åbnes, og hver gang appen får fokus
     igen. De felter er låst i appen – de rettes i BDOK (B15).
   ========================================================================= */
const DIR_WORK = '04 Arbejdsmappe', DIR_SENT = '03 Sendt', DIR_OLD = 'Old';
let caseInfo = null;   // { sagsnr, sagsnavn, root, locked: Set, bdok } – kun i Mac-appen, gemmes ikke i filen
let personer = {};     // navn → certificeringsnummer (Brandr-bibliotek)
function caseFromPath(path) {
  if (!path) return null;
  const parts = path.split('/');
  for (let i = parts.length - 2; i >= 0; i--) { const m = parts[i].normalize('NFC').match(/^(\d{7})\s+(.+)$/); if (m) return { sagsnr: m[1], sagsnavn: m[2].trim(), root: parts.slice(0, i + 1).join('/') }; }
  return null;
}
const workDir = c => c.root + '/' + DIR_WORK;
const isLocked = k => !!(caseInfo && caseInfo.locked && caseInfo.locked.has(k));
/* Emne: sagsnavn og adresse på hver sin linje; adressen gentages ikke, hvis sagsnavnet allerede har vejnavnet */
function emneOf(navn, adr) {
  navn = String(navn || '').trim(); adr = String(adr || '').trim();
  if (!navn || !adr) return navn || adr;
  const i = adr.indexOf(','), street = i > 0 ? adr.slice(0, i).trim() : adr, rest = i > 0 ? adr.slice(i + 1).trim() : '';
  if (navn.toLowerCase().includes(street.toLowerCase())) return rest ? navn + '\n' + rest : navn;
  return navn + '\n' + adr;
}
async function findBdokPath(c) {
  const dir = workDir(c), std = dir + '/' + c.sagsnr + '-BDOK.xlsx';
  if (await Platform.exists(std)) return std;
  const list = await Platform.listDir(dir) || [];
  const hit = list.find(e => !e.dir && /-BDOK\.xlsx$/i.test(e.name) && !/^(~\$|\.|UDGÅET)/i.test(e.name.normalize('NFC')));
  return hit ? dir + '/' + hit.name : null;
}
async function readBdok(c) {
  const path = await findBdokPath(c);
  if (!path) return { path: null, err: `Ingen BDOK i ${DIR_WORK}` };
  try { return { path, data: await BDOK.parse(await Platform.readFile(path)) }; }
  catch (e) { console.warn(e); return { path, err: 'BDOK kunne ikke læses: ' + (e.message || e) }; }
}
/* BDOK → felterne i tegningshovedet. Alle nøgler i v låses i appen. */
function bdokValues(data, kode) {
  const M = data.meta, v = {}, row = kode ? data.find(kode) : null;
  if (M.sagsnr) v.sagsnr = M.sagsnr;
  const emne = emneOf(M.sagsnavn, M.adresse); if (emne) v.emne = emne;
  if (row) {
    v.tegnnr = row.id;
    v.rev = row.rev || (row.revdato || row.forste ? '-' : '');
    v.revdato = row.revdato || row.forste || '';
    v.dato = row.forste || row.revdato || '';
    v.stade = row.stade || '';
    v.udf = row.udf || M.udf || ''; v.ktrl = row.ktrl || M.ktrl || '';
  } else { if (M.udf) v.udf = M.udf; if (M.ktrl) v.ktrl = M.ktrl; }
  return { v, row };
}
function applyBdokValues(S, data, kode) {
  const { v, row } = bdokValues(data, kode); let n = 0;
  Object.entries(v).forEach(([k, val]) => { if ((S[k] || '') !== (val || '')) { S[k] = val || ''; n++; } });
  const cert = personer[data.meta.cert] || personer[S.udf];
  if (!S.cert && cert) { S.cert = cert; n++; }
  return { n, keys: Object.keys(v), row };
}
/* Hent BDOK og opdatér tegningshovedet. Returnerer antal ændrede felter. */
async function syncBdok() {
  const c = caseInfo; if (!c || !Platform.isTauri) return 0;
  const r = await readBdok(c);
  if (caseInfo !== c) return 0;   // fanen er skiftet, mens filen blev læst
  const kode = planKode();
  c.bdok = { path: r.path, err: r.err || null, at: new Date(), kode, row: false };
  c.locked = new Set();
  if (!r.data) return 0;
  const a = applyBdokValues(doc.sag, r.data, kode);
  c.bdok.row = !!a.row; a.keys.forEach(k => c.locked.add(k));
  return a.n;
}
function bdokStatus() {
  const b = caseInfo && caseInfo.bdok; if (!b) return '';
  if (b.err) return b.err;
  const t = b.at.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
  if (!b.kode) return `Sagsdata fra BDOK (hentet ${t}). Gem tegningen som BPLAN, SPLAN eller EKS for at hente revision og dato.`;
  if (!b.row) return `BDOK har ingen række med koden ${b.kode} – tilføj den, så hentes revision og dato.`;
  return `Fra BDOK, hentet ${t}. Låste felter rettes i BDOK.`;
}
async function autoCase(path) {
  caseInfo = null;
  const c = caseFromPath(path); if (!c) { renderProps(); return; }
  caseInfo = Object.assign(c, { locked: new Set(), bdok: null });
  const S = doc.sag, before = JSON.stringify(S);
  if (S.sagsnr !== c.sagsnr) { S.sagsnr = c.sagsnr; S.emne = c.sagsnavn; }   // en anden sag end den forrige tegning
  if (!S.emne) S.emne = c.sagsnavn;
  if (!S.tegnnr) { const k = planKode('', path.split('/').pop()); if (k) S.tegnnr = c.sagsnr + '-' + k; }
  await syncBdok();
  if (caseInfo !== c) return;
  if (JSON.stringify(S) !== before) dirty = true;
  renderMarks(); renderProps();
  const b = c.bdok;
  toast(`Sag ${c.sagsnr} ${c.sagsnavn}${b && b.row ? ` · rev. ${S.rev || '–'} fra BDOK` : b && !b.err ? ' · sagsdata fra BDOK' : ''}`);
}
/* Kommer man tilbage til appen (fx efter at have rettet BDOK i Excel), hentes BDOK igen */
let bdokFocusAt = 0;
window.addEventListener('focus', async () => {
  if (!caseInfo || !pdfDoc || Date.now() - bdokFocusAt < 2000) return;
  bdokFocusAt = Date.now();
  const n = await syncBdok();
  if (n) { dirty = true; Recovery.touch(); renderMarks(); toast(`Tegningshovedet er opdateret fra BDOK${doc.sag.rev ? ` (rev. ${doc.sag.rev})` : ''}.`); }
  if (!sel) renderProps();
});
const cleanName = t => String(t).normalize('NFC').replace(/[\\/:*?"<>|#%&~]/g, '').replace(/\s+/g, ' ').trim();
function planFileName() { const S = doc.sag; return S.tegnnr ? cleanName(S.tegnnr) + '.pdf' : ''; }
/* Forslag til navn i Gem som: tegningsnummeret, i en sag ellers det første ledige af SAGSNR-BPLAN/-SPLAN/-EKS, ellers filens navn.
   Det er kun et forslag – man kan kalde filen hvad som helst. */
async function suggestName(asNew) {
  if (planFileName()) return planFileName();
  const cur = Platform.currentPath;
  if (caseInfo && Platform.isTauri) { const ex = await planExists(caseInfo), k = Object.keys(PLAN_TYPES).find(x => !ex[x]); if (k) return `${caseInfo.sagsnr}-${k}.pdf`; }
  if (asNew && cur) return cur.split('/').pop();
  return baseName() + '_brandplan.pdf';
}
/* Efter Gem som: hedder filen SAGSNR-BPLAN/-SPLAN/-EKS, får tegningen nummeret og BDOK'ens data. Ændrer det hovedet, gemmes der igen. */
async function afterSaveAs(path) {
  const before = JSON.stringify(doc.sag), c = caseFromPath(path);
  if (c && (!caseInfo || caseInfo.root !== c.root)) { await autoCase(path); }
  else if (caseInfo) {
    const k = planKode('', path.split('/').pop());
    if (k && !planKode()) doc.sag.tegnnr = caseInfo.sagsnr + '-' + k;
    await syncBdok(); renderMarks(); renderProps();
  }
  if (JSON.stringify(doc.sag) !== before) {
    try { await Platform.writeFile(path, await buildPdfBytes()); dirty = false; Recovery.clear(); toast('Gemt · tegningshovedet har fået sagens data' + (doc.sag.tegnnr ? ` (${doc.sag.tegnnr})` : '') + '.'); }
    catch (e) { dirty = true; }
  }
}
function saveDir() {
  if (!caseInfo) return undefined;
  const cur = Platform.currentPath || '';
  return cur.includes('/' + DIR_WORK + '/') ? undefined : workDir(caseInfo);
}
async function planExists(c) {
  const ex = {};
  for (const k of Object.keys(PLAN_TYPES)) ex[k] = await Platform.exists(workDir(c) + '/' + c.sagsnr + '-' + k + '.pdf');
  return ex;
}
const kodeOptions = (c, ex) => Object.entries(PLAN_TYPES).map(([k, t]) => [k, `${c.sagsnr}-${k} · ${t.navn}${ex[k] ? ' (findes allerede)' : ''}`]);
/* ---------- Aflevering: revision og dato fra BDOK, afleveringskopi "SAGSNR-KODE rev. B.pdf" ---------- */
/* Dagens udsendelsesmappe i 03 Sendt (ÅÅÅÅ.MM.DD - …), hvis den findes */
async function todaySentDir(c) {
  const d = c.root + '/' + DIR_SENT, list = await Platform.listDir(d) || [], t = today().replace(/-/g, '.');
  const hit = list.filter(e => e.dir && e.name.normalize('NFC').startsWith(t)).map(e => e.name).sort().pop();
  return hit ? d + '/' + hit : null;
}
async function deliverDialog() {
  if (!pdfBytes) return toast('Åbn en tegning først.');
  endEdit();
  if (caseInfo && await syncBdok()) { dirty = true; renderMarks(); }
  const S = doc.sag, c = caseInfo, fromBdok = !!(c && c.bdok && c.bdok.row);
  const sentDir = c ? await todaySentDir(c) : null, cur = Platform.currentPath, inWork = !!(c && Platform.isTauri && cur && cur.includes('/' + DIR_WORK + '/'));
  const md = modal(`<div class="card"><h3>Aflevér ${esc(S.tegnnr || 'tegning')}</h3>
    <p class="muted sm">Laver en afleveringskopi, hvor markeringerne ligger fast på tegningen (intet lag, ingen redigerbare data).${inWork ? ` Arbejdsfilen gemmes, og en kopi af den lægges i ${DIR_WORK} / ${DIR_OLD}.` : ''}</p>
    ${fromBdok ? `<p class="casechip">Rev. <b>${esc(S.rev || '–')}</b> · ${esc(fmtDate(S.revdato) || 'ingen dato')}${S.stade ? ' · ' + esc(S.stade) : ''}<br><span class="muted sm">Fra BDOK. Passer det ikke, så ret BDOK og kom tilbage – appen henter den igen.</span></p>`
      : `<div class="row2">${field('dl-v', 'Revision', S.rev || '-')}${field('dl-d', 'Revisionsdato', S.revdato || today(), 'date')}</div>${c ? `<p class="muted sm warnc">${esc(bdokStatus())}</p>` : ''}`}
    <p class="muted sm">${sentDir ? `Foreslås gemt i <b>${DIR_SENT} / ${esc(sentDir.split('/').pop())}</b>.` : c ? `Foreslås gemt i <b>${DIR_SENT}</b> – opret udsendelsens mappe (ÅÅÅÅ.MM.DD - Beskrivelse) i gem-vinduet.` : 'Filen navngives efter tegningsnummer og revision.'}</p>
    <div class="acts"><button class="btn" id="dl-x">Annullér</button><span style="flex:1"></span><button class="btn primary" id="dl-ok">Aflevér</button></div></div>`);
  md.querySelector('#dl-x').onclick = closeModal;
  md.querySelector('#dl-ok').onclick = async () => {
    if (!fromBdok) { const v = md.querySelector('#dl-v').value.trim() || '-', d = md.querySelector('#dl-d').value || today(); snap(); S.rev = v; S.revdato = d; if (!S.dato || v === '-') S.dato = d; }
    const rev = S.rev || '-';
    closeModal();
    (doc.revs = doc.revs || []).push({ v: rev, dato: S.revdato, sendt: today() });
    renderMarks(); busy('Laver afleveringskopi…');
    try {
      if (inWork) {
        const work = await buildPdfBytes();
        await Platform.writeFile(cur, work); dirty = false; ownFile = true; Recovery.clear();
        const old = workDir(c) + '/' + DIR_OLD;
        if (await Platform.mkdir(old)) await Platform.writeFile(`${old}/${cleanName(S.tegnnr || baseName())}_${rev}.pdf`, work);
      }
      const bytes = await buildPdfBytes({ deliver: true });
      busy(null);
      const name = cleanName(`${S.tegnnr || baseName()} rev. ${rev}`) + '.pdf';
      await offerFile(name, bytes, 'application/pdf', { dir: sentDir || (c ? c.root + '/' + DIR_SENT : undefined) });
      if (dirty) toast('Husk også at gemme arbejdsfilen (⌘S), så revisionen følger med.');
    } catch (e) { console.error(e); toast('Afleveringen fejlede: ' + (e.message || e)); }
    busy(null); renderProps();
  };
}

/* ---------- Ny tegning fra underlag: arkitektens PDF'er samles i ét dokument (SAGSNR-BPLAN m.fl.) ---------- */
async function underlayDialog() {
  if (!Platform.isTauri) return toast('Det kan kun Mac-appen, fordi den skal gemme direkte i sagsmappen.');
  if (dirty && !(await confirmBox('Du har ændringer, der ikke er gemt. Fortsæt alligevel?', 'Fortsæt'))) return;
  const paths = await Platform.openPdfs('Vælg arkitektens tegninger (underlag)'); if (!paths.length) return;
  busy('Læser underlag…');
  const c = caseFromPath(paths[0]), rows = [];
  try {
    for (const p of paths) {
      const bytes = await Platform.readFile(p), d = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
      const stem = p.split('/').pop().replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim();
      for (let i = 0; i < d.numPages; i++) rows.push({ path: p, bytes, page: i, pages: d.numPages, stem, title: stem + (d.numPages > 1 ? ' side ' + (i + 1) : '') });
      d.destroy();
    }
  } catch (e) { busy(null); return toast('Et af underlagene kunne ikke læses som PDF.'); }
  const ex = c ? await planExists(c) : {}, first = Object.keys(PLAN_TYPES).find(k => !ex[k]) || 'BPLAN';
  busy(null);
  const outDir = c ? workDir(c) : paths[0].replace(/\/[^/]*$/, '');
  const scl = SCALES.map(s => `<option value="${s}"${s === 100 ? ' selected' : ''}>1:${s}</option>`).join('');
  const md = modal(`<div class="card wide count"><h3>Ny tegning fra underlag</h3>
    <p class="muted sm">${c ? `Sag <b>${esc(c.sagsnr)} ${esc(c.sagsnavn)}</b>. Sagsdata, revision og dato hentes fra BDOK.` : 'Underlaget ligger ikke i en sagsmappe ("ÅÅMMNNN Navn"), så tegningshovedet får de sagsdata, der står i panelet.'}<br>
    Siderne samles i én PDF med tegningshoved på hver side. Gemmes i <b>${esc(outDir.split('/').slice(-2).join(' / '))}</b>.</p>
    ${c ? selectField('ul-k', 'Dokument', first, kodeOptions(c, ex)) : field('ul-nr', 'Tegn. nr. (filnavn)', (doc.sag.sagsnr || 'SAGSNR') + '-BPLAN')}
    <table class="cnt cntbig"><thead><tr><th style="width:26px"></th><th>Side</th><th>Tegning (titel på siden)</th><th class="n" style="width:90px">Mål</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr><td><input type="checkbox" data-i="${i}" checked aria-label="Medtag"></td><td class="n">${i + 1}</td><td><input class="in" data-t="${i}" value="${esc(r.title)}"><div class="muted sm">${esc(r.stem)}${r.pages > 1 ? ' · side ' + (r.page + 1) : ''}</div></td><td><select data-m="${i}">${scl}</select></td></tr>`).join('')}
    </tbody></table>
    <div class="row2">${selectField('ul-pos', 'Tegningshoved', 'bl', [['bl', 'Nederst til venstre'], ['br', 'Nederst til højre'], ['tr', 'Øverst til højre']])}<div></div></div>
    <p class="muted sm">Siderne kommer i den rækkefølge, de står her. Arkitektens eget tegningshoved sidder typisk nederst til højre, derfor er standarden venstre. Hovedet kan altid trækkes på plads bagefter.</p>
    <div class="acts"><button class="btn" id="ul-x">Annullér</button><span style="flex:1"></span><button class="btn primary" id="ul-ok">Opret tegning</button></div></div>`);
  md.querySelector('#ul-x').onclick = closeModal;
  md.querySelector('#ul-ok').onclick = async () => {
    const pos = md.querySelector('#ul-pos').value, kode = c ? md.querySelector('#ul-k').value : planKode(md.querySelector('#ul-nr').value);
    const nr = c ? `${c.sagsnr}-${kode}` : (md.querySelector('#ul-nr').value.trim() || 'Brandplan');
    const sel = rows.map((r, i) => Object.assign(r, {
      on: md.querySelector(`[data-i="${i}"]`).checked, title: md.querySelector(`[data-t="${i}"]`).value.trim(), den: +md.querySelector(`[data-m="${i}"]`).value })).filter(r => r.on);
    if (!sel.length) return toast('Vælg mindst én side.');
    const name = cleanName(nr) + '.pdf', target = outDir + '/' + name;
    if (await Platform.exists(target)) return toast(`${name} findes allerede i ${outDir.split('/').pop()}. Åbn den, eller omdøb den gamle til "UDGÅET - …" først.`);
    closeModal();
    const keep = { doc, pdfBytes, pdfDoc };
    let pj = null;
    try {
      busy(`Samler ${sel.length} side${sel.length === 1 ? '' : 'r'}…`);
      const L = PDFLib, outPdf = await L.PDFDocument.create(), srcs = new Map();
      for (const r of sel) {
        if (!srcs.has(r.path)) srcs.set(r.path, await L.PDFDocument.load(r.bytes, { ignoreEncryption: true }));
        const [pp] = await outPdf.copyPages(srcs.get(r.path), [r.page]); outPdf.addPage(pp);
      }
      const src = await outPdf.save();
      pj = await pdfjsLib.getDocument({ data: src.slice(0) }).promise;
      const t = PLAN_TYPES[kode];
      const D = Object.assign(freshDoc(), { sag: Object.assign({}, doc.sag, { tegnnr: nr, tegning: t ? t.titel : 'Brandplan', rev: '', revdato: '', stade: '', dato: today(), maal: '' }), tbl: keep.doc.tbl || {}, logo: keep.doc.logo, doors: keep.doc.doors, walkLimit: keep.doc.walkLimit, fileName: name });
      if (c) {
        Object.assign(D.sag, { sagsnr: c.sagsnr, emne: doc.sag.sagsnr === c.sagsnr && doc.sag.emne ? doc.sag.emne : c.sagsnavn });
        busy('Henter sagsdata fra BDOK…');
        const r = await readBdok(c); if (r.data) applyBdokValues(D.sag, r.data, kode);
      }
      const [w, h] = titleSize(), mg = 12 * MM;
      for (let i = 0; i < sel.length; i++) {
        const vp = (await pj.getPage(i + 1)).getViewport({ scale: 1 });
        const tx = pos === 'bl' ? mg : vp.width - w - mg, ty = pos === 'tr' ? mg : vp.height - h - mg;
        D.pages[i] = { marks: [{ t: 'title', key: uid(), x: tx, y: ty }], ptPerM: PPM100 * 100 / sel[i].den, calibBy: 'målestok', tegning: sel[i].title || '' };
      }
      busy('Gemmer…');
      doc = D; pdfBytes = src; pdfDoc = pj;
      try { await Platform.mkdir(outDir); await Platform.writeFile(target, await buildPdfBytes()); }
      finally { doc = keep.doc; pdfBytes = keep.pdfBytes; pdfDoc = keep.pdfDoc; }
    } catch (e) { console.error(e); doc = keep.doc; pdfBytes = keep.pdfBytes; pdfDoc = keep.pdfDoc; busy(null); return toast('Oprettelsen stoppede: ' + (e.message || e)); }
    finally { if (pj) pj.destroy(); }
    busy(null);
    await openPath(target);
    toast(`${name} er oprettet med ${sel.length} side${sel.length === 1 ? '' : 'r'}.`);
  };
}

/* =========================================================================
   Startskærm: vises, når ingen tegning er åbnet (ved opstart og efter "Luk")
   ========================================================================= */
const Recent = {
  KEY: 'brandr.recent',
  list() { try { return JSON.parse(Platform.ls.get(this.KEY) || '[]').filter(x => x && x.path); } catch (e) { return []; } },
  add(path) {
    if (!path || !Platform.isTauri) return;
    const l = this.list().filter(x => x.path !== path);
    l.unshift({ path, name: path.split('/').pop(), at: Date.now() });
    Platform.ls.set(this.KEY, JSON.stringify(l.slice(0, 8)));
  },
  remove(path) { Platform.ls.set(this.KEY, JSON.stringify(this.list().filter(x => x.path !== path))); },
};
function showStart(on = true) {
  $('#empty').hidden = !on;
  document.body.classList.toggle('nodoc', on);
  if (on) renderStart();
}
async function renderStart() {
  const box = $('#stRecent'); if (!box) return;
  const items = Recent.list();
  if (!Platform.isTauri || !items.length) { box.hidden = true; return; }
  const ok = [];
  for (const r of items) if (await Platform.exists(r.path)) ok.push(r);
  if (!ok.length) { box.hidden = true; return; }
  const when = t => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? 'i dag ' + d.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('da-DK', { day: 'numeric', month: 'short' }); };
  box.innerHTML = `<h4>Seneste</h4>${ok.map(r => `<button class="st-rec" data-p="${esc(r.path)}" title="${esc(r.path)}"><b>${esc(r.name)}</b><span>${esc(r.path.split('/').slice(-3, -1).join(' / '))}</span><em>${esc(when(r.at))}</em></button>`).join('')}`;
  box.hidden = false;
  box.querySelectorAll('.st-rec').forEach(b => b.onclick = () => openPath(b.dataset.p));
}
/* Åbn sagens tegninger (BPLAN, SPLAN, EKS) i 04 Arbejdsmappe, som ikke allerede er åbne */
async function openCaseDrawings(c) {
  if (!c || !Platform.isTauri) return;
  const dir = c.root + '/' + DIR_WORK, items = await Platform.listDir(dir);
  if (!items) return toast(`Mappen ${DIR_WORK} findes ikke i sagen endnu.`);
  const pdfs = items.filter(e => !e.dir && /\.pdf$/i.test(e.name) && planKode('', e.name)).map(e => dir + '/' + e.name).sort((a, b) => a.localeCompare(b, 'da'));
  const todo = pdfs.filter(p => !Tabs.byPath(p));
  if (!pdfs.length) return toast(`Der er ingen tegninger (BPLAN, SPLAN, EKS) i ${DIR_WORK}.`);
  if (!todo.length) return toast('Alle sagens tegninger er allerede åbne.');
  if (todo.length > 12 && !(await confirmBox(`Åbn ${todo.length} tegninger fra ${DIR_WORK}?`, 'Åbn alle'))) return;
  for (const p of todo) await openPath(p);
  toast(`Åbnede ${todo.length} tegning${todo.length === 1 ? '' : 'er'} fra sag ${c.sagsnr}.`);
}
async function openPath(path) {
  if (!(await Platform.exists(path))) { Recent.remove(path); renderStart(); return toast('Filen findes ikke længere.'); }
  const open = Tabs.byPath(path); if (open) { await Tabs.switchTo(open); return; }
  const name = path.split('/').pop(), prevTab = Tabs.current, made = await Tabs.openNew();
  busy(`Åbner ${name}…`);
  try { const bytes = await Platform.readFile(path); Platform.setCurrent(path); await openPdfBytes(bytes, name); showStart(false); await autoCase(path); Recent.add(path); }
  catch (e) { console.error(e); toast('Filen kunne ikke åbnes som PDF.'); if (made) await Tabs.undoNew(prevTab); }
  busy(null); Tabs.render();
}
/* Luk den aktive fane (sidste fane: tilbage til startskærmen) */
async function closeDrawing() { await Tabs.close(); }
/* Ny tom tegning: et blankt ark i valgt format og målestok, klar til at tegne på */
const PAPER = { A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841], A0: [841, 1189] };
async function newBlankDialog() {
  const md = modal(`<form class="card" id="nbForm"><h3>Ny tom tegning</h3>
    <div class="row2"><label class="f"><span>Format</span><select id="nb-f">${Object.keys(PAPER).map(k => `<option${k === 'A3' ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
    <label class="f"><span>Retning</span><select id="nb-o"><option value="l" selected>Liggende</option><option value="p">Stående</option></select></label></div>
    <div class="row2"><label class="f"><span>Målestok</span><select id="nb-s">${[50, 100, 200, 500].map(d => `<option value="${d}"${d === 100 ? ' selected' : ''}>1:${d}</option>`).join('')}</select></label>
    <label class="f"><span>Sider</span><input id="nb-n" type="number" min="1" max="50" value="1"></label></div>
    <label class="chk"><input type="checkbox" id="nb-t" checked> Med tegningshoved nederst til højre</label>
    <p class="muted sm">Fx til en principskitse, en situationsplan eller en tegning, du sætter et billede ind på senere.</p>
    <div class="acts"><button type="button" class="btn" id="nb-x">Annullér</button><button class="btn primary">Opret</button></div></form>`);
  md.querySelector('#nb-x').onclick = closeModal;
  md.querySelector('#nbForm').onsubmit = async e => {
    e.preventDefault();
    const f = PAPER[$('#nb-f').value], land = $('#nb-o').value === 'l', den = +$('#nb-s').value, n = Math.max(1, Math.min(50, parseInt($('#nb-n').value) || 1)), withTitle = $('#nb-t').checked;
    const W = (land ? f[1] : f[0]) * MM, H = (land ? f[0] : f[1]) * MM;
    closeModal(); busy('Opretter…');
    try {
      const L = PDFLib, d = await L.PDFDocument.create();
      d.setTitle('Brandplan'); d.setCreator('Brandr Brandplan');
      for (let i = 0; i < n; i++) d.addPage([W, H]);
      const bytes = await d.save();
      await Tabs.openNew();   // ny fane, hvis der allerede er en tegning åben
      Platform.setDropped();
      const fmtName = Object.keys(PAPER).find(k => PAPER[k] === f), name = `Ny brandplan ${fmtName}.pdf`;
      await openPdfBytes(bytes, name, { dirty: true });
      caseInfo = null;
      for (let i = 0; i < n; i++) { const p = doc.pages[i] || (doc.pages[i] = { marks: [], ptPerM: null }); p.ptPerM = PPM100 * 100 / den; p.calibBy = 'målestok'; }
      if (withTitle) { const [w, h] = titleSize(); pg().marks.push({ t: 'title', key: uid(), x: W - w - 12 * MM, y: H - h - 12 * MM }); }
      dirty = true; Recovery.touch(); showStart(false); refresh(); fitPage();
      toast(`Ny tegning i ${fmtName}, 1:${den}. Gem med ⌘S.`);
    } catch (err) { console.error(err); toast('Tegningen kunne ikke oprettes.'); }
    busy(null);
  };
}

/* =========================================================================
   Boot
   ========================================================================= */
async function boot() {
  if (window.pdfjsLib && !window.pdfjsWorker && window.BRANDR_WORKER) pdfjsLib.GlobalWorkerOptions.workerSrc = window.BRANDR_WORKER;
  $('#defs').innerHTML = symDefs();
  buildLeft();
  $('#lib').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'btnAddSym') return addSymbolFlow();
    if (b.id === 'btnLib') return libraryDialog();
    if (b.classList.contains('sym-item')) {
      const s = SYMBYID[b.dataset.id];
      if (e.altKey && s && s.custom) return addSymbolFlow(s);
      lastSym = b.dataset.id; setTool('sym', b.dataset.id);
    }
    else if (b.dataset.tool === 'line') { lastLine = b.dataset.arg; setTool('line', b.dataset.arg); }
    else if (b.dataset.tool === 'area') setTool('area', b.dataset.arg);
    else if (OWN_TYPES.includes(b.dataset.tool)) setTool(b.dataset.tool, b.dataset.arg);   // egne signaturer
    else if (b.dataset.tool === 'kurve') { setTool('kurve', b.dataset.arg); kurveScaleCheck(); }
  });
  $('#symSearch').addEventListener('input', e => filterLib(e.target.value));
  document.querySelectorAll('.tools [data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool, b.dataset.arg)));
  $('#btnImage').addEventListener('click', insertImageFlow);
  $('#btnCount').addEventListener('click', () => { if (pdfDoc) countDialog(); else toast('Åbn en tegning først.'); });
  document.querySelectorAll('.vbar [data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool, b.dataset.arg)));
  $('#vFit').onclick = () => page && fitPage();
  $('#vCount').onclick = () => { if (pdfDoc) countDialog(); else toast('Åbn en tegning først.'); };
  $('#vDel').onclick = () => { const m = findMark(sel); if (m && VIEW_EDIT.includes(m.t)) delSel(); };
  $('#btnMode').onclick = () => setViewer(!viewer, true);
  if (COARSE) document.body.classList.add('touch');
  { let pref = null; try { pref = localStorage.getItem('brandr.mode'); } catch (e) {}
    const touchOnly = COARSE && !(window.matchMedia && matchMedia('(any-pointer: fine)').matches);
    setViewer(pref ? pref === 'kontrol' : touchOnly, false); }
  $('#btnOpen').onclick = openPdfFlow; $('#btnOpen2').onclick = openPdfFlow; $('#btnNew2').onclick = newBlankDialog;
  $('#btnHome').onclick = closeDrawing;
  { const dz = $('#stDrop .st-dz'); dz.onclick = openPdfFlow; dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPdfFlow(); } }; }
  $('#btnDeliver').onclick = deliverDialog;
  $('#btnSaml2').onclick = samlDialog;
  if (Platform.isTauri) { $('#btnUnderlay2').hidden = false; $('#btnUnderlay2').onclick = underlayDialog; }
  $('#btnExport').onclick = () => exportPdf(false);
  if (Platform.isTauri) {
    $('#btnExport').textContent = 'Gem'; $('#btnExport').title = 'Gem i den åbne fil (⌘S). Første gang vælges hvor.'; document.body.classList.add('tauri');
    const sa = document.createElement('button'); sa.className = 'btn hide-narrow'; sa.id = 'btnSaveAs'; sa.textContent = 'Gem som…'; sa.title = 'Gem som ny fil (⇧⌘S)';
    sa.onclick = () => exportPdf(true); $('#btnExport').before(sa);
  }
  $('#btnUndo').onclick = undo; $('#btnRedo').onclick = redo; $('#btnHelp').onclick = helpDialog;
  $('#btnPrev').onclick = () => gotoPage(pageNo - 1); $('#btnNext').onclick = () => gotoPage(pageNo + 1);
  $('#zIn').onclick = () => applyZoom(zoom * 1.25); $('#zOut').onclick = () => applyZoom(zoom / 1.25); $('#zFit').onclick = fitPage;
  $('#tglLeft').onclick = () => document.body.classList.toggle('show-left');
  $('#tglRight').onclick = () => document.body.classList.toggle('show-right');
  $('#stVer').textContent = APPV + (Platform.isTauri ? ' · Mac-app' : ' · webudgave');
  stage.addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('drop'); });
  stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
  stage.addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f && /pdf/i.test(f.type + f.name)) loadDroppedPdf(f); else if (f && page && /^image\/(png|jpe?g)$/i.test(f.type)) pasteImageFile(f, toPage(e.clientX, e.clientY)); else if (f && /svg/i.test(f.type + f.name)) toast('Brug «Nyt symbol» under Brandr-symboler for at importere SVG.'); });
  window.addEventListener('beforeunload', e => { if (Tabs.anyDirty()) { Recovery.saveNow(); e.preventDefault(); e.returnValue = ''; } });
  guardWindowClose();
  $('#btnKeys').onclick = shortcutsDialog;
  $('#pageInfo').onclick = () => pdfDoc && pagesDialog();
  $('#btnThumbs').onclick = () => Sider.toggle();
  setTool('select');
  if (!window.pdfjsLib || !window.PDFLib) { showStart(true); $('#emptyMsg').textContent = 'PDF-bibliotekerne kunne ikke indlæses. Tjek netforbindelsen og genindlæs siden.'; return; }
  await loadLib().catch(e => console.warn(e));
  Tabs.init(); doorPresetList();
  Sider.init();
  Recovery.start();
  const restored = await Recovery.offer().catch(e => { console.warn(e); return false; });
  if (!restored) showStart(true);
  Updater.start();
  OpenWith.start();
}
/* Mac-appen: PDF'er åbnet fra Finder («Åbn med», dobbeltklik når Brandplan er standard, træk til Dock-ikonet).
   Rust-siden lægger stierne i kø og sender «brandr-open»; vi henter køen ved start og ved hver besked. */
const OpenWith = {
  busy: false,
  async start() {
    const T = window.__TAURI__;
    if (!Platform.isTauri || !T || !T.core || !T.core.invoke || !T.event || !T.event.listen) return;
    try { await T.event.listen('brandr-open', () => this.pull()); } catch (e) { console.warn(e); }
    this.pull();
  },
  async pull() {
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      do {
        this.again = false;
        const ps = await window.__TAURI__.core.invoke('take_opened_files').catch(() => []);
        for (const p of ps || []) {
          if (!/\.pdf$/i.test(p)) { toast('Kun PDF-filer kan åbnes.'); continue; }
          if (!(await Platform.exists(p))) { toast('Filen kan ikke åbnes herfra. Åbn den med ⌘O.'); continue; }
          await openPath(p);
        }
      } while (this.again);
    } finally { this.busy = false; }
  },
};
/* Mac-appen: spørg, før vinduet lukkes med ikke-gemte ændringer */
async function guardWindowClose() {
  const T = window.__TAURI__;
  const W = T && T.window && (T.window.getCurrentWindow ? T.window.getCurrentWindow() : T.window.appWindow);
  if (!Platform.isTauri || !W || !W.onCloseRequested) return;
  try {
    await W.onCloseRequested(async ev => {
      if (!Tabs.anyDirty()) return;
      ev.preventDefault();
      await Recovery.saveNow();
      const n = Tabs.count > 1 ? ' i en eller flere faner' : '';
      if (await confirmBox('Du har ændringer' + n + ', der ikke er gemt. Luk alligevel? (Arbejdet tilbydes gendannet næste gang, programmet åbnes.)', 'Luk uden at gemme')) { dirty = false; await W.destroy(); }
    });
  } catch (e) { console.warn(e); }
}
boot();
