'use strict';
/* =========================================================================
   SVG -> Brandr-symbol. Læser former (path, rect, circle, ellipse, line,
   polyline, polygon, use), transforms, præsentationsattributter, style og
   simple CSS-klasser (Illustrator/Affinity). Alt konverteres til absolutte
   M/L/C/Z-kommandoer, så symbolet kan tegnes både på skærm og i PDF.
   ========================================================================= */
const SvgImport = (() => {
  const colCtx = document.createElement('canvas').getContext('2d');
  let warnings = new Set();

  function color(v) {
    if (v == null) return undefined;
    v = String(v).trim();
    if (!v || v === 'none' || v === 'transparent') return null;
    if (v.startsWith('url(')) { warnings.add('Gradienter og mønstre er erstattet af grå.'); return { c: '#808080', a: 1 }; }
    if (v === 'currentColor') return { c: '#000000', a: 1 };
    colCtx.fillStyle = '#000'; colCtx.fillStyle = v;
    const s = colCtx.fillStyle;
    if (s.startsWith('#')) return { c: s, a: 1 };
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(',').map(Number); return { c: '#' + p.slice(0, 3).map(x => Math.round(x).toString(16).padStart(2, '0')).join(''), a: p[3] ?? 1 }; }
    return { c: '#000000', a: 1 };
  }
  function decl(body) {
    const o = {};
    String(body || '').split(';').forEach(d => { const i = d.indexOf(':'); if (i > 0) o[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim(); });
    return o;
  }
  const PROPS = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'display', 'visibility'];

  function parseTransform(s) {
    let M = [1, 0, 0, 1, 0, 0];
    const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g; let m;
    while ((m = re.exec(s || ''))) {
      const a = m[2].trim().split(/[\s,]+/).map(Number); let T;
      switch (m[1]) {
        case 'matrix': T = a.slice(0, 6); break;
        case 'translate': T = [1, 0, 0, 1, a[0] || 0, a[1] || 0]; break;
        case 'scale': T = [a[0], 0, 0, a[1] ?? a[0], 0, 0]; break;
        case 'rotate': {
          const r = a[0] * Math.PI / 180, c = Math.cos(r), n = Math.sin(r);
          T = [c, n, -n, c, 0, 0];
          if (a.length > 2) T = mul(mul([1, 0, 0, 1, a[1], a[2]], T), [1, 0, 0, 1, -a[1], -a[2]]);
          break;
        }
        case 'skewX': T = [1, 0, Math.tan(a[0] * Math.PI / 180), 1, 0, 0]; break;
        case 'skewY': T = [1, Math.tan(a[0] * Math.PI / 180), 0, 1, 0, 0]; break;
      }
      M = mul(M, T);
    }
    return M;
  }
  function mul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
  const ap = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];

  /* ---------- path data ---------- */
  function pathCmds(d) {
    const out = []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lcx = 0, lcy = 0, lq = null;
    const s = String(d || '');
    const ws = () => { while (i < s.length && /[\s,]/.test(s[i])) i++; };
    const num = () => {
      ws(); const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(s.slice(i));
      if (!m) throw new Error('Ugyldig sti'); i += m[0].length; return +m[0];
    };
    const flag = () => { ws(); const c = s[i++]; if (c !== '0' && c !== '1') throw new Error('Ugyldigt bueflag'); return c === '1'; };
    const hasNum = () => { ws(); return i < s.length && /[-+.\d]/.test(s[i]); };
    while (true) {
      ws(); if (i >= s.length) break;
      if (/[a-zA-Z]/.test(s[i])) cmd = s[i++];
      else if (!cmd) throw new Error('Ugyldig sti');
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      const ox = rel ? x : 0, oy = rel ? y : 0;
      switch (C) {
        case 'M': x = ox + num(); y = oy + num(); sx = x; sy = y; out.push(['M', x, y]); cmd = rel ? 'l' : 'L'; lq = null; lcx = x; lcy = y; break;
        case 'L': x = ox + num(); y = oy + num(); out.push(['L', x, y]); lq = null; lcx = x; lcy = y; break;
        case 'H': x = ox + num(); out.push(['L', x, y]); lq = null; lcx = x; lcy = y; break;
        case 'V': y = oy + num(); out.push(['L', x, y]); lq = null; lcx = x; lcy = y; break;
        case 'C': { const a = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()]; out.push(['C', ...a]); lcx = a[2]; lcy = a[3]; x = a[4]; y = a[5]; lq = null; break; }
        case 'S': { const c1 = [2 * x - lcx, 2 * y - lcy], a = [ox + num(), oy + num(), ox + num(), oy + num()]; out.push(['C', c1[0], c1[1], ...a]); lcx = a[0]; lcy = a[1]; x = a[2]; y = a[3]; lq = null; break; }
        case 'Q': { const q = [ox + num(), oy + num()], e = [ox + num(), oy + num()]; out.push(q2c(x, y, q, e)); lq = q; x = e[0]; y = e[1]; lcx = x; lcy = y; break; }
        case 'T': { const q = lq ? [2 * x - lq[0], 2 * y - lq[1]] : [x, y], e = [ox + num(), oy + num()]; out.push(q2c(x, y, q, e)); lq = q; x = e[0]; y = e[1]; lcx = x; lcy = y; break; }
        case 'A': {
          const rx = num(), ry = num(), rot = num(), la = flag(), sw = flag(), ex = ox + num(), ey = oy + num();
          arc(x, y, rx, ry, rot, la, sw, ex, ey).forEach(c => out.push(c));
          x = ex; y = ey; lq = null; lcx = x; lcy = y; break;
        }
        case 'Z': out.push(['Z']); x = sx; y = sy; lq = null; lcx = x; lcy = y; cmd = ''; break;
        default: throw new Error('Ukendt stikommando ' + cmd);
      }
      if (C !== 'Z' && !hasNum() && i < s.length && !/[a-zA-Z]/.test(s[i])) break;
    }
    return out;
  }
  function q2c(x, y, q, e) { return ['C', x + 2 / 3 * (q[0] - x), y + 2 / 3 * (q[1] - y), e[0] + 2 / 3 * (q[0] - e[0]), e[1] + 2 / 3 * (q[1] - e[1]), e[0], e[1]]; }
  function arc(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
    if (!rx || !ry) return [['L', x2, y2]];
    rx = Math.abs(rx); ry = Math.abs(ry);
    const p = phi * Math.PI / 180, cp = Math.cos(p), sp = Math.sin(p);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
    let lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry); if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    let num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p; num = Math.max(0, num);
    let co = Math.sqrt(num / (rx * rx * y1p * y1p + ry * ry * x1p * x1p)); if (fa === fs) co = -co;
    const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
    const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
    let t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry), dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fs && dt > 0) dt -= 2 * Math.PI; if (fs && dt < 0) dt += 2 * Math.PI;
    const n = Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9), d = dt / n, k = 4 / 3 * Math.tan(d / 4), out = [];
    const pt = (t) => [cx + rx * Math.cos(t) * cp - ry * Math.sin(t) * sp, cy + rx * Math.cos(t) * sp + ry * Math.sin(t) * cp];
    const der = (t) => [-rx * Math.sin(t) * cp - ry * Math.cos(t) * sp, -rx * Math.sin(t) * sp + ry * Math.cos(t) * cp];
    for (let j = 0; j < n; j++) {
      const a = t1 + j * d, b = a + d, P0 = pt(a), P3 = pt(b), D0 = der(a), D3 = der(b);
      out.push(['C', P0[0] + k * D0[0], P0[1] + k * D0[1], P3[0] - k * D3[0], P3[1] - k * D3[1], P3[0], P3[1]]);
    }
    return out;
  }
  function ellipseCmds(cx, cy, rx, ry) {
    const k = .5523;
    return [['M', cx + rx, cy], ['C', cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry], ['C', cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy], ['C', cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry], ['C', cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy], ['Z']];
  }
  const A = (el, n) => parseFloat(el.getAttribute(n)) || 0;
  function shape(el) {
    switch (el.localName) {
      case 'path': return pathCmds(el.getAttribute('d'));
      case 'rect': { const x = A(el, 'x'), y = A(el, 'y'), w = A(el, 'width'), h = A(el, 'height'); if (!w || !h) return null; return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']]; }
      case 'circle': return ellipseCmds(A(el, 'cx'), A(el, 'cy'), A(el, 'r'), A(el, 'r'));
      case 'ellipse': return ellipseCmds(A(el, 'cx'), A(el, 'cy'), A(el, 'rx'), A(el, 'ry'));
      case 'line': return [['M', A(el, 'x1'), A(el, 'y1')], ['L', A(el, 'x2'), A(el, 'y2')]];
      case 'polyline': case 'polygon': {
        const n = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number), c = [];
        for (let i = 0; i + 1 < n.length; i += 2) c.push([i ? 'L' : 'M', n[i], n[i + 1]]);
        if (el.localName === 'polygon') c.push(['Z']); return c.length > 1 ? c : null;
      }
    }
    return null;
  }

  /** Parse SVG-tekst til stier i SVG-brugerkoordinater. */
  function parse(text) {
    warnings = new Set();
    const dom = new DOMParser().parseFromString(text, 'image/svg+xml');
    const root = dom.documentElement;
    if (!root || root.localName !== 'svg' || dom.querySelector('parsererror')) throw new Error('Filen er ikke en gyldig SVG.');
    const css = {};
    dom.querySelectorAll('style').forEach(st => st.textContent.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^}]*)\}/g, (_, sel, body) => {
      sel.split(',').forEach(x => { x = x.trim(); css[x] = Object.assign(css[x] || {}, decl(body)); });
    }));
    const out = [];
    const SKIP = new Set(['defs', 'clipPath', 'mask', 'style', 'title', 'desc', 'metadata', 'symbol', 'linearGradient', 'radialGradient', 'pattern', 'marker', 'script', 'foreignObject', 'filter']);
    function styleOf(el, inh) {
      const st = Object.assign({}, inh);
      PROPS.forEach(p => { if (el.hasAttribute(p)) st[p] = el.getAttribute(p); });
      const rules = [el.localName, ...(el.getAttribute('class') || '').split(/\s+/).filter(Boolean).map(c => '.' + c), el.id ? '#' + el.id : null].filter(Boolean);
      rules.forEach(r => css[r] && PROPS.forEach(p => { if (css[r][p] != null) st[p] = css[r][p]; }));
      const inl = decl(el.getAttribute('style')); PROPS.forEach(p => { if (inl[p] != null) st[p] = inl[p]; });
      st._op = (inh._op ?? 1) * (el.hasAttribute('opacity') || inl.opacity != null || rules.some(r => css[r] && css[r].opacity != null) ? parseFloat(st.opacity) : 1);
      return st;
    }
    function emit(el, M, st) {
      let c; try { c = shape(el); } catch (e) { warnings.add('En sti kunne ikke læses og er sprunget over.'); return; }
      if (!c) return;
      const f = color(st.fill ?? '#000'), s = color(st.stroke);
      if (!f && !s) return;
      const sc = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2]));
      const cmds = c.map(q => { if (q[0] === 'Z') return q; const r = [q[0]]; for (let i = 1; i < q.length; i += 2) r.push(...ap(M, q[i], q[i + 1])); return r; });
      const op = st._op ?? 1;
      out.push({
        cmds, f: f ? f.c : null, fo: f ? +(f.a * (parseFloat(st['fill-opacity'] ?? 1)) * op).toFixed(3) : 1,
        s: s ? s.c : null, so: s ? +(s.a * (parseFloat(st['stroke-opacity'] ?? 1)) * op).toFixed(3) : 1,
        w: s ? (parseFloat(st['stroke-width'] ?? 1) || 1) * sc : 0, nz: (st['fill-rule'] || 'nonzero') !== 'evenodd',
      });
    }
    function walk(el, M, inh) {
      for (const ch of el.children) {
        const tag = ch.localName;
        if (SKIP.has(tag)) continue;
        if (tag === 'text') { warnings.add('Tekst i SVG\'en er ikke med. Konvertér tekst til kurver før import.'); continue; }
        if (tag === 'image') { warnings.add('Indlejrede billeder er ikke med (kun vektor).'); continue; }
        const st = styleOf(ch, inh);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        let M2 = ch.hasAttribute('transform') ? mul(M, parseTransform(ch.getAttribute('transform'))) : M;
        if (tag === 'g' || tag === 'a' || tag === 'switch') walk(ch, M2, st);
        else if (tag === 'svg') walk(ch, mul(M2, [1, 0, 0, 1, A(ch, 'x'), A(ch, 'y')]), st);
        else if (tag === 'use') {
          const href = ch.getAttribute('href') || ch.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
          const ref = href && dom.getElementById(href.slice(1));
          if (!ref) continue;
          const M3 = mul(M2, [1, 0, 0, 1, A(ch, 'x'), A(ch, 'y')]);
          if (ref.localName === 'symbol' || ref.localName === 'g') walk(ref, M3, styleOf(ref, st)); else { const st2 = styleOf(ref, st); emit(ref, ref.hasAttribute('transform') ? mul(M3, parseTransform(ref.getAttribute('transform'))) : M3, st2); }
        } else emit(ch, M2, st);
      }
    }
    walk(root, [1, 0, 0, 1, 0, 0], { fill: '#000', _op: 1 });
    if (!out.length) throw new Error('SVG\'en indeholder ingen former, der kan bruges.');
    return { paths: out, warnings: [...warnings] };
  }

  /** Skalér til symbolformat: enheder = pt ved 1:100 (som bilag 13a). */
  function toSymbol(parsed, heightM, M13) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    parsed.paths.forEach(p => p.cmds.forEach(q => { for (let i = 1; i < q.length; i += 2) { const h = p.s ? p.w / 2 : 0; x0 = Math.min(x0, q[i] - h); x1 = Math.max(x1, q[i] + h); y0 = Math.min(y0, q[i + 1] - h); y1 = Math.max(y1, q[i + 1] + h); } }));
    const targetH = heightM / M13, k = targetH / Math.max(1e-6, y1 - y0), pad = .3;
    const f = v => +v.toFixed(3);
    const paths = parsed.paths.map(p => {
      const d = p.cmds.map(q => q[0] === 'Z' ? 'z' : q[0] + q.slice(1).map((v, i) => f(i % 2 ? (v - y0) * k + pad : (v - x0) * k + pad)).join(' ')).join('');
      const o = { d };
      if (p.f) { o.f = p.f; if (p.fo < 1) o.fo = p.fo; if (p.nz) o.nz = 1; }
      if (p.s) { o.s = p.s; o.w = f(p.w * k); if (p.so < 1) o.so = p.so; }
      return o;
    });
    return { w: f((x1 - x0) * k + 2 * pad), h: f((y1 - y0) * k + 2 * pad), paths };
  }
  return { parse, toSymbol };
})();
