#!/usr/bin/env python3
"""
Build Official Japan Geo-Seismic Dataset -> public/data/jp-geo-seismic.json

Sources (100% official Japanese national agencies):
  1. NIED J-SHIS Active Faults (Y2022 z4 MVT code discovery -> Y2024 fltinfo GeoJSON AVR+MAX, ja+en)
  2. NIED J-SHIS Y2024 Probabilistic Seismic Hazard (pshm/Y2024/AVR/TTL_MTTL) + Top Threats (fltsearch)
  3. NIED J-SHIS V4 Surface Ground Amplification (sstrct/V4: ARV, AVS30, Microtopography JNAME/JCODE)
  4. AIST GSJ Seamless Digital Geological Map V2 1.3.1 (legend.json)
  5. HERP (地震調査研究推進本部) 2026-01-01 Long-Term Evaluation for 10 Subduction Megathrust Zones
"""

import collections
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import math
import os
import re
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JP_DATA_JS = os.path.join(ROOT, 'src', 'data', 'jpData.js')
OUT_PATH = os.path.join(ROOT, 'public', 'data', 'jp-geo-seismic.json')

JSHIS_BASE = 'https://www.j-shis.bosai.go.jp/map'
GSJ_LEGEND_URL = 'https://gbank.gsj.jp/seamless/v2/api/1.3.1/legend.json'

RANK_ORDER = {'S': 0, 'A': 1, 'Z': 2, 'X': 3}


def haversine_km(a, b):
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    s = math.sin(dlat * 0.5) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon * 0.5) ** 2
    return 6371.0 * 2.0 * math.asin(min(1.0, math.sqrt(max(0.0, s))))


def fetch_bytes(url, timeout=12, retries=3):
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                url,
                headers={'User-Agent': 'JP-InfoMap-Pro/2.6.0 (Scientific GIS Build)'},
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception as e:
            last_err = e
            time.sleep(0.35 * (attempt + 1))
    raise last_err


def fetch_json(url, timeout=12, retries=3):
    raw = fetch_bytes(url, timeout=timeout, retries=retries)
    return json.loads(raw.decode('utf-8'))


def parse_prefectures():
    with open(JP_DATA_JS, encoding='utf-8') as f:
        src = f.read()
    pat = re.compile(
        r"P\(\s*(\d+),\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'[^']+',\s*'[^']+',\s*([0-9.-]+),\s*([0-9.-]+),"
    )
    prefs = []
    for m in pat.finditer(src):
        prefs.append({
            'id': int(m.group(1)),
            'regionId': m.group(2),
            'zh': m.group(3),
            'ja': m.group(4),
            'en': m.group(5),
            'capZh': m.group(6),
            'capEn': m.group(7),
            'lat': float(m.group(8)),
            'lng': float(m.group(9)),
        })
    assert len(prefs) == 47, f'Expected 47 prefectures from jpData.js, got {len(prefs)}'
    return prefs


def discover_fault_codes():
    tiles = [(13, 5), (13, 6), (13, 7), (14, 5), (14, 6), (14, 7)]
    codes = set()
    for x, y in tiles:
        url = f'{JSHIS_BASE}/xyz/major_fault/Y2022/MAX/4/{x}/{y}.mvt'
        try:
            data = fetch_bytes(url, timeout=15, retries=3)
            for m in re.findall(rb'F[0-9]{6}', data):
                codes.add(m.decode('ascii'))
        except Exception as e:
            print(f'  Warn: z4 MVT 4/{x}/{y} skipped: {e}')
    return sorted(codes)


def safe_float(v):
    if v is None or v == '':
        return None
    try:
        x = float(v)
        if not math.isfinite(x) or x <= -900:
            return None
        return x
    except Exception:
        return None


def pick_upper_edge(ring):
    """Extract upper-edge 2-vertex trace [[lat, lng], [lat, lng]] from J-SHIS Polygon ring."""
    if not ring or len(ring) < 2:
        return None
    corners = ring[:-1] if (len(ring) >= 4 and ring[0][:2] == ring[-1][:2]) else ring
    n = len(corners)
    if n < 2:
        return None
    if n < 4:
        return [[round(corners[0][1], 4), round(corners[0][0], 4)], [round(corners[1][1], 4), round(corners[1][0], 4)]]

    best_pair = None
    best_depth = float('inf')
    for k in range(n):
        c1 = corners[k]
        c2 = corners[(k + 1) % n]
        d1 = c1[2] if len(c1) >= 3 else 0.0
        d2 = c2[2] if len(c2) >= 3 else 0.0
        avg_d = 0.5 * (d1 + d2)
        if avg_d < best_depth - 1e-6:
            best_depth = avg_d
            best_pair = (c1, c2)
    c1, c2 = best_pair if best_pair else (corners[0], corners[1])
    return [[round(c1[1], 4), round(c1[0], 4)], [round(c2[1], 4), round(c2[0], 4)]]


def chain_segments(edges, max_gap_km=10.0):
    """Chain adjacent 2-point fault trace edges into continuous polylines."""
    if not edges:
        return []
    remaining = [[list(e[0]), list(e[1])] for e in edges]
    chains = []
    while remaining:
        cur = remaining.pop(0)
        changed = True
        while changed and remaining:
            changed = False
            best_idx = -1
            best_mode = None
            best_dist = max_gap_km
            for idx, seg in enumerate(remaining):
                d_end_start = haversine_km(cur[-1], seg[0])
                if d_end_start < best_dist:
                    best_dist, best_idx, best_mode = d_end_start, idx, 'append'
                d_end_end = haversine_km(cur[-1], seg[-1])
                if d_end_end < best_dist:
                    best_dist, best_idx, best_mode = d_end_end, idx, 'append_rev'
                d_start_end = haversine_km(cur[0], seg[-1])
                if d_start_end < best_dist:
                    best_dist, best_idx, best_mode = d_start_end, idx, 'prepend'
                d_start_start = haversine_km(cur[0], seg[0])
                if d_start_start < best_dist:
                    best_dist, best_idx, best_mode = d_start_start, idx, 'prepend_rev'
            if best_idx >= 0:
                nxt = remaining.pop(best_idx)
                if best_mode == 'append':
                    cur.extend(nxt[1:] if haversine_km(cur[-1], nxt[0]) < 0.05 else nxt)
                elif best_mode == 'append_rev':
                    rn = list(reversed(nxt))
                    cur.extend(rn[1:] if haversine_km(cur[-1], rn[0]) < 0.05 else rn)
                elif best_mode == 'prepend':
                    cur = (nxt[:-1] if haversine_km(cur[0], nxt[-1]) < 0.05 else nxt) + cur
                elif best_mode == 'prepend_rev':
                    rn = list(reversed(nxt))
                    cur = (rn[:-1] if haversine_km(cur[0], rn[-1]) < 0.05 else rn) + cur
                changed = True
        chains.append(cur)
    return chains


def fetch_single_fault(code, prefs):
    def get_flt(case, lang):
        for ver in ('Y2024', 'Y2022'):
            url = f'{JSHIS_BASE}/api/pshm/{ver}/{case}/{code}/fltinfo.geojson?epsg=4326&lang={lang}'
            try:
                d = fetch_json(url, timeout=12, retries=2)
                if d.get('status') == 'Success' and d.get('features'):
                    return ver, d
            except Exception:
                continue
        return None, None

    ver_avr, d_avr = get_flt('AVR', 'ja')
    ver_max, d_max = get_flt('MAX', 'en')
    base = d_avr or d_max
    if not base:
        return None

    m_avr = (d_avr or {}).get('seisact_model') or {}
    m_max = (d_max or {}).get('seisact_model') or {}
    m = m_avr or m_max

    ja_name = (m_avr.get('ltename') or m.get('ltename') or code).strip()
    en_name = (m_max.get('ltename') or ja_name).strip()

    feats = base.get('features') or []
    # Deduplicate alternate occurrence pattern models (e.g. MTL 40 deg vs 90 deg)
    if any((ft.get('properties') or {}).get('pattern_code') for ft in feats):
        by_pat = collections.defaultdict(list)
        pat_weight = {}
        for ft in feats:
            props = ft.get('properties') or {}
            pc = props.get('pattern_code') or '_default'
            by_pat[pc].append(ft)
            w = safe_float(props.get('weight')) or 0.0
            pat_weight[pc] = max(pat_weight.get(pc, 0.0), w)
        best_pat = max(pat_weight.keys(), key=lambda k: (pat_weight[k], len(by_pat[k])))
        feats = by_pat[best_pat]

    raw_edges = []
    planes = []
    len_sum = 0.0
    dips = []
    deps = []
    strs = []

    for ft in feats:
        geom = ft.get('geometry') or {}
        gtype = geom.get('type', '')
        coords = geom.get('coordinates') or []
        props = ft.get('properties') or {}
        if safe_float(props.get('len')) is not None:
            len_sum += safe_float(props.get('len'))
        if safe_float(props.get('dip')) is not None:
            dips.append(safe_float(props.get('dip')))
        if safe_float(props.get('dep')) is not None:
            deps.append(safe_float(props.get('dep')))
        if safe_float(props.get('str')) is not None:
            strs.append(safe_float(props.get('str')))

        rings = []
        if gtype == 'Polygon' and coords:
            rings = [coords[0]]
        elif gtype == 'MultiPolygon' and coords:
            rings = [poly[0] for poly in coords if poly]

        for ring in rings:
            edge = pick_upper_edge(ring)
            if edge:
                raw_edges.append(edge)
            corners = ring[:-1] if (len(ring) >= 4 and ring[0][:2] == ring[-1][:2]) else ring[:4]
            if len(corners) >= 3:
                planes.append([[round(p[1], 4), round(p[0], 4)] for p in corners[:4]])

    if not raw_edges:
        return None

    traces = chain_segments(raw_edges, max_gap_km=12.0)
    all_pts = [pt for tr in traces for pt in tr]
    c_lat = round(sum(p[0] for p in all_pts) / len(all_pts), 4)
    c_lng = round(sum(p[1] for p in all_pts) / len(all_pts), 4)

    # Match nearby prefectures within 90 km (or nearest 1 fallback)
    pref_dists = []
    for p in prefs:
        dmin = min(haversine_km([p['lat'], p['lng']], pt) for pt in all_pts)
        pref_dists.append((dmin, p['id']))
    pref_ids = [pid for d, pid in sorted(pref_dists) if d <= 90.0]
    if not pref_ids:
        pref_ids = [min(pref_dists)[1]]

    raw_magl = safe_float(m.get('magl'))
    raw_magu = safe_float(m.get('magu'))
    mag_type = 'Mw' if ((raw_magl is not None and raw_magl < 0) or (raw_magu is not None and raw_magu < 0)) else 'Mj'
    mag_vals = [abs(x) for x in (raw_magl, raw_magu) if x is not None]
    mag_min = round(min(mag_vals), 1) if mag_vals else None
    mag_max = round(max(mag_vals), 1) if mag_vals else None

    t30_avr = safe_float(m_avr.get('t30p')) if m_avr else None
    t30_max = safe_float(m_max.get('t30p')) if m_max else None
    t50_max = safe_float(m_max.get('t50p')) if m_max else safe_float(m.get('t50p'))
    proc = (m_avr.get('proc') or m.get('proc') or 'XXX').strip()

    p_rank = t30_max if t30_max is not None else t30_avr
    if proc == 'XXX' or p_rank is None:
        rank = 'X'
    elif p_rank >= 0.03:
        rank = 'S'
    elif p_rank >= 0.001:
        rank = 'A'
    else:
        rank = 'Z'

    avract = safe_float(m.get('avract'))
    newact = safe_float(m.get('newact'))

    return {
        'id': code,
        'ja': ja_name,
        'en': en_name,
        'rank': rank,
        'proc': proc,
        't30Avr': round(t30_avr * 100.0, 3) if t30_avr is not None else None,
        't30Max': round(t30_max * 100.0, 3) if t30_max is not None else None,
        't50Max': round(t50_max * 100.0, 3) if t50_max is not None else None,
        'magMin': mag_min,
        'magMax': mag_max,
        'magType': mag_type,
        'lenKm': round(len_sum, 1) if len_sum > 0 else None,
        'depKm': round(min(deps), 1) if deps else None,
        'dip': round(sum(dips) / len(dips), 0) if dips else None,
        'str': round(strs[0], 0) if strs else None,
        'avract': round(avract) if avract and avract > 0 else None,
        'newact': round(newact) if newact and newact > 0 else None,
        'ver': ver_avr or ver_max,
        'center': [c_lat, c_lng],
        'prefIds': pref_ids,
        'traces': traces,
        'planes': planes,
    }


def fetch_pref_profile(p):
    """Fetch official J-SHIS Y2024 prob + V4 ground amplification + GSJ V2 geology + top 3 faults."""
    offsets = [(0.0, 0.0), (0.005, 0.0), (-0.005, 0.0), (0.0, 0.005), (0.0, -0.005), (0.01, 0.01)]
    pshm_props = None
    sstrct_props = None

    used_lat, used_lng = p['lat'], p['lng']
    for dlat, dlng in offsets:
        la = round(p['lat'] + dlat, 5)
        ln = round(p['lng'] + dlng, 5)
        try:
            d_p = fetch_json(f'{JSHIS_BASE}/api/pshm/Y2024/AVR/TTL_MTTL/meshinfo.geojson?position={ln},{la}&epsg=4326', timeout=10)
            feats_p = d_p.get('features') or []
            d_s = fetch_json(f'{JSHIS_BASE}/api/sstrct/V4/meshinfo.geojson?position={ln},{la}&epsg=4326', timeout=10)
            feats_s = d_s.get('features') or []
            if feats_p and feats_s and safe_float(feats_p[0]['properties'].get('T30_I55_PS')) is not None and safe_float(feats_s[0]['properties'].get('ARV')) is not None:
                pshm_props = feats_p[0]['properties']
                sstrct_props = feats_s[0]['properties']
                used_lat, used_lng = la, ln
                break
        except Exception:
            continue

    assert pshm_props and sstrct_props, f'Failed to fetch J-SHIS profile for pref {p["id"]} ({p["ja"]})'

    # GSJ V2 geology legend
    geo = {}
    for dlat, dlng in [(0.0, 0.0), (0.006, 0.0), (-0.006, 0.0)]:
        try:
            g = fetch_json(f'{GSJ_LEGEND_URL}?point={round(used_lat + dlat, 5)},{round(used_lng + dlng, 5)}', timeout=10)
            if isinstance(g, dict) and (g.get('lithology_ja') or g.get('formationAge_ja')):
                geo = g
                break
        except Exception:
            continue

    # Top 3 damaging fault threats at ijma=55 (Shindo 6-Lower+)
    top_faults = []
    try:
        flt = fetch_json(
            f'{JSHIS_BASE}/api/fltsearch?position={used_lng},{used_lat}&epsg=4326&mode=C&version=Y2024&case=AVR&period=P_T30&ijma=55&format=json&lang=ja',
            timeout=10,
        )
        for item in (flt.get('Fault') or [])[:3]:
            pr = safe_float(item.get('probability'))
            top_faults.append({
                'code': item.get('ltecode', ''),
                'name': item.get('ltename', ''),
                'mag': item.get('magnitude', ''),
                'prob30': round(pr * 100.0, 2) if pr is not None else None,
                'ijma': safe_float(item.get('ijma')),
                'group': item.get('eqgroup', ''),
            })
    except Exception as e:
        print(f'  Warn: fltsearch pref {p["id"]}: {e}')

    def pct(key):
        v = safe_float(pshm_props.get(key))
        return round(v * 100.0, 1) if v is not None else None

    return p['id'], {
        'mesh': pshm_props.get('meshcode') or sstrct_props.get('meshcode') or '',
        'p30_5l': pct('T30_I45_PS'),
        'p30_5u': pct('T30_I50_PS'),
        'p30_6l': pct('T30_I55_PS'),
        'p30_6u': pct('T30_I60_PS'),
        'si30_3': safe_float(pshm_props.get('T30_P03_SI')),
        'si50_2': safe_float(pshm_props.get('T50_P02_SI')),
        'arv': round(safe_float(sstrct_props.get('ARV')) or 1.0, 2),
        'avs30': round(safe_float(sstrct_props.get('AVS')) or 0.0, 1),
        'jname': sstrct_props.get('JNAME', ''),
        'jcode': sstrct_props.get('JCODE', ''),
        'geoSym': geo.get('symbol', ''),
        'geoAgeJa': geo.get('formationAge_ja', ''),
        'geoAgeEn': geo.get('formationAge_en', ''),
        'geoGroupJa': geo.get('group_ja', ''),
        'geoGroupEn': geo.get('group_en', ''),
        'geoLithJa': geo.get('lithology_ja', ''),
        'geoLithEn': geo.get('lithology_en', ''),
        'geoHex': geo.get('value', ''),
        'topFaults': top_faults,
    }


SUBDUCTION_ZONES = [
    {
        'id': 'sub_nankai',
        'zh': '南海海槽特大地震 (M8〜9)',
        'ja': '南海トラフ巨大地震 (M8〜9)',
        'en': 'Nankai Trough Megathrust (M8–9)',
        'mag': 'M8〜M9',
        'rank': 'III',
        'prob30Num': 75,
        'prob30Zh': '60〜90%程度以上（滑移量相依BPT） / 20〜50%（BPT）',
        'prob30Ja': '60〜90%程度以上（すべり量依存BPT） / 20〜50%（BPT）',
        'prob30En': '60–90%+ (Time-Predictable BPT) / 20–50% (BPT)',
        'intervalZh': '平均約 96.5 年（滑移相依）/ 117.4 年（BPT）',
        'intervalJa': '平均約 96.5 年（すべり量依存）/ 117.4 年（BPT）',
        'intervalEn': 'Mean ~96.5 yrs (Slip-dep BPT) / 117.4 yrs (BPT)',
        'latestZh': '1944 昭和東南海 (M7.9)・1946 昭和南海 (M8.0)',
        'latestJa': '1944年 昭和東南海・1946年 昭和南海地震',
        'latestEn': '1944 Tonankai (M7.9) & 1946 Nankai (M8.0)',
        'noteZh': '地震本部 2025年9月一部改訂・2026年1月1日基準。經過率達 0.83，防災對策建議採較高值（60〜90%以上）進行準備。',
        'noteJa': '地震本部 2025年9月一部改訂（2026年1月1日基準）。経過率0.83。防災対策は高い方の確率（60〜90%以上）を念頭に準備推奨。',
        'noteEn': 'HERP revised Sept 2025 (ref Jan 1, 2026). Both models rate Rank III (highest); preparedness should use 60–90%+.',
        'prefIds': [22, 23, 24, 27, 28, 30, 36, 37, 38, 39, 44, 45],
        'center': [33.4, 135.4],
        'poly': [
            [34.95, 138.65], [34.55, 138.95], [33.80, 137.85], [33.15, 136.35],
            [32.45, 134.15], [31.55, 132.15], [31.30, 131.45], [32.15, 131.40],
            [32.95, 132.65], [33.55, 133.90], [33.95, 135.75], [34.45, 137.35], [34.95, 138.65],
        ],
    },
    {
        'id': 'sub_tokyo_m7',
        'zh': '首都直下型地震（南關東 M7 級）',
        'ja': '南関東のM7程度の地震（首都直下）',
        'en': 'Tokyo / S. Kanto M7-Class Quake',
        'mag': 'M6.7〜7.3',
        'rank': 'III',
        'prob30Num': 70,
        'prob30Zh': '70% 程度',
        'prob30Ja': '70% 程度',
        'prob30En': '~70%',
        'intervalZh': '平均約 27.5 年（南關東領域整體 M7 級發生頻率）',
        'intervalJa': '平均約 27.5 年（南関東領域のM7程度）',
        'intervalEn': 'Mean ~27.5 yrs (across S. Kanto M7 events)',
        'latestZh': '1987 千葉縣東方沖 (M6.7) 等屢次深層直下地震',
        'latestJa': '1987年 千葉県東方沖 (M6.7) など',
        'latestEn': '1987 Chiba-Toho-oki (M6.7) & historical Edo quakes',
        'noteZh': '2026年1月1日基準。涵蓋東京灣北部、都心南部直下等多處板塊隱沒關聯震源（含菲律賓海板塊周邊）。',
        'noteJa': '2026年1月1日基準。東京湾北部や都心南部直下などプレート沈み込みに伴うM7程度地震の発生確率。',
        'noteEn': 'HERP ref Jan 1, 2026. Covers M7-class slab/interface events beneath Tokyo, Kanagawa, Chiba & Saitama.',
        'prefIds': [11, 12, 13, 14, 8],
        'center': [35.65, 139.85],
        'poly': [
            [36.15, 139.05], [36.15, 140.65], [35.15, 140.55], [35.15, 139.05], [36.15, 139.05],
        ],
    },
    {
        'id': 'sub_sagami_m8',
        'zh': '相模海槽 M8 級海溝巨大地震',
        'ja': '相模トラフ沿いのM8クラスの地震',
        'en': 'Sagami Trough M8 Megathrust',
        'mag': 'M7.9〜8.6',
        'rank': 'II',
        'prob30Num': 6,
        'prob30Zh': '幾乎 0%〜6%',
        'prob30Ja': 'ほぼ 0%〜6%',
        'prob30En': '~0–6%',
        'intervalZh': '平均 180〜590 年（經過率 0.17〜0.57）',
        'intervalJa': '平均 180〜590 年（経過率 0.17〜0.57）',
        'intervalEn': '180–590 yrs (Elapsed ratio 0.17–0.57)',
        'latestZh': '1923 年大正關東大地震 (M7.9)',
        'latestJa': '1923年 大正関東地震 (M7.9)',
        'latestEn': '1923 Great Kanto Earthquake (M7.9)',
        'noteZh': '相模灣至房總半島南東沖板塊邊界巨大地震，曾於 1703 元祿地震與 1923 大正地震重創首都圈。',
        'noteJa': '相模湾から房総半島南東沖のプレート境界巨大地震（1703年元禄型・1923年大正型）。',
        'noteEn': 'Major Philippine Sea-Okhotsk megathrust zone responsible for 1703 Genroku & 1923 Taisho Kanto earthquakes.',
        'prefIds': [12, 13, 14, 22],
        'center': [34.95, 139.80],
        'poly': [
            [35.42, 139.10], [35.30, 140.45], [34.55, 140.55], [34.65, 139.05], [35.42, 139.10],
        ],
    },
    {
        'id': 'sub_nemuro',
        'zh': '千島海溝・根室沖巨大地震',
        'ja': '根室沖のプレート間巨大地震',
        'en': 'Kuril Trench · Nemuro-oki Megathrust',
        'mag': 'M7.8〜8.5',
        'rank': 'III',
        'prob30Num': 90,
        'prob30Zh': '90% 程度',
        'prob30Ja': '90% 程度',
        'prob30En': '~90%',
        'intervalZh': '平均約 65.1 年（經過率 0.81）',
        'intervalJa': '平均約 65.1 年（経過率 0.81）',
        'intervalEn': 'Mean ~65.1 yrs (Elapsed ratio 0.81)',
        'latestZh': '1973 年根室半島沖地震 (M7.4)',
        'latestJa': '1973年 根室半島沖地震',
        'latestEn': '1973 Nemuro Peninsula-oki Earthquake',
        'noteZh': '2026年1月1日基準。自 1973 年起已逾 52 年，發生切迫性極高。',
        'noteJa': '2026年1月1日基準。1973年から52年以上が経過し、発生の切迫度が高い。',
        'noteEn': 'HERP ref Jan 1, 2026. Over 52 yrs elapsed since 1973 Nemuro-oki event; very high imminent probability.',
        'prefIds': [1],
        'center': [43.0, 146.1],
        'poly': [
            [43.45, 145.15], [43.80, 146.90], [42.65, 147.25], [42.30, 145.40], [43.45, 145.15],
        ],
    },
    {
        'id': 'sub_chishima_17c',
        'zh': '千島海溝超巨大地震（17世紀型）',
        'ja': '千島海溝沿いの超巨大地震（17世紀型）',
        'en': 'Kuril Trench 17th-Century Megaquake (M8.8+)',
        'mag': 'M8.8 以上',
        'rank': 'III',
        'prob30Num': 40,
        'prob30Zh': '7%〜40%',
        'prob30Ja': '7%〜40%',
        'prob30En': '7–40%',
        'intervalZh': '平均 340〜380 年（經過率 1.02〜1.20 切迫）',
        'intervalJa': '平均 340〜380 年（経過率 1.02〜1.20）',
        'intervalEn': 'Mean 340–380 yrs (Elapsed ratio 1.02–1.20)',
        'latestZh': '17 世紀前期巨大海嘯地震',
        'latestJa': '17世紀（約400年前）の巨大津波地震',
        'latestEn': 'Early 17th-century tsunami megathrust',
        'noteZh': '橫跨十勝沖至択捉島沖之 M8.8+ 連動型超巨大地震，距上次發生已約 400 年，隨時可能進入周期。',
        'noteJa': '十勝沖〜択捉島沖に連動するM8.8以上の超巨大地震。前回から約400年経過し切迫していると評価。',
        'noteEn': 'Multi-segment M8.8+ tsunami megathrust along eastern Hokkaido (~400 yrs elapsed; ratio > 1.0).',
        'prefIds': [1, 2],
        'center': [42.4, 145.6],
        'poly': [
            [43.85, 147.80], [42.75, 148.20], [41.15, 144.60], [42.05, 143.65], [43.85, 147.80],
        ],
    },
    {
        'id': 'sub_tokachi',
        'zh': '千島海溝・十勝沖巨大地震',
        'ja': '十勝沖のプレート間巨大地震',
        'en': 'Kuril Trench · Tokachi-oki Megathrust',
        'mag': 'M8.0〜8.6',
        'rank': 'II',
        'prob30Num': 15,
        'prob30Zh': '10%〜20%（2026年基準）',
        'prob30Ja': '10%〜20%',
        'prob30En': '10–20%',
        'intervalZh': '平均約 80.3 年（經過率 0.28）',
        'intervalJa': '平均約 80.3 年（経過率 0.28）',
        'intervalEn': 'Mean ~80.3 yrs (Elapsed ratio 0.28)',
        'latestZh': '2003 年平成15年十勝沖地震 (M8.0)',
        'latestJa': '2003年 十勝沖地震 (M8.0)',
        'latestEn': '2003 Tokachi-oki Earthquake (M8.0)',
        'noteZh': '涵蓋北海道襟裳岬至釧路沖沿岸，1952 年及 2003 年均引發廣泛震度 6 弱及太平洋沿岸海嘯。',
        'noteJa': '北海道十勝〜釧路沖のプレート境界地震。2003年の発生以降も周期的に繰り返す領域。',
        'noteEn': 'Off southeastern Hokkaido; 2003 event triggered Shindo 6-Lower and significant Pacific tsunamis.',
        'prefIds': [1],
        'center': [41.9, 144.2],
        'poly': [
            [42.85, 144.95], [42.30, 145.35], [41.25, 144.30], [41.75, 143.25], [42.85, 144.95],
        ],
    },
    {
        'id': 'sub_miyagi',
        'zh': '日本海溝・宮城縣沖地震',
        'ja': '宮城県沖のプレート間地震',
        'en': 'Japan Trench · Miyagi-oki Earthquakes',
        'mag': 'M7.4 / M7.9',
        'rank': 'III',
        'prob30Num': 85,
        'prob30Zh': '80〜90%程度以上（陸側M7.4）/ 20%程度（海溝側M7.9）',
        'prob30Ja': '80〜90%程度以上（陸寄りM7.4）/ 20%程度（海溝側M7.9）',
        'prob30En': '80–90%+ (Near-shore M7.4) / ~20% (M7.9)',
        'intervalZh': '平均 38.0 年（M7.4）/ 109.0 年（M7.9）',
        'intervalJa': '平均 38.0 年（M7.4）/ 109.0 年（M7.9）',
        'intervalEn': 'Mean 38.0 yrs (M7.4) / 109.0 yrs (M7.9)',
        'latestZh': '2011 東日本大震災連動（M7.4 餘效滑移影響持續）',
        'latestJa': '2011年 東北地方太平洋沖地震と連動',
        'latestEn': '2011 Tohoku Megathrust (post-seismic stress active)',
        'noteZh': '地震本部評估指 311 地震後的應力與餘效滑移變化使陸側近岸區域較平均更易誘發強震。',
        'noteJa': '2011年震災の余効すべりによる応力変化の影響で、陸寄りでは発生しやすくなった可能性を指摘。',
        'noteEn': 'HERP notes post-2011 afterslip stress transfer elevates near-shore Miyagi rupture likelihood.',
        'prefIds': [4, 3, 7],
        'center': [38.3, 142.3],
        'poly': [
            [39.00, 141.60], [39.00, 143.10], [37.55, 143.00], [37.55, 141.50], [39.00, 141.60],
        ],
    },
    {
        'id': 'sub_aomori_iwate',
        'zh': '青森縣東方沖・岩手縣沖北部',
        'ja': '青森県東方沖及び岩手県沖北部の地震',
        'en': 'Japan Trench · Aomori-Toho / N. Iwate-oki',
        'mag': 'M7.9 / M7.0〜7.5',
        'rank': 'III',
        'prob30Num': 90,
        'prob30Zh': '20〜40%（M7.9巨大）/ 90%程度以上（M7.0〜7.5）',
        'prob30Ja': '20〜40%（M7.9）/ 90%程度以上（M7.0〜7.5）',
        'prob30En': '20–40% (M7.9) / 90%+ (M7.0–7.5)',
        'intervalZh': '平均 97.0 年（M7.9）/ 8.8 年（M7.0〜7.5）',
        'intervalJa': '平均 97.0 年（M7.9）/ 8.8 年（M7.0〜7.5）',
        'intervalEn': 'Mean 97.0 yrs (M7.9) / 8.8 yrs (M7.0–7.5)',
        'latestZh': '1968 年十勝沖地震 (M7.9) · 2025年12月青森沖余震活動',
        'latestJa': '1968年 十勝沖地震 (M7.9)',
        'latestEn': '1968 Tokachi-oki (M7.9)',
        'noteZh': '北海道南端・下北・八戶至三陸北部的關鍵板塊隱沒帶，M7 級地震發生機率維持 90% 以上。',
        'noteJa': '青森県東方沖・岩手県沖北部のM7級地震は30年確率90%程度以上と極めて高い評価。',
        'noteEn': 'Critical northern Japan Trench zone off Hachinohe & Miyako with 90%+ 30-yr M7.0–7.5 probability.',
        'prefIds': [2, 3, 1],
        'center': [40.4, 142.8],
        'poly': [
            [41.45, 141.70], [41.45, 143.95], [39.35, 143.80], [39.35, 141.75], [41.45, 141.70],
        ],
    },
    {
        'id': 'sub_ibaraki',
        'zh': '日本海溝・茨城縣沖地震',
        'ja': '茨城県沖のプレート間地震',
        'en': 'Japan Trench · Ibaraki-oki Earthquakes',
        'mag': 'M7.0〜7.5',
        'rank': 'III',
        'prob30Num': 80,
        'prob30Zh': '80% 程度',
        'prob30Ja': '80% 程度',
        'prob30En': '~80%',
        'intervalZh': '平均約 17.6 年（高頻率板塊間地震區）',
        'intervalJa': '平均約 17.6 年',
        'intervalEn': 'Mean ~17.6 yrs',
        'latestZh': '2011 年東北太平洋沖本震最大餘震 M7.6 等反覆活動',
        'latestJa': '2011年3月 茨城県沖M7.6など繰り返し発生',
        'latestEn': '2011 Ibaraki-oki M7.6 & frequent ~20-yr repeats',
        'noteZh': '北關東海岸與鹿島灘高活躍板塊邊界帶，鄰近首都圈東北玄關及福島・福島以南濱通沿岸。',
        'noteJa': '北関東沿岸・鹿島灘沖の高頻度発生帯。余効すべりの影響により平均より発生しやすい状態。',
        'noteEn': 'Highly active Pacific-plate interface off Ibaraki & Chiba with ~20-year repeat cycle.',
        'prefIds': [8, 12, 7],
        'center': [36.3, 141.4],
        'poly': [
            [37.05, 140.70], [37.05, 142.10], [35.65, 142.00], [35.65, 140.70], [37.05, 140.70],
        ],
    },
    {
        'id': 'sub_hyuganada',
        'zh': '日向灘地震（含安藝灘・南西諸島）',
        'ja': '日向灘・南西諸島海溝周辺の地震',
        'en': 'Hyuga-nada & Ryukyu Trench',
        'mag': 'M7.0〜7.5',
        'rank': 'III',
        'prob30Num': 80,
        'prob30Zh': '80% 程度（日向灘）/ 40%（豊後水道）/ 90%+（与那国）',
        'prob30Ja': '80% 程度（日向灘）/ 40%程度（安芸〜豊後）/ 90%以上（与那国）',
        'prob30En': '~80% (Hyuga-nada) / ~40% (Bungo) / 90%+ (Yonaguni)',
        'intervalZh': '平均約 20.6 年（日向灘 M7 級）/ 60.3 年（安藝灘〜豊後水道）',
        'intervalJa': '平均約 20.6 年（日向灘）/ 60.3 年（安芸灘〜豊後水道）',
        'intervalEn': 'Mean ~20.6 yrs (Hyuga-nada) / 60.3 yrs (Bungo)',
        'latestZh': '2024年8月日向灘 (M7.1・引發南海海槽臨時情報)',
        'latestJa': '2024年8月 日向灘の地震 (M7.1) 等',
        'latestEn': 'Aug 2024 Hyuga-nada (M7.1) triggered Nankai Watch',
        'noteZh': '位於南海海槽西端銜接南西諸島海溝之關鍵門戶，2024年曾觸發氣象廳首例南海海槽地震臨時情報「巨大地震注意」。',
        'noteJa': '南海トラフ西端に位置し、2024年8月にはM7.1地震により南海トラフ地震臨時情報（巨大地震注意）を誘発。',
        'noteEn': 'Western gateway of Nankai Trough; Aug 2024 M7.1 event triggered Japan first Nankai Megathrust Advisory.',
        'prefIds': [45, 44, 46, 38, 47],
        'center': [31.9, 132.1],
        'poly': [
            [32.90, 131.50], [32.90, 132.85], [30.80, 132.45], [30.80, 131.10], [32.90, 131.50],
        ],
    },
]


def main():
    t0 = time.time()
    print('=== Building Official Japan Geo-Seismic Dataset (jp-geo-seismic.json) ===')
    prefs = parse_prefectures()
    codes = discover_fault_codes()
    print(f'1. Discovered {len(codes)} unique J-SHIS major fault codes from z4 MVT tiles')
    assert len(codes) >= 120, f'Too few fault codes: {len(codes)}'

    faults = []
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(fetch_single_fault, c, prefs): c for c in codes}
        for idx, fut in enumerate(as_completed(futs), 1):
            c = futs[fut]
            try:
                res = fut.result()
                if res:
                    faults.append(res)
            except Exception as e:
                print(f'  Warn: fault {c} failed: {e}')
            if idx % 30 == 0 or idx == len(codes):
                print(f'  Fault progress: {idx}/{len(codes)} -> kept {len(faults)}')

    faults.sort(key=lambda x: (RANK_ORDER.get(x['rank'], 9), -(x['t30Max'] if x['t30Max'] is not None else -1.0), x['id']))
    rank_counts = collections.Counter(f['rank'] for f in faults)
    print(f'2. Built {len(faults)} official active faults | Ranks: {dict(rank_counts)}')
    assert len(faults) >= 120, f'Expected >= 120 active faults, got {len(faults)}'

    pref_profiles = {}
    with ThreadPoolExecutor(max_workers=5) as ex:
        futs = {ex.submit(fetch_pref_profile, p): p['id'] for p in prefs}
        for fut in as_completed(futs):
            pid, prof = fut.result()
            pref_profiles[str(pid)] = prof
    print(f'3. Fetched J-SHIS Y2024 + V4 + GSJ V2 profiles for {len(pref_profiles)}/47 prefectural capitals')
    assert len(pref_profiles) == 47

    out = {
        'meta': {
            'generatedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
            'sources': {
                'jshisPshm': 'NIED J-SHIS Y2024 Probabilistic Seismic Hazard Map',
                'jshisGround': 'NIED J-SHIS V4 Surface Ground Amplification (VS400/M250)',
                'gsjGeology': 'AIST/GSJ Seamless Digital Geological Map of Japan V2 (1.3.1)',
                'herpEval': 'HERP Long-Term Seismic Evaluations (2026-01-01 Reference)',
                'gsiFaults': 'GSI Active Fault Map in Urban Areas (afm)',
            },
            'faultCount': len(faults),
            'subductionCount': len(SUBDUCTION_ZONES),
            'rankCounts': dict(rank_counts),
        },
        'prefProb47': pref_profiles,
        'subductionZones': SUBDUCTION_ZONES,
        'activeFaults': faults,
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))

    size_kb = os.path.getsize(OUT_PATH) / 1024.0
    print(f'4. Wrote {OUT_PATH} ({size_kb:.1f} KB) in {time.time() - t0:.1f}s')
    assert size_kb <= 250.0, f'jp-geo-seismic.json {size_kb:.1f} KB exceeded 250 KB'


if __name__ == '__main__':
    main()
