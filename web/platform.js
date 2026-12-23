'use strict';
/* =========================================================================
   Platform: samme kode kører som webside (artifact/browser) og som Mac-app
   (Tauri). I Tauri læses og skrives filer direkte på disken, så brandplanen
   kan gemmes i sagsmappen og symbolbiblioteket kan ligge i fælles OneDrive.
   ========================================================================= */
const Platform = (() => {
  const T = window.__TAURI__;
  const isTauri = !!(T && T.dialog && T.fs);
  let currentPath = null;           // stien til den åbne tegning (kun Tauri)
  let DL;                           // claude.ai downloads-kapabilitet
  if (!isTauri && window.claude && window.claude.use) window.claude.use('downloads').then(d => { DL = d; }).catch(() => { DL = null; });

  const base = p => p.split(/[\\/]/).pop();
  const dir = p => p.replace(/[\\/][^\\/]*$/, '');
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
  };

  function pickBrowser(accept) {
    return new Promise(res => {
      const i = document.getElementById('filePick'); i.accept = accept; i.value = '';
      i.onchange = async () => { const f = i.files[0]; if (!f) return res(null); res({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), type: f.type }); };
      i.click();
    });
  }
  async function pickTauri(exts, label) {
    const path = await T.dialog.open({ multiple: false, filters: [{ name: label, extensions: exts }] });
    if (!path) return null;
    const p = typeof path === 'string' ? path : path.path;
    return { name: base(p), bytes: await T.fs.readFile(p), path: p };
  }

  return {
    isTauri,
    get currentPath() { return currentPath; },
    ls,
    /** Åbn en PDF. Returnerer {name, bytes} eller null. */
    async openPdf() {
      if (isTauri) { const r = await pickTauri(['pdf'], 'PDF-tegning'); if (r) currentPath = r.path; return r; }
      currentPath = null; return pickBrowser('application/pdf,.pdf');
    },
    setDropped() { currentPath = null; },
    setCurrent(p) { currentPath = p; },
    /** Vælg flere PDF'er (kun Mac-appen). Returnerer stier. */
    async openPdfs(title) {
      if (!isTauri) return [];
      const r = await T.dialog.open({ multiple: true, title, filters: [{ name: 'PDF-tegninger', extensions: ['pdf'] }] });
      if (!r) return [];
      return (Array.isArray(r) ? r : [r]).map(p => typeof p === 'string' ? p : p.path);
    },
    async readFile(p) { return T.fs.readFile(p); },
    async readText(p) {
      if (!isTauri) return null;
      try { if (!(await T.fs.exists(p))) return null; return new TextDecoder().decode(await T.fs.readFile(p)); } catch (e) { return null; }
    },
    async exists(p) { try { return isTauri && await T.fs.exists(p); } catch (e) { return false; } },
    async listDir(p) {
      if (!isTauri) return null;
      try { return (await T.fs.readDir(p)).map(e => ({ name: e.name, dir: !!e.isDirectory })); } catch (e) { return null; }
    },
    async writeFile(p, bytes) { await T.fs.writeFile(p, bytes); },
    async mkdir(p) { if (!isTauri) return false; try { if (await T.fs.exists(p)) return true; await T.fs.mkdir(p, { recursive: true }); return true; } catch (e) { return false; } },
    async openFile(accept, exts, label) {
      return isTauri ? pickTauri(exts, label) : pickBrowser(accept);
    },
    /** Gem en fil. I Tauri foreslås samme mappe som tegningen. */
    async save(name, data, mime, opts = {}) {
      const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
      if (isTauri) {
        const d0 = opts.dir || (currentPath ? dir(currentPath) : null);
        const def = d0 ? d0 + '/' + name : name;
        const p = await T.dialog.save({ defaultPath: def, filters: [{ name: name.split('.').pop().toUpperCase(), extensions: [name.split('.').pop()] }] });
        if (!p) return { ok: false, msg: 'Gem annulleret' };
        await T.fs.writeFile(p, bytes);
        if (opts.setCurrent) currentPath = p;
        return { ok: true, msg: 'Gemt i ' + dir(p).split('/').slice(-2).join('/'), path: p };
      }
      if (DL) {
        try { await DL.save({ filename: name, data: new Blob([bytes], { type: mime }) }); return { ok: true, msg: 'Gemt: ' + name }; }
        catch (e) {
          if (e && e.code === 'declined') return { ok: false, msg: 'Gem annulleret' };
          if (e && e.code === 'rate_limited') return { ok: false, msg: 'Vent et øjeblik og prøv igen.' };
        }
      }
      // iPad/iPhone: brug del-menuen (Gem i Arkiver → OneDrive), ellers havner filen i Overførsler
      const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
      if (coarse && navigator.canShare) {
        const file = new File([bytes], name, { type: mime });
        if (navigator.canShare({ files: [file] })) {
          const share = async () => { try { await navigator.share({ files: [file] }); return true; } catch (e) { return false; } };
          try { await navigator.share({ files: [file] }); return { ok: true, msg: 'Gemt / delt: ' + name }; }
          catch (e) {
            if (e && e.name === 'AbortError') return { ok: false, msg: 'Gem annulleret' };
            if (e && e.name === 'NotAllowedError') return { ok: false, needTap: true, share };
          }
        }
      }
      const url = URL.createObjectURL(new Blob([bytes], { type: mime })), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { ok: true, msg: 'Gemt: ' + name };
    },
    /* ---- fælles symbolbibliotek ---- */
    libPath() { return ls.get('brandr.libPath'); },
    async chooseLibPath() {
      if (!isTauri) return null;
      const p = await T.dialog.save({ defaultPath: 'brandr-symboler.json', filters: [{ name: 'Symbolbibliotek', extensions: ['json'] }] });
      if (p) ls.set('brandr.libPath', p);
      return p;
    },
    async readLib() {
      const p = this.libPath();
      if (isTauri && p) {
        try { if (T.fs.exists && !(await T.fs.exists(p))) return null; return JSON.parse(new TextDecoder().decode(await T.fs.readFile(p))); } catch (e) { console.warn(e); return null; }
      }
      try { return JSON.parse(ls.get('brandr.symlib') || 'null'); } catch (e) { return null; }
    },
    async writeLib(lib) {
      ls.set('brandr.symlib', JSON.stringify(lib));
      const p = this.libPath();
      if (isTauri && p) { try { await T.fs.writeFile(p, new TextEncoder().encode(JSON.stringify(lib, null, 1))); } catch (e) { console.warn(e); return false; } }
      return true;
    },
  };
})();
