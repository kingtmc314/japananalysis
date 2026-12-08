#!/usr/bin/env python3
"""
Build nationwide OSM amenity JSONs across all 8 regions of Japan & calibrate JP_SA_PA:
- public/data/jp-michi-no-eki.json
- public/data/jp-fuel-stations.json
- public/data/jp-ev-chargers.json
- public/data/jp-toilets.json
- public/data/jp-water-stations.json
- calibrates JP_SA_PA coordinates in src/data/jpExtendedData.js
"""

import collections
import gzip
import json
import math
import os
import re
import time

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OSM_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c766b532-5748-41e7-97d3-9f75f9f5d5f2/scratch/osm'
OUT_DIR = os.path.join(ROOT_DIR, 'public', 'data')

REGIONS = ['shikoku', 'hokkaido', 'chugoku', 'tohoku', 'kyushu', 'kansai', 'chubu', 'kanto']

BRAND_NORM = [
    (r'eneos|エネオス|jx|ゼネラル|モービル|esso|mobil|general', 'ENEOS'),
    (r'出光|idemitsu|apollo|アポロ|昭和シェル|shell|シェル', 'apollostation / 出光'),
    (r'コスモ|cosmo', 'コスモ石油'),
    (r'ja-?ss|ja|全農|ホクレン', 'JA-SS / 全農'),
    (r'宇佐美|usami', '宇佐美 (Usami)'),
    (r'太陽|solato|ソラト', 'SOLATO 太陽石油'),
    (r'キグナス|kygnus', 'キグナス石油'),
    (r'伊藤忠|itouchu', '伊藤忠エネクス'),
    (r'三菱|mitsubishi', '三菱商事エネルギー'),
    (r'コストコ|costco', 'Costco Gas'),
]

EV_OP_NORM = [
    (r'tesla|テスラ|supercharger', 'Tesla Supercharger'),
    (r'chademo|チャデモ', 'CHAdeMO 快速充電'),
    (r'e-?mobility|ncs|合同会社日本充電|合同', 'e-Mobility Power'),
    (r'日産|nissan', 'Nissan 日產'),
    (r'イオン|aeon', 'AEON イオン'),
    (r'トヨタ|toyota|lexus', 'Toyota / Lexus'),
    (r'三菱|mitsubishi', 'Mitsubishi 三菱'),
    (r'familia|ファミマ|lawson|seven|セブン', '便利店 EV 充電'),
]


def load_pref_centers():
    path = os.path.join(ROOT_DIR, 'src', 'data', 'jpData.js')
    with open(path, encoding='utf-8') as f:
        txt = f.read()
    prefs = []
    for m in re.finditer(r"P\(\s*(\d+),\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'[^']+',\s*'[^']+',\s*'[^']+',\s*'[^']+',\s*([0-9.-]+),\s*([0-9.-]+)", txt):
        prefs.append((int(m.group(1)), m.group(2), float(m.group(6)), float(m.group(7))))
    return prefs


def haversine_m(a_lat, a_lng, b_lat, b_lng):
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp = math.radians(b_lat - a_lat)
    dl = math.radians(b_lng - a_lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371000.0 * 2.0 * math.asin(min(1.0, math.sqrt(h)))


def nearest_pref_id(lat, lng, prefs):
    # Quick Okinawa check south of lat 28.6
    if lat < 28.4:
        return 47
    best_id = 13
    best_d = 1e18
    for pid, _reg, plat, plng in prefs:
        d = (lat - plat) ** 2 + ((lng - plng) * 0.82) ** 2
        if d < best_d:
            best_d = d
            best_id = pid
    return best_id


def geom_centroid(geom):
    if not geom:
        return None
    gtype = geom.get('type')
    coords = geom.get('coordinates')
    if not coords:
        return None
    if gtype == 'Point':
        return coords[1], coords[0]
    pts = []

    def collect(arr):
        if not arr:
            return
        if isinstance(arr[0], (int, float)):
            pts.append(arr)
        else:
            for item in arr:
                collect(item)

    collect(coords)
    if not pts:
        return None
    lat = sum(p[1] for p in pts) / len(pts)
    lng = sum(p[0] for p in pts) / len(pts)
    return lat, lng


def normalize_brand(raw_brand, raw_op, raw_name):
    comb = f'{raw_brand} {raw_op} {raw_name}'.lower()
    for pat, label in BRAND_NORM:
        if re.search(pat, comb):
            return label
    clean = (raw_brand or raw_op or '').split(';')[0].strip()
    if clean and 1 <= len(clean) <= 18:
        return clean
    return '地方獨立加油站'


def normalize_ev_op(raw_op, raw_brand, props):
    comb = f'{raw_op} {raw_brand} {props.get("network", "")}'.lower()
    for pat, label in EV_OP_NORM:
        if re.search(pat, comb):
            return label
    if any(k.startswith('socket:tesla') for k in props):
        return 'Tesla Supercharger'
    if any(k.startswith('socket:chademo') for k in props):
        return 'CHAdeMO 快速充電'
    clean = (raw_op or raw_brand or props.get('network') or '').split(';')[0].strip()
    if clean and 1 <= len(clean) <= 22:
        return clean
    return '一般 EV 充電站'


def parse_kw(props):
    best_kw = 0
    for k, v in props.items():
        if k.endswith(':output') or k == 'maxpower':
            m = re.search(r'(\d+(?:\.\d+)?)\s*k?w', str(v), re.I)
            if m:
                val = int(round(float(m.group(1))))
                if val <= 500:
                    best_kw = max(best_kw, val)
            else:
                try:
                    num = float(str(v).strip())
                    if 1 <= num <= 500:
                        best_kw = max(best_kw, int(round(num)))
                except ValueError:
                    pass
    return best_kw


def dedup_spatial(items, radius_m, score_fn):
    """Spatial grid deduplication within radius_m, preferring higher score_fn entries."""
    deg_cell = max(0.0004, (radius_m / 111000.0) * 1.4)
    grid = collections.defaultdict(list)
    kept = []
    # Sort best scored first so richer POI wins representative spot
    ordered = sorted(items, key=score_fn, reverse=True)
    for it in ordered:
        lat, lng = it['lat'], it['lng']
        gx = int(math.floor(lat / deg_cell))
        gy = int(math.floor(lng / deg_cell))
        dup = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for other in grid.get((gx + dx, gy + dy), ()):
                    if haversine_m(lat, lng, other['lat'], other['lng']) <= radius_m:
                        dup = True
                        break
                if dup:
                    break
            if dup:
                break
        if not dup:
            grid[(gx, gy)].append(it)
            kept.append(it)
    return kept


def write_compact_json(filename, payload):
    path = os.path.join(OUT_DIR, filename)
    raw = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    with open(path, 'wb') as f:
        f.write(raw)
    gz = len(gzip.compress(raw, 9))
    print(f'  Wrote {filename:26s}: {len(raw)/1024:7.1f} KB (gzip {gz/1024:6.1f} KB) | count={payload["meta"]["count"]:,}')
    return len(raw)


def calibrate_sa_pa(sa_features, prefs):
    path = os.path.join(ROOT_DIR, 'src', 'data', 'jpExtendedData.js')
    with open(path, encoding='utf-8') as f:
        src = f.read()

    m_blk = re.search(r'(export const JP_SA_PA = \[[\s\S]*?\];)', src)
    if not m_blk:
        print('  WARN: JP_SA_PA not found in jpExtendedData.js')
        return
    blk = m_blk.group(1)

    name_aliases = {
        'sa_ebina': ['海老名'],
        'sa_ashigara': ['足柄'],
        'sa_dangozaka': ['談合坂'],
        'sa_surugawan': ['駿河湾沼津'],
        'sa_hamanako': ['浜名湖'],
        'sa_kariya': ['刈谷'],
        'sa_otsu': ['大津'],
        'sa_takarazuka': ['宝塚北'],
        'sa_awaji': ['淡路'],
        'sa_umihotaru': ['海ほたる'],
        'sa_hanyu': ['羽生'],
        'sa_suwako': ['諏訪湖'],
        'sa_miyajima': ['宮島'],
        'sa_koga': ['古賀'],
        'sa_wattsu': ['輪厚'],
        'sa_yoshima': ['与島'],
        'sa_dannoura': ['壇之浦', '壇ノ浦'],
        'sa_nasukogen': ['那須高原'],
        'sa_tokumitsu': ['徳光'],
        'sa_nakagusuku': ['中城'],
    }

    updated = blk
    calib_cnt = 0
    for sid, kws in name_aliases.items():
        rm = re.search(rf"(\{{\s*id:\s*'{sid}'[^\}}]*lat:\s*)([0-9.-]+)(,\s*lng:\s*)([0-9.-]+)([^\}}]*\}})", updated)
        if not rm:
            continue
        old_lat, old_lng = float(rm.group(2)), float(rm.group(4))
        cands = []
        for sf in sa_features:
            if abs(sf['lat'] - old_lat) > 0.12 or abs(sf['lng'] - old_lng) > 0.15:
                continue
            d = haversine_m(old_lat, old_lng, sf['lat'], sf['lng'])
            nm_match = any(k in sf['name'] for k in kws)
            if d < 5000 and (nm_match or d < 1200):
                cands.append((0 if nm_match else 1, d, sf))
        if cands:
            cands.sort(key=lambda x: (x[0], x[1]))
            best = cands[0][2]
            new_lat = round(best['lat'], 5)
            new_lng = round(best['lng'], 5)
            old_line = rm.group(0)
            new_line = f"{rm.group(1)}{new_lat}{rm.group(3)}{new_lng}{rm.group(5)}"
            if old_line != new_line:
                updated = updated.replace(old_line, new_line, 1)
                calib_cnt += 1
                print(f'  Calibrated SA/PA {sid:14s} ({kws[0]}): ({old_lat},{old_lng}) -> ({new_lat},{new_lng}) [osm="{best["name"]}"]')

    if calib_cnt > 0:
        new_src = src.replace(blk, updated, 1)
        with open(path, 'w', encoding='utf-8') as f:
            f.write(new_src)
        print(f'  Updated {calib_cnt} SA/PA coordinates in src/data/jpExtendedData.js')


def pack_minimal_row(lat_i5, lng_i5, flags, name, hours):
    row = [lat_i5, lng_i5, flags]
    if name or hours:
        row.append(name)
    if hours:
        row.append(hours)
    return row


def main():
    t0 = time.time()
    prefs = load_pref_centers()
    print('=== 1. Reading OSM Amenities across all 8 Japan Regions ===')

    seen_ids = set()
    sa_features = []
    michi_raw = []
    fuel_raw = []
    ev_raw = []
    toilet_raw = []
    water_raw = []

    for r in REGIONS:
        gpath = os.path.join(OSM_DIR, f'{r}-amenities.geojsonseq')
        if not os.path.exists(gpath):
            raise FileNotFoundError(f'Missing {gpath}')
        with open(gpath, encoding='utf-8') as fp:
            for line in fp:
                s = line.lstrip('\x1e').strip()
                if not s:
                    continue
                feat = json.loads(s)
                fid = feat.get('id', '')
                if fid:
                    if fid in seen_ids:
                        continue
                    seen_ids.add(fid)
                props = feat.get('properties') or {}
                centroid = geom_centroid(feat.get('geometry'))
                if not centroid:
                    continue
                lat, lng = round(centroid[0], 5), round(centroid[1], 5)
                if not (20.0 <= lat <= 46.5 and 122.0 <= lng <= 154.0):
                    continue

                name = (props.get('name') or props.get('name:ja') or '').replace('\u3000', ' ').strip()
                en_name = (props.get('name:en') or '').strip()
                amenity = props.get('amenity') or ''
                highway = props.get('highway') or ''
                hours = (props.get('opening_hours') or '').strip()[:42]
                access = props.get('access') or ''

                if highway in ('services', 'rest_area') or amenity == 'services':
                    sa_features.append({'name': name, 'lat': lat, 'lng': lng, 'props': props})

                # 1. Michi-no-Eki
                is_michi = (
                    '道の駅' in name
                    or props.get('designation') == 'Michi-no-Eki'
                    or props.get('brand') == '道の駅'
                )
                if is_michi and not name.endswith(('入口', '交差点', 'バス停', '駐車場', 'トイレ', '前')):
                    flags = 0
                    if '24/7' in hours or props.get('parking') or highway == 'services':
                        flags |= 1
                    if props.get('toilets') != 'no':
                        flags |= 2
                    if props.get('ev_charging') == 'yes' or props.get('charging_station') == 'yes' or amenity == 'charging_station':
                        flags |= 4
                    if props.get('onsen') == 'yes' or '温泉' in name or 'ゆ' in name:
                        flags |= 8
                    if props.get('restaurant') == 'yes' or props.get('shop') or props.get('food') == 'yes' or highway == 'services':
                        flags |= 16
                    if props.get('wheelchair') in ('yes', 'designated'):
                        flags |= 32
                    if props.get('internet_access') in ('yes', 'wlan'):
                        flags |= 64
                    michi_raw.append({
                        'name': name if '道の駅' in name else f'道の駅 {name}'.strip(),
                        'en': en_name,
                        'lat': lat,
                        'lng': lng,
                        'flags': flags,
                        'hours': hours,
                        'phone': (props.get('phone') or props.get('contact:phone') or '').strip()[:24],
                        'website': (props.get('website') or props.get('contact:website') or '').strip()[:80],
                        'is_node': fid.startswith('n'),
                    })

                # 2. Fuel stations
                if amenity == 'fuel' and access not in ('private', 'no'):
                    brand = normalize_brand(props.get('brand') or '', props.get('operator') or '', name)
                    flags = 0
                    if '24/7' in hours:
                        flags |= 1
                    if props.get('self_service') == 'yes' or 'セルフ' in name:
                        flags |= 2
                    if props.get('fuel:diesel') != 'no':
                        flags |= 4
                    if props.get('fuel:octane_100') == 'yes' or props.get('fuel:octane_98') == 'yes' or 'ハイオク' in str(props):
                        flags |= 8
                    if props.get('fuel:kerosene') == 'yes':
                        flags |= 16
                    if props.get('car_wash') == 'yes':
                        flags |= 32
                    if props.get('shop') or props.get('convenience') == 'yes':
                        flags |= 64
                    if props.get('fuel:lpg') == 'yes':
                        flags |= 128
                    fuel_raw.append({
                        'lat': lat,
                        'lng': lng,
                        'brand': brand,
                        'flags': flags,
                        'name': name[:38],
                        'hours': hours,
                    })

                # 3. EV Charging stations
                if amenity == 'charging_station' and access not in ('private', 'no'):
                    op = normalize_ev_op(props.get('operator') or '', props.get('brand') or '', props)
                    flags = 0
                    has_chademo = any(k.startswith('socket:chademo') for k in props) or 'chademo' in (op + name).lower()
                    has_tesla = any(k.startswith('socket:tesla') for k in props) or 'tesla' in (op + name).lower()
                    has_ac = any(k.startswith(('socket:type1', 'socket:type2', 'socket:schuko')) for k in props)
                    if has_chademo:
                        flags |= 1
                    if has_ac or (not has_chademo and not has_tesla):
                        flags |= 2
                    if has_tesla:
                        flags |= 4
                    if '24/7' in hours:
                        flags |= 8
                    if props.get('fee') == 'no':
                        flags |= 16
                    elif props.get('fee') == 'yes':
                        flags |= 32
                    cap_str = re.sub(r'[^0-9]', '', str(props.get('capacity') or ''))
                    cap = min(30, int(cap_str)) if cap_str else 0
                    kw = parse_kw(props)
                    ev_raw.append({
                        'lat': lat,
                        'lng': lng,
                        'op': op,
                        'flags': flags,
                        'cap': cap,
                        'kw': kw,
                        'name': name[:40],
                        'hours': hours,
                    })

                # 4. Public Toilets
                if amenity == 'toilets' and access not in ('private', 'no', 'employees'):
                    flags = 0
                    if props.get('fee') == 'yes':
                        flags |= 2
                    else:
                        flags |= 1
                    if props.get('wheelchair') in ('yes', 'designated', 'limited'):
                        flags |= 4
                    if props.get('changing_table') == 'yes' or props.get('diaper') == 'yes':
                        flags |= 8
                    if '24/7' in hours:
                        flags |= 16
                    if props.get('unisex') == 'yes':
                        flags |= 32
                    if any(k in name for k in ('公園', '駅', '道の駅', 'PA', 'SA', '公衆')):
                        flags |= 64
                    if props.get('indoor') == 'yes':
                        flags |= 128
                    toilet_raw.append({
                        'lat': lat,
                        'lng': lng,
                        'flags': flags,
                        'name': name[:34],
                        'hours': hours,
                    })

                # 5. Drinking Water Stations & Natural Springs
                if (
                    amenity in ('drinking_water', 'water_point')
                    or (props.get('natural') == 'spring' and props.get('drinking_water') != 'no')
                ) and access not in ('private', 'no'):
                    flags = 32  # free
                    if props.get('bottle') in ('yes', 'refill') or '給水' in name or 'マイボトル' in name:
                        flags |= 1
                    if props.get('natural') == 'spring' or any(k in name for k in ('湧水', '名水', '清水', '泉', '井戸')):
                        flags |= 2
                    if props.get('wheelchair') in ('yes', 'designated'):
                        flags |= 4
                    if props.get('indoor') == 'yes':
                        flags |= 8
                    if '24/7' in hours:
                        flags |= 16
                    water_raw.append({
                        'lat': lat,
                        'lng': lng,
                        'flags': flags,
                        'name': name[:36],
                        'hours': hours,
                    })

    print(f'  Raw counts: Michi={len(michi_raw):,}, Fuel={len(fuel_raw):,}, EV={len(ev_raw):,}, Toilets={len(toilet_raw):,}, Water={len(water_raw):,}, SA/PA={len(sa_features):,}')

    print('\n=== 2. Calibrating Curated JP_SA_PA Coordinates ===')
    calibrate_sa_pa(sa_features, prefs)

    print('\n=== 3. Deduplicating & Encoding Amenity JSON Payloads ===')
    michi_dedup = dedup_spatial(
        michi_raw,
        350,
        lambda x: (10 if x['is_node'] else 0) + (5 if x['website'] else 0) + (3 if x['phone'] else 0) + bin(x['flags']).count('1'),
    )
    michi_rows = [
        [
            x['name'],
            x['lat'],
            x['lng'],
            nearest_pref_id(x['lat'], x['lng'], prefs),
            x['flags'],
            x['hours'],
            x['phone'],
            x['website'],
            x['en'],
        ]
        for x in michi_dedup
    ]
    write_compact_json('jp-michi-no-eki.json', {'meta': {'count': len(michi_rows)}, 's': michi_rows})

    def build_fuel_payload(radius_m):
        fuel_dedup = dedup_spatial(
            fuel_raw,
            radius_m,
            lambda x: (5 if x['brand'] != '地方獨立加油站' else 0) + (2 if x['name'] else 0) + bin(x['flags']).count('1'),
        )
        brands_list, brands_idx = [], {}
        fuel_rows = []
        for x in fuel_dedup:
            b = x['brand']
            if b not in brands_idx:
                brands_idx[b] = len(brands_list)
                brands_list.append(b)
            row = [
                int(round(x['lat'] * 1e5)),
                int(round(x['lng'] * 1e5)),
                brands_idx[b],
                x['flags'],
                nearest_pref_id(x['lat'], x['lng'], prefs),
            ]
            if x['name'] or x['hours']:
                row.append(x['name'])
            if x['hours']:
                row.append(x['hours'])
            fuel_rows.append(row)
        return {'meta': {'count': len(fuel_rows)}, 'b': brands_list, 's': fuel_rows}

    fuel_payload = build_fuel_payload(45)
    if len(json.dumps(fuel_payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')) > 2.5 * 1024 * 1024:
        print('  Fuel payload > 2.5 MB; increasing dedup radius to 80m...')
        fuel_payload = build_fuel_payload(80)
    write_compact_json('jp-fuel-stations.json', fuel_payload)

    ev_dedup = dedup_spatial(
        ev_raw,
        45,
        lambda x: (5 if x['op'] != '一般 EV 充電站' else 0) + (3 if x['kw'] > 0 else 0) + (2 if x['name'] else 0) + bin(x['flags']).count('1'),
    )
    ev_ops_list, ev_ops_idx = [], {}
    ev_rows = []
    for x in ev_dedup:
        op = x['op']
        if op not in ev_ops_idx:
            ev_ops_idx[op] = len(ev_ops_list)
            ev_ops_list.append(op)
        row = [
            int(round(x['lat'] * 1e5)),
            int(round(x['lng'] * 1e5)),
            ev_ops_idx[op],
            x['flags'],
            x['cap'],
            x['kw'],
            nearest_pref_id(x['lat'], x['lng'], prefs),
        ]
        if x['name'] or x['hours']:
            row.append(x['name'])
        if x['hours']:
            row.append(x['hours'])
        ev_rows.append(row)
    write_compact_json('jp-ev-chargers.json', {'meta': {'count': len(ev_rows)}, 'o': ev_ops_list, 's': ev_rows})

    def build_toilets_payload(radius_m):
        t_dedup = dedup_spatial(
            toilet_raw,
            radius_m,
            lambda x: (4 if x['name'] else 0) + (3 if (x['flags'] & 4) else 0) + (3 if (x['flags'] & 8) else 0) + (2 if (x['flags'] & 16) else 0) + (1 if x['hours'] else 0),
        )
        t_rows = [
            pack_minimal_row(int(round(x['lat'] * 1e5)), int(round(x['lng'] * 1e5)), x['flags'], x['name'], x['hours'])
            for x in t_dedup
        ]
        return {'meta': {'count': len(t_rows)}, 's': t_rows}

    toilet_payload = build_toilets_payload(75)
    t_size = len(json.dumps(toilet_payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))
    if t_size > 2.8 * 1024 * 1024:
        print(f'  Toilets payload {t_size/1024:.1f} KB > 2.8 MB; increasing dedup radius to 120m...')
        toilet_payload = build_toilets_payload(120)
        t_size = len(json.dumps(toilet_payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))
    if t_size > 3.0 * 1024 * 1024:
        print(f'  Toilets payload {t_size/1024:.1f} KB > 3.0 MB; increasing dedup radius to 160m...')
        toilet_payload = build_toilets_payload(160)
    write_compact_json('jp-toilets.json', toilet_payload)

    water_dedup = dedup_spatial(
        water_raw,
        35,
        lambda x: (4 if x['name'] else 0) + (3 if (x['flags'] & 2) else 0) + (2 if (x['flags'] & 1) else 0) + bin(x['flags']).count('1'),
    )
    water_rows = [
        pack_minimal_row(int(round(x['lat'] * 1e5)), int(round(x['lng'] * 1e5)), x['flags'], x['name'], x['hours'])
        for x in water_dedup
    ]
    write_compact_json('jp-water-stations.json', {'meta': {'count': len(water_rows)}, 's': water_rows})

    print(f'Completed amenities pipeline in {time.time() - t0:.1f}s')


if __name__ == '__main__':
    main()
