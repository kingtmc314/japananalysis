#!/usr/bin/env python3
"""
Fetch & normalize live Japan feeds into public/data/jp-city-live.json:
1. NHK Live News RSS (cat0 Main, cat1 Society/Disaster, cat5 Economy) with 4-tier Japan geocoding
2. Yahoo! Japan Transit Live Rail Operation Alerts (Shinkansen + 8 Regions)
3. AviationWeather Live METAR for 22 Japanese Airports
4. JMA High-Res Rain Radar latest tile timestamps (targetTimes_N1.json)
5. JMA Live Volcano Warnings, JMA Active Weather Warning Map, & P2PQuake Earthquakes snapshot
"""

import datetime
import hashlib
import json
import os
import re
import urllib.request
import xml.etree.ElementTree as ET

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT_DIR, "public", "data", "jp-city-live.json")
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; JPInfoMapPro/1.0; +https://github.com/kingtmc314/japananalysis)"
}

# 4-tier Japan Geocoder Anchors (Landmarks/Cities -> 47 Prefectures -> 8 Regions)
# Format: (keywords, labelZh, prefId, lat, lng, isFineLandmark)
JP_GEO_ANCHORS = [
    # Major Cities, Landmarks, Airports, Nuclear Plants
    (["羽田空港", "羽田機場", "Haneda"], "東京・羽田空港", 13, 35.5494, 139.7798, True),
    (["成田空港", "成田機場", "Narita"], "千葉・成田國際機場", 12, 35.7720, 140.3929, True),
    (["関西空港", "関西国際空港", "関空", "Kansai"], "大阪・關西國際機場", 27, 34.4342, 135.2442, True),
    (["新千歳空港", "New Chitose"], "北海道・新千歲機場", 1, 42.7752, 141.6923, True),
    (["中部国際空港", "セントレア"], "愛知・中部國際機場", 23, 34.8584, 136.8054, True),
    (["福岡空港"], "福岡機場", 40, 33.5859, 130.4507, True),
    (["那覇空港"], "沖繩・那霸機場", 47, 26.1958, 127.6459, True),
    (["東京駅", "新宿", "渋谷", "品川", "銀座", "池袋", "浅草", "秋葉原", "上野", "六本木", "東京スカイツリー"], "東京都心", 13, 35.6812, 139.7671, True),
    (["富士山"], "富士山", 19, 35.3606, 138.7274, True),
    (["能登半島", "輪島", "珠洲", "七尾"], "石川・能登半島", 17, 37.3905, 136.8992, True),
    (["福島第一", "福島第二", "双葉", "大熊"], "福島・雙葉/浜通", 7, 37.4211, 141.0328, True),
    (["桜島", "櫻島"], "鹿兒島・櫻島", 46, 31.5858, 130.6567, True),
    (["阿蘇山", "阿蘇"], "熊本・阿蘇", 43, 32.8842, 131.1040, True),
    (["箱根", "大涌谷"], "神奈川・箱根", 14, 35.2324, 139.1069, True),
    (["横浜", "川崎", "鎌倉", "横須賀", "湘南", "江ノ島"], "神奈川・橫濱/湘南", 14, 35.4437, 139.6380, True),
    (["札幌", "小樽", "函館", "旭川", "釧路", "帯広", "稚内", "富良野", "ニセコ", "知床"], "北海道・札幌", 1, 43.0618, 141.3545, False),
    (["仙台", "気仙沼", "石巻"], "宮城・仙台", 4, 38.2682, 140.8694, False),
    (["金沢", "金澤", "白川郷"], "石川・金澤", 17, 36.5613, 136.6562, True),
    (["名古屋", "豊田", "中部"], "愛知・名古屋", 23, 35.1815, 136.9066, False),
    (["梅田", "難波", "心斎橋", "天王寺", "新大阪", "堺"], "大阪市", 27, 34.6937, 135.5023, True),
    (["京都駅", "祇園", "嵐山", "宇治", "舞鶴"], "京都", 26, 35.0116, 135.7681, True),
    (["神戸", "姫路", "淡路島", "明石"], "兵庫・神戶", 28, 34.6901, 135.1956, True),
    (["博多", "天神", "北九州", "小倉"], "福岡・博多", 40, 33.5902, 130.4017, True),
    (["那覇", "石垣", "宮古島", "名護"], "沖繩・那霸", 47, 26.2124, 127.6809, True),
    (["軽井沢", "松本", "白馬", "諏訪"], "長野", 20, 36.6513, 138.1810, False),
    (["日光", "宇都宮", "那須"], "栃木", 9, 36.5657, 139.8836, False),
    (["高松", "小豆島"], "香川・高松", 37, 34.3401, 134.0434, True),
    (["松山", "道後"], "愛媛・松山", 38, 33.8416, 132.7657, True),
    (["広島", "宮島", "尾道", "福山"], "廣島", 34, 34.3963, 132.4596, True),
    # All 47 Prefectures
    (["北海道"], "北海道", 1, 43.0642, 141.3469, False),
    (["青森"], "青森縣", 2, 40.8244, 140.7400, False),
    (["岩手", "盛岡"], "岩手縣", 3, 39.7036, 141.1527, False),
    (["宮城"], "宮城縣", 4, 38.2688, 140.8721, False),
    (["秋田"], "秋田縣", 5, 39.7186, 140.1024, False),
    (["山形"], "山形縣", 6, 38.2404, 140.3633, False),
    (["福島", "郡山", "いわき"], "福島縣", 7, 37.7503, 140.4676, False),
    (["茨城", "水戸", "つくば"], "茨城縣", 8, 36.3418, 140.4468, False),
    (["栃木"], "栃木縣", 9, 36.5657, 139.8836, False),
    (["群馬", "前橋", "高崎", "草津"], "群馬縣", 10, 36.3907, 139.0604, False),
    (["埼玉", "大宮", "浦和", "川越"], "埼玉縣", 11, 35.8574, 139.6489, False),
    (["千葉", "幕張", "船橋"], "千葉縣", 12, 35.6051, 140.1233, False),
    (["東京", "都内", "八王子", "多摩"], "東京都", 13, 35.6895, 139.6917, False),
    (["神奈川"], "神奈川縣", 14, 35.4475, 139.6423, False),
    (["新潟", "長岡", "佐渡"], "新潟縣", 15, 37.9026, 139.0232, False),
    (["富山"], "富山縣", 16, 36.6953, 137.2113, False),
    (["石川", "小松"], "石川縣", 17, 36.5947, 136.6256, False),
    (["福井", "敦賀"], "福井縣", 18, 36.0652, 136.2216, False),
    (["山梨", "甲府"], "山梨縣", 19, 35.6642, 138.5684, False),
    (["長野"], "長野縣", 20, 36.6513, 138.1810, False),
    (["岐阜", "高山"], "岐阜縣", 21, 35.3912, 136.7223, False),
    (["静岡", "浜松", "熱海", "伊豆"], "靜岡縣", 22, 34.9769, 138.3831, False),
    (["愛知", "三河"], "愛知縣", 23, 35.1802, 136.9066, False),
    (["三重", "津", "伊勢", "四日市"], "三重縣", 24, 34.7303, 136.5086, False),
    (["滋賀", "大津", "琵琶湖"], "滋賀縣", 25, 35.0045, 135.8686, False),
    (["京都"], "京都府", 26, 35.0212, 135.7556, False),
    (["大阪"], "大阪府", 27, 34.6863, 135.5200, False),
    (["兵庫"], "兵庫縣", 28, 34.6913, 135.1830, False),
    (["奈良"], "奈良縣", 29, 34.6851, 135.8327, False),
    (["和歌山", "白浜"], "和歌山縣", 30, 34.2260, 135.1675, False),
    (["鳥取", "米子"], "鳥取縣", 31, 35.5039, 134.2377, False),
    (["島根", "松江", "出雲"], "島根縣", 32, 35.4723, 133.0505, False),
    (["岡山", "倉敷"], "岡山縣", 33, 34.6618, 133.9344, False),
    (["広島"], "廣島縣", 34, 34.3966, 132.4596, False),
    (["山口", "下関"], "山口縣", 35, 34.1859, 131.4706, False),
    (["徳島"], "德島縣", 36, 34.0658, 134.5593, False),
    (["香川"], "香川縣", 37, 34.3401, 134.0434, False),
    (["愛媛"], "愛媛縣", 38, 33.8416, 132.7657, False),
    (["高知"], "高知縣", 39, 33.5597, 133.5311, False),
    (["福岡"], "福岡縣", 40, 33.6064, 130.4183, False),
    (["佐賀", "鳥栖"], "佐賀縣", 41, 33.2494, 130.2988, False),
    (["長崎", "佐世保"], "長崎縣", 42, 32.7448, 129.8737, False),
    (["熊本"], "熊本縣", 43, 32.7898, 130.7417, False),
    (["大分", "別府", "湯布院"], "大分縣", 44, 33.2382, 131.6126, False),
    (["宮崎"], "宮崎縣", 45, 31.9111, 131.4239, False),
    (["鹿児島"], "鹿兒島縣", 46, 31.5602, 130.5581, False),
    (["沖縄", "琉球"], "沖繩縣", 47, 26.2124, 127.6809, False),
    # 8 Broad Regions fallback
    (["東北"], "東北地區", 4, 38.55, 140.85, False),
    (["関東", "首都圏"], "關東首都圈", 13, 35.75, 139.75, False),
    (["北陸", "甲信越"], "北陸・甲信越", 17, 36.60, 137.45, False),
    (["東海"], "東海地區", 23, 35.10, 137.20, False),
    (["関西", "近畿"], "關西・近畿", 27, 34.72, 135.50, False),
    (["中国地方", "山陰", "山陽"], "中國地方", 34, 34.65, 132.90, False),
    (["四国"], "四國地方", 37, 33.85, 133.65, False),
    (["九州"], "九州地方", 40, 33.15, 130.65, False),
]

YAHOO_AREAS = [
    ("shinkansen", "https://transit.yahoo.co.jp/diainfo", "新幹線", 35.6812, 139.7671, 13),
    ("hokkaido", "https://transit.yahoo.co.jp/diainfo/area/2", "北海道", 43.0642, 141.3469, 1),
    ("tohoku", "https://transit.yahoo.co.jp/diainfo/area/3", "東北", 38.2688, 140.8721, 4),
    ("kanto", "https://transit.yahoo.co.jp/diainfo/area/4", "関東", 35.6812, 139.7671, 13),
    ("chubu", "https://transit.yahoo.co.jp/diainfo/area/5", "中部", 35.1709, 136.8815, 23),
    ("kinki", "https://transit.yahoo.co.jp/diainfo/area/6", "近畿", 34.7025, 135.4959, 27),
    ("chugoku", "https://transit.yahoo.co.jp/diainfo/area/7", "中国", 34.3977, 132.4754, 34),
    ("shikoku", "https://transit.yahoo.co.jp/diainfo/area/8", "四国", 34.3507, 134.0466, 37),
    ("kyushu", "https://transit.yahoo.co.jp/diainfo/area/9", "九州", 33.5902, 130.4207, 40),
]

LINE_COORDS = {
    "東海道新幹線": (35.1709, 136.8815, 23),
    "山陽新幹線": (34.3977, 132.4754, 34),
    "東北新幹線": (38.2602, 140.8824, 4),
    "上越新幹線": (37.1450, 138.8850, 15),
    "北陸新幹線": (36.5780, 136.6480, 17),
    "九州新幹線": (32.7905, 130.6885, 43),
    "北海道新幹線": (41.9045, 140.6482, 1),
    "秋田新幹線": (39.7170, 140.1296, 5),
    "山形新幹線": (38.2486, 140.3276, 6),
    "山手線": (35.6812, 139.7671, 13),
    "中央線": (35.7031, 139.5798, 13),
    "京浜東北線": (35.6285, 139.7388, 13),
    "東海道線": (35.4658, 139.6223, 14),
    "湘南新宿": (35.6909, 139.7003, 13),
    "総武": (35.6975, 139.8142, 13),
    "埼京": (35.8000, 139.6800, 11),
    "小田急": (35.6200, 139.5600, 14),
    "東急": (35.6050, 139.6680, 13),
    "京王": (35.6720, 139.4800, 13),
    "西武": (35.7880, 139.4700, 11),
    "東武": (35.8600, 139.7900, 11),
    "大阪環状線": (34.7025, 135.4959, 27),
    "京都線": (34.8500, 135.6200, 27),
    "神戸線": (34.6930, 135.1950, 28),
    "阪急": (34.7500, 135.4500, 27),
    "阪神": (34.7150, 135.3600, 28),
    "南海": (34.5500, 135.4600, 27),
    "近鉄": (34.6660, 135.7500, 29),
    "名鉄": (35.1700, 136.8800, 23),
}


def fetch_text(url: str, timeout: int = 12) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def fetch_json(url: str, timeout: int = 12):
    return json.loads(fetch_text(url, timeout=timeout))


def jitter(seed: str, fine: bool = False):
    h = hashlib.md5(seed.encode("utf-8")).digest()
    span = 0.0005 if fine else 0.0025
    dx = ((h[0] / 255.0) - 0.5) * 2.0 * span
    dy = ((h[1] / 255.0) - 0.5) * 2.0 * span
    return dx, dy


def geocode_jp_text(text: str, seed: str = ""):
    for keys, loc_zh, pref_id, lat, lng, is_fine in JP_GEO_ANCHORS:
        for k in keys:
            if k in text:
                dlat, dlng = jitter(seed or text, is_fine)
                return loc_zh, pref_id, round(lat + dlat, 5), round(lng + dlng, 5), True
    return None, None, None, None, False


def classify_news(title: str, desc: str = ""):
    t = f"{title} {desc}"
    if any(k in t for k in ["地震", "津波", "震度", "火山", "噴火", "避難", "土砂", "火災", "墜落", "停電", "断水"]):
        return "disaster"
    if any(k in t for k in ["台風", "大雨", "大雪", "暴風", "警報", "記録的", "寒波", "猛暑", "熱中症"]):
        return "weather"
    if any(k in t for k in ["新幹線", "JR", "電車", "運転見合わせ", "空港", "欠航", "高速道路", "通行止め", "渋滞"]):
        return "transit"
    if any(k in t for k in ["円相場", "日経", "株", "物価", "日銀", "観光", "インバウンド", "輸出"]):
        return "economy"
    return "civic"


def fetch_nhk_news():
    feeds = [
        ("cat0", "NHK 綜合", "https://www3.nhk.or.jp/rss/news/cat0.xml"),
        ("cat1", "NHK 社會防災", "https://www3.nhk.or.jp/rss/news/cat1.xml"),
        ("cat5", "NHK 經濟", "https://www3.nhk.or.jp/rss/news/cat5.xml"),
        ("cat3", "NHK 科學文化", "https://www3.nhk.or.jp/rss/news/cat3.xml"),
    ]
    seen = set()
    items = []
    for fkey, label, url in feeds:
        try:
            xml_txt = fetch_text(url, timeout=10)
            root = ET.fromstring(xml_txt)
            for item in root.findall("./channel/item"):
                title = (item.findtext("title") or "").strip()
                link = (item.findtext("link") or "").strip()
                pub = (item.findtext("pubDate") or "").strip()
                desc = (item.findtext("description") or "").strip()
                if not title or title in seen:
                    continue
                seen.add(title)
                loc_zh, pref_id, lat, lng, has_loc = geocode_jp_text(f"{title} {desc}", link or title)
                items.append(
                    {
                        "id": hashlib.md5((link or title).encode("utf-8")).hexdigest()[:12],
                        "title": title,
                        "desc": desc[:200],
                        "link": link,
                        "pubDate": pub,
                        "source": label,
                        "cat": classify_news(title, desc),
                        "locationZh": loc_zh,
                        "prefId": pref_id,
                        "lat": lat,
                        "lng": lng,
                        "hasLocation": has_loc,
                    }
                )
        except Exception as exc:
            print(f"[warn] NHK feed {fkey} failed: {exc}")
    return items[:60]


def fetch_yahoo_rail_alerts():
    alerts = []
    area_summary = []
    seen_lines = set()
    for area_id, url, area_name, base_lat, base_lng, base_pref in YAHOO_AREAS:
        try:
            html = fetch_text(url, timeout=10)
            trouble_blocks = re.findall(
                r'<div[^>]*class="[^"]*elmTblLstLine[^"]*trouble[^"]*"[^>]*>(.*?)</div>',
                html,
                re.S,
            )
            area_count = 0
            for blk in trouble_blocks:
                rows = re.findall(r"<tr[^>]*>(.*?)</tr>", blk, re.S)
                for row in rows:
                    if "<th" in row:
                        continue
                    cols = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
                    if len(cols) < 2:
                        continue
                    line_name = re.sub(r"<[^>]+>", " ", cols[0])
                    line_name = " ".join(line_name.split()).strip()
                    status = re.sub(r"<[^>]+>", " ", cols[1])
                    status = " ".join(status.split()).strip()
                    detail = ""
                    if len(cols) >= 3:
                        detail = re.sub(r"<[^>]+>", " ", cols[2])
                        detail = " ".join(detail.split()).strip()
                    href_m = re.search(r'href="([^"]+)"', cols[0])
                    href = href_m.group(1) if href_m else url
                    if href.startswith("/"):
                        href = "https://transit.yahoo.co.jp" + href
                    if not line_name or line_name in seen_lines:
                        continue
                    seen_lines.add(line_name)
                    area_count += 1

                    # Resolve coordinates
                    lat, lng, pref_id = base_lat, base_lng, base_pref
                    matched = False
                    for kw, (klat, klng, kpref) in LINE_COORDS.items():
                        if kw in line_name:
                            lat, lng, pref_id = klat, klng, kpref
                            matched = True
                            break
                    if not matched:
                        _, gp, glat, glng, ok = geocode_jp_text(f"{line_name} {detail}", line_name)
                        if ok:
                            lat, lng, pref_id = glat, glng, gp
                        else:
                            dlat, dlng = jitter(line_name, False)
                            lat = round(base_lat + dlat * 8, 5)
                            lng = round(base_lng + dlng * 8, 5)

                    sev = "suspended" if any(k in status for k in ["見合わせ", "運休", "不通"]) else "delayed"
                    alerts.append(
                        {
                            "id": f"rail_{hashlib.md5(line_name.encode('utf-8')).hexdigest()[:10]}",
                            "line": line_name,
                            "status": status,
                            "severity": sev,
                            "detail": detail[:220],
                            "area": area_name,
                            "areaId": area_id,
                            "prefId": pref_id,
                            "lat": lat,
                            "lng": lng,
                            "link": href,
                        }
                    )
            area_summary.append({"areaId": area_id, "area": area_name, "troubleCount": area_count})
        except Exception as exc:
            print(f"[warn] Yahoo Transit {area_id} failed: {exc}")
            area_summary.append({"areaId": area_id, "area": area_name, "troubleCount": 0, "error": True})
    return alerts[:80], area_summary


def fetch_metar():
    icaos = "RJTT,RJAA,RJBB,RJCC,RJFF,RJGG,ROAH,RJOO,RJOA,RJSS,RJFK,RJNK,RJFO,RJFT,RJNS,RJOT,RJOM,RJCH,RJEC,RJSA,RJFM,RJOK"
    url = f"https://aviationweather.gov/api/data/metar?ids={icaos}&format=json"
    try:
        rows = fetch_json(url, timeout=12)
        out = {}
        for r in rows:
            icao = r.get("icaoId")
            if not icao:
                continue
            out[icao] = {
                "icao": icao,
                "temp": r.get("temp"),
                "dewp": r.get("dewp"),
                "wdir": r.get("wdir"),
                "wspd": r.get("wspd"),
                "visib": r.get("visib"),
                "fltCat": r.get("fltCat"),
                "wxString": r.get("wxString") or "",
                "rawOb": r.get("rawOb") or "",
                "reportTime": r.get("reportTime") or "",
            }
        return out
    except Exception as exc:
        print(f"[warn] METAR fetch failed: {exc}")
        return {}


def fetch_radar_times():
    url = "https://www.jma.go.jp/bosai/jmatile/data/nowc/targetTimes_N1.json"
    try:
        arr = fetch_json(url, timeout=10)
        if arr and isinstance(arr, list):
            return arr[:6]
    except Exception as exc:
        print(f"[warn] JMA radar times failed: {exc}")
    return []


def fetch_radar_forecast():
    url = "https://www.jma.go.jp/bosai/jmatile/data/nowc/targetTimes_N2.json"
    try:
        arr = fetch_json(url, timeout=10)
        if arr and isinstance(arr, list):
            return arr[:12]
    except Exception as exc:
        print(f"[warn] JMA forecast radar failed: {exc}")
    return []


def fetch_himawari_latest():
    url = "https://www.jma.go.jp/bosai/himawari/data/satimg/targetTimes_fd.json"
    try:
        arr = fetch_json(url, timeout=10)
        if arr and isinstance(arr, list) and len(arr) > 0:
            return arr[-1]
    except Exception as exc:
        print(f"[warn] JMA Himawari failed: {exc}")
    return None


def fetch_tepco_power():
    url = "https://www.tepco.co.jp/forecast/html/images/juyo-d1-j.csv"
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=10) as resp:
            txt = resp.read().decode("cp932", errors="replace")
        lines = [ln.strip() for ln in txt.splitlines() if ln.strip()]
        if len(lines) >= 5:
            updated_at = lines[0].replace("UPDATE", "").strip()
            sup_cols = lines[2].split(",")
            dem_cols = lines[4].split(",")
            return {
                "updatedAt": updated_at,
                "peakSupplyManKw": int(float(sup_cols[0])),
                "peakDemandManKw": int(float(dem_cols[0])),
                "reservePct": float(sup_cols[4]) if len(sup_cols) > 4 and sup_cols[4] else None,
                "usagePct": float(sup_cols[5]) if len(sup_cols) > 5 and sup_cols[5] else None,
            }
    except Exception as exc:
        print(f"[warn] TEPCO power CSV failed: {exc}")
    return None


def fetch_jpy_rates():
    url = "https://open.er-api.com/v6/latest/JPY"
    try:
        data = fetch_json(url, timeout=10)
        r = data.get("rates", {})
        if r:
            keep = ["HKD", "TWD", "USD", "CNY", "EUR", "GBP", "KRW", "SGD", "AUD"]
            return {
                "updatedAt": data.get("time_last_update_utc", ""),
                "rates": {k: r[k] for k in keep if k in r},
            }
    except Exception as exc:
        print(f"[warn] JPY exchange rate fetch failed: {exc}")
    return None


def fetch_quake_volcano_snapshots():
    quakes = []
    volcano_warnings = []
    try:
        quakes = fetch_json("https://api.p2pquake.net/v2/history?codes=551&limit=25", timeout=10)
    except Exception as exc:
        print(f"[warn] P2PQuake snapshot failed: {exc}")
    try:
        volcano_warnings = fetch_json("https://www.jma.go.jp/bosai/volcano/data/warning.json", timeout=10)
    except Exception as exc:
        print(f"[warn] JMA volcano warnings failed: {exc}")
    return quakes, volcano_warnings


def main():
    now_utc = datetime.datetime.now(datetime.timezone.utc)
    jst = now_utc + datetime.timedelta(hours=9)
    news = fetch_nhk_news()
    rail_alerts, rail_summary = fetch_yahoo_rail_alerts()
    metar = fetch_metar()
    radar_times = fetch_radar_times()
    radar_forecast = fetch_radar_forecast()
    himawari_latest = fetch_himawari_latest()
    tepco_power = fetch_tepco_power()
    jpy_rates = fetch_jpy_rates()
    quakes, volcano_warnings = fetch_quake_volcano_snapshots()

    payload = {
        "updatedAtUtc": now_utc.strftime("%Y-%m-%d %H:%M UTC"),
        "updatedAtJst": jst.strftime("%Y-%m-%d %H:%M JST"),
        "liveNews": news,
        "railAlerts": rail_alerts,
        "railSummary": rail_summary,
        "airportsMetar": metar,
        "radarTimes": radar_times,
        "radarForecastTimes": radar_forecast,
        "himawariLatest": himawari_latest,
        "tepcoPower": tepco_power,
        "jpyRates": jpy_rates,
        "quakesSnapshot": quakes,
        "volcanoWarningsSnapshot": volcano_warnings,
    }

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = os.path.getsize(OUT_PATH) / 1024.0
    print(
        f"Wrote {OUT_PATH} ({size_kb:.1f} KB) | news={len(news)} | railAlerts={len(rail_alerts)} | metar={len(metar)} | radar={len(radar_times)} | fcRadar={len(radar_forecast)} | tepco={bool(tepco_power)} | fx={bool(jpy_rates)}"
    )


if __name__ == "__main__":
    main()

