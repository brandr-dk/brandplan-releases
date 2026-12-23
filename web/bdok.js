'use strict';
/* =========================================================================
   BDOK: læser sagens brandtekniske dokumentoversigt (SAGSNR-BDOK.xlsx), så
   tegningshovedet kan hente sagsdata, revision, dato og stade derfra (B14).
   Skrevet fra bunden for Brandr: xlsx er en zip-fil med XML; zip pakkes ud
   med browserens egen DecompressionStream, XML læses med DOMParser.

   Felterne findes ud fra deres NAVNE, ikke cellernes placering, så BDOK'en
   kan ændres løbende. Det, der skal ligge fast:
   - feltnavne i hovedet: Sagsnr., Sagsnavn, Adresse, Bygherre, Brandklasse,
     Certificeret brandrådgiver, Udarbejdet af, Kontrollant, Tredjepartskontrollant
   - kolonneoverskrifter: Kode, Revision, Revisionsdato (+ Dokument-ID, Indgår i,
     Første udgivelse, Stade, Udarbejdet af, Kontrolleret af)
   - koderne for tegningerne: BPLAN, SPLAN, EKS
   ========================================================================= */
const BDOK = (() => {
  /* ---------- zip ---------- */
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  async function inflateRaw(data) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Denne Mac kan ikke pakke Excel-filer ud (kræver macOS 13.3 eller nyere).');
    const s = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  async function unzip(bytes, want) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let e = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('Filen er ikke en Excel-fil (xlsx).');
    const n = u16(b, e + 10), out = {};
    let p = u32(b, e + 16);
    const dec = new TextDecoder();
    for (let k = 0; k < n && u32(b, p) === 0x02014b50; k++) {
      const method = u16(b, p + 10), csize = u32(b, p + 20), nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), lho = u32(b, p + 42);
      const name = dec.decode(b.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (want && !want(name)) continue;
      const start = lho + 30 + u16(b, lho + 26) + u16(b, lho + 28), raw = b.subarray(start, start + csize);
      if (method === 0) out[name] = raw.slice();
      else if (method === 8) out[name] = await inflateRaw(raw);
    }
    return out;
  }

  /* ---------- xlsx ---------- */
  const xml = (files, name) => files[name] ? new DOMParser().parseFromString(new TextDecoder().decode(files[name]), 'application/xml') : null;
  const tags = (node, t) => node ? Array.from(node.getElementsByTagName(t)) : [];
  const colNo = ref => { let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n; };
  /* Ark som { rows: Map<rækkenr, Map<kolonnenr, værdi>> }. Formler giver Excels gemte resultat. */
  function readSheet(doc, shared) {
    const rows = new Map();
    tags(doc, 'c').forEach(c => {
      const ref = c.getAttribute('r'); if (!ref) return;
      const t = c.getAttribute('t'), v = tags(c, 'v')[0];
      let val = null;
      if (t === 's') val = v ? shared[+v.textContent] ?? '' : '';
      else if (t === 'inlineStr') val = tags(c, 't').map(x => x.textContent).join('');
      else if (t === 'str') val = v ? v.textContent : '';
      else if (t === 'b') val = v ? v.textContent === '1' : '';
      else if (t === 'e') val = '';
      else val = v && v.textContent !== '' ? +v.textContent : '';
      if (val === '' || val == null) return;
      const r = +ref.replace(/^[A-Z]+/, ''), k = colNo(ref);
      if (!rows.has(r)) rows.set(r, new Map());
      rows.get(r).set(k, typeof val === 'string' ? val.trim() : val);
    });
    return rows;
  }
  async function readWorkbook(bytes) {
    const files = await unzip(bytes, n => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
    const wb = xml(files, 'xl/workbook.xml'); if (!wb) throw new Error('Filen er ikke en Excel-fil (xlsx).');
    const date1904 = tags(wb, 'workbookPr').some(x => /^(1|true)$/.test(x.getAttribute('date1904') || ''));
    const rels = {}; tags(xml(files, 'xl/_rels/workbook.xml.rels'), 'Relationship').forEach(r => { rels[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const shared = tags(xml(files, 'xl/sharedStrings.xml'), 'si').map(si => tags(si, 't').filter(t => !t.closest || !t.closest('rPh')).map(t => t.textContent).join(''));
    const sheets = tags(wb, 'sheet').map(s => {
      const id = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      let target = rels[id] || ''; target = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
      return { name: s.getAttribute('name'), path: target };
    });
    return { date1904, sheets: sheets.map(s => ({ name: s.name, rows: files[s.path] ? readSheet(xml(files, s.path), shared) : new Map() })) };
  }

  /* ---------- BDOK ---------- */
  const norm = s => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase().replace(/[.:]+$/, '');
  const META = {
    sagsnr: ['sagsnr', 'sags nr', 'sagsnummer'], sagsnavn: ['sagsnavn'], adresse: ['adresse'], bygherre: ['bygherre'],
    brandklasse: ['brandklasse'], cert: ['certificeret brandrådgiver', 'certificeret rådgiver'], udf: ['udarbejdet af', 'udarbejder'],
    ktrl: ['kontrollant', 'uafhængig kontrollant'], tredjepart: ['tredjepartskontrollant', '3.-partskontrollant'],
  };
  const OTHER_LABELS = ['bdok-id', 'første udgivelse', 'revision / dato', 'revision/dato'];
  const COLS = {
    id: ['dokument-id', 'dokument id'], kode: ['kode'], navn: ['dokumentnavn'], host: ['indgår i'], rev: ['revision'],
    revdato: ['revisionsdato', 'rev. dato', 'rev dato'], forste: ['første udgivelse'], stade: ['stade'],
    udf: ['udarbejdet af'], ktrl: ['kontrolleret af'], note: ['ændring / bemærkning', 'ændring/bemærkning', 'bemærkning'],
  };
  const keyOf = (map, s) => { const n = norm(s); return Object.keys(map).find(k => map[k].includes(n)) || null; };
  const isLabel = s => typeof s === 'string' && (keyOf(META, s) || OTHER_LABELS.includes(norm(s)));
  function toDate(v, date1904) {
    if (v == null || v === '') return '';
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      const d = new Date(Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 30) + Math.round(v) * 864e5);
      return d.toISOString().slice(0, 10);
    }
    const s = String(v).trim(); let m;
    if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) return `${m[1]}-${m[2]}-${m[3]}`;
    if ((m = /^(\d{1,2})[.\-/ ](\d{1,2})[.\-/ ](\d{4})$/.exec(s))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return '';
  }
  const txt = v => v == null ? '' : typeof v === 'number' ? String(v) : String(v).trim();
  const initials = name => String(name || '').split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').toUpperCase();

  /** Læs en BDOK. Returnerer { meta, rows, find(kode) }. Kaster en fejl med en læsbar besked. */
  async function parse(bytes) {
    const wb = await readWorkbook(bytes);
    let sheet = null, hr = 0, cols = null;
    for (const s of wb.sheets) {
      for (const [r, cells] of [...s.rows.entries()].sort((a, b) => a[0] - b[0])) {
        const c = {}; cells.forEach((v, k) => { const key = keyOf(COLS, v); if (key && !c[key]) c[key] = k; });
        if (c.kode && c.rev && (c.revdato || c.stade)) { sheet = s; hr = r; cols = c; break; }
      }
      if (sheet) break;
    }
    if (!sheet) throw new Error('Fandt ikke dokumentlisten (kolonnerne Kode, Revision og Revisionsdato) i BDOK.');
    // sagsdata: felterne over dokumentlisten, værdien står i næste udfyldte celle til højre
    const meta = {};
    [...sheet.rows.entries()].filter(([r]) => r < hr).forEach(([, cells]) => {
      const ks = [...cells.keys()].sort((a, b) => a - b);
      ks.forEach((k, i) => {
        const key = keyOf(META, cells.get(k)); if (!key || meta[key] != null) return;
        const nx = ks[i + 1], v = nx != null ? cells.get(nx) : '';
        meta[key] = nx != null && !isLabel(v) ? txt(v) : '';
      });
    });
    const names = ['cert', 'udf', 'ktrl', 'tredjepart'].map(k => meta[k]).filter(Boolean);
    const person = v => { const s = txt(v); if (!s || /^[-–—]+$/.test(s)) return ''; if (/^[A-ZÆØÅ]{2,4}$/.test(s)) { const hit = names.find(n => initials(n) === s); if (hit) return hit; } return s; };
    const get = (cells, key) => cols[key] ? cells.get(cols[key]) : undefined;
    const rows = [];
    [...sheet.rows.entries()].filter(([r]) => r > hr).sort((a, b) => a[0] - b[0]).forEach(([r, cells]) => {
      const kode = txt(get(cells, 'kode')).toUpperCase();
      if (!/^[A-ZÆØÅ0-9][A-ZÆØÅ0-9-]{1,}$/.test(kode)) return;
      rows.push({
        r, kode, id: txt(get(cells, 'id')) || (meta.sagsnr ? meta.sagsnr + '-' + kode : kode), navn: txt(get(cells, 'navn')), host: txt(get(cells, 'host')).toUpperCase(),
        rev: txt(get(cells, 'rev')), revdato: toDate(get(cells, 'revdato'), wb.date1904), forste: toDate(get(cells, 'forste'), wb.date1904),
        stade: txt(get(cells, 'stade')), udf: person(get(cells, 'udf')), ktrl: person(get(cells, 'ktrl')), note: txt(get(cells, 'note')),
      });
    });
    // dokumenter, der indgår i et andet, henter revision, datoer, stade og navne fra værten (B137)
    rows.forEach(x => {
      const h = x.host && rows.find(y => y.kode === x.host && !y.host); if (!h) return;
      ['rev', 'revdato', 'forste', 'stade', 'udf', 'ktrl'].forEach(k => { if (!x[k]) x[k] = h[k]; });
    });
    meta.udf = person(meta.udf); meta.ktrl = person(meta.ktrl); meta.cert = person(meta.cert);
    return { meta, rows, find: kode => rows.find(x => x.kode === String(kode || '').toUpperCase()) || null };
  }
  return { parse, unzip, toDate, initials };
})();
