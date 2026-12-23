'use strict';
/* =========================================================================
   Sammenlæg PDF'er og Samkopi (0.23)
   Sammenlæg: flere PDF'er bliver til én (siderne efter hinanden).
   Samkopi: flere tegninger lægges oven på hinanden på samme ark, hver i sin farve.
   ========================================================================= */

/* Redigerbare Brandr-data i en PDF, uden at åbne den. Returnerer { bytes, n, state } */
async function readPdfInfo(bytes) {
  const d = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise; let state = null, n = d.numPages;
  try {
    const att = await d.getAttachments();
    if (att && att['brandr-data.json']) {
      state = JSON.parse(new TextDecoder().decode(att['brandr-data.json'].content));
      if (att['brandr-original.pdf']) bytes = new Uint8Array(att['brandr-original.pdf'].content);
    }
  } catch (e) { console.warn(e); }
  if (state) { const t = state.sag && state.sag.maal; if (t) { state.pages = Array.from({ length: n }, (_, i) => state.pages[i] || { marks: [], ptPerM: null }); state.pages.forEach(p => { if (!p.maal) p.maal = t; }); state.sag.maal = ''; } }
  d.destroy();
  return { bytes, n, state };
}
/* Dørnumre fra 4 og op er tegningens egne. Betyder nr. 4 noget forskelligt i to filer, får den ene et nyt nummer. */
function mergeDoors(target, src, pages) {
  const map = {};
  pages.forEach(p => p && p.marks.forEach(m => {
    if (m.t !== 'sym' || m.id !== 's03' || !(+m.label > 3)) return;
    const n = String(m.label), txt = (src && src[n]) || '';
    if (!(n in map)) {
      if (!txt || target[n] === txt) map[n] = n;
      else if (!target[n]) { target[n] = txt; map[n] = n; }
      else {
        let k = Object.keys(target).find(x => target[x] === txt);
        if (!k) { k = String(Math.max(3, ...Object.keys(target).map(Number)) + 1); target[k] = txt; }
        map[n] = k;
      }
    }
    m.label = map[n];
  }));
}

async function samlDialog() {
  const files = [];
  const add = async () => {
    const got = await pickPdfs("Vælg de PDF'er, der skal sammenlægges"); if (!got.length) return;
    busy("Læser PDF'er…");
    for (const f of got) { try { files.push(Object.assign({ name: f.name }, await readPdfInfo(f.bytes))); } catch (e) { toast(`${f.name} kunne ikke læses som PDF.`); } }
    busy(null);
  };
  await add(); if (!files.length) return;
  const md = modal(''), nice = n => esc(n.replace(/\.pdf$/i, ''));
  const draw = () => {
    const N = files.reduce((a, f) => a + f.n, 0);
    md.innerHTML = `<div class="card wide"><h3>Sammenlæg PDF'er</h3>
      <p class="muted sm">Siderne lægges efter hinanden i denne rækkefølge i en ny tegning. De oprindelige filer ændres ikke. Brandr-markeringer og målestok følger med.</p>
      <div class="mlist">${files.map((f, i) => `<div class="mrow"><span>${i + 1}. ${nice(f.name)} <span class="muted sm">· ${f.n} side${f.n === 1 ? '' : 'r'}${f.state ? ' · med markeringer' : ''}</span></span>
        <button class="ib" data-up="${i}" ${i ? '' : 'disabled'} title="Flyt op" aria-label="Flyt op">↑</button><button class="ib" data-dn="${i}" ${i < files.length - 1 ? '' : 'disabled'} title="Flyt ned" aria-label="Flyt ned">↓</button><button class="ib" data-rm="${i}" title="Fjern" aria-label="Fjern">×</button></div>`).join('')}</div>
      <div class="acts"><button class="btn" id="sm-add">Tilføj flere…</button></div>
      ${field('sm-name', 'Navn på den nye fil', md.dataset.name || 'Samlet')}
      <div class="acts"><button class="btn" id="sm-x">Annullér</button><span style="flex:1"></span><button class="btn primary" id="sm-ok" ${files.length ? '' : 'disabled'}>Sammenlæg ${N} side${N === 1 ? '' : 'r'}</button></div></div>`;
    const q = s => md.querySelector(s);
    q('#sm-name').oninput = e => { md.dataset.name = e.target.value; };
    md.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const i = +b.dataset.up; [files[i - 1], files[i]] = [files[i], files[i - 1]]; draw(); });
    md.querySelectorAll('[data-dn]').forEach(b => b.onclick = () => { const i = +b.dataset.dn; [files[i + 1], files[i]] = [files[i], files[i + 1]]; draw(); });
    md.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { files.splice(+b.dataset.rm, 1); draw(); });
    q('#sm-add').onclick = async () => { await add(); draw(); };
    q('#sm-x').onclick = () => { delete md.dataset.name; closeModal(); };
    q('#sm-ok').onclick = () => { const name = (md.dataset.name || 'Samlet').trim() || 'Samlet'; delete md.dataset.name; closeModal(); samlPdfs(files, name.replace(/\.pdf$/i, '') + '.pdf'); };
  };
  draw();
}
async function samlPdfs(files, name) {
  busy("Sammenlægger PDF'er…"); const prevTab = Tabs.current; let made = false;
  try {
    const L = PDFLib, out = await L.PDFDocument.create(), pages = [], syms = [];
    const base = files.find(f => f.state), st = Object.assign(freshDoc(), base ? clone(Object.assign({}, base.state, { images: undefined })) : {});
    const doors = Object.assign({}, st.doors);
    for (const f of files) {
      const d = await L.PDFDocument.load(f.bytes, { ignoreEncryption: true }); stripBrandr(d, L);
      (await out.copyPages(d, d.getPageIndices())).forEach(p => out.addPage(p));
      const pp = Array.from({ length: f.n }, (_, i) => clone((f.state && f.state.pages[i]) || { marks: [], ptPerM: null }));
      if (f.state) { mergeDoors(doors, f.state.doors, pp); takeImgs(Object.assign({}, f.state)); (f.state.customSyms || []).forEach(s => { if (!syms.some(x => x.id === s.id)) syms.push(s); }); }
      pages.push(...pp);
    }
    const bytes = await out.save();
    made = await Tabs.openNew(); Platform.setDropped(); caseInfo = null;
    await openPdfBytes(bytes, name, { restore: Object.assign(st, { pages, doors, customSyms: syms }), dirty: true });
    dirty = true; Recovery.touch(); showStart(false); refresh();
    toast(`${files.length} PDF'er er lagt sammen til ${pages.length} sider. Gem med ⌘S.`);
  } catch (e) { console.error(e); toast('Sammenlægningen fejlede: ' + (e.message || e)); if (made) await Tabs.undoNew(prevTab); }
  busy(null); Tabs.render();
}

/* ---------- Samkopi ---------- */
const SAM_COL = [['', 'Tegningens egne farver'], ['#000000', 'Sort'], ['#8a8a8a', 'Grå'], ['#d01010', 'Rød'], ['#1457d0', 'Blå'], ['#0a8a3c', 'Grøn'], ['#c8187d', 'Magenta'], ['#d97800', 'Orange'], ['#7a3cc8', 'Lilla']];
async function samkopiDialog() {
  const rows = [], COLS = ['#8a8a8a', '#d01010', '#1457d0', '#0a8a3c', '#c8187d', '#d97800', '#7a3cc8'];
  if (pdfDoc) rows.push({ name: (doc.fileName || 'Den åbne tegning'), bytes: pdfBytes, n: pdfDoc.numPages, side: pageNo + 1, col: COLS[0], own: true });
  const add = async () => {
    const got = await pickPdfs('Vælg de tegninger, der skal lægges ovenpå (fx VVS, el, ventilation)'); if (!got.length) return;
    busy('Læser tegninger…');
    for (const f of got) { try { const r = await readPdfInfo(f.bytes); rows.push({ name: f.name, bytes: r.bytes, n: r.n, side: 1, col: COLS[rows.length % COLS.length] }); } catch (e) { toast(`${f.name} kunne ikke læses som PDF.`); } }
    busy(null);
  };
  await add(); if (rows.length < (pdfDoc ? 2 : 1)) return;
  const md = modal('');
  let fit = false;
  const draw = () => {
    md.innerHTML = `<div class="card wide"><h3>Samkopi</h3>
      <p class="muted sm">Tegningerne lægges oven på hinanden på ét ark, hver i sin farve. Den øverste på listen bestemmer arkets størrelse og målestok. Der laves en ny tegning; de oprindelige filer ændres ikke.</p>
      <div class="mlist">${rows.map((f, i) => `<div class="mrow sam"><span>${i ? '' : '<b>Grundlag:</b> '}${esc(f.name.replace(/\.pdf$/i, ''))}</span>
        <label class="sm">Side <input type="number" data-s="${i}" min="1" max="${f.n}" value="${f.side}" ${f.n < 2 ? 'disabled' : ''} aria-label="Side"></label>
        <select data-c="${i}" aria-label="Farve" style="border-left:8px solid ${f.col || 'transparent'}">${SAM_COL.map(([v, t]) => `<option value="${v}" ${v === f.col ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <button class="ib" data-rm="${i}" title="Fjern" aria-label="Fjern">×</button></div>`).join('')}</div>
      <div class="acts"><button class="btn" id="sk-add">Tilføj flere…</button></div>
      <label class="chk"><input type="checkbox" id="sk-fit" ${fit ? 'checked' : ''}> Tilpas arkene til samme størrelse (brug den, hvis samme tegning er printet i forskellige formater)</label>
      <div class="acts"><button class="btn" id="sk-x">Annullér</button><span style="flex:1"></span><button class="btn primary" id="sk-ok" ${rows.length > 1 ? '' : 'disabled'}>Lav samkopi</button></div></div>`;
    md.querySelectorAll('[data-s]').forEach(x => x.onchange = () => { const f = rows[x.dataset.s]; f.side = Math.min(f.n, Math.max(1, Math.round(+x.value) || 1)); x.value = f.side; });
    md.querySelectorAll('[data-c]').forEach(x => x.onchange = () => { rows[x.dataset.c].col = x.value; draw(); });
    md.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { rows.splice(+b.dataset.rm, 1); draw(); });
    md.querySelector('#sk-fit').onchange = e => { fit = e.target.checked; };
    md.querySelector('#sk-add').onclick = async () => { await add(); draw(); };
    md.querySelector('#sk-x').onclick = closeModal;
    md.querySelector('#sk-ok').onclick = () => { closeModal(); lavSamkopi(rows, fit); };
  };
  draw();
}
/* sidens synlige ark, rettet op efter /Rotate: størrelse og matrix fra PDF'ens koordinater til arket (0,0 nederst til venstre) */
function uprightPage(pp) {
  const c = pp.getCropBox(), l = c.x, b = c.y, r = c.x + c.width, t = c.y + c.height, rot = ((pp.getRotation().angle % 360) + 360) % 360;
  const M = { 0: [1, 0, 0, 1, -l, -b], 90: [0, -1, 1, 0, -b, r], 180: [-1, 0, 0, -1, r, t], 270: [0, 1, -1, 0, t, -l] }[rot] || [1, 0, 0, 1, -l, -b];
  return { W: rot % 180 ? c.height : c.width, H: rot % 180 ? c.width : c.height, box: { left: l, bottom: b, right: r, top: t }, M };
}
async function lavSamkopi(rows, fit) {
  busy('Laver samkopi…'); const prevTab = Tabs.current; let made = false;
  try {
    const L = PDFLib, PN = n => L.PDFName.of(n), out = await L.PDFDocument.create(), cx = out.context, cache = new Map(), sizes = [];
    let pg0, W, H; const own = rows[0].own ? pageData(rows[0].side - 1) : null; if (own) delete own.sh;   // samkopien har sine egne farver
    const sag = clone(doc.sag);
    const gs = o => cx.register(cx.obj(Object.assign({ Type: 'ExtGState' }, o))), MUL = gs({ BM: 'Multiply' }), SCR = gs({ BM: 'Screen' }), SAT = gs({ BM: 'Saturation' });
    const rgb = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
    for (let i = 0; i < rows.length; i++) {
      const f = rows[i];
      if (!cache.has(f.bytes)) { const d = await L.PDFDocument.load(f.bytes, { ignoreEncryption: true }); if (f.own) stripBrandr(d, L); cache.set(f.bytes, d); }
      const src = cache.get(f.bytes).getPages()[f.side - 1], U = uprightPage(src), em = await out.embedPage(src, U.box, U.M);
      await em.embed();
      sizes.push([U.W, U.H]);
      if (!i) { W = U.W; H = U.H; pg0 = out.addPage([W, H]); }
      // gennemsigtighedsgruppe: hvidt ark + tegning, gjort farveløs og derefter tonet (sort → farven, hvid forbliver hvid)
      const rect = `0 0 ${U.W.toFixed(3)} ${U.H.toFixed(3)} re f`;
      const body = `1 1 1 rg ${rect}\nq /P Do Q\n` + (f.col ? `q /T gs 0.5 0.5 0.5 rg ${rect} Q\nq /S gs ${rgb(f.col)} rg ${rect} Q\n` : '');
      const grp = cx.register(cx.flateStream(body, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, U.W, U.H], Group: { S: 'Transparency', CS: 'DeviceRGB', I: true }, Resources: { XObject: { P: em.ref }, ExtGState: { S: SCR, T: SAT } } }));
      const nX = pg0.node.newXObject('Sam', grp), nG = pg0.node.newExtGState('Mul', MUL);
      const k = fit ? Math.min(W / U.W, H / U.H) : 1;   // samme skala; arkene lægges fra øverste venstre hjørne
      pg0.pushOperators(L.pushGraphicsState(), L.setGraphicsState(nG), L.concatTransformationMatrix(k, 0, 0, k, 0, H - U.H * k), L.drawObject(nX), L.popGraphicsState());
    }
    const bytes = await out.save();
    made = await Tabs.openNew(); Platform.setDropped(); caseInfo = null;
    const st = Object.assign(freshDoc(), { sag, pages: [own || { marks: [], ptPerM: null }] });
    await openPdfBytes(bytes, 'Samkopi.pdf', { restore: st, dirty: true });
    // farveforklaring som almindelige, flytbare tekster
    const mm = own ? 6 : 6; let y = 8 * MM;
    rows.forEach(f => { pg().marks.push({ t: 'text', key: uid(), x: 8 * MM, y, text: `${f.name.replace(/\.pdf$/i, '')}${f.n > 1 ? ', side ' + f.side : ''}`, st: Object.assign(newSt('text'), { tc: f.col || '#000000', ts: 3, fb: true, fc: '#ffffff' }) }); y += mm * MM; });
    dirty = true; Recovery.touch(); showStart(false); refresh();
    const odd = !fit && sizes.some(s => Math.abs(s[0] - W) > 3 || Math.abs(s[1] - H) > 3);
    toast(odd ? 'Samkopien er lavet, men arkene har forskellig størrelse. Tjek, at tegningerne ligger rigtigt oven på hinanden.' : `Samkopi af ${rows.length} tegninger er lavet. Tjek, at de ligger rigtigt, og gem med ⌘S.`);
  } catch (e) { console.error(e); toast('Samkopien kunne ikke laves: ' + (e.message || e)); if (made) await Tabs.undoNew(prevTab); }
  busy(null); Tabs.render();
}
