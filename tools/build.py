"""Byg Brandr Brandplan.

  python3 tools/build.py artifact   -> dist-artifact/brandr-brandplan.html (biblioteker fra cdnjs)
  python3 tools/build.py tauri      -> dist/index.html + dist/lib (alt lokalt, til Mac-appen)
"""
import os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = lambda f: open(os.path.join(ROOT, 'web', f), encoding='utf-8').read()
mode = sys.argv[1] if len(sys.argv) > 1 else 'tauri'
if mode == 'test':
    mode = 'tauri'
CDN = ('<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>\n'
       '<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"></script>\n'
       '<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"></script>\n'
       '<script src="https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js"></script>\n'
       '<script src="https://cdn.jsdelivr.net/npm/node-forge@1.4.5/dist/forge.min.js"></script>')
# Mac-appen bruger en rigtig PDF-worker (tegner i baggrunden, så store filer ikke låser vinduet)
LOCAL = ('<script src="lib/pdf.min.js"></script>\n<script>window.BRANDR_WORKER = "lib/pdf.worker.min.js";</script>\n<script src="lib/pdf-lib.min.js"></script>\n<script src="lib/fontkit.umd.min.js"></script>\n<script src="lib/forge.min.js"></script>')
import json
VERSION = json.load(open(os.path.join(ROOT, 'package.json')))['version']
s = W('shell.html')
s = s.replace('<!--LIBS-->', CDN if mode == 'artifact' else LOCAL)
# Brandr-skrift (IBM Plex Sans, OFL) og logo til tegningshovedet – lægges ind i appen som base64
import base64
A = lambda f: base64.b64encode(open(os.path.join(ROOT, 'web', 'assets', f), 'rb').read()).decode()
ASSETS = ('<script>window.BRANDR_ASSETS = ' + json.dumps({
    'plex400': A('IBMPlexSans-400.ttf'), 'plex600': A('IBMPlexSans-600.ttf'), 'plex700': A('IBMPlexSans-700.ttf'),
    'logo': 'data:image/png;base64,' + A('brandr-logo.png')}) + ';</script>')
s = s.replace('<!--ASSETS-->', ASSETS)
s = s.replace('<!--SYMS-->', W('symbols.json').replace('</', '<\\/'))
s = s.replace('<!--KURVER-->', W('korekurver.json').replace('</', '<\\/'))   # kørekurver (V5-K5), lavet med tools/korekurver.mjs
s = s.replace('<!--PLATFORM-->', W('platform.js')).replace('<!--BDOK-->', W('bdok.js')).replace('<!--SVGIMPORT-->', W('svgimport.js')).replace('<!--APP-->', W('app.js').replace('__VERSION__', VERSION)).replace('<!--SIDER-->', W('sider.js')).replace('<!--SAMLING-->', W('samling.js')).replace('<!--UNDERSKRIFT-->', W('underskrift.js'))
if mode == 'artifact':
    out = os.path.join(ROOT, 'dist-artifact'); os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'brandr-brandplan.html'), 'w', encoding='utf-8').write(s)
else:
    out = os.path.join(ROOT, 'dist'); shutil.rmtree(out, ignore_errors=True); os.makedirs(os.path.join(out, 'lib'))
    nm = os.path.join(ROOT, 'node_modules')
    shutil.copy(os.path.join(nm, 'pdfjs-dist/build/pdf.min.js'), os.path.join(out, 'lib'))
    shutil.copy(os.path.join(nm, 'pdfjs-dist/build/pdf.worker.min.js'), os.path.join(out, 'lib'))
    shutil.copy(os.path.join(nm, 'pdf-lib/dist/pdf-lib.min.js'), os.path.join(out, 'lib'))
    shutil.copy(os.path.join(nm, '@pdf-lib/fontkit/dist/fontkit.umd.min.js'), os.path.join(out, 'lib'))
    shutil.copy(os.path.join(nm, 'node-forge/dist/forge.min.js'), os.path.join(out, 'lib'))
    html = ('<!doctype html><html lang="da"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + s + '</body></html>')
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(html)
print('Bygget:', mode, '->', out)
