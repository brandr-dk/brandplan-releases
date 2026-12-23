'use strict';
/* =========================================================================
   Digital underskrift (0.23, beslutning B11)
   Et personligt digitalt ID (RSA-nøgle + certifikat) ligger krypteret med adgangskode på computeren.
   «Underskriv» laver altid en NY, låst fil …_signeret.pdf (adbe.pkcs7.detached, DocMDP niveau 1);
   arbejdsfilen røres ikke. Adgangskoden gemmes aldrig.
   ========================================================================= */
const Sign = (() => {
  const KEY = 'brandr.digitalId', PWMIN = 10;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const store = o => { localStorage.setItem(KEY, JSON.stringify(o)); };
  const F = () => window.forge;
  const bin = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return s; };
  const u8 = s => { const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; };
  const isSigned = b => { const s = new TextDecoder('latin1').decode(b); return /\/ByteRange\s*\[/.test(s) && /\/(adbe\.pkcs7|ETSI\.CAdES|adbe\.x509)/.test(s); };
  const cache = new WeakMap();
  const openSigned = () => { if (!pdfBytes) return false; if (!cache.has(pdfBytes)) cache.set(pdfBytes, isSigned(pdfBytes)); return cache.get(pdfBytes); };

  function makeId(info, pw) {
    return new Promise((res, rej) => F().pki.rsa.generateKeyPair({ bits: 2048, workers: 0 }, (err, kp) => {
      if (err) return rej(err);
      try {
        const pki = F().pki, c = pki.createCertificate(), U = String;   // forge koder selv UTF8String
        c.publicKey = kp.publicKey;
        const sn = F().util.bytesToHex(F().random.getBytesSync(15)); c.serialNumber = '1' + sn;
        c.validity.notBefore = new Date(Date.now() - 3600e3); c.validity.notAfter = new Date(); c.validity.notAfter.setFullYear(c.validity.notAfter.getFullYear() + 5);
        const T = F().asn1.Type.UTF8, at = [{ name: 'commonName', value: U(info.name), valueTagClass: T }, { name: 'organizationName', value: U(info.org || 'Brandr'), valueTagClass: T }];
        if (info.cert) at.push({ shortName: 'OU', value: U('Certificeret brandrådgiver ' + info.cert), valueTagClass: T });
        if (info.email) at.push({ name: 'emailAddress', value: info.email, valueTagClass: F().asn1.Type.IA5STRING || 22 });
        c.setSubject(at); c.setIssuer(at);
        c.setExtensions([{ name: 'basicConstraints', cA: false }, { name: 'keyUsage', critical: true, digitalSignature: true, nonRepudiation: true }, { name: 'subjectKeyIdentifier' }]);
        c.sign(kp.privateKey, F().md.sha256.create());
        res(pack(kp.privateKey, [c], pw));
      } catch (e) { rej(e); }
    }));
  }
  const pack = (key, chain, pw) => F().util.encode64(F().asn1.toDer(F().pkcs12.toPkcs12Asn1(key, chain, F().util.encodeUtf8(pw), { algorithm: 'aes256', count: 50000, saltSize: 16, friendlyName: 'Brandr' })).getBytes());
  function unpack(b64, pw) {
    const P = F().pkcs12, a = F().asn1.fromDer(F().util.decode64(b64)); let p = null;
    for (const t of [F().util.encodeUtf8(pw), pw]) { try { p = P.pkcs12FromAsn1(a, t); break; } catch (e) { } }
    if (!p) throw new Error('Forkert adgangskode');
    const oid = F().pki.oids, k = [].concat(p.getBags({ bagType: oid.pkcs8ShroudedKeyBag })[oid.pkcs8ShroudedKeyBag] || [], p.getBags({ bagType: oid.keyBag })[oid.keyBag] || [])[0];
    const cs = (p.getBags({ bagType: oid.certBag })[oid.certBag] || []).map(b => b.cert).filter(Boolean);
    if (!k || !k.key) throw new Error('Filen indeholder ingen RSA-nøgle');
    const own = cs.find(c => c.publicKey && c.publicKey.n && c.publicKey.n.equals(k.key.n)); if (!own) throw new Error('Certifikatet passer ikke til nøglen');
    return { key: k.key, cert: own, chain: [own, ...cs.filter(c => c !== own)] };
  }
  const cn = c => { const f = c.subject.getField('CN'); try { return F().util.decodeUtf8(f.value); } catch (e) { return f ? f.value : ''; } };
  const wait = () => new Promise(r => setTimeout(r, 40));

  /* ---------- digitalt ID ---------- */
  function idDialog(then) {
    const cur = load(), S = doc.sag || {}; let ink = cur && cur.ink || null;
    const md = modal(`<form class="card wide" id="idForm"><h3>Digitalt ID</h3>
      ${cur ? `<p class="muted">Dit ID: <b>${esc(cur.name)}</b>, gyldigt til ${esc(fmtDate(cur.exp))}. Her kan du skifte underskriftsbillede eller gemme en sikkerhedskopi.</p>`
        : `<p class="muted sm">Dit ID bruges til at underskrive og ligger kun på denne computer, låst med din adgangskode. Glemmer du adgangskoden, kan den ikke gendannes, og så skal du lave et nyt ID.</p>
      <div class="row2">${field('id-name', 'Fulde navn', S.udf || '', 'text', 'required')}${field('id-email', 'E-mail', '', 'email')}</div>
      <div class="row2">${field('id-org', 'Firma', 'Brandr')}${field('id-cert', 'Certificeringsnummer (valgfrit)', S.cert || '')}</div>
      <div class="row2">${field('id-pw', `Adgangskode (mindst ${PWMIN} tegn)`, '', 'password', `required minlength="${PWMIN}" autocomplete="new-password"`)}${field('id-pw2', 'Gentag adgangskode', '', 'password', 'required autocomplete="new-password"')}</div>`}
      <div class="f"><span>Håndskrevet underskrift (valgfrit) – tegn her, eller vælg et billede</span><canvas id="id-ink" width="720" height="200" aria-label="Tegn din underskrift"></canvas></div>
      <div class="acts"><button type="button" class="btn" id="id-clr">Ryd</button><button type="button" class="btn" id="id-img">Vælg billede…</button></div>
      <div class="acts"><button type="button" class="btn" id="id-x">Annullér</button>${cur ? '<button type="button" class="btn" id="id-bak">Gem sikkerhedskopi (.p12)…</button><button type="button" class="btn danger" id="id-del">Slet ID…</button>' : '<button type="button" class="btn" id="id-imp">Brug eksisterende ID (.p12/.pfx)…</button>'}<span style="flex:1"></span><button class="btn primary" id="id-ok">${cur ? 'Gem' : 'Opret ID'}</button></div></form>`);
    const q = s => md.querySelector(s), cv = q('#id-ink'), g = cv.getContext('2d'); let down = false;
    const show = () => { g.clearRect(0, 0, 720, 200); if (ink) { const im = new Image(); im.onload = () => { const k = Math.min(720 / im.width, 200 / im.height, 1); g.drawImage(im, 0, 0, im.width * k, im.height * k); }; im.src = ink; } };
    show();
    const P = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * 720 / r.width, (e.clientY - r.top) * 200 / r.height]; };
    cv.onpointerdown = e => { e.preventDefault(); down = true; cv.setPointerCapture(e.pointerId); g.lineWidth = 3.5; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#12235c'; g.beginPath(); g.moveTo(...P(e)); };
    cv.onpointermove = e => { if (down) { g.lineTo(...P(e)); g.stroke(); } };
    cv.onpointerup = () => { if (down) { down = false; ink = trim(cv); } };
    q('#id-clr').onclick = () => { ink = null; show(); };
    q('#id-img').onclick = async () => {
      const f = await Platform.openFile('image/png,image/jpeg', ['png', 'jpg', 'jpeg'], 'Underskrift'); if (!f) return;
      const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), k = Math.min(1, 900 / im.width); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ink = c.toDataURL('image/png'); show(); };
      im.src = `data:${/png$/i.test(f.name) ? 'image/png' : 'image/jpeg'};base64,` + btoa(bin(f.bytes));
    };
    q('#id-x').onclick = closeModal;
    const imp = q('#id-imp'); if (imp) imp.onclick = async () => {
      const f = await Platform.openFile('.p12,.pfx,application/x-pkcs12', ['p12', 'pfx'], 'Digitalt ID'); if (!f) return;
      const pw = q('#id-pw').value; if (!pw) { toast('Skriv ID-filens adgangskode i feltet Adgangskode, og vælg filen igen.'); return; }
      busy('Læser ID…'); await wait();
      try { const o = unpack(btoa(bin(f.bytes)), pw); store({ name: cn(o.cert), cert: q('#id-cert').value.trim(), exp: o.cert.validity.notAfter.toISOString().slice(0, 10), p12: btoa(bin(f.bytes)), ink }); busy(null); closeModal(); toast('ID er tilføjet.'); if (then) then(); }
      catch (e) { busy(null); toast(e.message || 'ID-filen kunne ikke læses.'); }
    };
    const bak = q('#id-bak'); if (bak) bak.onclick = () => offerFile(`Digitalt ID - ${cur.name}.p12`, u8(atob(cur.p12)), 'application/x-pkcs12', {});
    const del = q('#id-del'); if (del) del.onclick = async () => { closeModal(); if (await confirmBox(`Slet dit digitale ID (${cur.name}) fra denne computer? Uden sikkerhedskopi kan det ikke hentes igen. Dokumenter, du allerede har underskrevet, påvirkes ikke.`, 'Slet ID')) { localStorage.removeItem(KEY); toast('ID er slettet.'); renderProps(); } };
    q('#idForm').onsubmit = async e => {
      e.preventDefault();
      try {
        if (cur) store(Object.assign(cur, { ink }));
        else {
          const pw = q('#id-pw').value; if (pw.length < PWMIN) return toast(`Adgangskoden skal have mindst ${PWMIN} tegn.`);
          if (pw !== q('#id-pw2').value) return toast('De to adgangskoder er ikke ens.');
          const info = { name: q('#id-name').value.trim(), email: q('#id-email').value.trim(), org: q('#id-org').value.trim(), cert: q('#id-cert').value.trim() }; if (!info.name) return;
          busy('Opretter digitalt ID…'); await wait();
          const p12 = await makeId(info, pw), exp = new Date(); exp.setFullYear(exp.getFullYear() + 5);
          store({ name: info.name, cert: info.cert, exp: exp.toISOString().slice(0, 10), p12, ink }); busy(null);
        }
        closeModal(); toast(cur ? 'ID er gemt.' : 'Dit digitale ID er oprettet. Gem en sikkerhedskopi under Digitalt ID.'); if (then) then();
      } catch (err) { busy(null); console.error(err); toast('ID kunne ikke gemmes: ' + (err.message || err)); }
    };
  }
  function trim(cv) {   // beskær til selve stregen
    const g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d[(y * cv.width + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) return null;
    const c = document.createElement('canvas'); c.width = x1 - x0 + 9; c.height = y1 - y0 + 9; c.getContext('2d').drawImage(cv, 4 - x0, 4 - y0); return c.toDataURL('image/png');
  }

  /* ---------- underskriv ---------- */
  const BW = 80, BH = 26;   // felt i mm
  function start() {
    if (!pdfDoc) return toast('Åbn dokumentet først.');
    if (openSigned()) return toast('Dokumentet er allerede digitalt underskrevet. En underskrift mere herfra ville gøre den første ugyldig.');
    if (!load()) return idDialog(start);
    setTool('sign');
  }
  function place(pt) {
    const x = Math.max(2 * MM, Math.min(pt[0], PW - (BW + 2) * MM)), y = Math.max(2 * MM, Math.min(pt[1], PH - (BH + 2) * MM)), id = load();
    $('#gTemp').innerHTML = `<rect x="${x}" y="${y}" width="${BW * MM}" height="${BH * MM}" fill="rgba(10,108,255,.08)" stroke="var(--sel)" stroke-width="${1.5 / zoom}"/>`;
    const old = id.exp < today();
    const md = modal(`<form class="card" id="sgForm"><h3>Underskriv og lås</h3>
      <p>Du underskriver <b>${esc(doc.fileName || 'dokumentet')}</b> (${pageCount()} side${pageCount() === 1 ? '' : 'r'}) som <b>${esc(id.name)}</b>.</p>
      <p class="muted sm">Der gemmes en ny, låst kopi. Det åbne dokument kan stadig redigeres. Læs dokumentet igennem, før du underskriver.</p>
      ${old ? '<p class="warn">Dit digitale ID er udløbet. Slet det, og opret et nyt.</p>' : ''}
      ${field('sg-pw', 'Adgangskode til dit digitale ID', '', 'password', 'required autocomplete="current-password"')}
      ${field('sg-why', 'Formål (valgfrit)', '', 'text', 'placeholder="fx Starterklæring"')}
      <p class="warn" id="sg-err" hidden></p>
      <div class="acts"><button type="button" class="btn" id="sg-x">Annullér</button><button type="button" class="btn" id="sg-id">Digitalt ID…</button><span style="flex:1"></span><button class="btn primary" ${old ? 'disabled' : ''}>Underskriv</button></div></form>`);
    const q = s => md.querySelector(s), done = () => { closeModal(); $('#gTemp').innerHTML = ''; setTool('select'); };
    setTimeout(() => q('#sg-pw').focus(), 20);
    q('#sg-x').onclick = done; q('#sg-id').onclick = () => { done(); idDialog(); };
    q('#sgForm').onsubmit = async e => {
      e.preventDefault(); const pw = q('#sg-pw').value, why = q('#sg-why').value.trim();
      let K; try { K = unpack(id.p12, pw); } catch (err) { q('#sg-err').textContent = err.message; q('#sg-err').hidden = false; q('#sg-pw').select(); return; }
      done(); busy('Underskriver og låser…'); await wait();
      try {
        const bytes = await signPdf(await buildPdfBytes({ deliver: true }), { K, id, why, page: pageNo, rect: [x, y, BW * MM, BH * MM] });
        busy(null); await offerFile(baseName() + '_signeret.pdf', bytes, 'application/pdf', { dir: saveDir() });
      } catch (err) { console.error(err); busy(null); toast('Underskriften fejlede: ' + (err.message || err)); }
    };
  }
  const two = n => String(n).padStart(2, '0');
  async function signPdf(src, o) {
    const L = PDFLib, PN = n => L.PDFName.of(n), H = t => L.PDFHexString.fromText(t), now = new Date();
    const out = await L.PDFDocument.load(src, { updateMetadata: false }), cx = out.context, lp = out.getPages()[o.page];
    // det synlige felt
    const w = o.rect[2], h = o.rect[3], ap = await L.PDFDocument.create(), a = ap.addPage([w, h]), fr = await ap.embedFont(L.StandardFonts.Helvetica), fb = await ap.embedFont(L.StandardFonts.HelveticaBold);
    a.drawRectangle({ x: .4, y: .4, width: w - .8, height: h - .8, color: L.rgb(1, 1, 1), borderColor: L.rgb(.35, .38, .42), borderWidth: .6 });
    let tx = 3 * MM;
    if (o.id.ink) { const im = await ap.embedPng(Uint8Array.from(atob(o.id.ink.split(',')[1]), c => c.charCodeAt(0))), k = Math.min(30 * MM / im.width, (h - 5 * MM) / im.height); a.drawImage(im, { x: 2.5 * MM, y: (h - im.height * k) / 2, width: im.width * k, height: im.height * k }); tx = 35 * MM; }
    const line = (t, y, sz, f) => { t = safeText(t); let s = sz; const mw = w - tx - 2 * MM; while (s > 3 && f.widthOfTextAtSize(t, s) > mw) s -= .2; a.drawText(t, { x: tx, y: h - y * MM, size: s, font: f, color: L.rgb(.1, .12, .14) }); };
    line('Digitalt underskrevet af', 5, 6, fr); line(cn(o.K.cert), 9.6, 9.5, fb);
    let yy = 13.6; if (o.id.cert) { line('Certificeret brandrådgiver ' + o.id.cert, yy, 6.5, fr); yy += 3.6; }
    if (o.why) { line(o.why, yy, 6.5, fr); yy += 3.6; }
    line(`${two(now.getDate())}.${two(now.getMonth() + 1)}.${now.getFullYear()} kl. ${two(now.getHours())}:${two(now.getMinutes())}`, yy, 6.5, fr);
    const vp = (await pdfDoc.getPage(o.page + 1)).getViewport({ scale: 1 }), c1 = vp.convertToPdfPoint(o.rect[0], o.rect[1]), c2 = vp.convertToPdfPoint(o.rect[0] + w, o.rect[1] + h);
    const rot = ((lp.getRotation().angle % 360) + 360) % 360, RM = { 0: [1, 0, 0, 1, 0, 0], 90: [0, 1, -1, 0, h, 0], 180: [-1, 0, 0, -1, w, h], 270: [0, -1, 1, 0, 0, w] }[rot];
    const E = await out.embedPage((await L.PDFDocument.load(await ap.save())).getPages()[0], { left: 0, bottom: 0, right: w, top: h }, RM); await E.embed();
    // signaturen
    const SPACE = 24000, BR = 9999999999;
    const sig = cx.obj({ Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached' });
    sig.set(PN('ByteRange'), cx.obj([0, BR, BR, BR])); sig.set(PN('Contents'), L.PDFHexString.of('0'.repeat(SPACE)));
    sig.set(PN('Name'), H(cn(o.K.cert))); sig.set(PN('M'), L.PDFString.fromDate(now)); if (o.why) sig.set(PN('Reason'), H(o.why));
    const sref = cx.register(sig);
    sig.set(PN('Reference'), cx.obj([{ Type: 'SigRef', TransformMethod: 'DocMDP', TransformParams: { Type: 'TransformParams', P: 1, V: '1.2' } }]));   // ingen ændringer tilladt
    const wd = cx.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', F: 132, Rect: [Math.min(c1[0], c2[0]), Math.min(c1[1], c2[1]), Math.max(c1[0], c2[0]), Math.max(c1[1], c2[1])], V: sref, P: lp.ref, AP: { N: E.ref }, ...(rot ? { MK: { R: rot } } : {}) });
    wd.set(PN('T'), L.PDFString.of('Underskrift_' + now.getTime())); const wref = cx.register(wd);
    let an = lp.node.lookup(PN('Annots')); if (!(an instanceof L.PDFArray)) { an = cx.obj([]); lp.node.set(PN('Annots'), an); } an.push(wref);
    let af = out.catalog.lookup(PN('AcroForm')); if (!(af instanceof L.PDFDict)) { af = cx.obj({ Fields: [] }); out.catalog.set(PN('AcroForm'), cx.register(af)); }
    let fl = af.lookup(PN('Fields')); if (!(fl instanceof L.PDFArray)) { fl = cx.obj([]); af.set(PN('Fields'), fl); } fl.push(wref); af.set(PN('SigFlags'), L.PDFNumber.of(3)); af.delete(PN('NeedAppearances'));
    out.catalog.set(PN('Perms'), cx.obj({ DocMDP: sref }));
    const pdf = await out.save({ useObjectStreams: false, updateFieldAppearances: false, addDefaultPage: false });
    // ByteRange udfyldes, og alt uden for Contents signeres
    const s = bin(pdf), at = s.indexOf('/Contents <' + '0'.repeat(200)), brAt = s.lastIndexOf('/ByteRange [', at) >= 0 ? s.lastIndexOf('/ByteRange [', at) : s.indexOf('/ByteRange [', at); if (at < 0 || brAt < 0) throw new Error('Signaturfeltet blev ikke fundet');
    const c0 = at + 10, cEnd = c0 + SPACE + 2, brEnd = s.indexOf(']', brAt), br = `/ByteRange [ 0 ${c0} ${cEnd} ${pdf.length - cEnd}`;
    const put = br.padEnd(brEnd - brAt, ' '); if (put.length !== brEnd - brAt) throw new Error('ByteRange passer ikke');
    pdf.set(u8(put), brAt);
    const all = new Uint8Array(c0 + pdf.length - cEnd); all.set(pdf.subarray(0, c0)); all.set(pdf.subarray(cEnd), c0);
    const O = F().pki.oids, p7 = F().pkcs7.createSignedData(); p7.content = F().util.createBuffer(bin(all));
    o.K.chain.forEach(c => p7.addCertificate(c));
    // forge koder UTF8String igen, når udstederen skrives; indlæste certifikater er allerede kodet, så de afkodes først (ellers passer æ/ø/å ikke med certifikatet)
    const dec = v => { try { return F().util.decodeUtf8(v); } catch (e) { return v; } };
    const ref = { serialNumber: o.K.cert.serialNumber, issuer: { attributes: o.K.cert.issuer.attributes.map(x => Object.assign({}, x, x.valueTagClass === F().asn1.Type.UTF8 ? { value: dec(x.value) } : {})) } };
    p7.addSigner({ key: o.K.key, certificate: ref, digestAlgorithm: O.sha256, authenticatedAttributes: [{ type: O.contentType, value: O.data }, { type: O.messageDigest }, { type: O.signingTime, value: now }] });
    p7.sign({ detached: true });
    const hex = F().util.bytesToHex(F().asn1.toDer(p7.toAsn1()).getBytes()); if (hex.length > SPACE) throw new Error('Certifikatkæden er for stor');
    pdf.set(u8(hex), c0 + 1);
    return pdf;
  }
  return { start, place, idDialog, get signed() { return openSigned(); }, get id() { return load(); }, _sign: signPdf, _unpack: unpack };
})();
