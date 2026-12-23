'use strict';
/* =========================================================================
   Sider (0.17): sidebjælke med miniaturer (klik, træk for at flytte, fjern),
   flet åbne tegninger til én, skift grundlag (arkitektens nye tegninger under
   de eksisterende markeringer) og justér placeringen med to punkter.
   Bruger app.js' globale tilstand (pdfBytes, pdfDoc, doc, pageNo …).
   ========================================================================= */

/* Byg den åbne tegning om af sider fra flere PDF'er. parts: [{ bytes (udeladt = den åbne fil), i, data }].
   Brandr-laget fjernes fra kilderne; markeringerne tages fra data (sidens tilstand). */
async function rebuildPages(parts, opts = {}) {
  const L = PDFLib, out = await L.PDFDocument.create(), cache = new Map();
  for (const p of parts) {
    const src = p.bytes || pdfBytes;
    if (!cache.has(src)) { const d = await L.PDFDocument.load(src, { ignoreEncryption: true }); stripBrandr(d, L); cache.set(src, d); }
    const [pp] = await out.copyPages(cache.get(src), [p.i]); out.addPage(pp);
  }
  const bytes = await out.save();
  const state = JSON.parse(JSON.stringify(Object.assign({}, doc, opts.doc || {}, { pages: parts.map(p => p.data || { marks: [], ptPerM: null }) })));
  const keepCase = caseInfo, own = ownFile, z = zoom;
  await openPdfBytes(bytes, doc.fileName, { restore: state, dirty: true, page: opts.page || 0, own });
  caseInfo = keepCase; dirty = true; Recovery.touch();
  if (opts.keepZoom) applyZoom(z);
  refresh();
}
const clone = o => JSON.parse(JSON.stringify(o));
const pageData = i => clone(doc.pages[i] || { marks: [], ptPerM: null });

/* Vælg PDF'er – Mac-appen med stier, browseren med et filvindue. Returnerer [{ name, bytes }] */
async function pickPdfs(title) {
  if (Platform.isTauri) {
    const paths = await Platform.openPdfs(title);
    const out = [];
    for (const p of paths) out.push({ name: p.split('/').pop(), path: p, bytes: await Platform.readFile(p) });
    return out;
  }
  return new Promise(res => {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/pdf,.pdf', multiple: true });
    inp.onchange = async () => { const out = []; for (const f of inp.files) out.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }); res(out); };
    inp.click();
  });
}

/* ---------- Sidebjælken ---------- */
const Sider = (() => {
  const el = () => document.getElementById('thumbs');
  let open = false, gen = 0, forDoc = null, forN = 0, drag = null, markTimer = 0;
  try { open = localStorage.getItem('brandr.thumbs') === '1'; } catch (e) { }
  const title = i => { const p = doc.pages[i]; return (p && p.tegning) || ''; };
  function toggle(on = !open) {
    open = on; try { localStorage.setItem('brandr.thumbs', on ? '1' : '0'); } catch (e) { }
    document.body.classList.toggle('thumbs', on);
    el().hidden = !on; forDoc = null;
    const b = document.getElementById('btnThumbs'); if (b) b.classList.toggle('on', on);
    refreshNow();
    if (page) setTimeout(() => { applyZoom(zoom); scheduleDetail(); }, 0);
  }
  function marksSVG(i, W, H) {
    const p = doc.pages[i]; if (!p || !p.marks.length) return '';
    let s = ''; try { s = p.marks.map(m => prims(m, p).map(primSVG).join('')).join(''); } catch (e) { }
    s = s.replace(/id="hc/g, `id="th${i}hc`).replace(/url\(#hc/g, `url(#th${i}hc`);   // skraveringens klip må ikke låne id'er fra tegnebordet
    return `<svg class="thm" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
  }
  async function build() {
    const box = el(), my = ++gen;
    forDoc = pdfDoc; forN = pdfDoc ? pdfDoc.numPages : 0;
    if (!pdfDoc) { box.innerHTML = '<p class="muted sm">Ingen tegning.</p>'; return; }
    const N = pdfDoc.numPages;
    box.innerHTML = `<div class="thh"><b>Sider</b><span class="muted sm">${N}</span><span style="flex:1"></span>
      <button class="ib" id="thMenu" title="Flere handlinger" aria-label="Flere handlinger">⋯</button></div>
      <div class="thl">${Array.from({ length: N }, (_, i) => `<div class="th${i === pageNo ? ' cur' : ''}${doc.pages[i] && doc.pages[i].sh ? ' sh' : ''}" data-i="${i}" role="button" tabindex="0" title="Side ${i + 1}. Klik for at vise, træk for at flytte.">
        <div class="thb"><canvas width="1" height="1"></canvas></div>
        <div class="thn" title="Dobbeltklik for at skrive sidens titel (fx Kælder)"><span>${i + 1}</span><em>${esc(title(i)) || '<i class="muted">Titel…</i>'}</em></div>
        ${N > 1 ? `<button class="thx" data-x="${i}" title="Fjern siden" aria-label="Fjern side ${i + 1}">×</button>` : ''}</div>`).join('')}</div>`;
    box.querySelector('#thMenu').onclick = e => menu(e.currentTarget);
    box.querySelectorAll('.th').forEach(t => {
      t.addEventListener('pointerdown', down);
      t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); gotoPage(+t.dataset.i); } });
    });
    box.querySelectorAll('.thx').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); removePage(+b.dataset.x); }));
    box.querySelectorAll('.th').forEach(t => t.addEventListener('dblclick', e => {   // dobbeltklik på titlen (pointeren er fanget af .th, så målet er altid .th)
      const n = t.querySelector('.thn'), r = n.getBoundingClientRect();
      if (e.clientY >= r.top - 2) { e.stopPropagation(); editTitle(+t.dataset.i); }
    }));
    // miniaturer én ad gangen
    for (let i = 0; i < N; i++) {
      if (my !== gen || pdfDoc !== forDoc) return;
      try {
        const p = await pdfDoc.getPage(i + 1), v0 = p.getViewport({ scale: 1 }), s = 116 / v0.width, vp = p.getViewport({ scale: s * Math.min(2, dpr) });
        const t = box.querySelector(`.th[data-i="${i}"] .thb`); if (!t || my !== gen) return;
        const cv = t.querySelector('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
        await p.render(Object.assign({ canvasContext: ctx, viewport: vp }, renderOpts)).promise;
        t.style.aspectRatio = `${v0.width} / ${v0.height}`; t.dataset.w = v0.width; t.dataset.h = v0.height;
        t.insertAdjacentHTML('beforeend', marksSVG(i, v0.width, v0.height));
      } catch (e) { }
    }
  }
  /* sidens titel (står i tegningshovedet på den side) */
  function editTitle(i) {
    const n = el().querySelector(`.th[data-i="${i}"] .thn em`); if (!n) return;
    const inp = Object.assign(document.createElement('input'), { className: 'in thin', value: title(i), placeholder: 'fx Stueetage' });
    n.replaceWith(inp); inp.focus(); inp.select();
    let done = false;
    const save = ok => {
      if (done) return; done = true;
      if (ok && inp.value.trim() !== title(i)) { snap(); if (!doc.pages[i]) doc.pages[i] = { marks: [], ptPerM: null }; doc.pages[i].tegning = inp.value.trim(); dirty = true; Recovery.touch(); renderMarks(); if (!sel) renderProps(); }
      forDoc = null; refreshNow();
    };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') save(true); if (e.key === 'Escape') save(false); });
    inp.addEventListener('pointerdown', e => e.stopPropagation());
    inp.addEventListener('blur', () => save(true));
  }
  function updateMarks(i) {
    const t = el().querySelector(`.th[data-i="${i}"] .thb`); if (!t || !t.dataset.w) return;
    const old = t.querySelector('.thm'); if (old) old.remove();
    t.insertAdjacentHTML('beforeend', marksSVG(i, +t.dataset.w, +t.dataset.h));
    const n = el().querySelector(`.th[data-i="${i}"] em`); if (n) n.innerHTML = esc(title(i)) || '<i class="muted">Titel…</i>';
  }
  function refreshNow() {
    if (!open) return;
    if (!pdfDoc || pdfDoc !== forDoc || pdfDoc.numPages !== forN) { build(); return; }
    el().querySelectorAll('.th').forEach(t => { const i = +t.dataset.i; t.classList.toggle('cur', i === pageNo); t.classList.toggle('sh', !!(doc.pages[i] && doc.pages[i].sh)); });
    const cur = el().querySelector('.th.cur'); if (cur) cur.scrollIntoView({ block: 'nearest' });
    el().querySelectorAll('.th').forEach(t => { const n = t.querySelector('em'); if (n) n.innerHTML = esc(title(+t.dataset.i)) || '<i class="muted">Titel…</i>'; });
    clearTimeout(markTimer); markTimer = setTimeout(() => updateMarks(pageNo), 250);
  }
  /* træk for at flytte en side */
  function down(e) {
    if (e.button !== 0 || e.target.closest('.thx')) return;
    const t = e.currentTarget;
    drag = { i: +t.dataset.i, x: e.clientY, on: false, t, over: null, after: false };
    t.setPointerCapture(e.pointerId);
    t.onpointermove = move; t.onpointerup = up; t.onpointercancel = () => end(false);
  }
  function move(e) {
    if (!drag) return;
    if (!drag.on && Math.abs(e.clientY - drag.x) < 6) return;
    drag.on = true; drag.t.classList.add('dragging');
    const hitEl = document.elementFromPoint(e.clientX, e.clientY), o = hitEl && hitEl.closest && hitEl.closest('.th');
    el().querySelectorAll('.drop-b,.drop-a').forEach(x => x.classList.remove('drop-b', 'drop-a'));
    drag.over = null;
    if (o && o !== drag.t) { const r = o.getBoundingClientRect(); drag.over = +o.dataset.i; drag.after = e.clientY > r.top + r.height / 2; o.classList.add(drag.after ? 'drop-a' : 'drop-b'); }
    const L = el().querySelector('.thl'), r = L.getBoundingClientRect();
    if (e.clientY < r.top + 30) L.scrollTop -= 12; else if (e.clientY > r.bottom - 30) L.scrollTop += 12;
  }
  function up() { end(true); }
  function end(apply) {
    const d = drag; drag = null; if (!d) return;
    d.t.onpointermove = d.t.onpointerup = d.t.onpointercancel = null;
    d.t.classList.remove('dragging'); el().querySelectorAll('.drop-b,.drop-a').forEach(x => x.classList.remove('drop-b', 'drop-a'));
    if (!d.on) { gotoPage(d.i); return; }
    if (!apply || d.over == null) return;
    const N = pdfDoc.numPages, order = [...Array(N).keys()].filter(i => i !== d.i);
    let at = order.indexOf(d.over) + (d.after ? 1 : 0);
    order.splice(at, 0, d.i);
    if (order.every((v, i) => v === i)) return;
    reorder(order, `Side ${d.i + 1} er flyttet til plads ${order.indexOf(d.i) + 1}.`);
  }
  async function reorder(order, msg) {
    endEdit(); busy('Flytter sider…');
    try {
      const cur = order.indexOf(pageNo);
      await rebuildPages(order.map(i => ({ i, data: pageData(i) })), { page: cur < 0 ? 0 : cur, keepZoom: true });
      busy(null); toast(msg + ' Gem (⌘S) for at beholde det.');
    } catch (e) { console.error(e); busy(null); toast('Siderne kunne ikke flyttes: ' + (e.message || e)); }
  }
  async function removePage(i) {
    const n = (doc.pages[i] && doc.pages[i].marks.length) || 0;
    if (!(await confirmBox(`Side ${i + 1}${title(i) ? ` (${title(i)})` : ''} fjernes${n ? `, og ${n} markering${n === 1 ? '' : 'er'} på den forsvinder` : ''}. Det kan ikke fortrydes med ⌘Z, men filen på disken ændres ikke, før du gemmer.`, 'Fjern siden'))) return;
    const order = [...Array(pdfDoc.numPages).keys()].filter(x => x !== i);
    reorder(order, `Side ${i + 1} er fjernet.`);
  }
  function menu(btn) {
    const r = btn.getBoundingClientRect(), m = document.createElement('div');
    m.className = 'popmenu'; m.style.left = r.left + 'px'; m.style.top = (r.bottom + 4) + 'px';
    m.innerHTML = `<button data-a="grund">Skift grundlag…</button><button data-a="merge">Flet åbne tegninger…</button><button data-a="saml">Sammenlæg PDF'er fra disken…</button><button data-a="samkopi">Samkopi…</button><button data-a="keep">Behold valgte sider…</button>`;
    document.body.appendChild(m);
    const close = () => { m.remove(); document.removeEventListener('pointerdown', outside, true); };
    const outside = e => { if (!m.contains(e.target)) close(); };
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    m.onclick = e => { const a = e.target.dataset.a; if (!a) return; close(); if (a === 'grund') grundlagDialog(); if (a === 'merge') mergeDialog(); if (a === 'saml') samlDialog(); if (a === 'samkopi') samkopiDialog(); if (a === 'keep') pagesDialog(); };
  }
  return { toggle, refresh: refreshNow, get open() { return open; }, init() { if (open) toggle(true); }, reorder };
})();

/* ---------- Flet åbne tegninger ---------- */
async function mergeDialog() {
  if (!pdfDoc) return toast('Åbn en tegning først.');
  const others = Tabs.others();
  if (!others.length) return toast('Åbn de tegninger, der skal flettes ind, i hver sin fane først.');
  endEdit();
  const md = modal(`<div class="card wide"><h3>Flet åbne tegninger</h3>
    <p class="muted sm">Siderne fra de valgte faner sættes ind i <b>${esc(doc.fileName || 'den åbne tegning')}</b> med deres markeringer og målestok. Tegningshovedet følger denne tegnings sagsdata. De andre faner ændres ikke.</p>
    <div class="mlist">${others.map(o => `<label class="chk"><input type="checkbox" data-m="${o.id}" checked> ${esc(o.name.replace(/\.pdf$/i, ''))} <span class="muted sm">· ${o.n} side${o.n === 1 ? '' : 'r'}</span></label>`).join('')}</div>
    ${selectField('mg-pos', 'Placering', 'end', [['end', 'Efter den sidste side'], ['start', 'Før den første side'], ['after', `Efter den viste side (${pageNo + 1})`]])}
    <label class="chk"><input type="checkbox" id="mg-close"> Luk de flettede faner bagefter</label>
    <div class="acts"><button class="btn" id="mg-x">Annullér</button><span style="flex:1"></span><button class="btn primary" id="mg-ok">Flet</button></div></div>`);
  md.querySelector('#mg-x').onclick = closeModal;
  md.querySelector('#mg-ok').onclick = async () => {
    const pick = others.filter(o => md.querySelector(`[data-m="${o.id}"]`).checked), pos = md.querySelector('#mg-pos').value, closeAfter = md.querySelector('#mg-close').checked;
    if (!pick.length) return toast('Vælg mindst én tegning.');
    closeModal(); busy('Fletter tegninger…');
    try {
      const mine = [...Array(pdfDoc.numPages).keys()].map(i => ({ i, data: pageData(i) }));
      const add = []; pick.forEach(o => { for (let i = 0; i < o.n; i++) add.push({ bytes: o.bytes, i, src: o, data: clone(o.doc.pages[i] || { marks: [], ptPerM: null }) }); });
      const doors = clone(doc.doors || {}); pick.forEach(o => mergeDoors(doors, o.doc.doors, add.filter(a => a.src === o).map(a => a.data)));
      const at = pos === 'start' ? 0 : pos === 'after' ? pageNo + 1 : mine.length;
      const parts = mine.slice(0, at).concat(add, mine.slice(at));
      const syms = (doc.customSyms || []).slice(); pick.forEach(o => (o.doc.customSyms || []).forEach(s => { if (!syms.some(x => x.id === s.id)) syms.push(s); }));
      const cur = at <= pageNo && pos !== 'after' ? pageNo + add.length : pageNo;
      await rebuildPages(parts, { page: cur, doc: { customSyms: syms, doors } });
      if (closeAfter) for (const o of pick) await Tabs.close(o.id);
      busy(null); toast(`${add.length} side${add.length === 1 ? '' : 'r'} er flettet ind. Tegningen har nu ${parts.length} sider. Gem (⌘S) for at beholde det.`);
    } catch (e) { console.error(e); busy(null); toast('Fletningen fejlede: ' + (e.message || e)); }
  };
}

/* ---------- Skift grundlag ---------- */
/* Det gamle grundlag huskes, så længe appen er åben (til Justér placering). Nøgle: p.grundlag.id */
const GRUND_OLD = new Map();
async function grundlagDialog() {
  if (!pdfDoc) return toast('Åbn en tegning først.');
  endEdit();
  const files = await pickPdfs('Vælg arkitektens nye tegninger (grundlag)'); if (!files.length) return;
  busy('Læser det nye grundlag…');
  const src = [];
  try {
    for (const f of files) {
      const d = await pdfjsLib.getDocument({ data: f.bytes.slice(0) }).promise, stem = f.name.replace(/\.pdf$/i, '');
      for (let i = 0; i < d.numPages; i++) { const v = (await d.getPage(i + 1)).getViewport({ scale: 1 }); src.push({ f, i, label: stem + (d.numPages > 1 ? ` · side ${i + 1}` : ''), w: v.width, h: v.height }); }
      d.destroy();
    }
  } catch (e) { busy(null); return toast('Et af de valgte grundlag kunne ikke læses som PDF.'); }
  const N = pdfDoc.numPages, sizes = [];
  for (let i = 0; i < N; i++) { const v = (await pdfDoc.getPage(i + 1)).getViewport({ scale: 1 }); sizes.push([v.width, v.height]); }
  busy(null);
  const c = caseInfo, cur = Platform.currentPath, inWork = !!(c && Platform.isTauri && cur && cur.includes('/' + DIR_WORK + '/'));
  const opt = (sel) => `<option value="">Behold det nuværende</option>` + src.map((s, j) => `<option value="${j}"${sel === j ? ' selected' : ''}>${esc(s.label)}</option>`).join('');
  const md = modal(`<div class="card wide count"><h3>Skift grundlag</h3>
    <p class="muted sm">Arkitektens nye tegninger lægges under de markeringer, der allerede er tegnet. Markeringer, kalibrering, tegningshoved og titler bliver på siderne. Ligger tegningen et andet sted på det nye ark, så brug <b>Justér placering</b> bagefter.</p>
    <table class="cnt cntbig"><thead><tr><th style="width:150px">Side</th><th>Nyt grundlag</th></tr></thead><tbody>
    ${Array.from({ length: N }, (_, i) => `<tr><td><b>${i + 1}</b>${doc.pages[i] && doc.pages[i].tegning ? ` <span class="muted">${esc(doc.pages[i].tegning)}</span>` : ''}</td><td><select data-g="${i}">${opt(i < src.length ? i : -1)}</select><div class="muted sm" data-gi="${i}"></div></td></tr>`).join('')}
    </tbody></table>
    <div id="gr-new"></div>
    ${inWork ? `<label class="chk"><input type="checkbox" id="gr-old" checked> Gem først en kopi af den gemte fil i ${DIR_WORK} / ${DIR_OLD}</label>` : ''}
    <div class="acts"><button class="btn" id="gr-x">Annullér</button><span style="flex:1"></span><button class="btn primary" id="gr-ok">Skift grundlag</button></div></div>`);
  const sels = [...md.querySelectorAll('[data-g]')];
  const upd = () => {
    const used = new Set(sels.map(s => s.value).filter(v => v !== '').map(Number));
    sels.forEach(s => { const i = +s.dataset.g, j = s.value === '' ? -1 : +s.value, info = md.querySelector(`[data-gi="${i}"]`);
      if (j < 0) { info.textContent = ''; return; }
      const a = sizes[i], b = [src[j].w, src[j].h], same = Math.abs(a[0] - b[0]) < a[0] * .01 && Math.abs(a[1] - b[1]) < a[1] * .01;
      info.textContent = same ? 'Samme arkstørrelse' : `Andet ark (${Math.round(b[0] / MM)} × ${Math.round(b[1] / MM)} mm mod ${Math.round(a[0] / MM)} × ${Math.round(a[1] / MM)} mm) – justér placeringen bagefter`;
      info.classList.toggle('warnc', !same); });
    const rest = src.map((s, j) => j).filter(j => !used.has(j));
    md.querySelector('#gr-new').innerHTML = rest.length ? `<h4>Nye sider</h4>${rest.map(j => `<label class="chk"><input type="checkbox" data-n="${j}"${j >= N ? ' checked' : ''}> Tilføj ${esc(src[j].label)} som ny side</label>`).join('')}` : '';
  };
  sels.forEach(s => s.onchange = upd); upd();
  md.querySelector('#gr-x').onclick = closeModal;
  md.querySelector('#gr-ok').onclick = async () => {
    const map = sels.map(s => s.value === '' ? -1 : +s.value), adds = [...md.querySelectorAll('[data-n]')].filter(b => b.checked).map(b => +b.dataset.n);
    const backup = !!(md.querySelector('#gr-old') && md.querySelector('#gr-old').checked);
    if (map.every(j => j < 0) && !adds.length) return toast('Vælg mindst ét nyt grundlag.');
    closeModal(); busy('Skifter grundlag…');
    try {
      if (backup) {
        const S = doc.sag, old = workDir(c) + '/' + DIR_OLD, base = cleanName(S.tegnnr || doc.fileName.replace(/\.pdf$/i, '')) + '_' + (S.rev || '-');
        if (await Platform.mkdir(old)) {
          let name = `${old}/${base}.pdf`;
          if (await Platform.exists(name)) name = `${old}/${base} grundlag ${today().replace(/-/g, '.')}.pdf`;
          await Platform.writeFile(name, await Platform.readFile(cur));
        }
      }
      // det gamle grundlag (uden Brandr-laget) gemmes i hukommelsen til Justér placering
      const L = PDFLib, oldDoc = await L.PDFDocument.load(pdfBytes, { ignoreEncryption: true }); stripBrandr(oldDoc, L);
      const keep = await L.PDFDocument.create(), idx = [];
      for (let i = 0; i < N; i++) if (map[i] >= 0) { const [pp] = await keep.copyPages(oldDoc, [i]); keep.addPage(pp); idx[i] = keep.getPageCount() - 1; }
      const oldBytes = await keep.save();
      const parts = [];
      let changed = 0, other = 0;
      for (let i = 0; i < N; i++) {
        const data = pageData(i), j = map[i];
        if (j < 0) { parts.push({ i, data }); continue; }
        const s = src[j], id = uid(), a = sizes[i], same = Math.abs(a[0] - s.w) < a[0] * .01 && Math.abs(a[1] - s.h) < a[1] * .01;
        data.grundlag = { id, fil: s.f.name, side: s.i + 1, skiftet: today() };
        GRUND_OLD.set(id, { bytes: oldBytes, i: idx[i] });
        if (!same) { other++; keepTitlesInside(data, s.w, s.h); }
        parts.push({ bytes: s.f.bytes, i: s.i, data }); changed++;
      }
      adds.forEach(j => { const s = src[j]; parts.push({ bytes: s.f.bytes, i: s.i, data: { marks: [], ptPerM: null, grundlag: { id: uid(), fil: s.f.name, side: s.i + 1, skiftet: today() }, tegning: '' } }); });
      await rebuildPages(parts, { page: pageNo, keepZoom: true });
      busy(null);
      toast(`Grundlaget er skiftet på ${changed} side${changed === 1 ? '' : 'r'}${adds.length ? `, og ${adds.length} ny${adds.length === 1 ? '' : 'e'} side${adds.length === 1 ? '' : 'r'} er tilføjet` : ''}. ${other ? `${other} side${other === 1 ? '' : 'r'} har et andet ark – brug Justér placering. ` : ''}Tjek markeringerne side for side.`);
    } catch (e) { console.error(e); busy(null); toast('Grundlaget kunne ikke skiftes: ' + (e.message || e)); }
  };
}
/* tegningshoved og signaturforklaring hører til arket: hold dem inde på et nyt ark */
function keepTitlesInside(data, W, H) {
  (data.marks || []).forEach(m => {
    if (m.t !== 'title' && m.t !== 'legend') return;
    const b = bbox(m), w = b[2] - b[0], h = b[3] - b[1];
    const dx = b[2] > W - 5 * MM ? (W - 5 * MM) - b[2] : 0, dy = b[3] > H - 5 * MM ? (H - 5 * MM) - b[3] : 0;
    m.x = Math.max(5 * MM, m.x + dx); m.y = Math.max(5 * MM, m.y + dy);
    if (w > W || h > H) { /* for stort til arket – lades, så man selv kan gøre det mindre */ }
  });
}

/* ---------- Justér placering med to punkter ---------- */
const Align = (() => {
  let A = null;   // { step, pts, oldPage, newPage, oldOpts, newOpts, oldDoc }
  const docs = new Map();   // ældre grundlag indlæst i pdf.js (pr. bytes)
  function view(pp, opts) {
    page = pp; renderOpts = opts;
    const vp = pp.getViewport({ scale: 1 }); PW = vp.width; PH = vp.height;
    ov.setAttribute('viewBox', `0 0 ${PW} ${PH}`);
    renderBase(); applyZoom(zoom); renderMarks(); draw();
  }
  function draw() {
    if (!A) { $('#gTemp').innerHTML = ''; return; }
    const show = A.step < 2 ? A.pts.slice(0, 2) : A.pts.slice(2);
    const r = 7 / zoom, w = 1.6 / zoom;
    $('#gTemp').innerHTML = show.map((q, i) => `<g><circle cx="${q[0]}" cy="${q[1]}" r="${r}" fill="none" stroke="#0a6cff" stroke-width="${w}"/><path d="M${q[0] - r * 1.8} ${q[1]}H${q[0] + r * 1.8}M${q[0]} ${q[1] - r * 1.8}V${q[1] + r * 1.8}" stroke="#0a6cff" stroke-width="${w}"/><text x="${q[0] + r * 1.4}" y="${q[1] - r * 1.4}" font-size="${12 / zoom}" fill="#0a6cff" font-family="${FONT}" font-weight="bold">${i + 1}</text></g>`).join('');
  }
  const HINT = ['Det GAMLE grundlag vises. Klik på punkt 1, fx en skæring mellem to modullinjer. Esc afbryder.',
    'Klik på punkt 2 på det gamle grundlag – gerne langt fra punkt 1.',
    'Det NYE grundlag vises. Klik på det samme punkt 1.',
    'Klik på det samme punkt 2 på det nye grundlag.'];
  async function start() {
    const p = pg(), g = p.grundlag, old = g && GRUND_OLD.get(g.id);
    if (!old) return toast('Det gamle grundlag findes kun, mens appen er åben efter Skift grundlag. Åbn Old-kopien i en anden fane for at sammenligne.');
    endEdit(); if (tool !== 'select') setTool('select'); sel = null;
    let d = docs.get(old.bytes);
    if (!d) { d = await pdfjsLib.getDocument({ data: old.bytes.slice(0) }).promise; docs.set(old.bytes, d); }
    A = { step: 0, pts: [], oldPage: await d.getPage(old.i + 1), newPage: page, newOpts: renderOpts };
    stage.dataset.tool = 'align'; document.body.classList.add('aligning');
    view(A.oldPage, {}); $('#hint').textContent = HINT[0]; toast(HINT[0]);
  }
  function click(pt) {
    if (!A) return;
    A.pts.push(pt); A.step = A.pts.length;
    if (A.step === 2) { view(A.newPage, A.newOpts); }
    else draw();
    if (A.step < 4) { $('#hint').textContent = HINT[A.step]; if (A.step === 2) toast(HINT[2]); return; }
    finish();
  }
  function finish() {
    const [p0, p1, q0, q1] = A.pts, v = [p1[0] - p0[0], p1[1] - p0[1]], w = [q1[0] - q0[0], q1[1] - q0[1]];
    const lv = Math.hypot(...v), lw = Math.hypot(...w);
    if (lv < 5 || lw < 5) { stop(); return toast('Punkterne ligger for tæt. Prøv igen med to punkter langt fra hinanden.'); }
    let k = lw / lv, deg = (Math.atan2(w[1], w[0]) - Math.atan2(v[1], v[0])) * 180 / Math.PI;
    deg = ((deg + 540) % 360) - 180;
    if (Math.abs(deg) < .3) deg = 0;
    if (Math.abs(k - 1) < .003) k = 1;
    const r = deg * Math.PI / 180, c = Math.cos(r) * k, s = Math.sin(r) * k;
    const T = q => [q0[0] + c * (q[0] - p0[0]) - s * (q[1] - p0[1]), q0[1] + s * (q[0] - p0[0]) + c * (q[1] - p0[1])];
    snap();
    const p = pg(); let n = 0;
    p.marks.forEach(m => { if (transformMark(m, T, deg, k)) n++; });
    if (k !== 1) { p.ptPerM = ppm(p) * k; if (!p.calibBy) p.calibBy = 'kalibrering'; }
    stop();
    toast(`${n} markering${n === 1 ? '' : 'er'} er flyttet${deg ? `, drejet ${fmt(deg, 1)}°` : ''}${k !== 1 ? `, skala ${fmt(k * 100, 1)} % (nu 1:${scaleDen(p)})` : ''}. Tjek dem på tegningen – ⌘Z fortryder.`);
  }
  function stop() {
    if (!A) return;
    const a = A; A = null;
    document.body.classList.remove('aligning'); stage.dataset.tool = tool;
    view(a.newPage, a.newOpts); $('#hint').textContent = hintFor(tool); renderProps();
  }
  return { start, click, cancel() { if (A) { stop(); toast('Justering afbrudt.'); } }, get active() { return !!A; }, redraw: draw };
})();
/* flyt, drej og skalér en markering efter T (punkt → punkt). Tegningshoved og signaturforklaring hører til arket og flyttes ikke. */
function transformMark(m, T, deg, k) {
  if (m.t === 'title' || m.t === 'legend') return false;
  if (m.pts) m.pts = m.pts.map(T);
  if (m.leaders) m.leaders = m.leaders.map(T);
  if (RBOX.includes(m.t)) {
    const c = T(rcenter(m)), sc = m.t === 'rect' || m.t === 'ellipse';   // tekstbokse og billeder beholder størrelsen på papiret
    if (sc) { m.w *= k; if (m.h) m.h *= k; }
    const h = boxH(m); m.x = c[0] - m.w / 2; m.y = c[1] - h / 2;
    if (deg) { m.r = (((m.r || 0) + deg) % 360 + 360) % 360; if (!m.r) delete m.r; }
    return true;
  }
  if (!m.pts && m.x != null) {
    [m.x, m.y] = T([m.x, m.y]);
    if (deg && (m.t === 'sym' || m.t === 'text' || m.t === 'kurve')) { m.r = (((m.r || 0) + deg) % 360 + 360) % 360; if (!m.r) delete m.r; }
  }
  return true;
}

/* ---------- Panelet: sidens grundlag ---------- */
function grundSection() {
  if (!pdfDoc) return '';
  const g = pg().grundlag;
  return `<section><h3>Grundlag</h3>
    ${g ? `<p class="muted sm">${esc(g.fil)}${g.side ? `, side ${g.side}` : ''} · skiftet ${esc(fmtDate(g.skiftet))}</p>` : '<p class="muted sm">Arkitektens tegning, som tegningen blev lavet på.</p>'}
    <label class="chk" title="Arkitektens tegning vises, gemmes og printes uden farver. Markeringerne beholder deres farver"><input type="checkbox" id="p-sh" ${pg().sh ? 'checked' : ''}> Sort/hvidt tegningsunderlag</label>
    ${pageCount() > 1 ? '<div class="acts"><button class="btn" id="p-shall">Samme på alle sider</button></div>' : ''}
    <div class="acts"><button class="btn" id="p-grund" title="Læg arkitektens nye tegninger under markeringerne">Skift grundlag…</button><button class="btn" id="p-samkopi" title="Læg flere fags tegninger oven på hinanden, hver i sin farve">Samkopi…</button>${g && GRUND_OLD.has(g.id) ? '<button class="btn" id="p-align" title="Flyt markeringerne på siden, så de passer på det nye grundlag (to punkter)">Justér placering…</button>' : ''}</div>
  </section>`;
}
function bindGrund() {
  const a = document.getElementById('p-grund'), b = document.getElementById('p-align');
  if (a) a.onclick = grundlagDialog;
  const sh = document.getElementById('p-sh'), sa = document.getElementById('p-shall'), setSh = (p, on) => { if (on) p.sh = true; else delete p.sh; };
  if (sh) sh.onchange = () => { snap(); setSh(pg(), sh.checked); refresh(); };
  if (sa) sa.onclick = () => { const on = !!pg().sh; snap(); for (let i = 0; i < pageCount(); i++) setSh(ensurePage(i), on); refresh(); toast(on ? 'Tegningsunderlaget er sort/hvidt på alle sider.' : 'Tegningsunderlaget vises i farver på alle sider.'); };
  const c = document.getElementById('p-samkopi'); if (c) c.onclick = samkopiDialog;
  if (b) b.onclick = () => Align.start();
}
