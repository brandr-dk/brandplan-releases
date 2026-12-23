import pymupdf as fitz, json, re, sys, io
from svgelements import SVG, Path, Shape, Color

SRC = sys.argv[1]
OUT = sys.argv[2]

d = fitz.open(SRC)
p = d[0]
dr = p.get_drawings()


def groups(xmin, xmax, ymin):
    rs = sorted([q['rect'] for q in dr if q['rect'].x0 >= xmin and q['rect'].x1 <= xmax and q['rect'].y0 >= ymin], key=lambda r: r.y0)
    gs = []
    for r in rs:
        if gs and r.y0 <= gs[-1][3] + 3:
            g = gs[-1]
            gs[-1] = [min(g[0], r.x0), g[1], max(g[2], r.x1), max(g[3], r.y1)]
        else:
            gs.append([r.x0, r.y0, r.x1, r.y1])
    return gs


sym = groups(30, 160, 390)
lab = groups(240, 600, 390)
assert len(sym) == len(lab) == 85, (len(sym), len(lab))

names = [
    "Gående branddør EI2 30-C [BD-dør 30]",
    "Gående branddør EI2 30 [BD-dør 30 M]",
    "Gående branddør EI2 60-C [BD-dør 60]",
    "Dør (nr. iht. signaturforklaring)",
    "Personbelastning for området eller det aktuelle rum",
    "Personantal for denne flugtvej",
    "Flugtvejsarmatur",
    "Flugtvejsarmatur med retningspil (venstre)",
    "Flugtvejsarmatur med retningspil (dobbelt)",
    "Dynamisk flugtvejsarmatur",
    "Selvlysende flugtvejspiktogram",
    "Selvlysende flugtvejspiktogram med retningspil (venstre)",
    "Selvlysende flugtvejspiktogram med retningspil (dobbelt)",
    "Udgang i flugtvej (ikke skiltet)",
    "Flugtvejsdør med simpelt dørgreb, evt. betjeningsvenlig vrider",
    "Flugtvejsdør med dørgreb iht. DS/EN 179 med håndtag",
    "Flugtvejsdør med dørgreb iht. DS/EN 179 med trykplade",
    "Flugtvejsdør med dørgreb iht. DS/EN 1125 (vandret stang)",
    "Redningsåbning for brandredning",
    "Redningsåbning for anstigningsmulighed eller røgudluftning alene",
    "Centraludstyr ABA-anlæg (Automatisk brandalarmanlæg)",
    "Centraludstyr AVS-anlæg (Sprinklercentral)",
    "Centraludstyr ABV-anlæg (Automatisk brandventilationsanlæg)",
    "Centraludstyr ATA-anlæg (Automatisk tryksætningsanlæg)",
    "Centraludstyr for automatisk varslingsanlæg/undertavle",
    "Centraludstyr for internt varslingsanlæg/undertavle",
    "Centraludstyr aspirationsanlæg",
    "Dækket område af ARS-anlæg (Automatisk rumslukningsanlæg)",
    "Horisontal brandventilationsåbning",
    "Vertikal brandventilationsåbning",
    "Udsugningssted for mekanisk brandventilation",
    "Erstatningsluftsåbning til brandventilation",
    "Indblæsningssted for mekanisk erstatningsluft",
    "Horisontal røgudluftningsåbning/air-release, f.eks. i tagkonstruktion",
    "Vertikal røgudluftningsåbning/air-release, f.eks. i facade",
    "Udsugningssted for mekanisk røgudluftning",
    "Impulsventilator (envejs)",
    "Impulsventilator (vendbar)",
    "Aktiveringstryk for brandventilation",
    "Aktiveringstryk for røgudluftning",
    "Dør med ABDL-anlæg",
    "Dør med ABDL-anlæg (friløbspumpe)",
    "Dør med automatisk flugtvejsdøråbner",
    "Nødåbner",
    "Røgalarm",
    "Alarmtryk",
    "Internt varslingstryk",
    "Nøgleboks",
    "Blink/blitz til indikering for redningsberedskabet",
    "Blink/blitz, sprinklercentral",
    "Blink/blitz, optisk varsling",
    "Kommunikationsanlæg (to-vejs)",
    "Kommunikationsanlæg (en-vejs)",
    "Brandmandselevator",
    "Evakueringselevator",
    "Ophængningssted for plan",
    "Samlingssted",
    "Slangevinde",
    "Håndsprøjtebatteri",
    "Trykvandsslukker",
    "Kulsyreslukker",
    "Pulverslukker",
    "Fedt- og fritureslukker",
    "Punktslukningsudstyr",
    "Branddasker",
    "Brandtæppe",
    "Trykflasker",
    "Brandbart materiale",
    "Eksplosionsfarligt materiale",
    "Brandnærende materiale",
    "Radioaktivitet",
    "Anden fare",
    "Ladestation",
    "Opmarchfelt for redningsberedskabets køretøj",
    "Redningsberedskabets primære indtrængningsvej",
    "Bom eller pullert",
    "Brandhane",
    "Stigrørsindløb",
    "Stigrørsindløb til stigrør med trykforøgeranlæg",
    "Stigrørsindløb til tryksat stigrør",
    "Indgang til traditionel flugtvejstrappe",
    "Indgang til sikkerhedstrappe med luftsluser",
    "Indgang til sikkerhedstrappe udført med ATA-anlæg",
    "Stigrørsudtag (C-storzkobling)",
    "Skiltning for brandvej eller brandredningsareal",
]
assert len(names) == 85


def cat(i):
    if i <= 3: return "Døre"
    if i <= 19: return "Flugtveje"
    if i <= 56: return "Brandtekniske installationer"
    if i <= 65: return "Slukningsudstyr"
    if i <= 72: return "Brandmæssige oplag"
    return "Redningsberedskabets indsatsforhold"


def hexc(c):
    if c is None or c.value is None or c.alpha == 0: return None
    return "#%02x%02x%02x" % (c.red, c.green, c.blue)


def fmt(v): return ("%.2f" % v).rstrip('0').rstrip('.') or '0'


def tod(items, ox, oy):
    s = []; last = None
    def mv(a):
        if last is None or abs(last.x - a.x) > 1e-3 or abs(last.y - a.y) > 1e-3:
            s.append('M%s %s' % (fmt(a.x - ox), fmt(a.y - oy)))
    for it in items:
        op = it[0]
        if op == 'l':
            a, b = it[1], it[2]; mv(a)
            s.append('L%s %s' % (fmt(b.x - ox), fmt(b.y - oy))); last = b
        elif op == 'c':
            a, c1, c2, b = it[1:5]; mv(a)
            s.append('C%s %s %s %s %s %s' % (fmt(c1.x - ox), fmt(c1.y - oy), fmt(c2.x - ox), fmt(c2.y - oy), fmt(b.x - ox), fmt(b.y - oy))); last = b
        elif op == 're':
            r = it[1]; o = it[2] if len(it) > 2 else 1
            if False:
                s.append('M%s %sv%sh%sv%sz' % (fmt(r.x0 - ox), fmt(r.y0 - oy), fmt(r.height), fmt(r.width), fmt(-r.height)))
            else:
                s.append('M%s %sh%sv%sh%sz' % (fmt(r.x0 - ox), fmt(r.y0 - oy), fmt(r.width), fmt(r.height), fmt(-r.width)))
            last = None
        elif op == 'qu':
            q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll]
            s.append('M' + 'L'.join('%s %s' % (fmt(p_.x - ox), fmt(p_.y - oy)) for p_ in pts) + 'z'); last = None
    return ''.join(s)


def hx(c):
    if c is None: return None
    return '#%02x%02x%02x' % tuple(round(v * 255) for v in c[:3])


out = []
for i, (g, name) in enumerate(zip(sym, names)):
    pad = 0.3; ox = g[0] - pad; oy = g[1] - pad
    R = fitz.Rect(g[0] - 1, g[1] - 1, g[2] + 1, g[3] + 1)
    paths = []
    for q in dr:
        if not R.contains(q['rect']): continue
        dd = tod(q['items'], ox, oy)
        if q.get('closePath') and not dd.endswith('z'): dd += 'z'
        t = q['type']
        f = hx(q.get('fill')) if 'f' in t else None
        st = hx(q.get('color')) if 's' in t else None
        e = dict(d=dd, f=f, s=st, w=round(q.get('width') or 0, 3) if st else None, r=None)
        if f and q.get('fill_opacity') not in (None, 1): e['fo'] = round(q['fill_opacity'], 2)
        if st and q.get('dashes') and not q['dashes'].startswith('[] '): e['da'] = q['dashes']
        paths.append({k: v for k, v in e.items() if v})
    out.append(dict(id="s%02d" % i, name=name, cat=cat(i), w=round(g[2] - g[0] + 2 * pad, 2), h=round(g[3] - g[1] + 2 * pad, 2), paths=paths))

json.dump(out, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print("bytes", len(json.dumps(out)), file=sys.stderr)
