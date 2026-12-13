#!/usr/bin/env python3
"""
Extract 100% authentic OpenStreetMap (OSM) curved geometries for ALL of Japan
from regional OSM PBF exports (generated via osmium-tool in scratch/osm):
- public/data/jp-all-railways.json    (All passenger railway lines nationwide, Polyline5)
- public/data/jp-all-stations.json    (All grouped railway stations nationwide, 1e-5 deg)
- public/data/jp-rail-geo.json        (10 Shinkansen + 7 Urban Rail + 8 Limited Express, Polyline5)
- public/data/jp-expressways-geo.json (All 55 expressways, bridges & tunnels, Polyline5)
"""

import collections
import gzip
import heapq
import json
import math
import os
import re
import sys
import time

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OSM_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c766b532-5748-41e7-97d3-9f75f9f5d5f2/scratch/osm'

OUT_RAIL = os.path.join(ROOT_DIR, 'public', 'data', 'jp-rail-geo.json')
OUT_EXP = os.path.join(ROOT_DIR, 'public', 'data', 'jp-expressways-geo.json')
OUT_ALL_RAIL = os.path.join(ROOT_DIR, 'public', 'data', 'jp-all-railways.json')
OUT_ALL_STATIONS = os.path.join(ROOT_DIR, 'public', 'data', 'jp-all-stations.json')

REGIONS = ['shikoku', 'hokkaido', 'chugoku', 'tohoku', 'kyushu', 'kansai', 'chubu', 'kanto']

VALID_RAIL_TYPES = {'rail', 'subway', 'light_rail', 'tram', 'monorail', 'narrow_gauge', 'funicular', 'preserved', 'maglev'}
VALID_AERIALWAY_TYPES = {'cable_car', 'gondola', 'mixed_lift', 'chair_lift'}
VALID_STATION_TYPES = {'station', 'halt', 'tram_stop'}
SKIP_USAGE = {'industrial', 'military', 'test', 'freight'}
CAT_PRIORITY = ['shinkansen', 'jr', 'metro', 'private', 'third_sector', 'lrt_tram', 'cable_ropeway', 'mono_other']

AGT_MONO_OPS = (
    'ゆりかもめ', '東京モノレール', '多摩都市モノレール', '千葉都市モノレール', '湘南モノレール',
    '大阪モノレール', '沖縄都市モノレール', '北九州高速鉄道', 'ディズニーリゾートライン',
    '舞浜リゾートライン', '神戸新交通', '愛知高速交通', '広島高速交通', '横浜シーサイドライン',
    '埼玉新都市交通', '山万', 'スカイレール', '名古屋ガイドウェイバス', '嵯峨野観光鉄道', '黒部峡谷鉄道',
)

THIRD_SECTOR_KEYWORDS = (
    '青い森鉄道', 'IGRいわて銀河鉄道', '三陸鉄道', '秋田内陸縦貫鉄道', '由利高原鉄道',
    '山形鉄道', '阿武隈急行', '会津鉄道', '野岩鉄道', 'わたらせ渓谷鐵道', '真岡鐵道',
    '鹿島臨海鉄道', 'ひたちなか海浜鉄道', '首都圏新都市鉄道', '東京臨海高速鉄道', '東葉高速鉄道',
    '埼玉高速鉄道', '埼玉新都市交通', '千葉都市モノレール', 'ゆりかもめ', '横浜シーサイドライン',
    '横浜高速鉄道', 'いすみ鉄道', '小湊鉄道', 'えちごトキめき鉄道', '北越急行', 'しなの鉄道',
    'あいの風とやま鉄道', 'IRいしかわ鉄道', 'ハピラインふくい', 'のと鉄道', '明知鉄道',
    '長良川鉄道', '樽見鉄道', '天竜浜名湖鉄道', '愛知環状鉄道', '愛知高速交通',
    '東海交通事業', '伊勢鉄道', '三岐鉄道', '四日市あすなろう鉄道', '信楽高原鐵道',
    '京都丹後鉄道', 'WILLER TRAINS', '北条鉄道', '若桜鉄道', '智頭急行', '井原鉄道',
    '水島臨海鉄道', '錦川鉄道', '阿佐海岸鉄道', '土佐くろしお鉄道', '平成筑豊鉄道',
    '甘木鉄道', '松浦鉄道', '島原鉄道', '南阿蘇鉄道', 'くま川鉄道', '肥薩おれんじ鉄道',
    '沖縄都市モノレール', '大阪モノレール', '北大阪急行電鉄', '神戸新交通', '泉北高速鉄道',
    '道南いさりび鉄道',
)

SUBWAY_OPS = {
    '東京地下鉄', '東京都', '大阪市高速電気軌道', '名古屋市', '札幌市', '横浜市',
    '京都市', '神戸市', '福岡市', '仙台市', '埼玉高速鉄道', '横浜高速鉄道',
    '東京臨海高速鉄道', '東葉高速鉄道', '北大阪急行電鉄',
}

FAMOUS_LINE_COLORS = [
    ('東海道新幹線', '#0066cc'),
    ('山陽新幹線', '#0284c7'),
    ('九州新幹線', '#dc2626'),
    ('西九州新幹線', '#e11d48'),
    ('東北新幹線', '#16a34a'),
    ('北海道新幹線', '#22c55e'),
    ('上越新幹線', '#f15a22'),
    ('北陸新幹線', '#008eb3'),
    ('山形新幹線', '#f97316'),
    ('秋田新幹線', '#ec4899'),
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
    'lrt_tram': '#ec4899',
    'cable_ropeway': '#d97706',
    'mono_other': '#0891b2',
}


def decode_opl(s):
    if '%' not in s:
        return s
    return re.sub(r'%([0-9a-fA-F]+)%', lambda m: chr(int(m.group(1), 16)), s)


def normalize_op(op):
    if not op:
        return ''
    op = op.replace('\u3000', ' ').split(';')[0].strip()
    op = re.sub(r'\s*[（(][^()（）]*[)）]\s*$', '', op).strip()
    op = re.sub(r'株式会社$', '', op).strip()
    op = re.sub(r'旅客鉄道会社$', '旅客鉄道', op).strip()
    aliases = {
        'JR東日本': '東日本旅客鉄道',
        'JR East': '東日本旅客鉄道',
        'East Japan Railway': '東日本旅客鉄道',
        'East Japan Railway Company': '東日本旅客鉄道',
        'JR西日本': '西日本旅客鉄道',
        'JR West': '西日本旅客鉄道',
        'West Japan Railway': '西日本旅客鉄道',
        'West Japan Railway Company': '西日本旅客鉄道',
        '西日本旅客鉄道山陽新幹線統括本部': '西日本旅客鉄道',
        '西日本旅客鉄道岡山支社': '西日本旅客鉄道',
        'JR東海': '東海旅客鉄道',
        'JR Central': '東海旅客鉄道',
        'Central Japan Railway': '東海旅客鉄道',
        'Central Japan Railway Company': '東海旅客鉄道',
        'JR九州': '九州旅客鉄道',
        'JR Kyushu': '九州旅客鉄道',
        'Kyushu Railway': '九州旅客鉄道',
        'Kyushu Railway Company': '九州旅客鉄道',
        'JR北海道': '北海道旅客鉄道',
        'JR Hokkaido': '北海道旅客鉄道',
        'Hokkaido Railway': '北海道旅客鉄道',
        'Hokkaido Railway Company': '北海道旅客鉄道',
        'JR四国': '四国旅客鉄道',
        'JR Shikoku': '四国旅客鉄道',
        'Shikoku Railway': '四国旅客鉄道',
        'Shikoku Railway Company': '四国旅客鉄道',
        '東京メトロ': '東京地下鉄',
        'Tokyo Metro': '東京地下鉄',
        '東京都交通局': '東京都',
        '都営地下鉄': '東京都',
        'Osaka Metro': '大阪市高速電気軌道',
        '大阪メトロ': '大阪市高速電気軌道',
        '大阪市交通局': '大阪市高速電気軌道',
        '名古屋市交通局': '名古屋市',
        '札幌市交通局': '札幌市',
        '横浜市交通局': '横浜市',
        '京都市交通局': '京都市',
        '神戸市交通局': '神戸市',
        '福岡市交通局': '福岡市',
        '仙台市交通局': '仙台市',
        '仙台市営地下鉄': '仙台市',
        '熊本市交通局': '熊本市',
        '鹿児島市交通局': '鹿児島市',
        '函館市企業局交通部': '函館市',
        '函館市交通局': '函館市',
        '広島電鉄': '広島電鉄',
        'とさでん交通': 'とさでん交通',
        '伊予鉄道': '伊予鉄道',
        '長崎電気軌道': '長崎電気軌道',
        '宇都宮ライトレール': '宇都宮ライトレール',
        '岡山電気軌道': '岡山電気軌道',
        '阪堺電気軌道': '阪堺電気軌道',
        '万葉線': '万葉線',
        'Nagoya Railroad': '名古屋鉄道',
        'モノレール浜松町': '東京モノレール',
    }
    for k, v in aliases.items():
        if op == k:
            return v
    return op


SHINKANSEN_CANON = (
    ('西九州新幹線', '九州旅客鉄道'),
    ('九州新幹線', '九州旅客鉄道'),
    ('東海道新幹線', '東海旅客鉄道'),
    ('山陽新幹線', '西日本旅客鉄道'),
    ('北海道新幹線', '北海道旅客鉄道'),
    ('東北新幹線', '東日本旅客鉄道'),
    ('上越新幹線', '東日本旅客鉄道'),
    ('北陸新幹線', '東日本・西日本旅客鉄道'),
    ('山形新幹線', '東日本旅客鉄道'),
    ('秋田新幹線', '東日本旅客鉄道'),
)

KEEP_JR_PREFIX_LINES = {
    'JR京都線', 'JR神戸線', 'JR東西線', 'JR宝塚線', 'JRゆめ咲線',
}

LINE_NAME_MERGES = {
    '羽越線': '羽越本線',
    '山陰線': '山陰本線',
    '紀勢線': '紀勢本線',
    '日豊線': '日豊本線',
    '久大線': '久大本線',
    '鹿児島線': '鹿児島本線',
    '山陽線': '山陽本線',
    '奥羽線': '奥羽本線',
    '奥羽本線 (1067mm狭軌)': '奥羽本線',
    '奥羽本線（1067mm狭軌）': '奥羽本線',
    '函館線': '函館本線',
    '室蘭線': '室蘭本線',
    '信越線': '信越本線',
    '北陸線': '北陸本線',
    '東北線': '東北本線',
    '東海道線': '東海道本線',
    '東海道本線（横須賀線）': '横須賀線',
    '東海道本線（品鶴線）': '横須賀線',
    '長崎線': '長崎本線',
    '豊肥線': '豊肥本線',
    '関西線': '関西本線',
    '中央緩行線': '中央・総武緩行線',
    'R久留里線': '久留里線',
    'Akō Line': '赤穂線',
    '鶴見線 大川支線': '鶴見線',
    '鶴見線 海芝浦支線': '鶴見線',
    '外房・内房線': '外房線',
    '大崎支線': '埼京線',
    '仙石線・東北本線接続線': '仙石線',
    '本四備讃線': '本四備讃線（瀬戸大橋線）',
    '瀬戸大橋線': '本四備讃線（瀬戸大橋線）',
    '東北本線（埼京線）': '埼京線',
    '常磐快速線': '常磐線',
    '箱根登山鉄道鋼索線': '箱根登山ケーブルカー',
    '東武アーバンパークライン': '東武野田線',
    '都営三田線': '都営地下鉄三田線',
    '横浜市営地下鉄 ブルーライン': '横浜市営地下鉄ブルーライン',
}

# Fragmented / mis-attributed OSM line names -> (canonical operator, canonical line name).
# Applied to every way (after operator canonicalisation) AND to station line references, so each
# real-world line appears ONCE in jp-all-railways.json under its real operator.
LINE_OP_OVERRIDES = {
    '京成成田空港線': ('京成電鉄', '京成成田空港線'),      # OSM splits by track owner (成田空港高速鉄道 / 成田高速鉄道アクセス)
    '京成電鉄本線': ('京成電鉄', '京成本線'),
    '北総線・京成成田空港線': ('北総鉄道', '北総線'),
    '新京成線': ('京成電鉄', '京成松戸線'),                # 2025-04 merged into Keisei as 松戸線
    '京成 松戸線': ('京成電鉄', '京成松戸線'),
    '名古屋鉄道常滑線': ('名古屋鉄道', '常滑線'),          # was mis-tagged with operator JR東海
    '総武緩行線': ('東日本旅客鉄道', '中央・総武緩行線'),
    '博多南線': ('西日本旅客鉄道', '博多南線'),
}

# Non-passenger freight spurs, museum tracks, under-construction lines, and closed JR lines
# excluded from active operational jp-all-railways.json (なにわ筋線 lives in jp-future-infra.json)
EXCLUDED_ACTIVE_JR_LINES = {
    'なにわ筋線', 'SLスチーム号線路', '越中島支線', '北小金支線', '馬橋支線',
    '尻手短絡線', '青梅短絡線', '吹田 – 加島', '海峡線',
    '留萌本線', '美祢線',
}

# Long-term suspended / permanently closed / BRT-converted JR sections (as of Dec 2026)
# Excluded per user instruction ("如已暫停服務路則不用")
def is_suspended_jr_point(line_name, lat, lng):
    if line_name in ('留萌本線', '美祢線'):
        return True
    if line_name == '根室本線' and 142.395 < lng < 142.825 and lat < 43.33:
        return True  # 富良野–新得 closed 2024-04-01
    if line_name == '津軽線' and lat > 41.048:
        return True  # 蟹田–三厩 suspended since 2022, abolition 2027-04-01
    if line_name == '米坂線' and lng < 139.980:
        return True  # 今泉–坂町 suspended since 2022 flood
    if line_name == '陸羽東線' and lng < 140.710:
        return True  # 鳴子温泉–新庄 suspended since 2024 flood (FY2028 target)
    if line_name == '久留里線' and lat < 35.291:
        return True  # 久留里–上総亀山 suspended Sept 2026 Typhoon 25, closing 2027-03-31
    if line_name == '肥薩線' and lat > 32.018:
        return True  # 八代–吉松 suspended since 2020 flood (吉松–隼人 reopened 2026-07-12)
    if line_name == '日田彦山線' and lat < 33.562:
        return True  # 添田–夜明 BRT since 2023
    if line_name == '大船渡線' and lng > 141.573:
        return True  # 気仙沼–盛 BRT since 2020
    if line_name == '気仙沼線' and lng > 141.320:
        return True  # 柳津–気仙沼 BRT since 2020
    return False

GARBAGE_LINE_SUBSTRS = (
    '貨物', '専用鉄道', '専用線', '側線', '基地線', '線路跡', '廃線',
    'Parked', '踏切', '番線', '引込線', '連絡線（貨物', 'トロッコ王国',
    'リリートレイン', '三笠トロッコ', '奥のとトロッコ',
    '動植物園', '動物園', '植物園', '新幹線さくら', '直通運転',
)


def normalize_line_name(name):
    if not name:
        return ''
    s = name.replace('\u3000', ' ').strip()
    for _ in range(2):
        prev = s
        s = re.sub(r';.*$', '', s).strip()
        s = re.sub(r'\s*[:：]\s*.*$', '', s).strip()
        s = re.sub(
            r'\s*[（(][^()（）]*(?:=>|->|→|←|上り|下り|内回り|外回り|北行|南行|東行|西行|標準軌|三線軌条|本線|支線?用?|廃線|貨物)[^()（）]*[)）]\s*$',
            '',
            s,
        ).strip()
        s = re.sub(r"\s*\([A-Za-z0-9\s\-–—'.,ōūāīē/]+\)\s*$", '', s).strip()
        s = re.sub(r'\s*[（(](上り|下り|内回り|外回り|北行|南行|東行|西行|本線|支線?用?)[）)]\s*$', '', s).strip()
        if s == prev:
            break
    return s


def is_garbage_line_name(name):
    if not name or len(name) < 2:
        return True
    if name in ('東京メトロ', '都営地下鉄', 'JR', 'JR線', '新幹線'):
        return True
    if any(g in name for g in GARBAGE_LINE_SUBSTRS):
        return True
    if name.endswith(('トンネル', '隧道', '橋梁', '橋りょう', '高架橋', '信号場', '車庫')):
        return True
    if name.isascii() and len(name) < 5:
        return True
    return False


TOKYO_BYPASS_EXCLUSIONS = {
    '有楽町': {'東海道本線', '横須賀線'},
    '浜松町': {'東海道本線', '横須賀線'},
    '田町': {'東海道本線', '横須賀線'},
    '高輪ゲートウェイ': {'東海道本線', '横須賀線'},
    '大井町': {'東海道本線', '横須賀線'},
    '大森': {'東海道本線', '横須賀線'},
    '蒲田': {'東海道本線', '横須賀線'},
    '鶴見': {'東海道本線', '横須賀線'},
    '新子安': {'東海道本線', '横須賀線'},
    '東神奈川': {'東海道本線', '横須賀線'},
    '神奈川': {'東海道本線', '横須賀線'},
    '西大井': {'東海道本線'},
    '武蔵小杉': {'東海道本線'},
    '新川崎': {'東海道本線'},
    '保土ヶ谷': {'東海道本線'},
    '東戸塚': {'東海道本線'},
    '神田': {'東北本線', '宇都宮線', '高崎線', '常磐線'},
    '秋葉原': {'東北本線', '宇都宮線', '高崎線', '常磐線'},
    '御徒町': {'東北本線', '宇都宮線', '高崎線', '常磐線', 'つくばエクスプレス'},
    '上野御徒町': {'つくばエクスプレス'},
    '仲御徒町': {'つくばエクスプレス'},
    '上野': {'つくばエクスプレス'},
    '日暮里': {'東北本線', '宇都宮線', '高崎線'},
    '西日暮里': {'東北本線', '宇都宮線', '高崎線'},
    '田端': {'東北本線', '宇都宮線', '高崎線'},
    '上中里': {'東北本線', '宇都宮線', '高崎線'},
    '王子': {'東北本線', '宇都宮線', '高崎線'},
    '東十条': {'東北本線', '宇都宮線', '高崎線'},
    '川口': {'東北本線', '宇都宮線', '高崎線'},
    '西川口': {'東北本線', '宇都宮線', '高崎線'},
    '蕨': {'東北本線', '宇都宮線', '高崎線'},
    '南浦和': {'東北本線', '宇都宮線', '高崎線'},
    '北浦和': {'東北本線', '宇都宮線', '高崎線'},
    '与野': {'東北本線', '宇都宮線', '高崎線', '武蔵野線'},
    '尾頭橋': {'中央本線'},
    '目黒': {'湘南新宿ライン', '埼京線'},
    '原宿': {'湘南新宿ライン', '埼京線'},
    '代々木': {'湘南新宿ライン', '埼京線'},
    '新大久保': {'湘南新宿ライン', '埼京線'},
    '高田馬場': {'湘南新宿ライン', '埼京線'},
    '目白': {'湘南新宿ライン', '埼京線'},
    '大塚': {'湘南新宿ライン', '埼京線'},
    '巣鴨': {'湘南新宿ライン', '埼京線'},
    '駒込': {'湘南新宿ライン', '埼京線'},
    '下地': {'東海道本線'},
    '船町': {'東海道本線'},
    '来宮': {'東海道本線'},
}

# Lines that share multi-track urban bypass corridors where spatial proximity must NOT attach
# non-stopping parallel tracks (stations already come from exact OSM route=train relations).
PARALLEL_EXPRESS_NO_SPATIAL = {
    '湘南新宿ライン', '埼京線', '総武本線', '東北本線', '宇都宮線', '高崎線',
    '常磐線', '東海道本線', '中央本線', '横須賀線', '山陽本線', '武蔵野線',
}

_ST_CMP_TRANS = str.maketrans({
    'ヶ': 'ケ', '櫻': '桜', '鹽': '塩', '澤': '沢', '濱': '浜', '廣': '広',
    '鐵': '鉄', '國': '国', '臺': '台', '靜': '静', '嶋': '島', '﨑': '崎',
    '邊': '辺', '當': '当', '驛': '駅', '關': '関', '龍': '竜', '兒': '児',
    '輕': '軽', '豐': '豊', '條': '条', '奧': '奥', '嶽': '岳',
})


def norm_st_cmp(name):
    if not name:
        return ''
    s = re.sub(r'[（(][^（）()]*[）)]', '', str(name)).strip()
    s = re.sub(r'(駅|站)$', '', s)
    s = re.sub(r'[\s　・]+', '', s)
    return s.translate(_ST_CMP_TRANS)


def is_excluded_bypass_line(sname, line_name):
    excl = TOKYO_BYPASS_EXCLUSIONS.get(norm_st_cmp(sname))
    return bool(excl and line_name in excl)


def canonicalize_shinkansen(raw_name):
    if not raw_name:
        return None, None
    for sname, sop in SHINKANSEN_CANON:
        if sname in raw_name:
            return sname, sop
    return None, None


def canonicalize_line_for_op(op, name):
    if not name:
        return ''
    n = name.strip()
    if op == '沖縄都市モノレール' or 'ゆいレール' in n or '沖縄都市モノレール' in n:
        return '沖縄都市モノレール線 (ゆいレール)'
    n = LINE_NAME_MERGES.get(n, n)
    if ('旅客鉄道' in op or op == 'JR') and '新幹線' not in n:
        if n == '中央線':
            return '中央本線'
        if n.startswith('JR') and n not in KEEP_JR_PREFIX_LINES:
            rest = n[2:].strip()
            if len(rest) >= 2 and not rest.startswith(('線', '(', '（')):
                rest_m = LINE_NAME_MERGES.get(rest, rest)
                return '中央本線' if rest_m == '中央線' else rest_m
    elif op and '新幹線' not in n and n.startswith(op):
        rest = n[len(op):].strip()
        if (
            len(rest) >= 3
            and '線' in rest
            and not rest.startswith(('線', '(', '（', '営', '立'))
            and rest not in ('本線', '支線', '新線', '空港線', '鋼索線')
        ):
            return LINE_NAME_MERGES.get(rest, rest)
    return n


def infer_jr_op(lat, lng):
    if lat >= 41.2:
        return '北海道旅客鉄道'
    if lat <= 34.0 and lng <= 132.2:
        return '九州旅客鉄道'
    if 32.7 <= lat <= 34.6 and 132.0 <= lng <= 134.8:
        return '四国旅客鉄道'
    if lng < 136.4 or (lat < 36.2 and lng < 136.7):
        return '西日本旅客鉄道'
    if lat < 35.45 and lng < 139.0:
        return '東海旅客鉄道'
    return '東日本旅客鉄道'


def compute_route_km(chains):
    """Approximate single-track route length (km) using a ~60m grid to deduplicate parallel tracks."""
    if not chains:
        return 0.0

    def chain_len(c):
        return sum(haversine_km(c[i - 1], c[i]) for i in range(1, len(c)))

    ordered = sorted(chains, key=chain_len, reverse=True)
    occupied = set()
    total_km = 0.0
    for c in ordered:
        chain_cells = []
        for i in range(1, len(c)):
            a, b = c[i - 1], c[i]
            seg_km = haversine_km(a, b)
            if seg_km <= 0:
                continue
            steps = max(1, int(math.ceil(seg_km / 0.05)))
            step_km = seg_km / steps
            for k in range(steps):
                t = (k + 0.5) / steps
                mlat = a[0] + (b[0] - a[0]) * t
                mlng = a[1] + (b[1] - a[1]) * t
                cx = int(math.floor(mlat * 1800))
                cy = int(math.floor(mlng * 1800))
                seen_near = False
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        if (cx + dx, cy + dy) in occupied:
                            seen_near = True
                            break
                    if seen_near:
                        break
                if not seen_near:
                    total_km += step_km
                chain_cells.append((cx, cy))
        occupied.update(chain_cells)
    return total_km


def valid_hex_color(c):
    if not c:
        return None
    s = str(c).strip()
    if re.fullmatch(r'#[0-9a-fA-F]{6}', s):
        return s.lower()
    if re.fullmatch(r'#[0-9a-fA-F]{3}', s):
        return ('#' + ''.join(ch * 2 for ch in s[1:])).lower()
    return None


def pick_rail_color(op, name, cat, osm_col=None):
    hx = valid_hex_color(osm_col)
    if hx and hx not in ('#000000', '#ffffff'):
        return hx
    if cat == 'metro' and '大阪市高速電気軌道' in op and '中央線' in name:
        return '#019a66'
    if cat == 'jr' and '西日本' in op and ('東海道線' in name or '阪和線' in name or 'JR京都線' in name or 'JR神戸線' in name):
        return '#0072bc'
    for kw, col in FAMOUS_LINE_COLORS:
        if kw in name:
            return col
    for kw, col in OPERATOR_COLORS:
        if kw in op:
            return col
    return CAT_FALLBACK_COLORS.get(cat, '#334155')


def classify_rail(op, name, railway_type):
    if '新幹線' in name:
        return 'shinkansen'
    if railway_type in ('funicular', 'cable_car', 'gondola', 'mixed_lift', 'chair_lift') or any(
        k in name for k in ('鋼索', 'ケーブル', 'ロープウェイ', 'ロープウェー', 'ゴンドラ', 'スカイウェイ', 'リフト')
    ):
        return 'cable_ropeway'
    if (
        railway_type in ('monorail', 'narrow_gauge', 'preserved', 'miniature', 'maglev', 'bus_guideway', 'trolleybus')
        or any(k in op for k in AGT_MONO_OPS)
        or any(
            k in name
            for k in (
                'モノレール', 'ゆいレール', 'ニュートラム', '南港ポートタウン', '日暮里・舎人',
                'ゆとりーと', 'リニモ', 'アストラム', 'トロッコ', '新交通', 'ポートライナー', '六甲ライナー',
            )
        )
    ):
        return 'mono_other'
    comb = f'{op}{name}'
    if (
        railway_type == 'tram'
        or (railway_type == 'light_rail' and op not in SUBWAY_OPS)
        or any(k in comb for k in ('市電', '路面電車', 'ライトレール', 'ポートラム', '都電', '世田谷線', '荒川線', '嵐電', '阪堺', 'とさでん', '江ノ島電鉄', '富山港線'))
    ):
        return 'lrt_tram'
    if railway_type == 'subway' and (
        op in SUBWAY_OPS
        or '地下鉄' in name
        or 'メトロ' in name
        or '都営' in name
        or '高速電気軌道' in op
        or '高速鉄道' in op
    ):
        return 'metro'
    if '旅客鉄道' in op or op == 'JR':
        return 'jr'
    if any(k in op for k in THIRD_SECTOR_KEYWORDS) or (
        (op in ('東京都', '北海道') or op.endswith(('市', '県', '交通局', '公社')))
        and railway_type != 'subway'
    ):
        return 'third_sector'
    return 'private'


def haversine_km(a, b):
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6371.0 * 2.0 * math.asin(min(1.0, math.sqrt(h)))


def pt_dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def perp_dist(pt, a, b):
    dx = b[0] - a[0]
    dy = b[1] - a[1]
    if dx == 0 and dy == 0:
        return pt_dist(pt, a)
    t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    return math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy))


def rdp(pts, eps):
    """Iterative stack-based Ramer-Douglas-Peucker simplification."""
    n = len(pts)
    if n <= 2 or eps <= 0:
        return pts
    keep = [False] * n
    keep[0] = True
    keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        s, e = stack.pop()
        if e - s <= 1:
            continue
        dmax = 0.0
        idx = s
        a, b = pts[s], pts[e]
        for i in range(s + 1, e):
            d = perp_dist(pts[i], a, b)
            if d > dmax:
                dmax = d
                idx = i
        if dmax > eps:
            keep[idx] = True
            stack.append((s, idx))
            stack.append((idx, e))
    return [pts[i] for i in range(n) if keep[i]]


def encode_polyline(pts, factor=1e5):
    """Google Encoded Polyline5 encoder (1e5 = ~1.1 m precision)."""
    out = []
    prev_lat = 0
    prev_lng = 0
    for lat, lng in pts:
        ilat = int(round(lat * factor))
        ilng = int(round(lng * factor))
        for val in (ilat - prev_lat, ilng - prev_lng):
            v = ~(val << 1) if val < 0 else (val << 1)
            while v >= 0x20:
                out.append(chr((0x20 | (v & 0x1F)) + 63))
                v >>= 5
            out.append(chr(v + 63))
        prev_lat, prev_lng = ilat, ilng
    return ''.join(out)


def fast_stitch(raw_segs, prec=6):
    """Stitch only segments sharing exact endpoints (~0.1m at prec=6); never jumps across gaps."""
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


def chain_span_along_route(chain, station_pts):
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
    """Build single non-backtracking continuous path from station 0 -> N-1 for smooth animation."""
    if not chains or len(station_pts) < 2:
        return []
    start_pt, end_pt = station_pts[0], station_pts[-1]
    longest = max(chains, key=len)
    if (pt_dist(longest[0], start_pt) + pt_dist(longest[-1], end_pt) < 0.35 or
            pt_dist(longest[-1], start_pt) + pt_dist(longest[0], end_pt) < 0.35):
        out = list(longest)
        if pt_dist(out[0], end_pt) + pt_dist(out[-1], start_pt) < pt_dist(out[0], start_pt) + pt_dist(out[-1], end_pt):
            out.reverse()
        return out

    mapped = []
    for c in chains:
        t0, t1, max_d = chain_span_along_route(c, station_pts)
        if max_d > 0.20:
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
            pts_to_add = c
            if t0 < cur_t:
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


def pt_seg_dist_m(lat, lng, a0, a1, b0, b1):
    cos_lat = math.cos(math.radians(lat))
    dx = (b1 - a1) * cos_lat
    dy = b0 - a0
    px = (lng - a1) * cos_lat
    py = lat - a0
    den = dx * dx + dy * dy
    t = 0.0 if den == 0 else max(0.0, min(1.0, (px * dx + py * dy) / den))
    dl = lat - (a0 + t * dy)
    dg = (lng - (a1 + t * (b1 - a1))) * cos_lat
    return math.hypot(dl * 111320.0, dg * 111320.0)


def route_corridor_via_osm_graph(raw_segs, stop_pts, rdp_eps=0.00003, include_terminals=False, bridge_km=0.45, snap_km=3.0, cross_link_km=0.0):
    """Route strictly stop-by-stop across raw OSM segments via A*, bridging switch/IC gaps."""
    if not stop_pts or len(stop_pts) < 2:
        return [], 0
    if not raw_segs:
        return [list(p) for p in stop_pts], len(stop_pts) - 1

    adj = collections.defaultdict(dict)
    coords = {}

    def add_edge(u, v, w):
        if u == v:
            return
        prev = adj[u].get(v)
        if prev is None or w < prev:
            adj[u][v] = w
        prev_r = adj[v].get(u)
        if prev_r is None or w < prev_r:
            adj[v][u] = w

    if len(raw_segs) > 8000:
        raw_segs = [rdp(s, 0.00004) if len(s) >= 4 else s for s in raw_segs]

    for seg in raw_segs:
        if not seg or len(seg) < 2:
            continue
        prev_k = None
        for pt in seg:
            la, lo = float(pt[0]), float(pt[1])
            k = (int(round(la * 100000)), int(round(lo * 100000)))
            if k not in coords:
                coords[k] = [la, lo]
            if prev_k is not None and k != prev_k:
                w = haversine_km(coords[prev_k], coords[k])
                add_edge(prev_k, k, w)
            prev_k = k

    if len(coords) < 2:
        return [list(p) for p in stop_pts], len(stop_pts) - 1

    if cross_link_km > 0:
        c_cell = max(0.0008, cross_link_km / 100.0)
        cg = collections.defaultdict(list)
        for k, pt in coords.items():
            cg[(int(math.floor(pt[0] / c_cell)), int(math.floor(pt[1] / c_cell)))].append(k)
        for (gx, gy), ks in cg.items():
            u = ks[0]
            u_pt = coords[u]
            for v in ks[1:]:
                if v not in adj[u]:
                    d = haversine_km(u_pt, coords[v])
                    if d <= cross_link_km:
                        add_edge(u, v, d * 1.4 + 0.04)
            for dx, dy in ((1, 0), (0, 1)):
                nks = cg.get((gx + dx, gy + dy))
                if nks:
                    v = nks[0]
                    if v not in adj[u]:
                        d = haversine_km(u_pt, coords[v])
                        if d <= cross_link_km:
                            add_edge(u, v, d * 1.4 + 0.04)

    # Label connected components and bridge gaps <= bridge_km between distinct components
    comp = {}
    cid = 0
    for start_k in coords:
        if start_k in comp:
            continue
        queue = collections.deque([start_k])
        comp[start_k] = cid
        while queue:
            u = queue.popleft()
            for v in adj[u]:
                if v not in comp:
                    comp[v] = cid
                    queue.append(v)
        cid += 1

    bridge_cell = max(0.004, bridge_km / 85.0)
    grid = collections.defaultdict(list)
    for k, pt in coords.items():
        grid[(int(math.floor(pt[0] / bridge_cell)), int(math.floor(pt[1] / bridge_cell)))].append(k)

    if cid > 1:
        # Pick up to 2 representative nodes per (component, subcell) preferring degree-1 dead-ends for fast bridging
        rep_grid = collections.defaultdict(list)
        sub_cell = max(0.004, bridge_km / 180.0)
        seen_rep = {}
        for k, pt in coords.items():
            c_id = comp[k]
            sx, sy = int(math.floor(pt[0] / sub_cell)), int(math.floor(pt[1] / sub_cell))
            rkey = (c_id, sx, sy)
            deg = len(adj[k])
            if rkey not in seen_rep or (deg == 1 and seen_rep[rkey][1] > 1):
                seen_rep[rkey] = (k, deg)
        for (c_id, _sx, _sy), (k, _deg) in seen_rep.items():
            pt = coords[k]
            rep_grid[(int(math.floor(pt[0] / bridge_cell)), int(math.floor(pt[1] / bridge_cell)))].append(k)

        best_bridges = {}
        deg_b_lat = bridge_km / 95.0 + 0.002
        deg_b_lng = bridge_km / 75.0 + 0.002
        for gx, gy in list(rep_grid.keys()):
            bucket = rep_grid[(gx, gy)]
            for u in bucket:
                u_pt = coords[u]
                cu = comp[u]
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        for v in rep_grid.get((gx + dx, gy + dy), ()):
                            cv = comp[v]
                            if cu >= cv:
                                continue
                            v_pt = coords[v]
                            if abs(u_pt[0] - v_pt[0]) > deg_b_lat or abs(u_pt[1] - v_pt[1]) > deg_b_lng:
                                continue
                            d = haversine_km(u_pt, v_pt)
                            if d <= bridge_km:
                                pair = (cu, cv)
                                cur_best = best_bridges.get(pair)
                                if cur_best is None or d < cur_best[0]:
                                    best_bridges[pair] = (d, u, v)
        for d, u, v in best_bridges.values():
            add_edge(u, v, d * 1.4 + 0.05)

    final_comp = {}
    fc_id = 0
    for start_k in coords:
        if start_k in final_comp:
            continue
        q = collections.deque([start_k])
        final_comp[start_k] = fc_id
        while q:
            u = q.popleft()
            for v in adj[u]:
                if v not in final_comp:
                    final_comp[v] = fc_id
                    q.append(v)
        fc_id += 1
    fc_sizes = collections.Counter(final_comp.values())

    def pick_diverse(hits, limit):
        hits.sort()
        chosen = []
        seen_c = set()
        used = set()
        for d, k in hits:
            c = final_comp.get(k)
            if c not in seen_c and fc_sizes.get(c, 0) >= 40:
                seen_c.add(c)
                chosen.append((d, k))
                used.add(k)
                if len(chosen) >= 6:
                    break
        for d, k in hits:
            if len(chosen) >= min(8, limit):
                break
            c = final_comp.get(k)
            if c not in seen_c:
                seen_c.add(c)
                chosen.append((d, k))
                used.add(k)
        for d, k in hits:
            if len(chosen) >= limit:
                break
            if k not in used:
                chosen.append((d, k))
                used.add(k)
        return chosen

    def nearest_nodes(pt, max_km=snap_km, limit=14):
        gx, gy = int(math.floor(pt[0] / bridge_cell)), int(math.floor(pt[1] / bridge_cell))
        cands = []
        deg_lat = max_km / 90.0 + 0.015
        deg_lng = max_km / 70.0 + 0.015
        rad = max(1, int(math.ceil(deg_lat / bridge_cell)) + 1)
        hits = []
        if rad <= 10:
            for dx in range(-rad, rad + 1):
                for dy in range(-rad, rad + 1):
                    for k in grid.get((gx + dx, gy + dy), ()):
                        vpt = coords[k]
                        if abs(vpt[0] - pt[0]) <= deg_lat and abs(vpt[1] - pt[1]) <= deg_lng:
                            d = haversine_km(pt, vpt)
                            if d <= max_km:
                                hits.append((d, k))
        else:
            for k, vpt in coords.items():
                if abs(vpt[0] - pt[0]) <= deg_lat and abs(vpt[1] - pt[1]) <= deg_lng:
                    d = haversine_km(pt, vpt)
                    if d <= max_km:
                        hits.append((d, k))
        if hits:
            cands = pick_diverse(hits, limit)
        return cands

    stop_snaps = [nearest_nodes(sp, snap_km, 14) for sp in stop_pts]
    full_poly = []
    fallback_legs = 0

    for i in range(len(stop_pts) - 1):
        a_pt = stop_pts[i]
        b_pt = stop_pts[i + 1]
        direct_km = max(0.2, haversine_km(a_pt, b_pt))
        starts = stop_snaps[i]
        ends = stop_snaps[i + 1]
        leg_poly = None

        if starts and ends:
            target_set = {k: d for d, k in ends}
            dist = {}
            prev = {}
            pq = []
            for d, k in starts:
                w0 = d * 1.2
                dist[k] = w0
                prev[k] = None
                h0 = haversine_km(coords[k], b_pt) * 0.9
                heapq.heappush(pq, (w0 + h0, w0, k))

            best_end = None
            best_total = float('inf')
            max_allowed = max(4.2 * direct_km, direct_km + 40.0)
            while pq:
                f_cur, d_cur, u = heapq.heappop(pq)
                if f_cur > best_total or f_cur > max_allowed + 8.0:
                    break
                if d_cur > dist.get(u, float('inf')) + 1e-9:
                    continue
                if u in target_set:
                    tot = d_cur + target_set[u] * 1.2
                    if tot < best_total:
                        best_total = tot
                        best_end = u
                for v, w in adj[u].items():
                    nd = d_cur + w
                    if nd < dist.get(v, float('inf')) and nd <= max_allowed + 6.0:
                        dist[v] = nd
                        prev[v] = u
                        hv = haversine_km(coords[v], b_pt) * 0.9
                        heapq.heappush(pq, (nd + hv, nd, v))

            if best_end is not None and best_total <= max_allowed:
                chain = []
                cur = best_end
                while cur is not None:
                    chain.append(coords[cur])
                    cur = prev.get(cur)
                chain.reverse()
                if len(chain) >= 2:
                    leg_poly = chain

        if leg_poly is None:
            fallback_legs += 1
            leg_poly = [list(a_pt), list(b_pt)]

        for p in leg_poly:
            if not full_poly or abs(full_poly[-1][0] - p[0]) > 1e-6 or abs(full_poly[-1][1] - p[1]) > 1e-6:
                full_poly.append([p[0], p[1]])

    if include_terminals and len(full_poly) >= 2:
        if haversine_km(stop_pts[0], full_poly[0]) > 0.015:
            full_poly.insert(0, [stop_pts[0][0], stop_pts[0][1]])
        if haversine_km(stop_pts[-1], full_poly[-1]) > 0.015:
            full_poly.append([stop_pts[-1][0], stop_pts[-1][1]])

    simplified = rdp(full_poly, rdp_eps) if len(full_poly) >= 2 else full_poly
    return simplified, fallback_legs


def parse_opl_relations(opl_paths, rail_mode=True):
    """Map member w<id> and n<id> -> list of (prio, tags) from OSM OPL relation exports."""
    way_rels = collections.defaultdict(list)
    node_rels = collections.defaultdict(list)
    seen_rels = set()

    for path in opl_paths:
        if not os.path.exists(path):
            continue
        with open(path, encoding='utf-8') as fp:
            for line in fp:
                line = line.rstrip('\n')
                if not line:
                    continue
                parts = line.split(' ')
                rid = parts[0]
                if rid in seen_rels:
                    continue
                seen_rels.add(rid)

                t_str = ''
                m_str = ''
                for p in parts:
                    if p.startswith('T'):
                        t_str = p[1:]
                    elif p.startswith('M'):
                        m_str = p[1:]
                if not t_str or not m_str:
                    continue

                tags = {}
                for kv in t_str.split(','):
                    if '=' not in kv:
                        continue
                    k, v = kv.split('=', 1)
                    tags[decode_opl(k)] = decode_opl(v)

                route = tags.get('route', '')
                if rail_mode:
                    if route == 'railway':
                        prio = 0
                    elif route in ('subway', 'light_rail', 'tram', 'monorail', 'funicular', 'aerialway', 'trolleybus'):
                        prio = 1
                    elif route == 'train':
                        prio = 2
                    else:
                        continue
                else:
                    if route != 'road':
                        continue
                    prio = 0 if tags.get('ref') else 1

                entry = (prio, tags)
                for mem in m_str.split(','):
                    mid = mem.split('@', 1)[0]
                    if mid.startswith('w'):
                        way_rels[mid].append(entry)
                    elif rail_mode and mid.startswith('n'):
                        node_rels[mid].append(entry)

    for rel_map in (way_rels, node_rels):
        for k in rel_map:
            rel_map[k].sort(key=lambda x: x[0])
    return way_rels, node_rels


TRAD_TO_JA = str.maketrans({
    '澤': '沢', '廣': '広', '國': '国', '關': '関', '濱': '浜', '靜': '静', '豐': '豊',
    '溫': '温', '鐵': '鉄', '鹽': '塩', '稻': '稲', '條': '条', '藏': '蔵', '輕': '軽',
    '黑': '黒', '蘆': '芦', '櫻': '桜', '奧': '奥', '戶': '戸', '兒': '児', '狹': '狭',
    '俁': '俣', '姬': '姫', '縣': '県', '區': '区', '驛': '駅', '邊': '辺', '壓': '圧',
    '會': '会', '學': '学', '萬': '万', '圓': '円', '號': '号', '與': '与', '兩': '両',
    '龍': '竜', '雙': '双', '舊': '旧', '寶': '宝', '榮': '栄', '實': '実', '當': '当',
    '點': '点', '臺': '台', '體': '体', '廳': '庁', '藥': '薬', '觀': '観', '覽': '覧',
    '顯': '顕', '絲': '糸', '卷': '巻', '內': '内', '巖': '厳', '嶽': '岳', '峽': '峡',
    '彌': '弥', '從': '従', '德': '徳', '龜': '亀', '齊': '斉', '齋': '斎', '齒': '歯',
})

SHK_STATION_ALIASES = {
    'ECHIZENTAKEFU': ['越前たけふ'],
    'KAMINOYAMAONSEN': ['かみのやま温泉'],
    'SAKURANBOHIGASHINE': ['さくらんぼ東根'],
    'ICHINOSEKI': ['一ノ関'],
    'SHICHINOHE_TOWADA': ['七戸十和田'],
    'OKUTSUGARUIMABETSU': ['奥津軽いまべつ'],
    'MIZUSAWAESASHI': ['水沢江刺'],
    'KUROBEUNAZUKI': ['黒部宇奈月温泉'],
    'JOETSUMYOKO': ['上越妙高'],
    'SAKUDARIA': ['佐久平'],
    'SENDAI_KYUSHU': ['川内'],
    'SHINMINAMATA': ['新水俣'],
    'SHINYATSUSHIRO': ['新八代'],
    'CHIKUGOFUNAGOYA': ['筑後船小屋'],
}


def norm_jp_st_name(s):
    if not s:
        return ''
    s = s.replace('\u3000', '').replace(' ', '').replace('・', '').strip()
    s = s.translate(TRAD_TO_JA)
    s = re.sub(r'(駅|ステーション)$', '', s)
    return s


def project_point_to_chains_m(lat, lng, chains):
    if not chains:
        return lat, lng, 1e9
    cos_lat = math.cos(math.radians(lat))
    best_d = 1e9
    best_pt = (lat, lng)
    for c in chains:
        for i in range(len(c) - 1):
            a, b = c[i], c[i + 1]
            if max(a[0], b[0]) < lat - 0.05 or min(a[0], b[0]) > lat + 0.05:
                continue
            if max(a[1], b[1]) < lng - 0.06 or min(a[1], b[1]) > lng + 0.06:
                continue
            dx = (b[1] - a[1]) * cos_lat
            dy = b[0] - a[0]
            px = (lng - a[1]) * cos_lat
            py = lat - a[0]
            den = dx * dx + dy * dy
            t = 0.0 if den == 0 else max(0.0, min(1.0, (px * dx + py * dy) / den))
            slat = a[0] + t * (b[0] - a[0])
            slng = a[1] + t * (b[1] - a[1])
            d_m = haversine_km([lat, lng], [slat, slng]) * 1000.0
            if d_m < best_d:
                best_d = d_m
                best_pt = (slat, slng)
    return best_pt[0], best_pt[1], best_d


def calibrate_shinkansen_stations(raw_stations, shk_stop_nodes, shk_chains_by_code):
    path = os.path.join(ROOT_DIR, 'src', 'data', 'shinkansenData.js')
    with open(path, encoding='utf-8') as f:
        src = f.read()

    # Map station id -> ordered serving Shinkansen line codes
    st_lines_map = collections.defaultdict(list)
    for m in re.finditer(r"code:\s*'([A-Z]+)'[\s\S]*?stationIds:\s*\[([^\]]+)\]", src):
        code = m.group(1)
        for sid in re.findall(r"'([A-Z0-9_]+)'", m.group(2)):
            if code not in st_lines_map[sid]:
                st_lines_map[sid].append(code)

    # Spatial grid of candidate nodes (Shinkansen stop_positions + railway=station nodes)
    cand_grid = collections.defaultdict(list)
    all_cands = []
    for st in raw_stations:
        if st.get('rtype') in ('station', 'halt'):
            all_cands.append({
                'name_norm': norm_jp_st_name(st['name']),
                'lat': st['lat'],
                'lng': st['lng'],
                'is_shk': st.get('is_shk', False) or any('新幹線' in ln for ln in st.get('lines', [])),
                'is_stop': False,
            })
    for nd in shk_stop_nodes:
        all_cands.append({
            'name_norm': norm_jp_st_name(nd['name']),
            'lat': nd['lat'],
            'lng': nd['lng'],
            'is_shk': True,
            'is_stop': True,
        })
    for c in all_cands:
        cand_grid[(int(math.floor(c['lat'] * 20)), int(math.floor(c['lng'] * 20)))].append(c)

    pat = re.compile(r"(S\('([A-Z0-9_]+)',\s*'([^']+)',\s*'[^']+',\s*)([0-9.-]+)(,\s*)([0-9.-]+)([^\n]*\))")
    updated_count = 0
    max_resid_m = 0.0
    over_25m = []

    def repl(m):
        nonlocal updated_count, max_resid_m
        prefix, sid, zh_name, s_lat, mid_comma, s_lng, suffix = m.groups()
        orig_lat, orig_lng = float(s_lat), float(s_lng)
        codes = st_lines_map.get(sid, ['TOKAIDO'])
        primary_code = codes[0]
        track_chains = []
        for c in codes:
            track_chains.extend(shk_chains_by_code.get(c, []))
        primary_chains = shk_chains_by_code.get(primary_code, []) or track_chains

        target_norms = {norm_jp_st_name(zh_name)}
        for al in SHK_STATION_ALIASES.get(sid, []):
            target_norms.add(norm_jp_st_name(al))

        gx, gy = int(math.floor(orig_lat * 20)), int(math.floor(orig_lng * 20))
        nearby = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for c in cand_grid.get((gx + dx, gy + dy), ()):
                    dist_m = haversine_km([orig_lat, orig_lng], [c['lat'], c['lng']]) * 1000.0
                    if dist_m > 2500.0:
                        continue
                    name_match = bool(c['name_norm'] and c['name_norm'] in target_norms)
                    if not name_match:
                        continue
                    _, _, td_m = project_point_to_chains_m(c['lat'], c['lng'], primary_chains)
                    shk_prio = 0 if c['is_shk'] else 1
                    nearby.append((shk_prio, 1 if c['is_stop'] else 0, td_m, dist_m, c))

        new_lat, new_lng = orig_lat, orig_lng
        if nearby:
            nearby.sort(key=lambda x: (x[0], x[2] if x[2] < 300 else x[3], x[1], x[3]))
            best_c = nearby[0][4]
            new_lat, new_lng = best_c['lat'], best_c['lng']

        # Project/snap onto primary Shinkansen OSM polyline if > 20m off track
        plat, plng, td_m = project_point_to_chains_m(new_lat, new_lng, primary_chains)
        if 20.0 < td_m < 1800.0:
            new_lat, new_lng = plat, plng
            _, _, td_m = project_point_to_chains_m(new_lat, new_lng, primary_chains)

        if td_m > max_resid_m:
            max_resid_m = td_m
        if td_m > 25.0:
            over_25m.append((sid, zh_name, round(td_m, 1)))

        new_lat = round(new_lat, 5)
        new_lng = round(new_lng, 5)
        move_m = haversine_km([orig_lat, orig_lng], [new_lat, new_lng]) * 1000.0
        if move_m > 25.0:
            updated_count += 1
            print(f'  Calibrated SHK {sid:18s} ({zh_name}): moved {move_m:6.1f}m -> ({new_lat:.5f}, {new_lng:.5f}) [off-track {td_m:.1f}m]')
        return f'{prefix}{new_lat:.5f}{mid_comma}{new_lng:.5f}{suffix}'

    new_src = pat.sub(repl, src)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new_src)
    print(f'  Shinkansen Calibration: updated {updated_count}/118 stations | max residual track offset: {max_resid_m:.1f}m | >25m: {over_25m}')
    return over_25m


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


def load_shinkansen_station_index():
    path = os.path.join(ROOT_DIR, 'src', 'data', 'shinkansenData.js')
    with open(path, encoding='utf-8') as f:
        txt = f.read()
    st_info = {}
    for m in re.finditer(r"S\('([A-Z0-9_]+)',\s*'([^']+)',\s*'[^']+',\s*([0-9.]+),\s*([0-9.]+)", txt):
        st_info[m.group(1)] = {
            'names': {norm_st_cmp(m.group(2))},
            'coord': [float(m.group(3)), float(m.group(4))],
        }
    ja_m = re.search(r"SHK_JA_NAME_OVERRIDES\s*=\s*\{([\s\S]*?)\};", txt)
    if ja_m:
        for jm in re.finditer(r"([A-Z0-9_]+)\s*:\s*'([^']+)'", ja_m.group(1)):
            sid, jn = jm.group(1), jm.group(2)
            if sid in st_info:
                st_info[sid]['names'].add(norm_st_cmp(jn))
    SHK_STOP_PREFIX = {
        'HOKKAIDO': ['TOKYO', 'UENO', 'OMIYA', 'SENDAI', 'MORIOKA', 'IWATENUMAKUNAI', 'NINOHE', 'HACHINOHE', 'SHICHINOHE_TOWADA'],
        'JOETSU': ['TOKYO', 'UENO', 'OMIYA'],
        'HOKURIKU': ['TOKYO', 'UENO', 'OMIYA', 'KUMAGAYA', 'HONJOWASEDA'],
        'YAMAGATA': ['TOKYO', 'UENO', 'OMIYA', 'UTSUNOMIYA', 'KORIYAMA'],
        'AKITA': ['TOKYO', 'UENO', 'OMIYA', 'SENDAI'],
    }
    by_code = {}
    for m in re.finditer(r"code:\s*'([A-Z]+)'[\s\S]*?stationIds:\s*\[([^\]]+)\]", txt):
        code = m.group(1)
        raw_ids = re.findall(r"'([A-Z0-9_]+)'", m.group(2))
        seen = set()
        entries = []
        for sid in SHK_STOP_PREFIX.get(code, []) + raw_ids:
            if sid in seen or sid not in st_info:
                continue
            seen.add(sid)
            entries.append((st_info[sid]['names'], st_info[sid]['coord']))
        by_code[code] = entries
    return by_code


def load_curated_stop_dict(export_name):
    path = os.path.join(ROOT_DIR, 'src', 'data', 'curatedRailStops.js')
    with open(path, encoding='utf-8') as f:
        txt = f.read()
    m_block = re.search(rf"export const {export_name}\s*=\s*\{{([\s\S]*?)^\}};", txt, re.M)
    if not m_block:
        return {}
    out = {}
    for km in re.finditer(r"(\w+)\s*:\s*\[([\s\S]*?)\]\s*,?", m_block.group(1)):
        key = km.group(1)
        pts = [
            [float(la), float(lo)]
            for la, lo in re.findall(r"lat:\s*([0-9.-]+),\s*lng:\s*([0-9.-]+)", km.group(2))
        ]
        if len(pts) >= 2:
            out[key] = pts
    return out


def load_highway_bus_stops():
    path = os.path.join(ROOT_DIR, 'src', 'data', 'jpTransitModesData.js')
    with open(path, encoding='utf-8') as f:
        txt = f.read()
    m_block = re.search(r"export const JP_HIGHWAY_BUSES\s*=\s*\[([\s\S]*?)^\];", txt, re.M)
    if not m_block:
        return []
    out = []
    for bm in re.finditer(
        r"id:\s*'([^']+)'[\s\S]*?expresswayId:\s*'([^']+)'[\s\S]*?stops:\s*\[([\s\S]*?)\](?:[\s\S]*?coords:\s*(\[\[[\s\S]*?\]\]))?",
        m_block.group(1),
    ):
        bid, exp_id, stops_body, coords_body = bm.groups()
        pts = [
            [float(la), float(lo)]
            for la, lo in re.findall(r"lat:\s*([0-9.-]+),\s*lng:\s*([0-9.-]+)", stops_body)
        ]
        c_pts = (
            [[float(la), float(lo)] for la, lo in re.findall(r"\[([0-9.-]+),\s*([0-9.-]+)\]", coords_body)]
            if coords_body
            else []
        )
        if len(pts) >= 2:
            out.append({
                'id': bid,
                'expresswayId': exp_id,
                'stops': pts,
                'bbox_pts': c_pts if len(c_pts) > len(pts) else pts,
            })
    return out


def load_all_expressways():
    out = []
    p1 = os.path.join(ROOT_DIR, 'src', 'data', 'expresswaysData.js')
    with open(p1, encoding='utf-8') as f:
        for m in re.finditer(
            r"E\(\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'[^']+',\s*\[[^\]]+\],\s*'([^']+)',\s*'([^']+)',[^\[]+(\[\[[^\]]+\](?:\s*,\s*\[[^\]]+\])*\])",
            f.read(),
        ):
            eid, rc, cat, zh, en, cs = m.groups()
            pts = [[float(a), float(b)] for a, b in re.findall(r"\[([0-9.-]+),\s*([0-9.-]+)\]", cs)]
            out.append({'id': eid, 'routeCode': rc, 'cat': cat, 'zh': zh, 'en': en, 'coords': pts})

    p2 = os.path.join(ROOT_DIR, 'src', 'data', 'jpExtendedData.js')
    with open(p2, encoding='utf-8') as f:
        txt = f.read()
        m_block = re.search(r"export const JP_EXTRA_EXPRESSWAYS = \[([\s\S]*?)\];", txt)
        if m_block:
            for m in re.finditer(
                r"id:\s*'([^']+)',\s*routeCode:\s*'([^']+)',\s*cat:\s*'([^']+)'[\s\S]*?zh:\s*'([^']+)',\s*en:\s*'([^']+)'[\s\S]*?coords:\s*(\[\[[^\]]+\](?:\s*,\s*\[[^\]]+\])*\])",
                m_block.group(1),
            ):
                eid, rc, cat, zh, en, cs = m.groups()
                pts = [[float(a), float(b)] for a, b in re.findall(r"\[([0-9.-]+),\s*([0-9.-]+)\]", cs)]
                out.append({'id': eid, 'routeCode': rc, 'cat': cat, 'zh': zh, 'en': en, 'coords': pts})
    return out


def point_near_polyline_bbox(lat, lng, pts, pad=0.25):
    la0 = min(p[0] for p in pts) - pad
    la1 = max(p[0] for p in pts) + pad
    lo0 = min(p[1] for p in pts) - pad
    lo1 = max(p[1] for p in pts) + pad
    if not (la0 <= lat <= la1 and lo0 <= lng <= lo1):
        return False
    for p in pts:
        if abs(p[0] - lat) <= pad * 1.4 and abs(p[1] - lng) <= pad * 1.4:
            return True
    for i in range(len(pts) - 1):
        if perp_dist([lat, lng], pts[i], pts[i + 1]) <= pad:
            return True
    return False


def main():
    t_start = time.time()
    print('=== 1. Parsing OSM Rail & Highway Relations (OPL) ===')
    rail_opls = [os.path.join(OSM_DIR, f'{r}-rail-v23-rels.opl') for r in REGIONS]
    hw_opls = [os.path.join(OSM_DIR, f'{r}-hw-rels.opl') for r in REGIONS]
    rail_way_rels, rail_node_rels = parse_opl_relations(rail_opls, rail_mode=True)
    hw_way_rels, _ = parse_opl_relations(hw_opls, rail_mode=False)
    print(f'  Rail rel-linked ways: {len(rail_way_rels):,}, nodes: {len(rail_node_rels):,}')
    print(f'  HW rel-linked ways  : {len(hw_way_rels):,}')

    print('\n=== 2. Reading OSM Railway, Aerialway, Guideway Ways & Stations across 8 Regions ===')
    seen_ways = set()
    seen_nodes = set()
    rail_ways = []       # list of dicts for curated + all-rail processing
    raw_stations = []    # list of station dicts
    shk_stop_nodes = []  # stop_position/highspeed nodes for Shinkansen calibration
    stop_pos_links = []  # all OSM stop_position/railway=stop nodes with route relations

    for r in REGIONS:
        gpath = os.path.join(OSM_DIR, f'{r}-rail-v23.geojsonseq')
        if not os.path.exists(gpath):
            raise FileNotFoundError(f'Missing {gpath}')
        with open(gpath, encoding='utf-8') as fp:
            for line in fp:
                s = line.lstrip('\x1e').strip()
                if not s:
                    continue
                feat = json.loads(s)
                fid = feat.get('id', '')
                geom = feat.get('geometry') or {}
                gtype = geom.get('type')
                props = feat.get('properties') or {}

                if gtype == 'Point':
                    if not fid.startswith('n') or fid in seen_nodes:
                        continue
                    seen_nodes.add(fid)
                    rw_t = props.get('railway')
                    aw_t = props.get('aerialway')
                    pt_t = props.get('public_transport')
                    lng, lat = geom['coordinates']

                    r_entries = rail_node_rels.get(fid, [])
                    rel_lines = []
                    rel_ops = []
                    is_shk_rel = False
                    for _prio, rtags in r_entries:
                        raw_rn = (rtags.get('name') or rtags.get('name:ja') or '').replace('\u3000', ' ').strip()
                        shk_n, _ = canonicalize_shinkansen(raw_rn)
                        if shk_n:
                            is_shk_rel = True
                        rn = shk_n or normalize_line_name(raw_rn)
                        if rn and not is_garbage_line_name(rn) and rn not in rel_lines:
                            rel_lines.append(rn)
                        ro = normalize_op(rtags.get('operator') or '')
                        if ro and ro not in rel_ops:
                            rel_ops.append(ro)

                    is_shk_node = (
                        props.get('highspeed') == 'yes'
                        or 'shinkansen' in str(props.get('station') or '').lower()
                        or is_shk_rel
                    )
                    sname = normalize_line_name(props.get('name') or props.get('name:ja') or '')

                    if (rw_t == 'stop' or pt_t == 'stop_position') and rw_t not in VALID_STATION_TYPES:
                        if is_shk_node and sname:
                            shk_stop_nodes.append({'name': sname, 'lat': lat, 'lng': lng})
                        if rel_lines:
                            stop_pos_links.append({
                                'name': sname,
                                'lat': lat,
                                'lng': lng,
                                'lines': rel_lines,
                                'ops': rel_ops,
                                'is_shk': is_shk_node,
                            })
                        continue

                    if rw_t in VALID_STATION_TYPES:
                        rtype = rw_t
                    elif aw_t == 'station':
                        rtype = 'aerialway_station'
                    elif pt_t == 'station' and is_shk_node:
                        rtype = 'station'
                    else:
                        continue

                    if not sname:
                        continue
                    raw_op_str = props.get('operator') or ''
                    node_op_parts = [o for o in (normalize_op(p) for p in raw_op_str.split(';')) if o]
                    for o in node_op_parts:
                        if o not in rel_ops:
                            rel_ops.append(o)
                    raw_stations.append({
                        'id': fid,
                        'name': sname,
                        'en': (props.get('name:en') or '').strip(),
                        'lat': lat,
                        'lng': lng,
                        'rtype': rtype,
                        'is_shk': is_shk_node,
                        'op': node_op_parts[0] if node_op_parts else '',
                        'lines': rel_lines,
                        'ops': rel_ops,
                        'props': props,
                    })
                elif gtype in ('LineString', 'MultiLineString'):
                    if not fid.startswith('w') or fid in seen_ways:
                        continue
                    seen_ways.add(fid)
                    rw_t = props.get('railway')
                    aw_t = props.get('aerialway')
                    hw_t = props.get('highway')

                    if rw_t in VALID_RAIL_TYPES:
                        rtype = rw_t
                    elif aw_t in VALID_AERIALWAY_TYPES:
                        rtype = aw_t
                    elif hw_t == 'bus_guideway':
                        rtype = 'bus_guideway'
                    else:
                        continue

                    if props.get('service'):
                        continue
                    if props.get('usage') in SKIP_USAGE or props.get('passenger') == 'no':
                        continue

                    r_entries = rail_way_rels.get(fid, [])
                    all_rel_names = []
                    prio0_names = []
                    prio1_names = []
                    shk_from_rel = (None, None)
                    for _p, rt in r_entries:
                        raw_rn = (rt.get('name') or rt.get('name:ja') or '').replace('\u3000', ' ').strip()
                        if raw_rn:
                            soft_rn = re.sub(r'\s*[（(](上り|下り|内回り|外回り)[）)]\s*$', '', raw_rn).strip()
                            if soft_rn and soft_rn not in all_rel_names:
                                all_rel_names.append(soft_rn)
                            if _p <= 1 and not shk_from_rel[0]:
                                shk_from_rel = canonicalize_shinkansen(raw_rn)
                        rn = normalize_line_name(raw_rn)
                        if rn and not is_garbage_line_name(rn):
                            if _p == 0 and rn not in prio0_names:
                                prio0_names.append(rn)
                            elif _p == 1 and rn not in prio1_names:
                                prio1_names.append(rn)

                    raw_wname = (props.get('name') or props.get('name:ja') or '').replace('\u3000', ' ').strip()
                    wname_clean = normalize_line_name(raw_wname)
                    if is_garbage_line_name(wname_clean):
                        wname_clean = ''

                    shk_name, shk_op = canonicalize_shinkansen(raw_wname)
                    if not shk_name:
                        shk_name, shk_op = shk_from_rel

                    if shk_name:
                        canon_name = shk_name
                    elif wname_clean:
                        canon_name = wname_clean
                    elif prio0_names:
                        canon_name = prio0_names[0]
                    else:
                        canon_name = prio1_names[0] if prio1_names else ''
                    if not canon_name:
                        continue

                    # Exclude generic ski-slope chairlifts so cable_ropeway focuses on sightseeing lifts/ropeways/cable cars
                    if rtype == 'chair_lift':
                        if re.search(r'(ペアリフト|トリプルリフト|クワッド|シングルリフト|ロマンスリフト|フード付|高速リフト|スキー|ゲレンデ|^第[0-9０-９一二三四五])', canon_name):
                            continue
                        if not any(k in canon_name for k in ('リフト', '観光', '展望', '城', '山', 'ビュー')):
                            continue

                    if shk_name:
                        wop = shk_op
                    else:
                        wop = normalize_op(props.get('operator') or '')
                        if not wop:
                            for _p, rt in r_entries:
                                ro = normalize_op(rt.get('operator') or '')
                                if ro:
                                    wop = ro
                                    break
                        if not wop and canon_name.startswith('JR'):
                            wop = 'JR'
                    if wop in ('JR Freight', '日本貨物鉄道', 'JR貨物', 'JR貨物は', 'operator'):
                        continue

                    wcol = props.get('colour')
                    if not valid_hex_color(wcol):
                        for _p, rt in r_entries:
                            if valid_hex_color(rt.get('colour')):
                                wcol = rt.get('colour')
                                break

                    seqs = [geom['coordinates']] if gtype == 'LineString' else geom['coordinates']
                    segs_latlng = [[[pt[1], pt[0]] for pt in seq] for seq in seqs if len(seq) >= 2]
                    if not segs_latlng:
                        continue

                    rail_ways.append({
                        'id': fid,
                        'name': canon_name,
                        'relNames': all_rel_names,
                        'op': wop,
                        'rtype': rtype,
                        'col': wcol,
                        'props': props,
                        'segs': segs_latlng,
                    })
                    if ';' in raw_wname and 'JR関西空港線' in raw_wname and '南海電気鉄道空港線' in raw_wname:
                        rail_ways.append({
                            'id': f'{fid}_nk',
                            'name': '南海電気鉄道空港線',
                            'relNames': all_rel_names,
                            'op': '南海電気鉄道',
                            'rtype': rtype,
                            'col': wcol,
                            'props': props,
                            'segs': segs_latlng,
                        })

    print(f'  Unique OSM passenger/cable ways: {len(rail_ways):,}')
    print(f'  Unique OSM rail/ropeway stns  : {len(raw_stations):,} (Shinkansen stop nodes: {len(shk_stop_nodes):,})')

    # Unify operators ('', 'JR') & canonicalize line prefixes per operator
    dominant_op_by_base = collections.defaultdict(collections.Counter)
    for w in rail_ways:
        if w['op'] and w['op'] not in ('JR', '日本鉄道'):
            norm_n = canonicalize_line_for_op(w['op'], w['name'])
            base_n = norm_n[2:].strip() if (norm_n.startswith('JR') and norm_n not in KEEP_JR_PREFIX_LINES) else norm_n
            dominant_op_by_base[base_n][w['op']] += 1

    for w in rail_ways:
        if w['op'] in ('', 'JR'):
            n = w['name']
            base_n = n[2:].strip() if (n.startswith('JR') and n not in KEEP_JR_PREFIX_LINES) else n
            cand_counts = dominant_op_by_base.get(base_n)
            if w['op'] == 'JR' and cand_counts:
                jr_cands = {k: v for k, v in cand_counts.items() if '旅客鉄道' in k}
                if jr_cands:
                    w['op'] = max(jr_cands.items(), key=lambda x: x[1])[0]
            if w['op'] == '' and cand_counts:
                w['op'] = cand_counts.most_common(1)[0][0]
            if w['op'] == 'JR' or (not w['op'] and w['name'].startswith('JR')):
                pt0 = w['segs'][0][0]
                w['op'] = infer_jr_op(pt0[0], pt0[1])
            elif not w['op']:
                w['op'] = '観光ロープウェイ・纜車' if w['rtype'] in VALID_AERIALWAY_TYPES or w['rtype'] == 'funicular' else '日本鉄道'
        w['name'] = canonicalize_line_for_op(w['op'], w['name'])
        if w['name'] in LINE_OP_OVERRIDES:
            w['op'], w['name'] = LINE_OP_OVERRIDES[w['name']]

    # Group ways by (op, line_name) FIRST, then assign one canonical category per line
    by_line_segs = collections.defaultdict(list)
    by_line_rtype_w = collections.defaultdict(collections.Counter)
    line_cols = collections.defaultdict(collections.Counter)

    def clip_active_segs(lname, segs):
        out = []
        for seg in segs:
            run = []
            for p in seg:
                if is_suspended_jr_point(lname, p[0], p[1]):
                    if len(run) >= 2:
                        out.append(run)
                    run = []
                else:
                    run.append(p)
            if len(run) >= 2:
                out.append(run)
        return out

    for w in rail_ways:
        if w['name'] in EXCLUDED_ACTIVE_JR_LINES:
            continue
        if w['op'] == '東海旅客鉄道' and w['name'] in ('名古屋鉄道名古屋本線', '名古屋臨海高速鉄道西名古屋港線'):
            continue
        if w['op'] == '西日本旅客鉄道' and w['name'] == '智頭急行智頭線':
            continue
        active_segs = clip_active_segs(w['name'], w['segs']) if ('旅客鉄道' in w['op'] or w['op'] == 'JR') else w['segs']
        if not active_segs:
            continue
        key2 = (w['op'], w['name'])
        seg_pts = sum(len(s) for s in active_segs)
        by_line_rtype_w[key2][w['rtype']] += max(1, seg_pts)
        for seg in active_segs:
            by_line_segs[key2].append(seg)
        hx = valid_hex_color(w['col'])
        if hx and hx not in ('#000000', '#ffffff'):
            line_cols[key2][hx] += 1

    # Helper to duplicate shared/dual-use track sections onto a conventional JR line
    def dup_corridor(src_key, dst_key, pred, color_hex=None):
        added = 0
        for seg in list(by_line_segs.get(src_key, [])):
            run = []
            for p in seg:
                if pred(p[0], p[1]):
                    run.append(p)
                else:
                    if len(run) >= 2:
                        by_line_segs[dst_key].append(run)
                        by_line_rtype_w[dst_key]['rail'] += len(run)
                        added += 1
                    run = []
            if len(run) >= 2:
                by_line_segs[dst_key].append(run)
                by_line_rtype_w[dst_key]['rail'] += len(run)
                added += 1
        if added and color_hex:
            line_cols[dst_key][color_hex] += 10
        return added

    # Duplicate Keisei airport terminal tunnel (空港第2ビル <-> 成田空港) onto 京成成田空港線
    sky_key = ('京成電鉄', '京成成田空港線')
    for seg in list(by_line_segs.get(('京成電鉄', '京成本線'), [])):
        if any(35.764 <= p[0] <= 35.780 and 140.382 <= p[1] <= 140.391 for p in seg):
            by_line_segs[sky_key].append(seg)
            by_line_rtype_w[sky_key]['rail'] += len(seg)

    # Restore dual-use & missing conventional JR corridors swallowed by Shinkansen/trunk naming
    # 1) 博多南線 (JR West, Hakata <-> Hakata-Minami 8.5km — shares Sanyo/Kyushu Shinkansen depot track)
    dup_corridor(('西日本旅客鉄道', '山陽新幹線'), ('西日本旅客鉄道', '博多南線'),
                 lambda la, lo: 33.512 <= la <= 33.595 and 130.415 <= lo <= 130.448, '#0072bc')
    dup_corridor(('九州旅客鉄道', '九州新幹線'), ('西日本旅客鉄道', '博多南線'),
                 lambda la, lo: 33.515 <= la <= 33.591 and 130.415 <= lo <= 130.448, '#0072bc')
    # 2) 田沢湖線 (JR East, Morioka <-> Omagari 75.6km — dual-use with Akita Shinkansen)
    dup_corridor(('東日本旅客鉄道', '秋田新幹線'), ('東日本旅客鉄道', '田沢湖線'),
                 lambda la, lo: 39.44 <= la <= 39.73 and 140.48 <= lo <= 141.15, '#9d72b0')
    # 3) 奥羽本線 (JR East, Fukushima <-> Shinjo & Omagari <-> Akita — dual-use with Yamagata/Akita Shinkansen)
    dup_corridor(('東日本旅客鉄道', '山形新幹線'), ('東日本旅客鉄道', '奥羽本線'),
                 lambda la, lo: 37.74 <= la <= 38.77 and 140.06 <= lo <= 140.48)
    dup_corridor(('東日本旅客鉄道', '秋田新幹線'), ('東日本旅客鉄道', '奥羽本線'),
                 lambda la, lo: 39.44 <= la <= 39.74 and 140.09 <= lo <= 140.49)
    # 4) 宇都宮線 (JR East, Tokyo <-> Kuroiso 163.3km — shares Tohoku Main Line)
    dup_corridor(('東日本旅客鉄道', '東北本線'), ('東日本旅客鉄道', '宇都宮線'),
                 lambda la, lo: 35.67 <= la <= 36.98 and 139.60 <= lo <= 140.08, '#f68b1e')
    # 5) 埼京線 (JR East, add Ikebukuro <-> Akabane Akabane Line section so Saikyo is continuous)
    dup_corridor(('東日本旅客鉄道', '赤羽線'), ('東日本旅客鉄道', '埼京線'),
                 lambda la, lo: True, '#00ac9a')
    # 6) 福北ゆたか線 (JR Kyushu, Hakata <-> Yoshizuka <-> Keisen <-> Orio 66km)
    dup_corridor(('九州旅客鉄道', '篠栗線'), ('九州旅客鉄道', '福北ゆたか線'),
                 lambda la, lo: True, '#faad14')
    dup_corridor(('九州旅客鉄道', '筑豊本線'), ('九州旅客鉄道', '福北ゆたか線'),
                 lambda la, lo: 33.54 <= la <= 33.87, '#faad14')
    # 7) 大和路線 (ensure any JR West Kansai Main Line segments west of Kamo also join Yamatoji Line)
    dup_corridor(('西日本旅客鉄道', '関西本線'), ('西日本旅客鉄道', '大和路線'),
                 lambda la, lo: 34.54 <= la <= 34.77 and 135.48 <= lo <= 135.878, '#00a650')

    def base_line_key(n):
        rest = n[2:].strip() if (n.startswith('JR') and n not in KEEP_JR_PREFIX_LINES) else n
        return LINE_NAME_MERGES.get(rest, rest)

    approx_km_by_pair = {}
    max_km_by_base = collections.defaultdict(float)
    max_op_by_base = {}
    for (op, lname), segs in by_line_segs.items():
        km_est = sum(haversine_km(s[i - 1], s[i]) for s in segs for i in range(1, len(s)))
        approx_km_by_pair[(op, lname)] = km_est
        bk = base_line_key(lname)
        if km_est > max_km_by_base[bk]:
            max_km_by_base[bk] = km_est
            max_op_by_base[bk] = op

    by_line = {}
    line_cat_map = {}
    ops_by_line_name = collections.defaultdict(list)
    line_bboxes = {}
    for (op, lname), segs in by_line_segs.items():
        dom_rtype = by_line_rtype_w[(op, lname)].most_common(1)[0][0]
        cat = classify_rail(op, lname, dom_rtype)
        bk = base_line_key(lname)
        km_est = approx_km_by_pair[(op, lname)]
        if (
            cat not in ('lrt_tram', 'cable_ropeway', 'mono_other')
            and km_est < 0.35
            and max_km_by_base[bk] >= 1.5
            and max_op_by_base[bk] != op
        ):
            print(f'  Dropped cross-op stub: {lname} ({op}, ~{km_est:.2f} km; main owner {max_op_by_base[bk]})')
            continue
        by_line[(op, lname, cat)] = segs
        line_cat_map[(op, lname)] = cat
        ops_by_line_name[lname].append((op, cat))
        la0 = min(p[0] for seg in segs for p in seg)
        la1 = max(p[0] for seg in segs for p in seg)
        lo0 = min(p[1] for seg in segs for p in seg)
        lo1 = max(p[1] for seg in segs for p in seg)
        line_bboxes[(op, lname)] = (la0, lo0, la1, lo1)

    # Helper to extract ways matching (name_keywords, rel_kws, op_sub, bbox)
    def match_rail_ways(specs):
        out_segs = []
        for name_kws, rel_kws, op_sub, bbox in specs:
            for w in rail_ways:
                if op_sub and op_sub not in w['op']:
                    continue
                name_ok = any(k in w['name'] for k in name_kws) if name_kws else False
                rel_ok = any(any(k in rn for k in rel_kws) for rn in w['relNames']) if rel_kws else False
                if (name_kws or rel_kws) and not (name_ok or rel_ok):
                    continue
                for seg in w['segs']:
                    if bbox:
                        la0, la1, lo0, lo1 = bbox
                        run = []
                        for lat, lng in seg:
                            if la0 <= lat <= la1 and lo0 <= lng <= lo1:
                                run.append([lat, lng])
                            else:
                                if len(run) >= 2:
                                    out_segs.append(run)
                                run = []
                        if len(run) >= 2:
                            out_segs.append(run)
                    else:
                        out_segs.append(seg)
        return out_segs

    print('\n=== 2b. Extracting Shinkansen OSM Tracks & Calibrating All 118 Stations ===')
    SHINKANSEN_SPECS = [
        ('TOKAIDO', [(['東海道新幹線'], ['東海道新幹線'], None, None)]),
        ('SANYO', [(['山陽新幹線'], ['山陽新幹線'], None, None)]),
        ('KYUSHU', [(['九州新幹線'], ['九州新幹線'], '九州', (31.5, 33.7, 130.1, 131.0))]),
        ('NISHIKYUSHU', [(['西九州新幹線'], ['西九州新幹線'], None, None)]),
        ('TOHOKU', [(['東北新幹線'], ['東北新幹線'], None, None)]),
        ('HOKKAIDO', [(['北海道新幹線'], ['北海道新幹線'], None, None)]),
        ('JOETSU', [(['上越新幹線'], ['上越新幹線'], None, None)]),
        ('HOKURIKU', [(['北陸新幹線'], ['北陸新幹線'], None, None), (['上越新幹線'], ['上越新幹線'], '東日本', (36.315, 36.332, 139.008, 139.016))]),
        ('YAMAGATA', [(['山形新幹線', '奥羽本線'], ['山形新幹線'], '東日本', (37.72, 38.80, 140.06, 140.50))]),
        ('AKITA', [(['秋田新幹線', '田沢湖線'], ['秋田新幹線'], '東日本', (39.40, 39.75, 140.50, 141.20)), (['秋田新幹線', '奥羽本線'], ['秋田新幹線'], '東日本', (39.43, 39.75, 140.08, 140.55))]),
    ]
    shk_raw_by_code = {}
    shk_chains_by_code = {}
    shk_stitched_by_code = {}
    for code, specs in SHINKANSEN_SPECS:
        raw = match_rail_ways(specs)
        shk_raw_by_code[code] = raw
        stitched = fast_stitch(raw, prec=6)
        segs = [rdp(c, 0.000025) for c in stitched if len(c) >= 2]
        segs = [s for s in segs if len(s) >= 2]
        shk_stitched_by_code[code] = stitched
        shk_chains_by_code[code] = segs

    calibrate_shinkansen_stations(raw_stations, shk_stop_nodes, shk_chains_by_code)

    valid_line_names = set(ops_by_line_name.keys())
    shk_def_pts = load_shinkansen_definitions()
    SHK_CODE_TO_ZH = {
        'TOKAIDO': '東海道新幹線', 'SANYO': '山陽新幹線', 'KYUSHU': '九州新幹線',
        'NISHIKYUSHU': '西九州新幹線', 'TOHOKU': '東北新幹線', 'HOKKAIDO': '北海道新幹線',
        'JOETSU': '上越新幹線', 'HOKURIKU': '北陸新幹線', 'YAMAGATA': '山形新幹線', 'AKITA': '秋田新幹線',
    }
    shk_def_idx = load_shinkansen_station_index()
    shk_valid_by_zh = {SHK_CODE_TO_ZH[c]: entries for c, entries in shk_def_idx.items() if c in SHK_CODE_TO_ZH}

    def is_valid_shk_station(sname, lat, lng, line_name):
        entries = shk_valid_by_zh.get(line_name)
        if not entries:
            return False
        ns = norm_st_cmp(sname)
        if not ns:
            return False
        return any(ns in names_set and abs(lat - p[0]) <= 0.006 and abs(lng - p[1]) <= 0.006 for names_set, p in entries)

    def can_hold_shk(sname, lat, lng, line_name, ops, has_tram_or_aerial):
        if has_tram_or_aerial and not any('旅客鉄道' in o for o in (ops or ())):
            return False
        return is_valid_shk_station(sname, lat, lng, line_name)

    if '--rail-geo-only' not in sys.argv:
        # Build fast spatial segment index (0.02 deg cells) for true point-to-segment station attachment
        print('\n=== 3. Grouping OSM Stations & Matching Serving Lines ===')
        seg_grid = collections.defaultdict(list)
        for (op, lname, cat), segs in by_line.items():
            for seg in segs:
                for i in range(len(seg) - 1):
                    a, b = seg[i], seg[i + 1]
                    item = (a[0], a[1], b[0], b[1], lname, op, cat)
                    gx0 = int(math.floor(min(a[0], b[0]) * 50))
                    gx1 = int(math.floor(max(a[0], b[0]) * 50))
                    gy0 = int(math.floor(min(a[1], b[1]) * 50))
                    gy1 = int(math.floor(max(a[1], b[1]) * 50))
                    for gx in range(gx0, gx1 + 1):
                        for gy in range(gy0, gy1 + 1):
                            seg_grid[(gx, gy)].append(item)

        def resolve_station_line_name(raw_ln, cand_ops):
            if not raw_ln:
                return None
            if raw_ln in LINE_OP_OVERRIDES:
                raw_ln = LINE_OP_OVERRIDES[raw_ln][1]
            merged = LINE_NAME_MERGES.get(raw_ln, raw_ln)
            for cand in (raw_ln, merged):
                if cand in valid_line_names:
                    return cand
            for op in cand_ops:
                cn = canonicalize_line_for_op(op, raw_ln)
                if cn in valid_line_names:
                    return cn
            if raw_ln.startswith('JR') and raw_ln not in KEEP_JR_PREFIX_LINES:
                stripped = raw_ln[2:].strip()
                stripped = LINE_NAME_MERGES.get(stripped, stripped)
                if stripped in valid_line_names:
                    return stripped
            shk_n, _ = canonicalize_shinkansen(raw_ln)
            if shk_n and shk_n in valid_line_names:
                return shk_n
            return None

        # Group same-name station nodes within ~0.0045 deg (~500m)
        st_by_name = collections.defaultdict(list)
        for st in raw_stations:
            st_by_name[st['name']].append(st)

        grouped_stations = []
        gs_by_name = collections.defaultdict(list)
        gs_grid = collections.defaultdict(list)

        for sname, nodes in st_by_name.items():
            clusters = []
            for nd in nodes:
                placed = False
                for cl in clusters:
                    if abs(cl['lat'] - nd['lat']) <= 0.0045 and abs(cl['lng'] - nd['lng']) <= 0.0045:
                        cl['nodes'].append(nd)
                        n_cnt = len(cl['nodes'])
                        cl['lat'] = (cl['lat'] * (n_cnt - 1) + nd['lat']) / n_cnt
                        cl['lng'] = (cl['lng'] * (n_cnt - 1) + nd['lng']) / n_cnt
                        placed = True
                        break
                if not placed:
                    clusters.append({'lat': nd['lat'], 'lng': nd['lng'], 'nodes': [nd]})

            for cl in clusters:
                lat, lng = round(cl['lat'], 5), round(cl['lng'], 5)
                lines_set = []
                ops_set = []
                node_ops = []
                cats_set = set()
                en_name = ''
                raw_cand_lines = []
                has_shk_node = any(nd.get('is_shk') for nd in cl['nodes'])
                has_aerialway = any(nd['rtype'] == 'aerialway_station' for nd in cl['nodes'])
                has_tram_or_aerial = any(nd['rtype'] in ('tram_stop', 'aerialway_station') for nd in cl['nodes'])
                for nd in cl['nodes']:
                    if not en_name and nd['en']:
                        en_name = nd['en']
                    if nd['op']:
                        if nd['op'] not in ops_set:
                            ops_set.append(nd['op'])
                        if nd['op'] not in node_ops:
                            node_ops.append(nd['op'])
                    for ro in nd['ops']:
                        if ro and ro not in ops_set:
                            ops_set.append(ro)
                        if ro and ro not in node_ops:
                            node_ops.append(ro)
                    for rl in nd['lines']:
                        if rl and rl not in raw_cand_lines:
                            raw_cand_lines.append(rl)
                    net = normalize_line_name(nd['props'].get('network') or '')
                    if net and net not in raw_cand_lines:
                        raw_cand_lines.append(net)
                    if nd['rtype'] == 'tram_stop':
                        cats_set.add('lrt_tram')
                    elif nd['rtype'] == 'aerialway_station':
                        cats_set.add('cable_ropeway')

                for rln in raw_cand_lines:
                    matched_ln = resolve_station_line_name(rln, ops_set)
                    if not matched_ln:
                        continue
                    if is_excluded_bypass_line(sname, matched_ln):
                        continue
                    if '新幹線' in matched_ln and not can_hold_shk(sname, lat, lng, matched_ln, ops_set, has_tram_or_aerial):
                        continue
                    if matched_ln not in lines_set:
                        lines_set.append(matched_ln)
                        for cand_op, cand_cat in ops_by_line_name[matched_ln]:
                            if not ops_set or cand_op in ops_set:
                                cats_set.add(cand_cat)
                                if cand_op != '日本鉄道' and cand_op not in ops_set:
                                    ops_set.append(cand_op)

                # Attach Shinkansen line strictly if station name + coords match a valid stopping station
                for scode, _spts in shk_def_pts.items():
                    szh = SHK_CODE_TO_ZH.get(scode)
                    if not szh or szh not in valid_line_names:
                        continue
                    if can_hold_shk(sname, lat, lng, szh, ops_set, has_tram_or_aerial):
                        if szh not in lines_set:
                            lines_set.append(szh)
                        cats_set.add('shinkansen')
                        has_shk_node = True

                gs = {
                    'n': sname,
                    'en': en_name,
                    'lat': lat,
                    'lng': lng,
                    'lines': lines_set,
                    'ops': ops_set,
                    '_node_ops': node_ops,
                    '_cats': cats_set,
                    '_has_shk': has_shk_node,
                    '_has_aerialway': has_aerialway,
                    '_has_tram_or_aerial': has_tram_or_aerial,
                }
                grouped_stations.append(gs)
                gs_by_name[sname].append(gs)
                gs_grid[(int(math.floor(lat * 100)), int(math.floor(lng * 100)))].append(gs)

        # Restore exact stop_position/railway=stop OSM relation memberships onto grouped stations
        stop_attached = 0
        for spl in stop_pos_links:
            target_gs = None
            best_d = 1e9
            if spl['name'] and spl['name'] in gs_by_name:
                for cand in gs_by_name[spl['name']]:
                    d = pt_dist([spl['lat'], spl['lng']], [cand['lat'], cand['lng']])
                    if d <= 0.005 and d < best_d:
                        best_d = d
                        target_gs = cand
            if target_gs is None:
                gx, gy = int(math.floor(spl['lat'] * 100)), int(math.floor(spl['lng'] * 100))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        for cand in gs_grid.get((gx + dx, gy + dy), ()):
                            if spl['ops'] and cand['ops'] and not any(so in cand['ops'] for so in spl['ops']):
                                continue
                            d = pt_dist([spl['lat'], spl['lng']], [cand['lat'], cand['lng']])
                            if d <= 0.0018 and d < best_d:
                                best_d = d
                                target_gs = cand
            if target_gs is None:
                continue
            cand_ops = spl['ops'] or target_gs['ops']
            for rln in spl['lines']:
                matched_ln = resolve_station_line_name(rln, cand_ops)
                if not matched_ln:
                    continue
                if is_excluded_bypass_line(target_gs['n'], matched_ln):
                    continue
                if '新幹線' in matched_ln and not can_hold_shk(target_gs['n'], target_gs['lat'], target_gs['lng'], matched_ln, target_gs['ops'], target_gs['_has_tram_or_aerial']):
                    continue
                if matched_ln not in target_gs['lines']:
                    target_gs['lines'].append(matched_ln)
                    stop_attached += 1
                for cand_op, cand_cat in ops_by_line_name.get(matched_ln, []):
                    if not cand_ops or cand_op in cand_ops:
                        target_gs['_cats'].add(cand_cat)
                        if cand_op not in ('日本鉄道', '観光ロープウェイ・纜車') and cand_op not in target_gs['ops']:
                            target_gs['ops'].append(cand_op)

        print(f'  Restored station-line links via stop_position nodes: +{stop_attached:,}')

        # True point-to-segment spatial fallback + missing node-operator line attachment
        spatial_attached = 0
        for gs in grouped_stations:
            lat, lng = gs['lat'], gs['lng']
            gx, gy = int(math.floor(lat * 50)), int(math.floor(lng * 50))
            seg_cands = []
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    seg_cands.extend(seg_grid.get((gx + dx, gy + dy), ()))

            # 1) Stations still having 0 lines after relations + stop_positions
            if not gs['lines']:
                tol_m = 220.0 if gs['_has_tram_or_aerial'] else 160.0
                hits_by_key = {}
                for a0, a1, b0, b1, lname, op, cat in seg_cands:
                    if cat == 'shinkansen' and not (gs['_has_shk'] and can_hold_shk(gs['n'], lat, lng, lname, gs['ops'], gs['_has_tram_or_aerial'])):
                        continue
                    if is_excluded_bypass_line(gs['n'], lname):
                        continue
                    if cat == 'cable_ropeway' and not gs['_has_aerialway']:
                        continue
                    if min(a0, b0) - 0.003 > lat or max(a0, b0) + 0.003 < lat:
                        continue
                    if min(a1, b1) - 0.004 > lng or max(a1, b1) + 0.004 < lng:
                        continue
                    dm = pt_seg_dist_m(lat, lng, a0, a1, b0, b1)
                    if dm <= tol_m:
                        prev_h = hits_by_key.get((lname, op, cat))
                        if prev_h is None or dm < prev_h[0]:
                            hits_by_key[(lname, op, cat)] = (dm, lname, op, cat)
                hits = sorted(hits_by_key.values(), key=lambda x: x[0])
                spec_ops = {o for o in gs['ops'] if o not in ('', '日本鉄道', '観光ロープウェイ・纜車')}
                has_op_hit = any(op in spec_ops for _, _, op, _ in hits) if spec_ops else False
                for dm, lname, op, cat in hits:
                    if spec_ops and op not in spec_ops:
                        if has_op_hit or op != '日本鉄道':
                            continue
                    if lname not in gs['lines']:
                        gs['lines'].append(lname)
                        spatial_attached += 1
                    if op and op not in ('日本鉄道', '観光ロープウェイ・纜車') and op not in gs['ops']:
                        gs['ops'].append(op)
                    gs['_cats'].add(cat)
                    if len(gs['lines']) >= 6:
                        break

            # 2) Ensure each specific operator present on the station's constituent nodes owns >= 1 line
            for nop in gs['_node_ops']:
                if nop in ('', '日本鉄道', '観光ロープウェイ・纜車'):
                    continue
                already = any(
                    any(op == nop for op, _ in ops_by_line_name.get(ln, []))
                    for ln in gs['lines']
                )
                if already:
                    continue
                op_hits = {}
                for a0, a1, b0, b1, lname, op, cat in seg_cands:
                    if op != nop:
                        continue
                    if cat == 'shinkansen' and not (gs['_has_shk'] and can_hold_shk(gs['n'], lat, lng, lname, gs['ops'], gs['_has_tram_or_aerial'])):
                        continue
                    if is_excluded_bypass_line(gs['n'], lname):
                        continue
                    if cat == 'cable_ropeway' and not gs['_has_aerialway']:
                        continue
                    if min(a0, b0) - 0.002 > lat or max(a0, b0) + 0.002 < lat:
                        continue
                    if min(a1, b1) - 0.003 > lng or max(a1, b1) + 0.003 < lng:
                        continue
                    dm = pt_seg_dist_m(lat, lng, a0, a1, b0, b1)
                    if dm <= 110.0:
                        prev_h = op_hits.get((lname, cat))
                        if prev_h is None or dm < prev_h[0]:
                            op_hits[(lname, cat)] = (dm, lname, cat)
                for _dm, lname, cat in sorted(op_hits.values(), key=lambda x: x[0])[:3]:
                    if lname not in gs['lines']:
                        gs['lines'].append(lname)
                        spatial_attached += 1
                    if nop not in gs['ops']:
                        gs['ops'].append(nop)
                    gs['_cats'].add(cat)

            # 3) JR active-line proximity attachment: ensure every JR station physically ON a JR track
            # (<= 85m) carries that JR line, restoring missing branch/terminal/shared-corridor stops
            # while strictly guarding Shinkansen and dense urban bypass corridors.
            is_jr_station = (
                'jr' in gs['_cats']
                or 'shinkansen' in gs['_cats']
                or any('旅客鉄道' in o for o in gs['ops'])
            )
            if is_jr_station and not gs['_has_tram_or_aerial']:
                jr_prox_hits = {}
                for a0, a1, b0, b1, lname, op, cat in seg_cands:
                    if cat != 'jr':
                        continue
                    if lname in PARALLEL_EXPRESS_NO_SPATIAL:
                        continue
                    if lname in EXCLUDED_ACTIVE_JR_LINES:
                        continue
                    if is_excluded_bypass_line(gs['n'], lname):
                        continue
                    if is_suspended_jr_point(lname, lat, lng):
                        continue
                    if min(a0, b0) - 0.002 > lat or max(a0, b0) + 0.002 < lat:
                        continue
                    if min(a1, b1) - 0.003 > lng or max(a1, b1) + 0.003 < lng:
                        continue
                    dm = pt_seg_dist_m(lat, lng, a0, a1, b0, b1)
                    if dm <= 85.0:
                        prev_h = jr_prox_hits.get(lname)
                        if prev_h is None or dm < prev_h[0]:
                            jr_prox_hits[lname] = (dm, lname, op)
                for _dm, lname, op in sorted(jr_prox_hits.values(), key=lambda x: x[0]):
                    if lname not in gs['lines']:
                        gs['lines'].append(lname)
                        spatial_attached += 1
                    if op and op not in gs['ops']:
                        gs['ops'].append(op)
                    gs['_cats'].add('jr')

            # Clean Yamatoji Line (JR難波–加茂) vs Kansai Main Line (加茂–名古屋) distinction
            if 34.54 <= lat <= 34.77 and 135.48 <= lng <= 135.878 and '西日本旅客鉄道' in gs['ops']:
                if '関西本線' in gs['lines'] or '大和路線' in gs['lines']:
                    if '大和路線' not in gs['lines'] and '大和路線' in valid_line_names:
                        gs['lines'].append('大和路線')
                    if gs['n'] != '加茂' and '関西本線' in gs['lines']:
                        gs['lines'] = [x for x in gs['lines'] if x != '関西本線']
                    if '東海旅客鉄道' in gs['ops']:
                        gs['ops'] = [o for o in gs['ops'] if o != '東海旅客鉄道']

            # Clean Omura Line stations contaminated by OSM Seaside Liner through-service relation
            if gs['n'] in ('竹松', '諏訪', '大村', '岩松') and 32.84 <= lat <= 32.96 and 129.93 <= lng <= 130.00:
                if '大村線' not in gs['lines'] and '大村線' in valid_line_names:
                    gs['lines'].append('大村線')
                gs['lines'] = [x for x in gs['lines'] if x != '長崎本線']

            # Strip excluded bypass lines, non-stopping Shinkansen, and suspended/closed JR sections
            gs['lines'] = [
                ln for ln in gs['lines']
                if ln not in EXCLUDED_ACTIVE_JR_LINES
                and not is_excluded_bypass_line(gs['n'], ln)
                and not is_suspended_jr_point(ln, lat, lng)
                and ('新幹線' not in ln or can_hold_shk(gs['n'], lat, lng, ln, gs['ops'], gs['_has_tram_or_aerial']))
            ]
            if not any('新幹線' in ln for ln in gs['lines']) and 'shinkansen' in gs['_cats']:
                gs['_cats'].discard('shinkansen')
                gs['_has_shk'] = False
            if not gs['_cats']:
                gs['_cats'].add('jr' if any('旅客鉄道' in o for o in gs['ops']) else 'private')
            gs['cat'] = next((c for c in CAT_PRIORITY if c in gs['_cats']), 'private')

        print(f'  Restored station-line links via true segment proximity: +{spatial_attached:,}')

        # Ensure major shared airport & JR junction/terminal stations carry all serving lines/operators
        SHARED_STATION_LINES = {
            '関西空港': (34.4359, 135.2435, [('西日本旅客鉄道', '関西空港線', 'jr'), ('南海電気鉄道', '南海電気鉄道空港線', 'private')]),
            'りんくうタウン': (34.4108, 135.2997, [('西日本旅客鉄道', '関西空港線', 'jr'), ('南海電気鉄道', '南海電気鉄道空港線', 'private')]),
            '泉佐野': (34.4112, 135.3170, [('南海電気鉄道', '南海電気鉄道空港線', 'private')]),
            '成田空港': (35.7653, 140.3860, [('京成電鉄', '京成成田空港線', 'private'), ('京成電鉄', '京成本線', 'private'), ('東日本旅客鉄道', '成田線', 'jr')]),
            '空港第2ビル': (35.7732, 140.3873, [('京成電鉄', '京成成田空港線', 'private'), ('京成電鉄', '京成本線', 'private'), ('東日本旅客鉄道', '成田線', 'jr')]),
            '印旛日本医大': (35.7877, 140.2031, [('京成電鉄', '京成成田空港線', 'private'), ('北総鉄道', '北総線', 'third_sector')]),
            '京急蒲田': (35.5613, 139.7242, [('京浜急行電鉄', '京浜急行電鉄空港線', 'private')]),
            '名取': (38.1733, 140.8828, [('仙台空港鉄道', '仙台空港線', 'third_sector')]),
            'モノレール浜松町': (35.6554, 139.7567, [('東京モノレール', '東京モノレール', 'mono_other')]),
            # Key JR branch / mini-Shinkansen / multi-track terminals
            '博多': (33.5897, 130.4207, [('西日本旅客鉄道', '博多南線', 'jr'), ('九州旅客鉄道', '福北ゆたか線', 'jr')]),
            '博多南': (33.5182, 130.4367, [('西日本旅客鉄道', '博多南線', 'jr')]),
            '南千歳': (42.8109, 141.6746, [('北海道旅客鉄道', '石勝線', 'jr')]),
            '新得': (43.0825, 142.8323, [('北海道旅客鉄道', '石勝線', 'jr')]),
            '西九条': (34.6826, 135.4667, [('西日本旅客鉄道', '桜島線（JRゆめ咲線）', 'jr')]),
            '兵庫': (34.6679, 135.1647, [('西日本旅客鉄道', '山陽本線（和田岬線）', 'jr')]),
            '宇多津': (34.3061, 133.8130, [('四国旅客鉄道', '本四備讃線（瀬戸大橋線）', 'jr')]),
            '坂出': (34.3130, 133.8568, [('四国旅客鉄道', '本四備讃線（瀬戸大橋線）', 'jr')]),
            '早岐': (33.1337, 129.7995, [('九州旅客鉄道', '大村線', 'jr')]),
            '新大村': (32.9277, 129.9630, [('九州旅客鉄道', '大村線', 'jr')]),
            '諫早': (32.8520, 130.0414, [('九州旅客鉄道', '大村線', 'jr')]),
            '品川': (35.6285, 139.7388, [('東日本旅客鉄道', '京浜東北線', 'jr'), ('東日本旅客鉄道', '横須賀線', 'jr'), ('東日本旅客鉄道', '東海道本線', 'jr')]),
            '高輪ゲートウェイ': (35.6355, 139.7407, [('東日本旅客鉄道', '京浜東北線', 'jr'), ('東日本旅客鉄道', '山手線', 'jr')]),
            '西大井': (35.6018, 139.7218, [('東日本旅客鉄道', '横須賀線', 'jr')]),
            '新川崎': (35.5513, 139.6718, [('東日本旅客鉄道', '横須賀線', 'jr')]),
            '保土ヶ谷': (35.4465, 139.5996, [('東日本旅客鉄道', '横須賀線', 'jr')]),
            '東戸塚': (35.4302, 139.5567, [('東日本旅客鉄道', '横須賀線', 'jr')]),
            '名古屋': (35.1709, 136.8815, [('東海旅客鉄道', '中央本線', 'jr'), ('東海旅客鉄道', '関西本線', 'jr'), ('東海旅客鉄道', '東海道本線', 'jr')]),
            '金山': (35.1430, 136.9008, [('東海旅客鉄道', '中央本線', 'jr'), ('東海旅客鉄道', '東海道本線', 'jr')]),
            '鶴舞': (35.1563, 136.9175, [('東海旅客鉄道', '中央本線', 'jr')]),
            '塩尻': (36.1142, 137.9481, [('東日本旅客鉄道', '中央本線', 'jr'), ('東海旅客鉄道', '中央本線', 'jr')]),
            '東京': (35.6812, 139.7671, [('東日本旅客鉄道', '中央本線', 'jr'), ('東日本旅客鉄道', '京葉線', 'jr'), ('東日本旅客鉄道', '横須賀線', 'jr'), ('東日本旅客鉄道', '総武本線', 'jr')]),
            '新宿': (35.6896, 139.7005, [('東日本旅客鉄道', '中央本線', 'jr')]),
            '立川': (35.6980, 139.4138, [('東日本旅客鉄道', '中央本線', 'jr'), ('東日本旅客鉄道', '南武線', 'jr'), ('東日本旅客鉄道', '青梅線', 'jr')]),
            '川崎': (35.5314, 139.6969, [('東日本旅客鉄道', '南武線', 'jr'), ('東日本旅客鉄道', '東海道本線', 'jr'), ('東日本旅客鉄道', '京浜東北線', 'jr')]),
            '浜川崎': (35.5104, 139.7136, [('東日本旅客鉄道', '南武線', 'jr'), ('東日本旅客鉄道', '鶴見線', 'jr')]),
            '蘇我': (35.5810, 140.1310, [('東日本旅客鉄道', '京葉線', 'jr'), ('東日本旅客鉄道', '外房線', 'jr'), ('東日本旅客鉄道', '内房線', 'jr')]),
            '我孫子': (35.8729, 140.0103, [('東日本旅客鉄道', '成田線', 'jr'), ('東日本旅客鉄道', '常磐線', 'jr')]),
            '香取': (35.8981, 140.5335, [('東日本旅客鉄道', '成田線', 'jr'), ('東日本旅客鉄道', '鹿島線', 'jr')]),
            '盛岡': (39.7016, 141.1367, [('東日本旅客鉄道', '田沢湖線', 'jr'), ('東日本旅客鉄道', '山田線', 'jr'), ('東日本旅客鉄道', '東北本線', 'jr')]),
            '大曲': (39.4658, 140.4796, [('東日本旅客鉄道', '田沢湖線', 'jr'), ('東日本旅客鉄道', '奥羽本線', 'jr')]),
            '福島': (37.7540, 140.4590, [('東日本旅客鉄道', '奥羽本線', 'jr'), ('東日本旅客鉄道', '東北本線', 'jr')]),
            '新庄': (38.7623, 140.3065, [('東日本旅客鉄道', '奥羽本線', 'jr'), ('東日本旅客鉄道', '陸羽西線', 'jr')]),
            '秋田': (39.7169, 140.1296, [('東日本旅客鉄道', '奥羽本線', 'jr'), ('東日本旅客鉄道', '羽越本線', 'jr'), ('東日本旅客鉄道', '男鹿線', 'jr')]),
            '京都': (34.9858, 135.7588, [('西日本旅客鉄道', '山陰本線', 'jr'), ('西日本旅客鉄道', '湖西線', 'jr')]),
            '大阪': (34.7025, 135.4959, [('西日本旅客鉄道', '福知山線', 'jr')]),
            '姫路': (34.8271, 134.6908, [('西日本旅客鉄道', '姫新線', 'jr')]),
            '岡山': (34.6663, 133.9185, [('西日本旅客鉄道', '津山線', 'jr')]),
            '広島': (34.3977, 132.4754, [('西日本旅客鉄道', '呉線', 'jr')]),
            '熊本': (32.7902, 130.6889, [('九州旅客鉄道', '三角線', 'jr')]),
            '旭川': (43.7627, 142.3587, [('北海道旅客鉄道', '石北本線', 'jr')]),
        }
        for gs in grouped_stations:
            spec = SHARED_STATION_LINES.get(gs['n'])
            if not spec:
                continue
            tlat, tlng, entries = spec
            if haversine_km([gs['lat'], gs['lng']], [tlat, tlng]) > 1.0:
                continue
            for op, ln, cat in entries:
                if ln in valid_line_names:
                    if ln not in gs['lines']:
                        gs['lines'].append(ln)
                    if op and op not in gs['ops']:
                        gs['ops'].append(op)
                    gs['_cats'].add(cat)
            gs['cat'] = next((c for c in CAT_PRIORITY if c in gs['_cats']), gs['cat'])

        # Drop pure suspended/closed/BRT-only/freight-only JR stations that have 0 active rail lines
        before_st_cnt = len(grouped_stations)
        grouped_stations = [
            gs for gs in grouped_stations
            if gs['lines'] or not (
                gs['cat'] == 'jr'
                or any(('旅客鉄道' in o or 'JR貨物' in o or '日本貨物鉄道' in o) for o in gs['ops'])
            )
        ]
        dropped_susp_jr = before_st_cnt - len(grouped_stations)
        print(f'  Dropped suspended/BRT/freight 0-line JR stations: -{dropped_susp_jr}')

        # Count unique grouped stations per (op, line_name) accurately
        st_count_by_op_line = collections.Counter()
        for gs in grouped_stations:
            slat, slng = gs['lat'], gs['lng']
            s_ops = set(gs['ops'])
            for ln in gs['lines']:
                cands = ops_by_line_name.get(ln, [])
                if len(cands) == 1:
                    only_op = cands[0][0]
                    if s_ops and only_op not in s_ops and approx_km_by_pair.get((only_op, ln), 0) < 0.5:
                        continue
                    st_count_by_op_line[(only_op, ln)] += 1
                elif cands:
                    matched_ops = [op for op, _c in cands if op in s_ops]
                    if not matched_ops and not s_ops:
                        best_op = min(
                            (op for op, _c in cands),
                            key=lambda op: (
                                0.0 if (
                                    line_bboxes[(op, ln)][0] - 0.05 <= slat <= line_bboxes[(op, ln)][2] + 0.05
                                    and line_bboxes[(op, ln)][1] - 0.05 <= slng <= line_bboxes[(op, ln)][3] + 0.05
                                ) else abs(slat - (line_bboxes[(op, ln)][0] + line_bboxes[(op, ln)][2]) / 2)
                                + abs(slng - (line_bboxes[(op, ln)][1] + line_bboxes[(op, ln)][3]) / 2)
                            ),
                        )
                        matched_ops = [best_op]
                    for mop in matched_ops:
                        st_count_by_op_line[(mop, ln)] += 1

        print(f'  Grouped unique stations: {len(grouped_stations):,}')

        print('\n=== 4. Stitching & Polyline5 Encoding ALL Japanese Railways, Ropeways & LRTs ===')
        cat_order = {c: i for i, c in enumerate(CAT_PRIORITY)}
        sorted_keys = sorted(by_line.keys(), key=lambda k: (cat_order.get(k[2], 9), k[0], k[1]))

        def build_all_rail_with_eps(eps):
            lines_out = []
            ops_seen = set()
            kept_names = set()
            total_pts = 0
            fuku_pts = 0
            for op, name, cat in sorted_keys:
                raw_segs = by_line[(op, name, cat)]
                chains = fast_stitch(raw_segs, prec=6)
                simp_chains = []
                enc_list = []
                min_lat, min_lng = 90.0, 180.0
                max_lat, max_lng = -90.0, -180.0
                pts_line = 0
                for c in chains:
                    pts = rdp(c, eps)
                    if len(pts) < 2:
                        continue
                    simp_chains.append(pts)
                    pts_line += len(pts)
                    enc_list.append(encode_polyline(pts, 1e5))
                    for p in pts:
                        if p[0] < min_lat: min_lat = p[0]
                        if p[0] > max_lat: max_lat = p[0]
                        if p[1] < min_lng: min_lng = p[1]
                        if p[1] > max_lng: max_lng = p[1]
                if not enc_list:
                    continue
                km_total = compute_route_km(simp_chains)
                st_cnt = st_count_by_op_line.get((op, name), 0)
                is_special_cat = cat in ('lrt_tram', 'cable_ropeway', 'mono_other')
                if is_special_cat:
                    if km_total < 0.08:
                        continue
                else:
                    bk = base_line_key(name)
                    if km_total < 0.35 and max_km_by_base[bk] >= 1.5 and max_op_by_base[bk] != op:
                        continue
                    if st_cnt == 0 and km_total < 0.8 and cat != 'shinkansen':
                        continue
                    if op == '日本鉄道' and (st_cnt == 0 or km_total < 1.0):
                        continue

                total_pts += pts_line
                if '福知山線' in name:
                    fuku_pts += pts_line
                ops_seen.add(op)
                kept_names.add(name)
                osm_col = line_cols[(op, name)].most_common(1)[0][0] if line_cols[(op, name)] else None
                lines_out.append({
                    'id': f'r_{len(lines_out):04d}',
                    'n': name,
                    'o': op,
                    'c': cat,
                    'col': pick_rail_color(op, name, cat, osm_col),
                    'st': st_cnt,
                    'km': round(km_total, 1),
                    'bb': [round(min_lat, 4), round(min_lng, 4), round(max_lat, 4), round(max_lng, 4)],
                    'p': enc_list,
                })
            payload = {
                'meta': {
                    'source': 'OpenStreetMap (osm.fr/Geofabrik Japan)',
                    'lineCount': len(lines_out),
                    'operatorCount': len(ops_seen),
                    'stationCount': len(grouped_stations),
                },
                'operators': sorted(ops_seen),
                'lines': lines_out,
            }
            return payload, total_pts, fuku_pts, kept_names

        all_rail_payload, tot_pts, fuku_pts, kept_names = build_all_rail_with_eps(0.000025)
        raw_rail_bytes = json.dumps(all_rail_payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        if len(raw_rail_bytes) > 3.2 * 1024 * 1024:
            print(f'  Payload {len(raw_rail_bytes)/1024:.1f} KB > 3.2 MB; tightening eps to 0.000035 (~3.8m)...')
            all_rail_payload, tot_pts, fuku_pts, kept_names = build_all_rail_with_eps(0.000035)
            raw_rail_bytes = json.dumps(all_rail_payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        if len(raw_rail_bytes) > 3.5 * 1024 * 1024:
            print(f'  Payload {len(raw_rail_bytes)/1024:.1f} KB > 3.5 MB; tightening eps to 0.000045 (~5.0m)...')
            all_rail_payload, tot_pts, fuku_pts, kept_names = build_all_rail_with_eps(0.000045)
            raw_rail_bytes = json.dumps(all_rail_payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')

        with open(OUT_ALL_RAIL, 'wb') as f:
            f.write(raw_rail_bytes)
        gz_rail = len(gzip.compress(raw_rail_bytes, 9))
        cat_counts = collections.Counter(l['c'] for l in all_rail_payload['lines'])
        print(f'  All OSM Rail Lines: {len(all_rail_payload["lines"]):,} lines, {len(all_rail_payload["operators"]):,} ops, {tot_pts:,} pts -> {dict(cat_counts)}')
        print(f'  Fukuchiyama Line  : {fuku_pts:,} curve vertices')
        print(f'  Wrote {OUT_ALL_RAIL}: {len(raw_rail_bytes)/1024:.1f} KB (gzip {gz_rail/1024:.1f} KB)')

        # Build compact stations payload (sync line names against kept lines)
        st_ops_list, st_ops_idx = [], {}
        st_lns_list, st_lns_idx = [], {}
        st_compact = []
        for gs in grouped_stations:
            l_idx = []
            for ln in gs['lines']:
                if ln not in kept_names:
                    continue
                if ln not in st_lns_idx:
                    st_lns_idx[ln] = len(st_lns_list)
                    st_lns_list.append(ln)
                l_idx.append(st_lns_idx[ln])
            o_idx = []
            for op in gs['ops']:
                if op not in st_ops_idx:
                    st_ops_idx[op] = len(st_ops_list)
                    st_ops_list.append(op)
                o_idx.append(st_ops_idx[op])
            row = [gs['n'], gs['lat'], gs['lng'], l_idx, o_idx, CAT_PRIORITY.index(gs['cat'])]
            if gs['en']:
                row.append(gs['en'])
            st_compact.append(row)

        all_st_payload = {'o': st_ops_list, 'l': st_lns_list, 'c': CAT_PRIORITY, 's': st_compact}
        raw_st_bytes = json.dumps(all_st_payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        with open(OUT_ALL_STATIONS, 'wb') as f:
            f.write(raw_st_bytes)
        print(f'  Wrote {OUT_ALL_STATIONS}: {len(raw_st_bytes)/1024:.1f} KB (gzip {len(gzip.compress(raw_st_bytes, 9))/1024:.1f} KB)')
        if '--all-rail-only' in sys.argv:
            print(f'\nSkipping Steps 5/6 (--all-rail-only). Elapsed: {time.time() - t_start:.1f}s')
            return

    print('\n=== 5. Building Curated OSM Shinkansen / Urban / Limited Express (jp-rail-geo.json) ===')
    line_stations = shk_def_pts
    urban_stops = load_curated_stop_dict('URBAN_RAIL_STOPS')
    lex_stops = load_curated_stop_dict('LIMITED_EXPRESS_STOPS')
    bus_stops_list = load_highway_bus_stops()

    URBAN_SPECS = {
        'YAMANOTE': [(['山手線'], ['山手線'], '東日本', None)],
        'OSAKA_LOOP': [(['大阪環状線'], ['大阪環状線'], '西日本', None)],
        'NARITA_EXP': [
            (['横須賀線', '東海道本線（横須賀線）', '東海道本線（品鶴線）', '東海道本線', '総武快速線', '総武本線', '総武線', '成田線', '成田空港線'], ['成田エクスプレス', '横須賀線', '総武快速線'], '東日本', (35.34, 35.82, 139.52, 140.43)),
        ],
        'KEISEI_SKYLINER': [
            (['京成本線', '京成成田空港線', '北総線', '成田スカイアクセス'], ['スカイライナー', '成田スカイアクセス', '京成本線', '北総線'], None, (35.70, 35.83, 139.76, 140.40)),
        ],
        'KEIKYU_AIR': [
            (['京浜急行電鉄本線', '京浜急行電鉄空港線', '京急本線', '空港線'], ['京急本線', '京急空港線'], '京浜急行', (35.53, 35.64, 139.70, 139.80)),
        ],
        'TOKYO_MONO': [(['東京モノレール'], ['東京モノレール'], None, None)],
        'HARUKA': [
            (['関西空港線'], ['関西空港線', 'はるか'], '西日本', None),
            (['阪和線', '梅田貨物線', '東海道本線', 'JR京都線', '大阪環状線'], ['はるか'], '西日本', (34.40, 35.02, 135.22, 135.78)),
        ],
        'NANKAI_RAPIT': [
            (['南海本線', '南海電気鉄道空港線', '空港線'], ['南海本線', '南海空港線', 'ラピート'], '南海', (34.40, 34.67, 135.23, 135.51)),
            (['関西空港線', '空港線'], [], None, (34.40, 34.445, 135.23, 135.31)),
        ],
        'OSAKA_MONO': [(['大阪モノレール本線'], ['大阪モノレール本線'], None, None)],
        'KOBE_PORTLINER': [(['ポートライナー'], ['ポートライナー'], None, None)],
        'SAPPORO_RAPID': [
            (['千歳線'], ['千歳線', 'エアポート'], '北海道', (42.75, 43.09, 141.32, 141.72)),
            (['函館本線'], ['函館本線'], '北海道', (43.060, 43.075, 141.340, 141.380)),
        ],
        'SENDAI_AIR': [
            (['東北本線'], [], '東日本', (38.16, 38.27, 140.86, 140.90)),
            (['仙台空港線'], ['仙台空港'], None, None),
        ],
        'MEITETSU_AIR': [(['常滑線', '空港線', '名鉄名古屋本線'], ['常滑線', '空港線'], '名古屋鉄道', (34.84, 35.19, 136.79, 136.93))],
        'FUKUOKA_AIR': [(['地下鉄空港線', '空港線'], ['空港線'], '福岡市', (33.57, 33.61, 130.32, 130.46))],
        'MIYAZAKI_AIR': [
            (['日豊本線', '日南線', '宮崎空港線'], ['宮崎空港線', '日南線'], '九州', (31.86, 31.93, 131.41, 131.45)),
        ],
        'YUI_RAIL': [(['沖縄都市モノレール', 'ゆいレール'], ['ゆいレール', '沖縄都市モノレール'], None, None)],
    }

    # Routing-only waypoints (real track the express runs along but does not stop at), so the
    # OSM graph router cannot take a parallel / shorter alternative corridor between two stops.
    URBAN_ROUTE_PTS = {
        'NARITA_EXP': [
            [35.35333, 139.5314],   # 大船
            [35.40084, 139.53468],  # 戸塚
            [35.46579, 139.62173],  # 横浜
            [35.57549, 139.66134],  # 武蔵小杉
            [35.62846, 139.73908],  # 品川
            [35.68061, 139.76644],  # 東京
            [35.69653, 139.8145],   # 錦糸町
            [35.70183, 139.98496],  # 船橋
            [35.61292, 140.11335],  # 千葉
            [35.66303, 140.1656],   # 四街道
            [35.70965, 140.2261],   # 佐倉
            [35.77792, 140.31405],  # 成田
            [35.77323, 140.38728],  # 空港第2ビル
            [35.76525, 140.38597],  # 成田空港
        ],
    }

    URBAN_BRANCH_SPURS = {
        'NARITA_EXP': (
            [(['湘南新宿ライン', '山手線', '埼京線', '山手貨物線'], ['成田エクスプレス', '湘南新宿ライン', '山手線'], '東日本', (35.615, 35.700, 139.695, 139.745))],
            [
                [35.69033, 139.69978],  # 新宿
                [35.65871, 139.70164],  # 渋谷
                [35.61939, 139.72849],  # 大崎
                [35.62846, 139.73908],  # 品川
            ],
        ),
    }

    LEX_SPECS = {
        'lex_thunderbird': [
            (['東海道本線', 'JR京都線', '湖西線', '北陸本線'], ['サンダーバード'], '西日本', (34.68, 35.67, 135.48, 136.20)),
        ],
        'lex_azusa': [
            (['中央本線', '中央東線', '篠ノ井線'], ['あずさ'], '東日本', (35.58, 36.27, 137.90, 139.73)),
        ],
        'lex_odoriko': [
            (['東海道本線', '東海道線', '伊東線'], ['踊り子'], '東日本', (34.95, 35.70, 139.06, 139.79)),
            (['伊豆急行'], ['伊豆急行'], '伊豆急行', None),
        ],
        'lex_kuroshio': [
            (['東海道本線', '梅田貨物線', 'おおさか東線', '大阪環状線', '阪和線', '紀勢本線', 'きのくに線'], ['くろしお'], '西日本', (33.42, 34.76, 135.10, 136.02)),
            ([], ['はるか'], '西日本', (34.64, 34.76, 135.45, 135.53)),
        ],
        'lex_yakumo': [
            (['山陽本線', '伯備線', '山陰本線'], ['やくも'], '西日本', (34.55, 35.50, 132.70, 133.95)),
        ],
        'lex_hokuto': [
            (['函館本線', '藤城線', '室蘭本線', '千歳線'], ['北斗'], '北海道', (41.73, 43.10, 140.20, 141.78)),
            ([], ['函館本線'], '北海道', (41.88, 42.02, 140.60, 140.75)),
        ],
        'lex_sonic': [
            (['鹿児島本線', '日豊本線'], ['ソニック'], '九州', (33.20, 33.96, 130.40, 131.65)),
        ],
        'lex_yufuin': [
            (['鹿児島本線', '久大本線', 'ゆふ高原線', '日豊本線'], ['ゆふいんの森', '久大本線'], '九州', (33.14, 33.62, 130.40, 131.66)),
        ],
    }

    rail_geo = {'shinkansen': {}, 'urban': {}, 'limited_express': {}, 'highway_buses': {}}

    for code, _specs in SHINKANSEN_SPECS:
        segs = shk_chains_by_code.get(code, [])
        raw_shk = shk_raw_by_code.get(code, [])
        spts = line_stations.get(code, [])
        cont, fb_legs = route_corridor_via_osm_graph(raw_shk, spts, rdp_eps=0.00003, include_terminals=True, bridge_km=1.0, snap_km=3.0)
        if len(cont) < 2:
            cont = order_continuous_along_stations([rdp(c, 0.00015) for c in shk_stitched_by_code.get(code, []) if len(c) >= 2], spts)
        if len(cont) >= 2 and fb_legs == 0:
            enc = encode_polyline(cont, 1e5)
            rail_geo['shinkansen'][code] = {'p': [enc], 'cp': enc}
        else:
            rail_geo['shinkansen'][code] = {
                'p': [encode_polyline(s, 1e5) for s in segs],
                'cp': encode_polyline(cont, 1e5) if cont else '',
            }
        print(f'  Shinkansen {code:12s}: out_segs={len(rail_geo["shinkansen"][code]["p"]):3d}, cont={len(cont):4d} pts (fbLegs={fb_legs})')

    def extend_terminals(cont, spts, max_km=0.4):
        """Close short gaps (<400 m) between a routed polyline end and its terminal station
        (OSM track ways often end at the platform edge, not the station centroid)."""
        if len(cont) < 2 or len(spts) < 2:
            return cont
        cont = list(cont)
        a, b = tuple(spts[0][:2]), tuple(spts[-1][:2])
        if haversine_km(cont[0], a) > haversine_km(cont[-1], a):
            a, b = b, a
        if 0.02 < haversine_km(cont[0], a) <= max_km:
            cont.insert(0, a)
        if 0.02 < haversine_km(cont[-1], b) <= max_km:
            cont.append(b)
        return cont

    for code, specs in URBAN_SPECS.items():
        raw = match_rail_ways(specs)
        spts = URBAN_ROUTE_PTS.get(code) or urban_stops.get(code, [])
        cont, fb_legs = route_corridor_via_osm_graph(raw, spts, rdp_eps=0.00003, include_terminals=False, bridge_km=0.45, snap_km=2.0)
        if code not in ('YAMANOTE', 'OSAKA_LOOP'):
            cont = extend_terminals(cont, urban_stops.get(code, []))
        if len(cont) >= 2:
            enc = encode_polyline(cont, 1e5)
            p_encs = [enc]
            if code in URBAN_BRANCH_SPURS:
                b_specs, b_pts = URBAN_BRANCH_SPURS[code]
                b_raw = match_rail_ways(b_specs)
                b_cont, b_fb = route_corridor_via_osm_graph(b_raw, b_pts, rdp_eps=0.00003, include_terminals=False, bridge_km=0.45, snap_km=2.0)
                b_cont = extend_terminals(b_cont, b_pts)
                if len(b_cont) >= 2:
                    p_encs.append(encode_polyline(b_cont, 1e5))
                print(f'  UrbanSpur  {code:13s}: cont={len(b_cont):4d} pts (fbLegs={b_fb}/{max(1, len(b_pts) - 1)})')
            rail_geo['urban'][code] = {'p': p_encs, 'cp': enc}
            print(f'  Urban      {code:13s}: cont={len(cont):4d} pts (fbLegs={fb_legs}/{max(1, len(spts) - 1)})')
        else:
            stitched = fast_stitch(raw, prec=6)
            segs = [s for s in (rdp(c, 0.00002) for c in stitched if len(c) >= 2) if len(s) >= 2]
            rail_geo['urban'][code] = {'p': [encode_polyline(s, 1e5) for s in segs], 'cp': ''}
            print(f'  Urban      {code:13s}: fallback chains={len(segs):3d}')

    for code, specs in LEX_SPECS.items():
        raw = match_rail_ways(specs)
        spts = lex_stops.get(code, [])
        cont, fb_legs = route_corridor_via_osm_graph(raw, spts, rdp_eps=0.00003, include_terminals=False, bridge_km=1.6, snap_km=4.0)
        cont = extend_terminals(cont, spts)
        if len(cont) >= 2:
            enc = encode_polyline(cont, 1e5)
            rail_geo['limited_express'][code] = {'p': [enc], 'cp': enc}
            km_cont = sum(haversine_km(cont[i - 1], cont[i]) for i in range(1, len(cont)))
            max_lat = max(p[0] for p in cont)
            print(f'  LimExp     {code:15s}: cont={len(cont):4d} pts, {km_cont:5.1f} km, maxLat={max_lat:.4f} (fbLegs={fb_legs}/{max(1, len(spts) - 1)})')
        else:
            stitched = fast_stitch(raw, prec=6)
            segs = [s for s in (rdp(c, 0.00003) for c in stitched if len(c) >= 2) if len(s) >= 2]
            rail_geo['limited_express'][code] = {'p': [encode_polyline(s, 1e5) for s in segs], 'cp': ''}
            print(f'  LimExp     {code:15s}: fallback chains={len(segs):3d}')

    print('\n=== 6. Reading OSM Highways & Bridges -> All 55 Expressways (jp-expressways-geo.json) ===')
    seen_hw = set()
    hw_ways = []
    bus_link_segs = []
    bus_primary_segs = []
    seen_bus_hw = set()
    for r in REGIONS:
        gpath = os.path.join(OSM_DIR, f'{r}-hw.geojsonseq')
        if not os.path.exists(gpath):
            continue
        with open(gpath, encoding='utf-8') as fp:
            for line in fp:
                s = line.lstrip('\x1e').strip()
                if not s:
                    continue
                feat = json.loads(s)
                fid = feat.get('id', '')
                if not fid.startswith('w') or fid in seen_hw:
                    continue
                geom = feat.get('geometry') or {}
                gtype = geom.get('type')
                if gtype not in ('LineString', 'MultiLineString'):
                    continue
                props = feat.get('properties') or {}
                hw_cls = props.get('highway')
                if hw_cls in ('motorway_link', 'trunk_link', 'primary', 'primary_link'):
                    if fid not in seen_bus_hw:
                        seen_bus_hw.add(fid)
                        bseqs = [geom['coordinates']] if gtype == 'LineString' else geom['coordinates']
                        bsegs = [[[pt[1], pt[0]] for pt in seq] for seq in bseqs if len(seq) >= 2]
                        if bsegs:
                            if hw_cls in ('motorway_link', 'trunk_link'):
                                bus_link_segs.extend(bsegs)
                            else:
                                bus_primary_segs.extend(bsegs)
                    continue
                if hw_cls not in ('motorway', 'trunk'):
                    continue
                seen_hw.add(fid)

                r_entries = hw_way_rels.get(fid, [])
                refs = set()
                for src_ref in (props.get('ref'), *(rt.get('ref') for _p, rt in r_entries)):
                    if not src_ref:
                        continue
                    for tok in re.split(r'[;/,\s]+', str(src_ref).strip()):
                        if tok:
                            refs.add(tok.upper())
                names = []
                for nm in (
                    props.get('name'),
                    props.get('name:ja'),
                    props.get('bridge:name'),
                    props.get('bridge:name:ja'),
                    props.get('tunnel:name'),
                    props.get('tunnel:name:ja'),
                    *(rt.get('name') for _p, rt in r_entries),
                ):
                    if nm and nm not in names:
                        names.append(nm)
                is_bridge = bool(props.get('bridge') and props.get('bridge') != 'no')
                is_tunnel = bool(props.get('tunnel') and props.get('tunnel') != 'no')
                seqs = [geom['coordinates']] if gtype == 'LineString' else geom['coordinates']
                segs = [[[pt[1], pt[0]] for pt in seq] for seq in seqs if len(seq) >= 2]
                if segs:
                    hw_ways.append({'refs': refs, 'names': names, 'is_bridge': is_bridge, 'is_tunnel': is_tunnel, 'segs': segs})

    # Also ingest non-trunk bridges for Tsunoshima Bridge & Irabu Bridge
    for bfile in ('chugoku-bridges.geojsonseq', 'kyushu-bridges.geojsonseq'):
        bpath = os.path.join(OSM_DIR, bfile)
        if not os.path.exists(bpath):
            continue
        with open(bpath, encoding='utf-8') as fp:
            for line in fp:
                s = line.lstrip('\x1e').strip()
                if not s:
                    continue
                feat = json.loads(s)
                fid = feat.get('id', '')
                if not fid.startswith('w') or fid in seen_hw:
                    continue
                geom = feat.get('geometry') or {}
                gtype = geom.get('type')
                if gtype not in ('LineString', 'MultiLineString'):
                    continue
                props = feat.get('properties') or {}
                names = [
                    nm for nm in (
                        props.get('name'),
                        props.get('name:ja'),
                        props.get('bridge:name'),
                        props.get('bridge:name:ja'),
                    ) if nm
                ]
                hw_val = props.get('highway')
                if hw_val not in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified') and not any(
                    k in nm for nm in names for k in ('角島大橋', '伊良部大橋')
                ):
                    continue
                seen_hw.add(fid)
                seqs = [geom['coordinates']] if gtype == 'LineString' else geom['coordinates']
                segs = [[[pt[1], pt[0]] for pt in seq] for seq in seqs if len(seq) >= 2]
                if segs:
                    hw_ways.append({'refs': set(), 'names': names, 'is_bridge': True, 'is_tunnel': False, 'segs': segs})

    print(f'  Unique OSM motorway/trunk/bridge ways: {len(hw_ways):,} (bus links={len(bus_link_segs):,}, primary={len(bus_primary_segs):,})')

    print('\n=== 6b. Routing 16 Highway Express Bus Corridors via OSM Highway Graph ===')
    for binfo in bus_stops_list:
        bid = binfo['id']
        bpts = binfo['stops']
        bbox_pts = binfo.get('bbox_pts', bpts)
        bus_segs = []
        for hw in hw_ways:
            for seg in hw['segs']:
                pm = seg[len(seg) // 2]
                if point_near_polyline_bbox(pm[0], pm[1], bbox_pts, pad=0.45):
                    bus_segs.append(seg)
        for seg in bus_link_segs:
            pm = seg[len(seg) // 2]
            if point_near_polyline_bbox(pm[0], pm[1], bbox_pts, pad=0.45):
                bus_segs.append(seg)
        for seg in bus_primary_segs:
            pm = seg[len(seg) // 2]
            if any(abs(pm[0] - sp[0]) <= 0.12 and abs(pm[1] - sp[1]) <= 0.14 for sp in bpts):
                bus_segs.append(seg)
        cont, fb_legs = route_corridor_via_osm_graph(bus_segs, bpts, rdp_eps=0.00018, include_terminals=True, bridge_km=1.4, snap_km=8.0, cross_link_km=0.12)
        if len(cont) >= 2:
            rail_geo['highway_buses'][bid] = {'cp': encode_polyline(cont, 1e5)}
        km_bus = sum(haversine_km(cont[i - 1], cont[i]) for i in range(1, len(cont))) if len(cont) >= 2 else 0.0
        print(f'  Bus {bid:22s}: {len(cont):4d} pts, {km_bus:5.1f} km (fbLegs={fb_legs}/{max(1, len(bpts) - 1)})')

    raw_curated_rail = json.dumps(rail_geo, separators=(',', ':')).encode('utf-8')
    with open(OUT_RAIL, 'wb') as f:
        f.write(raw_curated_rail)
    print(f'  Wrote {OUT_RAIL}: {len(raw_curated_rail)/1024:.1f} KB (gzip {len(gzip.compress(raw_curated_rail, 9))/1024:.1f} KB)')
    if '--rail-geo-only' in sys.argv:
        print(f'\n--rail-geo-only done cleanly in {time.time() - t_start:.1f}s')
        return

    EXP_KEYWORDS = {
        'e1_tomei': (['E1'], ['東名高速'], 0.25),
        'e1a_shintomei': (['E1A'], ['新東名'], 0.25),
        'e1_meishin': (['E1'], ['名神'], 0.25),
        'e1a_shinmeishin': (['E1A'], ['新名神'], 0.25),
        'e2_sanyo': (['E2'], ['山陽自動車道'], 0.25),
        'e2a_chugoku': (['E2A'], ['中国自動車道'], 0.25),
        'e3_kyushu': (['E3'], ['九州自動車道'], 0.25),
        'e4_tohoku': (['E4'], ['東北自動車道'], 0.28),
        'e5_doo': (['E5'], ['道央自動車道'], 0.30),
        'e6_joban': (['E6'], ['常磐自動車道'], 0.25),
        'e8_hokuriku': (['E8'], ['北陸自動車道'], 0.25),
        'e17_kanetsu': (['E17'], ['関越自動車道'], 0.25),
        'e19_chuo': (['E19', 'E20'], ['中央自動車道'], 0.25),
        'e27_maizuru': (['E27'], ['舞鶴若狭'], 0.25),
        'e28_kobe_awaji': (['E28'], ['神戸淡路鳴門'], 0.25),
        'e30_setochuo': (['E30'], ['瀬戸中央'], 0.20),
        'e76_shimanami': (['E76'], ['西瀬戸自動車道', 'しまなみ'], 0.20),
        'e32_takamatsu': (['E11', 'E32', 'E56'], ['高松自動車道', '徳島自動車道', '高知自動車道', '松山自動車道'], 0.35),
        'e58_okinawa': (['E58'], ['沖縄自動車道'], 0.25),
        'e34_oita': (['E34'], ['長崎自動車道', '大分自動車道'], 0.30),
        'e51_higashikanto': (['E51'], ['東関東自動車道'], 0.25),
        'e38_doto': (['E38'], ['道東自動車道'], 0.35),
        'shuto_c1': (['C1'], ['首都高速都心環状線'], 0.12),
        'shuto_b': (['B'], ['首都高速湾岸線', '東京湾岸道路'], 0.15),
        'hanshin_1': (['1'], ['阪神高速1号環状線'], 0.10),
        'nagoya_c1': (['R'], ['名古屋高速都心環状線'], 0.10),
        'fukuoka_exp': (['C'], ['福岡高速環状線', '福岡高速'], 0.12),
        'aqualine': (['CA'], ['東京湾アクアライン'], 0.12),
        'akashi_bridge': (['E28'], ['明石海峡大橋'], 0.08),
        'seto_ohashi': (['E30'], ['瀬戸大橋', '児島・坂出ルート'], 0.08),
        'rainbow_bridge': (['11'], ['レインボーブリッジ'], 0.06),
        'yokohama_bay': (['B'], ['横浜ベイブリッジ'], 0.06),
        'kanmon_bridge': (['E2A'], ['関門橋'], 0.06),
        'kansai_bridge': (['E71'], ['関西国際空港連絡橋', 'スカイゲートブリッジ'], 0.08),
        'tsunoshima_bridge': (['県276', '276'], ['角島大橋'], 0.06),
        'irabu_bridge': (['県252', '252'], ['伊良部大橋'], 0.06),
        'yamate_tunnel': (['C2'], ['山手トンネル'], 0.10),
        'kanetsu_tunnel': (['E17'], ['関越トンネル'], 0.08),
        'hida_tunnel': (['E41'], ['飛驒トンネル', '飛騨トンネル'], 0.08),
        'ex_keno': (['C4'], ['首都圏中央連絡自動車道', '圏央道'], 0.25),
        'ex_gaikan': (['C3'], ['東京外環自動車道'], 0.18),
        'ex_joshinetsu': (['E18'], ['上信越自動車道'], 0.25),
        'ex_tokaihokuriku': (['E41'], ['東海北陸自動車道'], 0.25),
        'ex_isewangan': (['E1A'], ['伊勢湾岸'], 0.18),
        'ex_banetsu': (['E49'], ['磐越自動車道'], 0.25),
        'ex_sasson': (['E5A'], ['札樽自動車道', '後志自動車道'], 0.25),
        'ex_hanwa': (['E42'], ['阪和自動車道', '紀勢自動車道', '湯浅御坊道路'], 0.30),
        'ex_sanin_yonago': (['E73'], ['岡山自動車道', '米子自動車道'], 0.25),
        'ex_higashikyushu': (['E10'], ['東九州自動車道'], 0.35),
        'ex_kyushu_chuo': (['E77'], ['九州中央自動車道'], 0.25),
        'br_shin_onomichi': (['E76'], ['多々羅大橋'], 0.06),
        'br_kurushima': (['E76'], ['来島海峡大橋'], 0.06),
        'tn_ena': (['E19'], ['恵那山トンネル'], 0.08),
        'tn_tokyoport': (['357', 'R357'], ['東京港トンネル'], 0.08),
    }

    corridors = load_all_expressways()
    exp_geo = {}
    for cor in corridors:
        eid = cor['id']
        if eid == 'seikan_tunnel':
            # Seikan Tunnel is railway in OSM!
            raw = match_rail_ways([(['青函トンネル', '北海道新幹線'], ['北海道新幹線'], None, (41.15, 41.55, 140.30, 140.55))])
            stitched = fast_stitch(raw, prec=6)
            segs = [rdp(c, 0.00004) for c in stitched if len(c) >= 2]
            exp_geo[eid] = {'p': [encode_polyline(s, 1e5) for s in segs]}
            print(f'  {eid:18s}: {len(segs):3d} chains, {sum(len(s) for s in segs):5d} pts (rail tunnel)')
            continue

        refs_want, name_kws, pad = EXP_KEYWORDS.get(eid, ([cor['routeCode']], [], 0.15))
        refs_set = set(r.upper() for r in refs_want if r)
        matched_segs = []
        pts = cor['coords']
        for hw in hw_ways:
            # Prefer name match if specific bridge/tunnel/highway name keyword matches
            n_match = any(any(nk in hn for nk in name_kws) for hn in hw['names']) if name_kws else False
            r_match = bool(hw['refs'] & refs_set) if refs_set else False
            # For local bridges/tunnels with name keywords, require name match OR very tight bbox
            if cor['cat'] in ('bridge', 'tunnel') and name_kws:
                if not n_match:
                    continue
            elif not (n_match or r_match):
                continue

            for seg in hw['segs']:
                mid = seg[len(seg) // 2]
                if point_near_polyline_bbox(mid[0], mid[1], pts, pad=pad):
                    matched_segs.append(seg)

        if not matched_segs and cor['cat'] in ('bridge', 'tunnel'):
            pad_fb = 0.025
            for hw in hw_ways:
                bt_ok = hw['is_bridge'] if cor['cat'] == 'bridge' else hw['is_tunnel']
                if not bt_ok:
                    continue
                if refs_set and not (hw['refs'] & refs_set):
                    continue
                for seg in hw['segs']:
                    mid = seg[len(seg) // 2]
                    if point_near_polyline_bbox(mid[0], mid[1], pts, pad=pad_fb):
                        matched_segs.append(seg)

        if matched_segs:
            stitched = fast_stitch(matched_segs, prec=6)
            eps = 0.00002 if cor['cat'] in ('bridge', 'tunnel', 'urban_exp') else 0.00004
            segs = [rdp(c, eps) for c in stitched if len(c) >= 2]
            segs = [s for s in segs if len(s) >= 2]
            if segs:
                exp_geo[eid] = {'p': [encode_polyline(s, 1e5) for s in segs]}
                print(f'  {eid:18s}: {len(segs):3d} chains, {sum(len(s) for s in segs):5d} pts')
                continue
        print(f'  {eid:18s}: (fallback to corridor coords)')

    raw_exp = json.dumps(exp_geo, separators=(',', ':')).encode('utf-8')
    with open(OUT_EXP, 'wb') as f:
        f.write(raw_exp)
    print(f'  Wrote {OUT_EXP}: {len(raw_exp)/1024:.1f} KB (gzip {len(gzip.compress(raw_exp, 9))/1024:.1f} KB)')
    print(f'\nTotal elapsed: {time.time() - t_start:.1f}s')


if __name__ == '__main__':
    main()
