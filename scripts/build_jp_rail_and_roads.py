#!/usr/bin/env python3
"""
Build real physical curved railway & expressway geometry GeoJSON/JSON snapshots
from official Japanese Government MLIT National Land Numerical Information:
- N02-24 (2024 Railway Sections, includes Hokuriku Shinkansen Tsuruga extension)
- N06-23 (2023 Highway Sections)

Outputs:
- public/data/jp-rail-geo.json        (10 Shinkansen lines + 7 Urban Rail + 8 Limited Express)
- public/data/jp-expressways-geo.json (All matched expressways in expresswaysData & jpExtendedData)
"""

import collections
import io
import json
import math
import os
import re
import urllib.request
import zipfile

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_RAIL = os.path.join(ROOT_DIR, 'public', 'data', 'jp-rail-geo.json')
OUT_EXP = os.path.join(ROOT_DIR, 'public', 'data', 'jp-expressways-geo.json')
OUT_ALL_RAIL = os.path.join(ROOT_DIR, 'public', 'data', 'jp-all-railways.json')
OUT_ALL_STATIONS = os.path.join(ROOT_DIR, 'public', 'data', 'jp-all-stations.json')

SCRATCH_MLIT = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c766b532-5748-41e7-97d3-9f75f9f5d5f2/scratch/mlit'
N02_URL = 'https://nlftp.mlit.go.jp/ksj/gml/data/N02/N02-24/N02-24_GML.zip'
N06_URL = 'https://nlftp.mlit.go.jp/ksj/gml/data/N06/N06-23/N06-23_GML.zip'


def load_zip_bytes(cache_name, url):
    cache_path = os.path.join(SCRATCH_MLIT, cache_name)
    if os.path.exists(cache_path) and os.path.getsize(cache_path) > 100000:
        print(f'Using cached {cache_path}')
        with open(cache_path, 'rb') as f:
            return io.BytesIO(f.read())
    print(f'Downloading {url} ...')
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = resp.read()
    os.makedirs(SCRATCH_MLIT, exist_ok=True)
    with open(cache_path, 'wb') as f:
        f.write(data)
    return io.BytesIO(data)


def pt_dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def perp_dist(pt, a, b):
    if a == b:
        return pt_dist(pt, a)
    dx = b[0] - a[0]
    dy = b[1] - a[1]
    t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    return math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy))


def rdp(pts, eps):
    if len(pts) <= 2 or eps <= 0:
        return pts
    dmax = 0.0
    idx = 0
    a, b = pts[0], pts[-1]
    for i in range(1, len(pts) - 1):
        d = perp_dist(pts[i], a, b)
        if d > dmax:
            idx = i
            dmax = d
    if dmax > eps:
        left = rdp(pts[: idx + 1], eps)
        right = rdp(pts[idx:], eps)
        return left[:-1] + right
    return [a, b]


def round_pts(pts, dec):
    out = []
    for lat, lng in pts:
        p = [round(lat, dec), round(lng, dec)]
        if not out or out[-1] != p:
            out.append(p)
    return out


def stitch_segments(raw_segs, tol=0.0025):
    """Merge chains whose endpoints touch within tol degrees; never jump across gaps."""
    chains = [list(s) for s in raw_segs if len(s) >= 2]
    changed = True
    while changed:
        changed = False
        used = [False] * len(chains)
        next_chains = []
        for i in range(len(chains)):
            if used[i]:
                continue
            used[i] = True
            cur = list(chains[i])
            merged = True
            while merged:
                merged = False
                for j in range(len(chains)):
                    if used[j]:
                        continue
                    cand = chains[j]
                    if pt_dist(cur[-1], cand[0]) <= tol:
                        cur.extend(cand[1:])
                        used[j] = True
                        merged = True
                        changed = True
                    elif pt_dist(cur[-1], cand[-1]) <= tol:
                        cur.extend(reversed(cand[:-1]))
                        used[j] = True
                        merged = True
                        changed = True
                    elif pt_dist(cur[0], cand[-1]) <= tol:
                        cur = cand[:-1] + cur
                        used[j] = True
                        merged = True
                        changed = True
                    elif pt_dist(cur[0], cand[0]) <= tol:
                        cur = list(reversed(cand[1:])) + cur
                        used[j] = True
                        merged = True
                        changed = True
            next_chains.append(cur)
        chains = next_chains
    return chains


def chain_span_along_route(chain, station_pts):
    """Find best projection index (float 0..N-1) along station_pts for start & end of a chain."""
    def proj(p):
        best_pos = 0.0
        best_d = 1e9
        for i in range(len(station_pts) - 1):
            a, b = station_pts[i], station_pts[i + 1]
            dx, dy = b[0] - a[0], b[1] - a[1]
            den = dx * dx + dy * dy
            t = 0.0 if den == 0 else max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / den))
            d = math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
            if d < best_d:
                best_d = d
                best_pos = i + t
        return best_pos, best_d

    t0, d0 = proj(chain[0])
    t1, d1 = proj(chain[-1])
    return t0, t1, max(d0, d1)


def order_continuous_along_stations(chains, station_pts):
    """Build a clean, non-backtracking continuous path from station 0 -> station N-1."""
    if not chains or len(station_pts) < 2:
        return []
    start_pt, end_pt = station_pts[0], station_pts[-1]
    # Check if the single longest chain already spans the vast majority of endpoints
    longest = max(chains, key=len)
    if pt_dist(longest[0], start_pt) + pt_dist(longest[-1], end_pt) < 0.35 or pt_dist(longest[-1], start_pt) + pt_dist(longest[0], end_pt) < 0.35:
        out = list(longest)
        if pt_dist(out[0], end_pt) + pt_dist(out[-1], start_pt) < pt_dist(out[0], start_pt) + pt_dist(out[-1], end_pt):
            out.reverse()
        return out

    # Multi-chain lines (e.g., Yamagata & Akita Mini-Shinkansen): map chains onto station progress
    mapped = []
    for c in chains:
        t0, t1, max_d = chain_span_along_route(c, station_pts)
        # Discard stray spurs far away from stations (> 0.18 deg) or degenerate stubs
        if max_d > 0.18:
            continue
        oriented = list(c)
        if t1 < t0:
            oriented.reverse()
            t0, t1 = t1, t0
        if t1 - t0 < 0.05 and len(c) < 5:
            continue
        mapped.append((t0, t1, oriented))

    if not mapped:
        return list(longest)

    mapped.sort(key=lambda x: (x[0], -(x[1] - x[0])))
    out = []
    cur_t = -0.2
    for t0, t1, c in mapped:
        if t1 <= cur_t + 0.05:
            continue
        if not out:
            out.extend(c)
            cur_t = t1
        else:
            # Skip already-covered prefix points so we never jump backward
            pts_to_add = c
            if t0 < cur_t:
                # trim prefix points close to/behind out[-1]
                best_k = 0
                best_d = 1e9
                for k, p in enumerate(c):
                    d = pt_dist(p, out[-1])
                    if d < best_d:
                        best_d = d
                        best_k = k
                pts_to_add = c[best_k:]
            if pts_to_add:
                if pt_dist(out[-1], pts_to_add[0]) < 0.005:
                    out.extend(pts_to_add[1:])
                else:
                    out.extend(pts_to_add)
                cur_t = max(cur_t, t1)
    return out if len(out) >= 2 else list(longest)


def extract_rail_segs(feats, specs):
    out = []
    for op_sub, name_eq, bbox in specs:
        for f in feats:
            p = f['properties']
            if op_sub and op_sub not in str(p.get('N02_004', '')):
                continue
            if p.get('N02_003') != name_eq:
                continue
            geom = f['geometry']
            seqs = [geom['coordinates']] if geom['type'] == 'LineString' else geom['coordinates']
            for seq in seqs:
                if bbox:
                    la0, la1, lo0, lo1 = bbox
                    run = []
                    for pt in seq:
                        lat, lng = pt[1], pt[0]
                        if la0 <= lat <= la1 and lo0 <= lng <= lo1:
                            run.append([lat, lng])
                        else:
                            if len(run) >= 2:
                                out.append(run)
                            run = []
                    if len(run) >= 2:
                        out.append(run)
                else:
                    pts = [[pt[1], pt[0]] for pt in seq]
                    if len(pts) >= 2:
                        out.append(pts)
    return out


def extract_exp_segs(feats, specs):
    out = []
    for name_eq, bbox in specs:
        for f in feats:
            p = f['properties']
            if p.get('N06_007') != name_eq:
                continue
            geom = f['geometry']
            seqs = [geom['coordinates']] if geom['type'] == 'LineString' else geom['coordinates']
            for seq in seqs:
                if bbox:
                    la0, la1, lo0, lo1 = bbox
                    run = []
                    for pt in seq:
                        lat, lng = pt[1], pt[0]
                        if la0 <= lat <= la1 and lo0 <= lng <= lo1:
                            run.append([lat, lng])
                        else:
                            if len(run) >= 2:
                                out.append(run)
                            run = []
                    if len(run) >= 2:
                        out.append(run)
                else:
                    pts = [[pt[1], pt[0]] for pt in seq]
                    if len(pts) >= 2:
                        out.append(pts)
    return out


def load_shinkansen_definitions():
    path = os.path.join(ROOT_DIR, 'src', 'data', 'shinkansenData.js')
    with open(path, encoding='utf-8') as f:
        txt = f.read()
    st_coords = {}
    for m in re.finditer(r"S\('([A-Z0-9_]+)',\s*'[^']+',\s*'[^']+',\s*([0-9.]+),\s*([0-9.]+)", txt):
        st_coords[m.group(1)] = [float(m.group(2)), float(m.group(3))]
    line_stations = {}
    for m in re.finditer(r"code:\s*'([A-Z]+)'[\s\S]*?stationIds:\s*\[([^\]]+)\]", txt):
        code = m.group(1)
        ids = re.findall(r"'([A-Z0-9_]+)'", m.group(2))
        line_stations[code] = [st_coords[sid] for sid in ids if sid in st_coords]
    return line_stations


SUBWAY_OPS = {
    '東京地下鉄', '東京都', '大阪市高速電気軌道', '名古屋市', '札幌市', '横浜市',
    '京都市', '神戸市', '福岡市', '仙台市', '埼玉高速鉄道', '横浜高速鉄道',
    '東京臨海高速鉄道', '東葉高速鉄道', '北大阪急行電鉄',
}

CAT_PRIORITY = ['shinkansen', 'jr', 'metro', 'private', 'third_sector', 'tram_mono']

FAMOUS_LINE_COLORS = [
    ('山手線', '#80c241'),
    ('大阪環状線', '#e60012'),
    ('中央線', '#f15a22'),
    ('京浜東北', '#00b2e5'),
    ('根岸線', '#00b2e5'),
    ('総武線', '#eab308'),
    ('京葉線', '#c9252f'),
    ('埼京線', '#00ac9a'),
    ('常磐線', '#00b261'),
    ('関西空港', '#0072bc'),
    ('銀座線', '#ff9500'),
    ('丸ノ内線', '#f62e36'),
    ('日比谷線', '#9ca3af'),
    ('東西線', '#009bbf'),
    ('千代田線', '#00bb85'),
    ('有楽町線', '#c1a470'),
    ('半蔵門線', '#8f76d6'),
    ('南北線', '#00ac9b'),
    ('副都心線', '#9c5e31'),
    ('浅草線', '#e85298'),
    ('三田線', '#0079c2'),
    ('新宿線', '#6cbb5a'),
    ('大江戸線', '#b6007a'),
    ('御堂筋線', '#e5171f'),
    ('谷町線', '#522886'),
    ('四つ橋線', '#0078ba'),
    ('千日前線', '#e44d93'),
    ('堺筋線', '#814721'),
    ('長堀鶴見緑地線', '#a9cc51'),
    ('今里筋線', '#ee7b1a'),
    ('南港ポートタウン線', '#00a0de'),
]

OPERATOR_COLORS = [
    ('北海道旅客鉄道', '#03c13d'),
    ('東日本旅客鉄道', '#008c45'),
    ('東海旅客鉄道', '#f57f20'),
    ('西日本旅客鉄道', '#0072bc'),
    ('四国旅客鉄道', '#00a3e0'),
    ('九州旅客鉄道', '#e60012'),
    ('東急', '#da0442'),
    ('小田急', '#1e78c8'),
    ('京王', '#dd0077'),
    ('西武', '#003399'),
    ('東武', '#0f6cc3'),
    ('京浜急行', '#e8334a'),
    ('京成', '#005aaa'),
    ('相模鉄道', '#00428e'),
    ('名古屋鉄道', '#d12027'),
    ('近畿日本鉄道', '#c41230'),
    ('阪急', '#800000'),
    ('阪神', '#004098'),
    ('京阪', '#006837'),
    ('南海', '#0070c0'),
    ('西日本鉄道', '#005bac'),
    ('首都圏新都市鉄道', '#003399'),
]

CAT_FALLBACK_COLORS = {
    'shinkansen': '#0066cc',
    'jr': '#15803d',
    'metro': '#2563eb',
    'private': '#ea580c',
    'third_sector': '#7c3aed',
    'tram_mono': '#db2777',
}


def haversine_km(a, b):
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6371.0 * 2.0 * math.asin(min(1.0, math.sqrt(h)))


def fast_stitch(raw_segs, prec=4):
    """Fast O(N) endpoint-bucket stitching for thousands of MLIT rail sections."""
    chains = [list(s) for s in raw_segs if len(s) >= 2]

    def key_pt(p):
        return (round(p[0], prec), round(p[1], prec))

    active = {i: c for i, c in enumerate(chains)}
    buckets = collections.defaultdict(set)
    for i, c in active.items():
        buckets[key_pt(c[0])].add(i)
        buckets[key_pt(c[-1])].add(i)

    for i in list(active.keys()):
        if i not in active:
            continue
        while True:
            cur = active[i]
            merged = False
            for end_idx in (-1, 0):
                ep = key_pt(cur[end_idx])
                cands = [j for j in buckets[ep] if j != i and j in active]
                if not cands:
                    continue
                j = cands[0]
                cand = active.pop(j)
                buckets[key_pt(cand[0])].discard(j)
                buckets[key_pt(cand[-1])].discard(j)
                buckets[key_pt(cur[0])].discard(i)
                buckets[key_pt(cur[-1])].discard(i)
                if end_idx == -1:
                    cur = cur + (cand[1:] if key_pt(cand[0]) == ep else list(reversed(cand[:-1])))
                else:
                    cur = (cand[:-1] if key_pt(cand[-1]) == ep else list(reversed(cand[1:]))) + cur
                active[i] = cur
                buckets[key_pt(cur[0])].add(i)
                buckets[key_pt(cur[-1])].add(i)
                merged = True
                break
            if not merged:
                break
    return list(active.values())


def classify_rail(op, name, nc, rc):
    if nc == '1':
        return 'shinkansen'
    if rc in ('13', '14', '15', '16', '21', '22', '23', '24', '25'):
        return 'tram_mono'
    if rc == '12' and (op in SUBWAY_OPS or op == '東京都'):
        return 'metro'
    if nc == '2':
        return 'jr'
    if nc in ('3', '5'):
        return 'third_sector'
    return 'private'


def pick_rail_color(op, name, cat):
    if cat == 'shinkansen':
        if '東海道' in name or '山陽' in name:
            return '#0066cc'
        if '九州' in name or '西九州' in name:
            return '#e60012'
        if '東北' in name or '北海道' in name:
            return '#00a344'
        if '上越' in name:
            return '#f15a22'
        if '北陸' in name:
            return '#008eb3'
        return '#0066cc'
    if cat == 'metro' and '大阪市高速電気軌道' in op and '中央線' in name:
        return '#019a66'
    if cat == 'jr' and '西日本' in op and ('東海道線' in name or '阪和線' in name):
        return '#f68b1e'
    for kw, col in FAMOUS_LINE_COLORS:
        if kw in name:
            return col
    for kw, col in OPERATOR_COLORS:
        if kw in op:
            return col
    return CAT_FALLBACK_COLORS.get(cat, '#334155')


def build_all_japan_rail(rail_feats, station_feats):
    print('\n=== Building ALL Japanese Railways (N02-24: Sections + Stations) ===')
    st_count_by_line = collections.defaultdict(set)
    ops_list, ops_idx = [], {}
    lns_list, lns_idx = [], {}
    st_groups = {}

    for f in station_feats:
        p = f['properties']
        op = p.get('N02_004') or ''
        ln = p.get('N02_003') or ''
        nc = str(p.get('N02_002') or '4')
        rc = str(p.get('N02_001') or '12')
        sname = p.get('N02_005') or ''
        gid = p.get('N02_005g') or f'{op}_{sname}'
        st_count_by_line[(op, ln, nc, rc)].add(gid)

        coords = f['geometry']['coordinates']
        mid = coords[len(coords) // 2]
        lat, lng = round(mid[1], 4), round(mid[0], 4)
        cat = classify_rail(op, ln, nc, rc)
        if op not in ops_idx:
            ops_idx[op] = len(ops_list)
            ops_list.append(op)
        if ln not in lns_idx:
            lns_idx[ln] = len(lns_list)
            lns_list.append(ln)
        if gid not in st_groups:
            st_groups[gid] = {'n': sname, 'lat': lat, 'lng': lng, 'l': [], 'o': [], 'cats': set()}
        e = st_groups[gid]
        li, oi = lns_idx[ln], ops_idx[op]
        if li not in e['l']:
            e['l'].append(li)
        if oi not in e['o']:
            e['o'].append(oi)
        e['cats'].add(cat)

    by_line = collections.defaultdict(list)
    for f in rail_feats:
        p = f['properties']
        key = (p.get('N02_004') or '', p.get('N02_003') or '', str(p.get('N02_002') or '4'), str(p.get('N02_001') or '12'))
        geom = f['geometry']
        seqs = [geom['coordinates']] if geom['type'] == 'LineString' else geom['coordinates']
        for seq in seqs:
            if len(seq) >= 2:
                by_line[key].append([[pt[1], pt[0]] for pt in seq])

    lines_out = []
    all_operators = sorted({k[0] for k in by_line.keys()})
    cat_order = {c: idx for idx, c in enumerate(CAT_PRIORITY)}

    sorted_keys = sorted(by_line.keys(), key=lambda k: (cat_order.get(classify_rail(*k), 9), k[0], k[1]))
    for idx, (op, name, nc, rc) in enumerate(sorted_keys):
        raw = by_line[(op, name, nc, rc)]
        chains = fast_stitch(raw, prec=4)
        segs = []
        km_total = 0.0
        min_lat, min_lng = 90.0, 180.0
        max_lat, max_lng = -90.0, -180.0
        for c in chains:
            pts = round_pts(rdp(c, 0.0005), 4)
            if len(pts) < 2:
                continue
            segs.append(pts)
            for i, p in enumerate(pts):
                if p[0] < min_lat: min_lat = p[0]
                if p[0] > max_lat: max_lat = p[0]
                if p[1] < min_lng: min_lng = p[1]
                if p[1] > max_lng: max_lng = p[1]
                if i > 0:
                    km_total += haversine_km(pts[i - 1], p)
        if not segs:
            continue
        cat = classify_rail(op, name, nc, rc)
        lines_out.append({
            'id': f'r_{idx:03d}',
            'n': name,
            'o': op,
            'c': cat,
            'nc': nc,
            'rc': rc,
            'col': pick_rail_color(op, name, cat),
            'st': len(st_count_by_line.get((op, name, nc, rc), ())),
            'km': round(km_total, 1),
            'bb': [round(min_lat, 4), round(min_lng, 4), round(max_lat, 4), round(max_lng, 4)],
            's': segs,
        })

    st_compact = []
    for e in st_groups.values():
        best_cat = next((c for c in CAT_PRIORITY if c in e['cats']), 'private')
        st_compact.append([e['n'], e['lat'], e['lng'], e['l'], e['o'], CAT_PRIORITY.index(best_cat)])

    all_rail_payload = {
        'meta': {
            'source': 'MLIT KSJ N02-24 (2024)',
            'lineCount': len(lines_out),
            'operatorCount': len(all_operators),
            'stationCount': len(st_compact),
        },
        'operators': all_operators,
        'lines': lines_out,
    }
    all_st_payload = {
        'o': ops_list,
        'l': lns_list,
        'c': CAT_PRIORITY,
        's': st_compact,
    }

    with open(OUT_ALL_RAIL, 'w', encoding='utf-8') as f:
        json.dump(all_rail_payload, f, ensure_ascii=False, separators=(',', ':'))
    with open(OUT_ALL_STATIONS, 'w', encoding='utf-8') as f:
        json.dump(all_st_payload, f, ensure_ascii=False, separators=(',', ':'))

    cat_counts = collections.Counter(l['c'] for l in lines_out)
    print(f'  All Rail Lines   : {len(lines_out)} lines across {len(all_operators)} operators -> {dict(cat_counts)}')
    print(f'  Wrote {OUT_ALL_RAIL}: {os.path.getsize(OUT_ALL_RAIL) / 1024:.1f} KB')
    print(f'  All Rail Stations: {len(st_compact)} unique grouped stations')
    print(f'  Wrote {OUT_ALL_STATIONS}: {os.path.getsize(OUT_ALL_STATIONS) / 1024:.1f} KB')


def main():
    n02_zip = load_zip_bytes('N02-24_GML.zip', N02_URL)
    n06_zip = load_zip_bytes('N06-23_GML.zip', N06_URL)

    with zipfile.ZipFile(n02_zip) as z:
        rail_feats = json.loads(z.read('UTF-8/N02-24_RailroadSection.geojson'))['features']
        station_feats = json.loads(z.read('UTF-8/N02-24_Station.geojson'))['features']
    with zipfile.ZipFile(n06_zip) as z:
        exp_feats = json.loads(z.read('UTF-8/N06-23_HighwaySection.geojson'))['features']

    build_all_japan_rail(rail_feats, station_feats)

    line_stations = load_shinkansen_definitions()

    SHINKANSEN_SPECS = [
        ('TOKAIDO', [('', '東海道新幹線', None)]),
        ('SANYO', [('', '山陽新幹線', None)]),
        ('KYUSHU', [('', '九州新幹線', None)]),
        ('NISHIKYUSHU', [('', '西九州新幹線', None)]),
        ('TOHOKU', [('', '東北新幹線', None)]),
        ('HOKKAIDO', [('', '北海道新幹線', None)]),
        ('JOETSU', [('', '上越新幹線', None)]),
        ('HOKURIKU', [('', '北陸新幹線', None)]),
        ('YAMAGATA', [('東日本', '奥羽線', (37.74, 38.78, 140.08, 140.49))]),
        ('AKITA', [('東日本', '田沢湖線', None), ('東日本', '奥羽線', (39.45, 39.74, 140.08, 140.50))]),
    ]

    URBAN_SPECS = {
        'YAMANOTE': [('東日本', '山手線', None)],
        'OSAKA_LOOP': [('西日本', '大阪環状線', None)],
        'NARITA_EXP': [
            ('京成電鉄', '成田空港線', None),
            ('東日本', '総武線', (35.60, 35.72, 139.75, 140.15)),
            ('東日本', '成田線', (35.61, 35.80, 140.10, 140.42)),
        ],
        'HARUKA': [
            ('西日本', '関西空港線', None),
            ('西日本', '阪和線', (34.405, 34.66, 135.24, 135.53)),
            ('西日本', '東海道線', (34.68, 35.01, 135.48, 135.78)),
        ],
        'SAPPORO_RAPID': [('北海道', '千歳線', None)],
        'MEITETSU_AIR': [('名古屋鉄道', '常滑線', None), ('名古屋鉄道', '空港線', None)],
        'YUI_RAIL': [('沖縄', '沖縄都市モノレール線', None)],
    }

    LEX_SPECS = {
        'lex_thunderbird': [
            ('西日本', '東海道線', (34.69, 35.02, 135.48, 135.88)),
            ('西日本', '湖西線', None),
            ('西日本', '北陸線', (35.48, 35.66, 136.04, 136.22)),
        ],
        'lex_azusa': [
            ('東日本', '中央線', (35.58, 36.12, 137.90, 139.72)),
            ('東日本', '篠ノ井線', (36.08, 36.26, 137.92, 138.02)),
        ],
        'lex_odoriko': [
            ('東日本', '東海道線', (35.09, 35.69, 139.06, 139.78)),
            ('東日本', '伊東線', None),
            ('伊豆急行', '伊豆急行線', None),
        ],
        'lex_kuroshio': [
            ('西日本', '阪和線', None),
            ('西日本', '紀勢線', None),
        ],
        'lex_yakumo': [
            ('西日本', '伯備線', None),
            ('西日本', '山陰線', (35.34, 35.50, 132.73, 133.40)),
        ],
        'lex_hokuto': [
            ('北海道', '函館線', (41.76, 42.60, 140.30, 140.85)),
            ('北海道', '室蘭線', (42.30, 42.72, 140.35, 141.75)),
            ('北海道', '千歳線', None),
        ],
        'lex_sonic': [
            ('九州', '鹿児島線', (33.58, 33.96, 130.40, 130.92)),
            ('九州', '日豊線', (33.22, 33.90, 130.85, 131.65)),
        ],
        'lex_yufuin': [
            ('九州', '鹿児島線', (33.30, 33.60, 130.40, 130.55)),
            ('九州', '久大線', None),
        ],
    }

    rail_geo = {'shinkansen': {}, 'urban': {}, 'limited_express': {}}

    print('\n=== Building Shinkansen Curved Tracks ===')
    for code, specs in SHINKANSEN_SPECS:
        raw = extract_rail_segs(rail_feats, specs)
        stitched = stitch_segments(raw, tol=0.0028)
        segs = [round_pts(rdp(c, 0.0006), 4) for c in stitched]
        segs = [s for s in segs if len(s) >= 2]
        cont = order_continuous_along_stations(segs, line_stations.get(code, []))
        revs = 0
        for i in range(len(cont) - 2):
            v1 = (cont[i + 1][0] - cont[i][0], cont[i + 1][1] - cont[i][1])
            v2 = (cont[i + 2][0] - cont[i + 1][0], cont[i + 2][1] - cont[i + 1][1])
            n1, n2 = math.hypot(*v1), math.hypot(*v2)
            if n1 > 0 and n2 > 0 and (v1[0] * v2[0] + v1[1] * v2[1]) / (n1 * n2) < -0.7:
                revs += 1
        rail_geo['shinkansen'][code] = {'segments': segs, 'continuous': cont}
        print(f'  {code:13s}: {len(segs):2d} chains, {sum(len(s) for s in segs):4d} pts | continuous={len(cont):4d} pts (reversals={revs})')

    print('\n=== Building Urban Rail Curved Tracks ===')
    for code, specs in URBAN_SPECS.items():
        raw = extract_rail_segs(rail_feats, specs)
        stitched = stitch_segments(raw, tol=0.0020)
        segs = [round_pts(rdp(c, 0.0003), 5) for c in stitched]
        segs = [s for s in segs if len(s) >= 2]
        rail_geo['urban'][code] = {'segments': segs}
        print(f'  {code:14s}: {len(segs):2d} chains, {sum(len(s) for s in segs):4d} pts')

    print('\n=== Building JR Limited Express Curved Tracks ===')
    for code, specs in LEX_SPECS.items():
        raw = extract_rail_segs(rail_feats, specs)
        stitched = stitch_segments(raw, tol=0.0025)
        segs = [round_pts(rdp(c, 0.0008), 4) for c in stitched]
        segs = [s for s in segs if len(s) >= 2]
        rail_geo['limited_express'][code] = {'segments': segs}
        print(f'  {code:16s}: {len(segs):2d} chains, {sum(len(s) for s in segs):4d} pts')

    EXP_SPECS = {
        'e1_tomei': [('第一東海自動車道', None)],
        'e1a_shintomei': [('第二東海自動車道', None)],
        'e1_meishin': [('中央自動車道西宮線', (34.65, 35.40, 135.20, 137.00))],
        'e1a_shinmeishin': [('近畿自動車道名古屋・神戸線', None)],
        'e2_sanyo': [('山陽自動車道', None)],
        'e2a_chugoku': [('中国縦貫自動車道', None)],
        'e3_kyushu': [('九州縦貫自動車道鹿児島線', None)],
        'e4_tohoku': [('東北縦貫自動車道弘前線', None)],
        'e5_doo': [('北海道縦貫自動車道', None)],
        'e6_joban': [('常磐自動車道', None)],
        'e8_hokuriku': [('北陸自動車道', None)],
        'e17_kanetsu': [('関越自動車道新潟線', None)],
        'e19_chuo': [
            ('中央自動車道富士吉田線', None),
            ('中央自動車道西宮線', (35.20, 36.20, 136.88, 139.65)),
        ],
        'e27_maizuru': [('近畿自動車道敦賀線', None)],
        'e28_kobe_awaji': [('神戸淡路鳴門自動車道', None)],
        'e30_setochuo': [('瀬戸中央自動車道', None)],
        'e76_shimanami': [('西瀬戸自動車道', None)],
        'e32_takamatsu': [('四国横断自動車道', None), ('四国縦貫自動車道', None)],
        'e58_okinawa': [('沖縄自動車道', None)],
        'e34_oita': [('九州横断自動車道長崎大分線', None)],
        'e51_higashikanto': [('東関東自動車道水戸線', None)],
        'e38_doto': [('北海道横断自動車道根室線', (42.50, 43.30, 141.60, 144.30))],
        'shuto_c1': [('首都高速都心環状線', None)],
        'shuto_b': [('首都高速湾岸線', None)],
        'hanshin_1': [('阪神高速1号環状線', None)],
        'nagoya_c1': [('名古屋高速都心環状線', None)],
        'fukuoka_exp': [('福岡高速1号線', None), ('福岡高速5号線', None)],
        'ex_keno': [('首都圏中央連絡自動車道', None)],
        'ex_joshinetsu': [('関越自動車道上越線', None)],
        'ex_tokaihokuriku': [('東海北陸自動車道', None)],
        'ex_isewangan': [
            ('伊勢湾岸道路', None),
            ('第二東海自動車道', (35.00, 35.08, 136.85, 137.22)),
            ('近畿自動車道名古屋・神戸線', (34.98, 35.08, 136.60, 136.90)),
        ],
        'ex_banetsu': [('東北横断自動車道いわき新潟線', None)],
        'ex_sasson': [('北海道横断自動車道根室線', (43.05, 43.25, 140.70, 141.45))],
        'ex_hanwa': [('近畿自動車道紀勢線', None), ('湯浅御坊道路', None)],
        'ex_sanin_yonago': [('中国横断自動車道岡山・米子線', None)],
        'ex_higashikyushu': [('東九州自動車道', None)],
        'ex_kyushu_chuo': [
            ('九州横断自動車道延岡線', None),
            ('北方延岡道路', None),
            ('高千穂日之影道路', None),
        ],
    }

    SHORT_URBAN_EXP = {'shuto_c1', 'shuto_b', 'hanshin_1', 'nagoya_c1', 'fukuoka_exp', 'e28_kobe_awaji', 'e30_setochuo', 'e76_shimanami'}
    exp_geo = {}
    print('\n=== Building Expressway Curved Tracks ===')
    for eid, specs in EXP_SPECS.items():
        raw = extract_exp_segs(exp_feats, specs)
        stitched = stitch_segments(raw, tol=0.0028)
        eps = 0.0004 if eid in SHORT_URBAN_EXP else 0.0010
        dec = 5 if eid in SHORT_URBAN_EXP else 4
        segs = [round_pts(rdp(c, eps), dec) for c in stitched]
        segs = [s for s in segs if len(s) >= 2]
        exp_geo[eid] = {'segments': segs}
        print(f'  {eid:18s}: {len(segs):2d} chains, {sum(len(s) for s in segs):4d} pts')

    os.makedirs(os.path.dirname(OUT_RAIL), exist_ok=True)
    with open(OUT_RAIL, 'w', encoding='utf-8') as f:
        json.dump(rail_geo, f, separators=(',', ':'))
    with open(OUT_EXP, 'w', encoding='utf-8') as f:
        json.dump(exp_geo, f, separators=(',', ':'))

    print(f'\nWrote {OUT_RAIL}: {os.path.getsize(OUT_RAIL) / 1024:.1f} KB')
    print(f'Wrote {OUT_EXP}: {os.path.getsize(OUT_EXP) / 1024:.1f} KB')


if __name__ == '__main__':
    main()
