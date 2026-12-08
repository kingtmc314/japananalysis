#!/usr/bin/env python3
"""
Build 6 nationwide OSM Japan Commercial & Hospitality JSON datasets into public/data/:
1. public/data/jp-malls.json         (shopping_malls)
2. public/data/jp-hotels.json        (hotels_stays)
3. public/data/jp-konbini.json       (convenience_stores)
4. public/data/jp-restaurants.json   (restaurants_dining)
5. public/data/jp-cafes.json         (cafes_sweets)
6. public/data/jp-super-drugs.json   (supermarkets_drugs)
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

# ---------------------------------------------------------------------------
# Lookup / Normalization Tables
# ---------------------------------------------------------------------------

MALL_TYPES = [
    '購物中心/商場',
    '百貨公司',
    'Outlet 暢貨中心',
    '大型電器量販',
    '唐吉訶德/綜合量販',
    '車站商場/地下街',
]

MALL_BRANDS = [
    (r'イオンモール|aeon mall|イオンタウン|aeon town|イオンスタイル|aeon style', 'AEON Mall / イオン'),
    (r'ららぽーと|lalaport|三井ショッピング', 'ららぽーと (LaLaport)'),
    (r'プレミアム・?アウトレット|premium outlet', 'Premium Outlets'),
    (r'三井アウトレット|mitsui outlet', '三井 Outlet Park'),
    (r'ルミネ|lumine', 'LUMINE ルミネ'),
    (r'アトレ|atre', 'atré アトレ'),
    (r'パルコ|parco', 'PARCO パルコ'),
    (r'マルイ|丸井|0101', '丸井 0101 (MARUI)'),
    (r'高島屋|takashimaya', '高島屋 (Takashimaya)'),
    (r'伊勢丹|isetan', '伊勢丹 (Isetan)'),
    (r'三越|mitsukoshi', '三越 (Mitsukoshi)'),
    (r'阪急百貨|hankyu', '阪急百貨'),
    (r'阪神百貨|hanshin', '阪神百貨'),
    (r'大丸|daimaru', '大丸百貨 (Daimaru)'),
    (r'松坂屋|matsuzakaya', '松坂屋'),
    (r'そごう|sogo', 'SOGO そごう'),
    (r'西武|seibu', '西武百貨 (SEIBU)'),
    (r'東武百貨|東武', '東武百貨 (TOBU)'),
    (r'小田急百貨|odakyu', '小田急百貨'),
    (r'京王百貨|keio dept', '京王百貨'),
    (r'東急|shibuya|ヒカリエ|hikarie|スクランブルスクエア', '東急 / 澀谷商場'),
    (r'アリオ|ario|グランツリー', 'Ario アリオ'),
    (r'ドン・?キホーテ|megaドン|don quijote|donki', 'ドン・キホーテ (Don Quijote)'),
    (r'ヨドバシ|yodobashi', 'Yodobashi ヨドバシ'),
    (r'ビックカメラ|bic ?camera', 'BicCamera ビックカメラ'),
    (r'ヤマダ|yamada|labi', 'YAMADA ヤマダ電機'),
    (r'エディオン|edion', 'EDION エディオン'),
    (r'ケーズ|ksdenki|上新|joshin|ノジマ|nojima|コジマ|kojima', '日本家電量販'),
    (r'コストコ|costco', 'Costco 好市多'),
    (r'ikea|イケア', 'IKEA 宜家家居'),
    (r'ロフト|loft|ハンズ|hands|無印良品|muji|ニトリ|nitori|ユニクロ|uniqlo', 'LOFT / HANDS / 無印・Nitori'),
]
MALL_NAME_KW = re.compile(
    r'イオンモール|イオンタウン|ららぽーと|アリオ|ルミネ|アトレ|パルコ|マルイ|丸井|高島屋|伊勢丹|三越|'
    r'阪急|阪神|大丸|松坂屋|そごう|西武|東武|小田急|京王|東急|ヒカリエ|ミヤシタ|スカイツリータウン|'
    r'アウトレット|ヨドバシ|ビックカメラ|ドン・?キホーテ|コストコ|イケア|ラゾーナ|テラスモール|'
    r'グランフロント|ルクア|あべのハルカス|キャナルシティ|エキスポシティ|百貨店|モール|ショッピング|地下街|'
    r'エスパル|ミロード|シャポー|テルミナ|ペリエ|ジョイナス|ポルタ|アミュプラザ|ekie|さんすて|キューズモール',
    re.I,
)
ELEC_DISC_BIG_KW = re.compile(
    r'ヨドバシ|ビックカメラ|ヤマダ|エディオン|ケーズ|上新|ノジマ|コジマ|ドン・?キホーテ|megaドン|'
    r'コストコ|ikea|イケア|ロフト|ハンズ|無印|ニトリ|ワークマン|トライアル|カインズ|コーナン|ビバホーム',
    re.I,
)

HOTEL_TYPES = [
    '酒店 / 飯店',
    '商務酒店',
    '溫泉旅館 / 旅館',
    '度假村 / Resort',
    '青年旅舍 / Hostel',
    '民宿 / Guest House',
    '公寓式酒店',
]

HOTEL_BRANDS = [
    (r'apa|アパホテル', 'APA ホテル'),
    (r'東横inn|東横イン|toyoko', '東横INN'),
    (r'ルートイン|route ?inn', 'Route Inn ルートイン'),
    (r'ドーミーイン|dormy ?inn|野乃|la vista', 'Dormy Inn / 野乃'),
    (r'スーパーホテル|super ?hotel', 'Super Hotel スーパーホテル'),
    (r'ダイワロイネット|daiwa roynet', 'Daiwa Roynet'),
    (r'プリンスホテル|prince hotel', 'Prince Hotels プリンス'),
    (r'東急|tokyu stay|excel hotel|stream', 'Tokyu Hotels 東急'),
    (r'三井ガーデン|mitsui garden', '三井花園飯店'),
    (r'星野リゾート|hoshino|界 |星のや|omo\d', '星野集團 Hoshino / OMO'),
    (r'コンフォート|comfort', 'Comfort Hotel コンフォート'),
    (r'リッチモンド|richmond', 'Richmond Hotel'),
    (r'マイステイズ|mystays|フレックステイ', 'MYSTAYS マイステイズ'),
    (r'リブマックス|livemax', 'LiVEMAX リブマックス'),
    (r'相鉄フレッサ|fresa ?inn|サンルート|sunroute', '相鉄フレッサイン'),
    (r'京王プレッソ|keio', '京王飯店 / Presso Inn'),
    (r'日航|nikko|オークラ|okura|jal ?city', 'Okura / Nikko ホテル日航'),
    (r'ヒルトン|hilton|コンラッド|doubletree', 'Hilton ヒルトン'),
    (r'マリオット|marriott|シェラトン|sheraton|ウェスティン|westin|リッツ|courtyard|aloft|moxy', 'Marriott 萬豪集團'),
    (r'ハイアット|hyatt', 'Hyatt 凱悅集團'),
    (r'ihg|anaクラウン|crowne|intercontinental|holiday ?inn|indigo', 'IHG / ANA Crowne'),
    (r'大江戸温泉|湯快|伊東園', '大江戸温泉 / 湯快 / 伊東園'),
    (r'ベッセル|vessel|カンデオ|candeo|レム|remm|ヴィアイン|via ?inn', 'Candeo / Vessel / remm'),
    (r'スマイル|smile ?hotel|ワシントン|washington|グレイスリー|gracery', '連鎖商務酒店'),
]

KONBINI_BRANDS = [
    'セブン-イレブン (7-Eleven)',
    'ファミリーマート (FamilyMart)',
    'ローソン (Lawson)',
    'ローソンストア100',
    'ナチュラルローソン',
    'ミニストップ (Ministop)',
    'デイリーヤマザキ',
    'セイコーマート (Seicomart)',
    'NewDays',
    'ポプラ (Poplar)',
    'KIOSK / 駅売店',
    '地方便利店',
]

KONBINI_RULES = [
    (0, r'7-?eleven|セブン-?イレブン|セブンイレブン|seven-?eleven', r'^(セブン-?イレブン|seven-?eleven|7-?eleven)\s*'),
    (3, r'ローソンストア100|lawson store ?100', r'^(ローソンストア100|lawson store ?100)\s*'),
    (4, r'ナチュラルローソン|natural lawson', r'^(ナチュラルローソン|natural lawson)\s*'),
    (2, r'ローソン|lawson', r'^(ローソン|lawson)\s*'),
    (1, r'ファミリーマート|family ?mart|ファミマ', r'^(ファミリーマート|family ?mart)\s*'),
    (5, r'ミニストップ|ministop', r'^(ミニストップ|ministop)\s*'),
    (6, r'デイリーヤマザキ|daily ?yamazaki|ニューヤマザキ', r'^(デイリーヤマザキ|ニューヤマザキデイリーストア|daily ?yamazaki)\s*'),
    (7, r'セイコーマート|seicomart|セコマ', r'^(セイコーマート|seicomart)\s*'),
    (8, r'newdays', r'^(newdays(\s*kiosk)?)\s*'),
    (9, r'ポプラ|poplar|生活彩家', r'^(ポプラ|poplar|生活彩家)\s*'),
    (10, r'kiosk|キヨスク|bellmart|ベルマート|アンスリー|アズナス|toks|ハート・?イン', r''),
]

REST_TYPES = ['餐廳', '速食/連鎖餐飲', '居酒屋', '美食街', '酒吧 / Pub']

CUISINE_LIST = [
    '拉麵',         # 0
    '壽司',         # 1
    '和食/日本料理',  # 2
    '居酒屋',       # 3
    '燒肉/牛排',     # 4
    '烏龍/蕎麥麵',   # 5
    '咖哩',         # 6
    '炸豬排/天婦羅', # 7
    '牛丼/丼飯',     # 8
    '大阪燒/章魚燒', # 9
    '燒鳥/串燒',     # 10
    '海鮮/刺身',     # 11
    '鰻魚/鍋物',     # 12
    '定食/食堂',     # 13
    '中華料理',     # 14
    '義式/披薩',     # 15
    '漢堡/美式',     # 16
    '法式/西餐',     # 17
    '韓式料理',     # 18
    '印度/南亞',     # 19
    '家庭餐廳',     # 20
    '綜合餐飲',     # 21
]

CUISINE_RULES = [
    (0, r'ramen|ラーメン|らーめん|中華そば|つけ麺|家系|二郎|一蘭|一風堂|天下一品|幸楽苑|日高屋|来来亭|スガキヤ|山岡家'),
    (1, r'sushi|寿司|すし|鮨|回転寿司|スシロー|くら寿司|はま寿司|かっぱ寿司|魚べい|がってん'),
    (8, r'gyudon|beef_bowl|牛丼|どんぶり|丼|吉野家|すき家|松屋|なか卯|天丼|てんや'),
    (5, r'udon|soba|noodle|うどん|そば|蕎麦|丸亀製麺|はなまる|ゆで太郎|小諸そば|富士そば'),
    (4, r'yakiniku|steak|bbq|grill|焼肉|ステーキ|ホルモン|ジンギスカン|牛角|叙々苑|きんぐ|いきなり'),
    (7, r'tonkatsu|tempura|fried|とんかつ|かつ|天ぷら|天麩羅|串カツ|かつや|和幸|まい泉|からあげ|から好し'),
    (6, r'curry|カレー|coco壱|ココイチ|スープカレー'),
    (9, r'okonomiyaki|takoyaki|monjayaki|お好み焼|たこ焼|もんじゃ|銀だこ'),
    (10, r'yakitori|kushikatsu|焼き鳥|焼鳥|串焼|鳥貴族'),
    (11, r'seafood|fish|oyster|kani|刺身|海鮮|魚介|磯丸|かに|ふぐ'),
    (12, r'unagi|hotpot|nabe|shabu|sukiyaki|うなぎ|鰻|鍋|しゃぶ|すき焼|もつ鍋|おでん|温野菜'),
    (13, r'teishoku|shokudo|bento|定食|食堂|やよい軒|大戸屋|宮本むなし'),
    (20, r'family|サイゼリヤ|ガスト|デニーズ|ロイヤルホスト|ジョナサン|ココス|びっくりドンキー|ジョイフル|バーミヤン|夢庵'),
    (3, r'izakaya|居酒屋|酒場|大衆酒場|養老乃瀧|和民|魚民|白木屋|笑笑|塚田農場|串カツ田中'),
    (14, r'chinese|gyoza|dumpling|dim_sum|中華|餃子|王将|タンメン|四川|上海|北京|台湾料理'),
    (15, r'italian|pizza|pasta|イタリア|ピザ|パスタ|ピッツァ|カプリチョーザ'),
    (16, r'burger|american|chicken|sandwich|ハンバーガー|マクドナルド|モス|ケンタッキー|kfc|フレッシュネス|ロッテリア|クアアイナ'),
    (17, r'french|bistro|european|spanish|german|洋食|フレンチ|ビストロ|スペイン|バル'),
    (18, r'korean|bibimbap|韓国|サムギョプサル|スンドゥブ'),
    (19, r'indian|nepalese|thai|vietnamese|asian|インド|ネパール|タイ料理|ベトナム|ナン'),
    (2, r'japanese|regional|kaiseki|kyoto|和食|割烹|料亭|懐石|日本料理|小料理|釜飯'),
]

REST_BRANDS = [
    '',  # 0 = independent
    'マクドナルド (McDonald\'s)', '吉野家', 'すき家', '松屋', 'モスバーガー', 'サイゼリヤ',
    'ガスト (Gusto)', 'デニーズ', 'ロイヤルホスト', 'ジョナサン', 'ココス (COCO\'S)',
    'スシロー (Sushiro)', 'くら寿司', 'はま寿司', 'かっぱ寿司', '丸亀製麺', 'はなまるうどん',
    'CoCo壱番屋', '餃子の王将', '大阪王将', 'バーミヤン', '日高屋', '幸楽苑',
    '一蘭', '一風堂', '天下一品', '鳥貴族', '串カツ田中', '磯丸水産',
    'やよい軒', '大戸屋', 'なか卯', 'かつや', '天丼てんや', 'びっくりドンキー',
    'KFC ケンタッキー', 'バーガーキング', 'ロッテリア', '牛角', '焼肉きんぐ',
    'しゃぶ葉 / 温野菜', 'サブウェイ / 築地銀だこ',
]

REST_BRAND_RULES = [
    (1, r'mcdonald|マクドナルド|マック'),
    (2, r'吉野家|yoshinoya'),
    (3, r'すき家|sukiya'),
    (4, r'松屋|matsuya'),
    (5, r'モスバーガー|mos ?burger'),
    (6, r'サイゼリヤ|saizeriya'),
    (7, r'ガスト|gusto'),
    (8, r'デニーズ|denny'),
    (9, r'ロイヤルホスト|royal ?host'),
    (10, r'ジョナサン|jonathan'),
    (11, r'ココス|coco\'?s'),
    (12, r'スシロー|sushiro'),
    (13, r'くら寿司|kura ?sushi'),
    (14, r'はま寿司|hama ?sushi'),
    (15, r'かっぱ寿司|kappa ?sushi'),
    (16, r'丸亀製麺|marugame'),
    (17, r'はなまるうどん|hanamaru'),
    (18, r'coco壱|カレーハウスcoco|ichibanya'),
    (19, r'餃子の王将'),
    (20, r'大阪王将'),
    (21, r'バーミヤン|bamiyan'),
    (22, r'日高屋|hidakaya'),
    (23, r'幸楽苑|kourakuen'),
    (24, r'一蘭|ichiran'),
    (25, r'一風堂|ippudo'),
    (26, r'天下一品|tenkaippin'),
    (27, r'鳥貴族|torikizoku'),
    (28, r'串カツ田中|kushikatsu tanaka'),
    (29, r'磯丸水産|isomaru'),
    (30, r'やよい軒|yayoiken'),
    (31, r'大戸屋|ootoya'),
    (32, r'なか卯|nakau'),
    (33, r'かつや|katsuya'),
    (34, r'てんや|tenya'),
    (35, r'びっくりドンキー|bikkuri'),
    (36, r'ケンタッキー|kentucky|kfc'),
    (37, r'バーガーキング|burger ?king'),
    (38, r'ロッテリア|lotteria|ゼッテリア'),
    (39, r'牛角|gyukaku'),
    (40, r'焼肉きんぐ|yakiniku king'),
    (41, r'しゃぶ葉|温野菜|onyasai|shabuyo'),
    (42, r'サブウェイ|subway|銀だこ|gindaco'),
]

CAFE_TYPES = ['咖啡廳 / 喫茶', '烘焙麵包店', '甜點 / 和菓子', '冰淇淋 / 飲料']

CAFE_BRANDS = [
    '',
    'Starbucks スターバックス', 'ドトール (Doutor)', 'コメダ珈琲店 (Komeda)',
    'タリーズ (Tully\'s)', 'サンマルクカフェ (Saint Marc)', '星乃珈琲店',
    '珈琲館', 'エクセルシオール', 'ベローチェ (Veloce)', 'PRONTO プロント',
    'Blue Bottle ブルーボトル', '上島珈琲店', 'ミスタードーナツ (Mister Donut)',
    'サーティワン (31 Baskin-Robbins)', 'シャトレーゼ (Chateraise)',
    '不二家 / 銀座コージーコーナー', 'ゴンチャ (Gong cha)', 'ルピシア / 抹茶スイーツ',
]

CAFE_BRAND_RULES = [
    (1, r'starbucks|スターバックス|スタバ'),
    (2, r'doutor|ドトール'),
    (3, r'komeda|コメダ'),
    (4, r'tully|タリーズ'),
    (5, r'saint marc|サンマルク'),
    (6, r'星乃珈琲|hoshino'),
    (7, r'珈琲館'),
    (8, r'エクセルシオール|excelsior'),
    (9, r'ベローチェ|veloce'),
    (10, r'pronto|プロント'),
    (11, r'blue bottle|ブルーボトル'),
    (12, r'上島珈琲|ueshima'),
    (13, r'ミスタードーナツ|mister donut|ミスド'),
    (14, r'サーティワン|baskin|31アイスクリーム'),
    (15, r'シャトレーゼ|chateraise'),
    (16, r'不二家|コージーコーナー|cozy corner'),
    (17, r'ゴンチャ|gong cha|gongcha'),
    (18, r'nana\'?s green|辻利|伊藤久右衛門|抹茶|lupicia'),
]

SD_TYPES = ['超級市場', '藥妝店 / Drugstore', '百元店 / 雜貨', '調劑藥局']

SD_BRANDS = [
    '',
    'イオン / マックスバリュ (AEON)', '業務スーパー', 'ライフ (LIFE)',
    'イトーヨーカドー', '西友 (SEIYU)', '成城石井', 'サミット / オーケー (OK)',
    '東急ストア', 'まいばすけっと', 'コープ (CO-OP)', 'ヤオコー / バロー',
    'ヨークベニマル / フジ / 平和堂', 'マツモトキヨシ (松本清)', 'ウエルシア (Welcia)',
    'ツルハドラッグ (Tsuruha)', 'サンドラッグ (SUNDRUG)', 'ココカラファイン',
    'スギ薬局 (Sugi)', 'コスモス (Cosmos)', 'ダイコクドラッグ',
    'クリエイトSD / カワチ薬品', 'ダイソー (DAISO)', 'セリア (Seria)',
    'キャンドゥ (Can★Do)', '3COINS / ワッツ (Watts)', 'アイン薬局 / 日本調剤',
]

SD_BRAND_RULES = [
    (1, r'イオン|マックスバリュ|aeon|maxvalu|ザ・?ビッグ|ピーコック|ダイエー|グルメシティ|光洋|マルナカ'),
    (2, r'業務スーパー|gyomu'),
    (3, r'ライフ|life(?:\s|$)'),
    (4, r'イトーヨーカドー|ヨークマート|ヨークフーズ|ito ?yokado'),
    (5, r'西友|seiyu|サニー'),
    (6, r'成城石井|seijo ?ishii'),
    (7, r'サミット|summit|オーケー|okストア|ロピア|lopia'),
    (8, r'東急ストア|tokyu store|プレッセ'),
    (9, r'まいばすけっと|my ?basket'),
    (10, r'コープ|生協|co-?op'),
    (11, r'ヤオコー|yaoko|バロー|valor|ベルク|マルエツ|いなげや|カスミ|万代|イズミヤ|原信|フレッセイ'),
    (12, r'ヨークベニマル|フジ|fuji|平和堂|アル・?プラザ|ハローズ|サツドラ|アークス|ラルズ|ゆめタウン|サンエー|かねひで|リウボウ'),
    (13, r'マツモトキヨシ|matsumoto ?kiyoshi|マツキヨ|ぱぱす'),
    (14, r'ウエルシア|welcia|ハックドラッグ|金光薬品|ダックス'),
    (15, r'ツルハ|tsuruha|くすりの福太郎|ウォンツ|レデイ薬局|杏林堂|ドラッグイレブン'),
    (16, r'サンドラッグ|sundrug'),
    (17, r'ココカラファイン|cocokara|セガミ|ジップ'),
    (18, r'スギ薬局|sugi|スギドラッグ'),
    (19, r'コスモス|cosmos|ディスカウントドラッグ'),
    (20, r'ダイコク|daikoku'),
    (21, r'クリエイト|create ?sd|カワチ|かわち|ゲンキー|クスリのアオキ|ドラッグセイムス|モリ|キリン堂|トモズ|tomod'),
    (22, r'ダイソー|daiso'),
    (23, r'セリア|seria'),
    (24, r'キャンドゥ|can★?do'),
    (25, r'3coins|ワッツ|watts|ミーツ|meets'),
    (26, r'アイン|日本調剤|さくら薬局|クオール|ファーマシー|調剤'),
]

# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------


def load_pref_centers():
    path = os.path.join(ROOT_DIR, 'src', 'data', 'jpData.js')
    with open(path, encoding='utf-8') as f:
        txt = f.read()
    prefs = []
    for m in re.finditer(
        r"P\(\s*(\d+),\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'[^']+',\s*'[^']+',\s*'[^']+',\s*'[^']+',\s*([0-9.-]+),\s*([0-9.-]+)",
        txt,
    ):
        prefs.append((int(m.group(1)), m.group(2), float(m.group(6)), float(m.group(7))))
    return prefs


def haversine_m(a_lat, a_lng, b_lat, b_lng):
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp = math.radians(b_lat - a_lat)
    dl = math.radians(b_lng - a_lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371000.0 * 2.0 * math.asin(min(1.0, math.sqrt(h)))


def nearest_pref_id(lat, lng, prefs):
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
    return sum(p[1] for p in pts) / len(pts), sum(p[0] for p in pts) / len(pts)


def dedup_spatial(items, radius_m, score_fn):
    deg_cell = max(0.0003, (radius_m / 111000.0) * 1.4)
    grid = collections.defaultdict(list)
    kept = []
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


def stratify_cap(items, max_count, score_fn, cell_deg=0.015):
    """Keep ALL rural/regional anchors via 2-pass spatial stratification when capping dense categories."""
    if len(items) <= max_count:
        return items
    cells = collections.defaultdict(list)
    for it in items:
        key = (int(math.floor(it['lat'] / cell_deg)), int(math.floor(it['lng'] / cell_deg)))
        cells[key].append(it)
    kept = []
    leftover = []
    for bucket in cells.values():
        bucket.sort(key=score_fn, reverse=True)
        kept.append(bucket[0])
        if len(bucket) > 1:
            leftover.extend(bucket[1:])
    if len(kept) >= max_count:
        kept.sort(key=score_fn, reverse=True)
        return kept[:max_count]
    need = max_count - len(kept)
    leftover.sort(key=score_fn, reverse=True)
    kept.extend(leftover[:need])
    return kept


def trim_trailing(row, min_len):
    while len(row) > min_len and (row[-1] == '' or row[-1] is None):
        row.pop()
    return row


def has_card_or_ic(props):
    for k in (
        'payment:credit_cards',
        'payment:debit_cards',
        'payment:suica',
        'payment:pasmo',
        'payment:icoca',
        'payment:ic',
        'payment:contactless',
        'payment:paypay',
        'payment:quicpay',
        'payment:id',
        'payment:electronic_purses',
    ):
        v = props.get(k)
        if v and v not in ('no', 'false'):
            return True
    return False


def parse_stars(raw):
    if not raw:
        return 0
    m = re.search(r'([1-5])', str(raw))
    return int(m.group(1)) if m else 0


def parse_levels(raw):
    if not raw:
        return 0
    m = re.search(r'(\d{1,2})', str(raw))
    if not m:
        return 0
    val = int(m.group(1))
    return val if 1 <= val <= 70 else 0


def clean_url(raw):
    if not raw:
        return ''
    u = str(raw).strip()
    if u.startswith('https://'):
        u = u[8:]
    elif u.startswith('http://'):
        u = u[7:]
    if u.endswith('/') and u.count('/') == 1:
        u = u[:-1]
    return u[:78]


def write_compact_json(filename, payload):
    path = os.path.join(OUT_DIR, filename)
    raw = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    with open(path, 'wb') as f:
        f.write(raw)
    gz = len(gzip.compress(raw, 9))
    print(f'  Wrote {filename:24s}: {len(raw)/1024:7.1f} KB (gzip {gz/1024:6.1f} KB) | count={payload["meta"]["count"]:,}')
    return len(raw)


# ---------------------------------------------------------------------------
# Classifiers
# ---------------------------------------------------------------------------


def classify_mall_brand(comb):
    for pat, lbl in MALL_BRANDS:
        if re.search(pat, comb, re.I):
            return lbl
    return '地方商場/百貨'


def classify_hotel_brand(comb):
    for pat, lbl in HOTEL_BRANDS:
        if re.search(pat, comb, re.I):
            return lbl
    return '獨立酒店/旅館'


def classify_konbini(comb, raw_name):
    for b_idx, pat, strip_re in KONBINI_RULES:
        if re.search(pat, comb, re.I):
            branch = raw_name
            if strip_re:
                branch = re.sub(strip_re, '', branch, flags=re.I).strip()
                branch = re.sub(r'^[\s\-・/]+', '', branch).strip()
            return b_idx, branch[:36]
    return 11, raw_name[:36]


def classify_cuisine(cuisine_raw, name):
    comb = f'{cuisine_raw} {name}'.lower()
    for c_idx, pat in CUISINE_RULES:
        if re.search(pat, comb, re.I):
            return c_idx
    return 21


def classify_rest_brand(comb):
    for b_idx, pat in REST_BRAND_RULES:
        if re.search(pat, comb, re.I):
            return b_idx
    return 0


def classify_cafe_brand(comb):
    for b_idx, pat in CAFE_BRAND_RULES:
        if re.search(pat, comb, re.I):
            return b_idx
    return 0


def classify_sd_brand(comb):
    for b_idx, pat in SD_BRAND_RULES:
        if re.search(pat, comb, re.I):
            return b_idx
    return 0


# ---------------------------------------------------------------------------
# Main Builder
# ---------------------------------------------------------------------------


def main():
    t0 = time.time()
    prefs = load_pref_centers()

    seen_ids = set()
    malls_raw = []
    hotels_raw = []
    konbini_raw = []
    rest_raw = []
    cafes_raw = []
    sd_raw = []

    print('Scanning regional commerce GeoJSONSeq dumps across 8 Japan regions...')
    for r in REGIONS:
        gpath = os.path.join(OSM_DIR, f'{r}-commerce.geojsonseq')
        if not os.path.exists(gpath):
            raise FileNotFoundError(f'Missing {gpath}')
        r_cnt = 0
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
                r_cnt += 1

                shop = (props.get('shop') or '').strip()
                tourism = (props.get('tourism') or '').strip()
                amenity = (props.get('amenity') or '').strip()
                name = (props.get('name') or props.get('name:ja') or '').replace('\u3000', ' ').strip()
                en_name = (props.get('name:en') or '').strip()
                brand_raw = (props.get('brand') or props.get('operator') or '').strip()
                hours = (props.get('opening_hours') or '').strip()[:38]
                phone = (props.get('phone') or props.get('contact:phone') or '').strip()[:20]
                website = clean_url(props.get('website') or props.get('contact:website') or '')
                levels = parse_levels(props.get('building:levels') or props.get('levels'))
                comb = f'{name} {en_name} {brand_raw}'.lower()
                is_area = fid.startswith(('w', 'r'))

                # 1. Shopping Malls / Dept Stores / Large Electronics / Donki
                is_mall_base = shop in ('mall', 'department_store', 'shopping_centre', 'wholesale')
                is_big_box = shop in ('electronics', 'discount', 'general') and (
                    bool(ELEC_DISC_BIG_KW.search(comb)) or levels >= 3 or is_area
                )
                is_named_complex = bool(shop) and bool(MALL_NAME_KW.search(comb)) and shop not in (
                    'convenience', 'bakery', 'pastry', 'confectionery', 'chemist', 'drugstore'
                )
                if (is_mall_base or is_big_box or is_named_complex) and (name or brand_raw):
                    disp = name or brand_raw
                    if 'アウトレット' in comb or 'outlet' in comb:
                        t_idx = 2
                    elif shop == 'department_store' or re.search(r'百貨|高島屋|伊勢丹|三越|大丸|松坂屋|そごう|西武|東武|阪急|阪神|マルイ|小田急百貨|京王百貨', comb):
                        t_idx = 1
                    elif shop == 'electronics' or re.search(r'ヨドバシ|ビックカメラ|ヤマダ|エディオン|ケーズ|上新|ノジマ|コジマ', comb):
                        t_idx = 3
                    elif shop in ('discount', 'wholesale') or re.search(r'ドン・?キホーテ|donki|コストコ|costco|トライアル|ニトリ|イケア|ikea', comb):
                        t_idx = 4
                    elif re.search(r'地下街|駅ビル|アトレ|ルミネ|エスパル|アミュプラザ|ekie|ミロード|シャポー|ジョイナス|ポルタ|さんすて', comb):
                        t_idx = 5
                    else:
                        t_idx = 0

                    flags = 0
                    if '24/7' in hours or 'ドン・キホーテ' in disp or 'MEGAドン' in disp:
                        flags |= 1
                    if props.get('wheelchair') in ('yes', 'designated', 'limited'):
                        flags |= 2
                    if props.get('internet_access') in ('yes', 'wlan'):
                        flags |= 4
                    if props.get('parking') not in (None, 'no') or 'モール' in disp or 'ららぽーと' in disp:
                        flags |= 8
                    if props.get('toilets') != 'no':
                        flags |= 16
                    if has_card_or_ic(props):
                        flags |= 32
                    if props.get('tax_free') == 'yes' or props.get('duty_free') == 'yes':
                        flags |= 64
                    if props.get('food') == 'yes' or props.get('restaurant') == 'yes' or t_idx in (0, 1, 2, 5):
                        flags |= 128

                    malls_raw.append({
                        'lat': lat,
                        'lng': lng,
                        't_idx': t_idx,
                        'brand': classify_mall_brand(comb),
                        'flags': flags,
                        'levels': levels,
                        'name': disp[:48],
                        'hours': hours,
                        'phone': phone,
                        'website': website,
                        'en': en_name[:48] if en_name and en_name != disp else '',
                        'is_area': is_area,
                    })

                # 2. Hotels, Ryokan, Resorts, Hostels, Guesthouses
                if tourism in ('hotel', 'motel', 'hostel', 'guest_house', 'resort', 'apartment', 'chalet', 'alpine_hut') and (name or brand_raw):
                    disp = name or brand_raw
                    if tourism == 'hostel' or 'ホステル' in comb or 'hostel' in comb or 'カプセル' in comb:
                        t_idx = 4
                    elif tourism in ('guest_house', 'chalet', 'alpine_hut') and '旅館' not in comb and '温泉' not in comb:
                        t_idx = 5
                    elif tourism == 'apartment' or re.search(r'mimaru|コンドミニアム|レジデンス|apartment', comb):
                        t_idx = 6
                    elif tourism == 'resort' or re.search(r'リゾート|resort|星野|星のや', comb):
                        t_idx = 3
                    elif re.search(r'旅館|ryokan|温泉|湯元|湯宿|本陣|御宿|保養|国民宿舎', comb):
                        t_idx = 2
                    elif re.search(r'東横|apa|アパ|ルートイン|ドーミーイン|スーパーホテル|リッチモンド|コンフォート|リブマックス|マイステイズ|相鉄|プレッソイン|スマイル|ワシントン|ヴィアイン|ホテルメッツ|ビジネスホテル', comb):
                        t_idx = 1
                    else:
                        t_idx = 0

                    flags = 0
                    if props.get('internet_access') in ('yes', 'wlan') or t_idx in (0, 1, 3, 4, 6):
                        flags |= 1
                    if props.get('wheelchair') in ('yes', 'designated'):
                        flags |= 2
                    if props.get('parking') not in (None, 'no'):
                        flags |= 4
                    if props.get('onsen') == 'yes' or props.get('sauna') == 'yes' or t_idx == 2 or '大浴場' in comb or 'ドーミーイン' in comb or 'スーパーホテル' in comb:
                        flags |= 8
                    if props.get('restaurant') == 'yes' or props.get('breakfast') == 'yes' or t_idx in (0, 2, 3):
                        flags |= 16
                    if props.get('smoking') == 'no':
                        flags |= 32
                    if has_card_or_ic(props):
                        flags |= 64
                    if '24/7' in hours or t_idx in (0, 1, 3):
                        flags |= 128

                    hotels_raw.append({
                        'lat': lat,
                        'lng': lng,
                        't_idx': t_idx,
                        'brand': classify_hotel_brand(comb),
                        'flags': flags,
                        'stars': parse_stars(props.get('stars')),
                        'name': disp[:48],
                        'phone': phone,
                        'website': website,
                        'en': en_name[:48] if en_name and en_name != disp else '',
                        'is_area': is_area,
                    })

                # 3. Convenience Stores
                if shop == 'convenience':
                    b_idx, branch = classify_konbini(comb, name or brand_raw or '')
                    flags = 0
                    if '24/7' in hours or (not hours and b_idx in (0, 1, 2, 5, 7)):
                        flags |= 1
                    if props.get('atm') == 'yes' or b_idx in (0, 1, 2, 4, 5):
                        flags |= 2
                    if props.get('toilets') == 'yes' or (props.get('toilets') != 'no' and b_idx in (0, 1, 2, 5, 6, 7)):
                        flags |= 4
                    if props.get('eat_in') == 'yes' or props.get('seating') == 'yes':
                        flags |= 8
                    if props.get('parking') not in (None, 'no'):
                        flags |= 16
                    if props.get('internet_access') in ('yes', 'wlan'):
                        flags |= 32
                    if props.get('wheelchair') in ('yes', 'designated'):
                        flags |= 64
                    if has_card_or_ic(props) or b_idx <= 10:
                        flags |= 128

                    konbini_raw.append({
                        'lat': lat,
                        'lng': lng,
                        'b_idx': b_idx,
                        'flags': flags,
                        'branch': branch,
                        'hours': '' if hours == '24/7' and (flags & 1) else hours,
                    })

                # 4. Restaurants, Fast Food, Izakaya, Food Courts, Bars
                if amenity in ('restaurant', 'fast_food', 'izakaya', 'food_court', 'pub', 'bar') and (name or brand_raw):
                    disp = name or brand_raw
                    b_idx = classify_rest_brand(comb)
                    c_idx = classify_cuisine(props.get('cuisine') or '', disp)
                    if amenity == 'izakaya' or c_idx == 3 or re.search(r'居酒屋|鳥貴族|磯丸|串カツ田中|和民|魚民|白木屋|養老|大衆酒場', comb):
                        t_idx = 2
                    elif amenity == 'food_court' or 'フードコート' in comb:
                        t_idx = 3
                    elif amenity in ('pub', 'bar'):
                        t_idx = 4
                    elif amenity == 'fast_food' or b_idx in (1, 2, 3, 4, 5, 16, 17, 18, 32, 33, 34, 36, 37, 38, 42):
                        t_idx = 1
                    else:
                        t_idx = 0

                    flags = 0
                    if '24/7' in hours or '04:00' in hours or '05:00' in hours:
                        flags |= 1
                    if props.get('takeaway') in ('yes', 'only') or t_idx == 1:
                        flags |= 2
                    if props.get('delivery') == 'yes':
                        flags |= 4
                    if props.get('smoking') == 'no':
                        flags |= 8
                    if props.get('wheelchair') in ('yes', 'designated'):
                        flags |= 16
                    if props.get('internet_access') in ('yes', 'wlan'):
                        flags |= 32
                    if has_card_or_ic(props):
                        flags |= 64
                    if props.get('diet:vegetarian') in ('yes', 'only') or props.get('diet:vegan') in ('yes', 'only'):
                        flags |= 128

                    rest_raw.append({
                        'lat': lat,
                        'lng': lng,
                        't_idx': t_idx,
                        'c_idx': c_idx,
                        'b_idx': b_idx,
                        'flags': flags,
                        'name': disp[:42],
                        'hours': hours,
                        'phone': phone,
                        'website': website,
                    })

                # 5. Cafes, Bakeries, Sweets, Ice Cream
                if (amenity in ('cafe', 'ice_cream') or shop in ('bakery', 'pastry', 'confectionery')) and (name or brand_raw):
                    disp = name or brand_raw
                    if shop in ('bakery', 'pastry') or re.search(r'ベーカリー|bakery|パン|ブーランジェリー|ヴィ・ド・フランス|ポンパドウル|アンデルセン', comb):
                        t_idx = 1
                    elif amenity == 'ice_cream' or re.search(r'サーティワン|baskin|ジェラート|gelato|ソフトクリーム|タピオカ|ゴンチャ', comb):
                        t_idx = 3
                    elif shop == 'confectionery' or re.search(r'和菓子|ケーキ|洋菓子|スイーツ|パティスリー|patisserie|シャトレーゼ|不二家|コージーコーナー', comb):
                        t_idx = 2
                    else:
                        t_idx = 0

                    b_idx = classify_cafe_brand(comb)
                    flags = 0
                    if '24/7' in hours or re.search(r'06:|07:', hours):
                        flags |= 1
                    if props.get('takeaway') in ('yes', 'only'):
                        flags |= 2
                    if props.get('indoor_seating') != 'no' and amenity == 'cafe':
                        flags |= 4
                    if props.get('smoking') == 'no':
                        flags |= 8
                    if props.get('wheelchair') in ('yes', 'designated'):
                        flags |= 16
                    if props.get('internet_access') in ('yes', 'wlan') or b_idx in (1, 2, 3, 4):
                        flags |= 32
                    if has_card_or_ic(props):
                        flags |= 64
                    if props.get('outdoor_seating') == 'yes':
                        flags |= 128

                    cafes_raw.append({
                        'lat': lat,
                        'lng': lng,
                        't_idx': t_idx,
                        'b_idx': b_idx,
                        'flags': flags,
                        'name': disp[:42],
                        'hours': hours,
                        'phone': phone,
                        'website': website,
                    })

                # 6. Supermarkets, Drugstores, 100-Yen Shops & Pharmacies
                if (shop in ('supermarket', 'chemist', 'drugstore', 'variety_store') or amenity == 'pharmacy') and (name or brand_raw):
                    disp = name or brand_raw
                    b_idx = classify_sd_brand(comb)
                    if shop == 'variety_store' or b_idx in (22, 23, 24, 25) or re.search(r'ダイソー|セリア|キャンドゥ|100均|百円|3coins', comb):
                        t_idx = 2
                    elif shop in ('chemist', 'drugstore') or (amenity == 'pharmacy' and b_idx in (13, 14, 15, 16, 17, 18, 19, 20, 21)) or re.search(r'ドラッグ|マツモトキヨシ|ウエルシア|ツルハ|サンドラッグ|ココカラ|スギ薬局|ダイコク', comb):
                        t_idx = 1
                    elif shop == 'supermarket':
                        t_idx = 0
                    else:
                        t_idx = 3

                    flags = 0
                    if '24/7' in hours or re.search(r'23:|24:|00:|01:|02:', hours):
                        flags |= 1
                    if props.get('parking') not in (None, 'no'):
                        flags |= 2
                    if props.get('wheelchair') in ('yes', 'designated'):
                        flags |= 4
                    if has_card_or_ic(props) or b_idx > 0:
                        flags |= 8
                    if props.get('tax_free') == 'yes' or props.get('duty_free') == 'yes':
                        flags |= 16
                    if props.get('dispensing') == 'yes' or amenity == 'pharmacy' or t_idx == 3:
                        flags |= 32
                    if props.get('internet_access') in ('yes', 'wlan'):
                        flags |= 64
                    if props.get('toilets') == 'yes' or t_idx == 0:
                        flags |= 128

                    sd_raw.append({
                        'lat': lat,
                        'lng': lng,
                        't_idx': t_idx,
                        'b_idx': b_idx,
                        'flags': flags,
                        'name': disp[:44],
                        'hours': hours,
                        'phone': phone,
                        'website': website,
                    })

        print(f'  [{r}] scanned {r_cnt:,} commercial geometries')

    # Deduplicate + pack 1: Shopping Malls
    malls_kept = dedup_spatial(
        malls_raw,
        45,
        lambda x: (12 if x['is_area'] else 0) + (8 if x['levels'] >= 3 else 0) + (4 if x['website'] else 0) + (3 if x['hours'] else 0) + (2 if x['brand'] != '地方商場/百貨' else 0),
    )
    mall_brand_list = []
    mall_brand_map = {}
    mall_rows = []
    for m in malls_kept:
        b = m['brand']
        if b not in mall_brand_map:
            mall_brand_map[b] = len(mall_brand_list)
            mall_brand_list.append(b)
        pid = nearest_pref_id(m['lat'], m['lng'], prefs)
        row = trim_trailing([
            int(round(m['lat'] * 1e5)),
            int(round(m['lng'] * 1e5)),
            m['t_idx'],
            mall_brand_map[b],
            m['flags'],
            pid,
            m['levels'],
            m['name'],
            m['hours'],
            m['phone'],
            m['website'],
            m['en'],
        ], 8)
        mall_rows.append(row)
    write_compact_json('jp-malls.json', {'meta': {'count': len(mall_rows)}, 't': MALL_TYPES, 'b': mall_brand_list, 's': mall_rows})

    # Deduplicate + pack 2: Hotels
    hotels_kept = dedup_spatial(
        hotels_raw,
        30,
        lambda x: (10 if x['is_area'] else 0) + (x['stars'] * 3) + (4 if x['website'] else 0) + (3 if x['phone'] else 0) + (2 if x['brand'] != '獨立酒店/旅館' else 0),
    )
    if len(hotels_kept) > 90000:
        hotels_kept = stratify_cap(
            hotels_kept,
            90000,
            lambda x: (x['stars'] * 4) + (4 if x['website'] else 0) + (3 if x['phone'] else 0) + (3 if x['brand'] != '獨立酒店/旅館' else 0) + (2 if x['t_idx'] in (2, 3) else 0),
        )
    hotel_brand_list = []
    hotel_brand_map = {}
    hotel_rows = []
    for h in hotels_kept:
        b = h['brand']
        if b not in hotel_brand_map:
            hotel_brand_map[b] = len(hotel_brand_list)
            hotel_brand_list.append(b)
        pid = nearest_pref_id(h['lat'], h['lng'], prefs)
        row = trim_trailing([
            int(round(h['lat'] * 1e5)),
            int(round(h['lng'] * 1e5)),
            h['t_idx'],
            hotel_brand_map[b],
            h['flags'],
            h['stars'],
            pid,
            h['name'],
            h['phone'],
            h['website'],
            h['en'],
        ], 8)
        hotel_rows.append(row)
    write_compact_json('jp-hotels.json', {'meta': {'count': len(hotel_rows)}, 't': HOTEL_TYPES, 'b': hotel_brand_list, 's': hotel_rows})

    # Deduplicate + pack 3: Convenience Stores
    konbini_kept = dedup_spatial(
        konbini_raw,
        20,
        lambda x: (5 if x['b_idx'] < 11 else 1) + (3 if x['branch'] else 0) + bin(x['flags']).count('1'),
    )
    konbini_rows = [
        trim_trailing([
            int(round(k['lat'] * 1e5)),
            int(round(k['lng'] * 1e5)),
            k['b_idx'],
            k['flags'],
            k['branch'],
            k['hours'],
        ], 4)
        for k in konbini_kept
    ]
    write_compact_json('jp-konbini.json', {'meta': {'count': len(konbini_rows)}, 'b': KONBINI_BRANDS, 's': konbini_rows})

    # Deduplicate + pack 4: Restaurants / Dining (cap 130,000 if huge)
    rest_kept = dedup_spatial(
        rest_raw,
        12,
        lambda x: (4 if x['b_idx'] > 0 else 0) + (4 if x['c_idx'] < 21 else 0) + (3 if x['hours'] else 0) + (3 if x['website'] else 0) + (2 if x['phone'] else 0),
    )
    if len(rest_kept) > 130000:
        rest_kept = stratify_cap(
            rest_kept,
            130000,
            lambda x: (4 if x['b_idx'] > 0 else 0) + (4 if x['c_idx'] < 21 else 0) + (3 if x['hours'] else 0) + (3 if x['website'] else 0) + (2 if x['phone'] else 0) + bin(x['flags']).count('1'),
        )
    rest_rows = [
        trim_trailing([
            int(round(x['lat'] * 1e5)),
            int(round(x['lng'] * 1e5)),
            x['t_idx'],
            x['c_idx'],
            x['b_idx'],
            x['flags'],
            x['name'],
            x['hours'],
            x['phone'],
            x['website'],
        ], 7)
        for x in rest_kept
    ]
    write_compact_json('jp-restaurants.json', {'meta': {'count': len(rest_rows)}, 't': REST_TYPES, 'c': CUISINE_LIST, 'b': REST_BRANDS, 's': rest_rows})

    # Deduplicate + pack 5: Cafes / Bakeries / Sweets (cap 75,000)
    cafes_kept = dedup_spatial(
        cafes_raw,
        12,
        lambda x: (4 if x['b_idx'] > 0 else 0) + (3 if x['hours'] else 0) + (3 if x['website'] else 0) + (2 if x['phone'] else 0) + bin(x['flags']).count('1'),
    )
    if len(cafes_kept) > 75000:
        cafes_kept = stratify_cap(
            cafes_kept,
            75000,
            lambda x: (4 if x['b_idx'] > 0 else 0) + (3 if x['hours'] else 0) + (3 if x['website'] else 0) + (2 if x['phone'] else 0) + bin(x['flags']).count('1'),
        )
    cafe_rows = [
        trim_trailing([
            int(round(x['lat'] * 1e5)),
            int(round(x['lng'] * 1e5)),
            x['t_idx'],
            x['b_idx'],
            x['flags'],
            x['name'],
            x['hours'],
            x['phone'],
            x['website'],
        ], 6)
        for x in cafes_kept
    ]
    write_compact_json('jp-cafes.json', {'meta': {'count': len(cafe_rows)}, 't': CAFE_TYPES, 'b': CAFE_BRANDS, 's': cafe_rows})

    # Deduplicate + pack 6: Supermarkets / Drugstores / 100-Yen / Pharmacies
    sd_kept = dedup_spatial(
        sd_raw,
        18,
        lambda x: (8 if x['t_idx'] in (0, 1, 2) else 2) + (4 if x['b_idx'] > 0 else 0) + (3 if x['hours'] else 0) + (2 if x['website'] else 0),
    )
    if len(sd_kept) > 75000:
        core_sd = [x for x in sd_kept if x['t_idx'] != 3]
        pharm_sd = [x for x in sd_kept if x['t_idx'] == 3]
        if len(core_sd) < 75000:
            pharm_keep = stratify_cap(
                pharm_sd,
                75000 - len(core_sd),
                lambda x: (4 if x['b_idx'] > 0 else 0) + (3 if x['hours'] else 0) + (2 if x['website'] else 0) + (1 if x['phone'] else 0),
            )
            sd_kept = core_sd + pharm_keep
        else:
            sd_kept = stratify_cap(
                core_sd,
                75000,
                lambda x: (4 if x['t_idx'] in (0, 1) else 2) + (3 if x['b_idx'] > 0 else 0) + (2 if x['hours'] else 0),
            )
    sd_rows = [
        trim_trailing([
            int(round(x['lat'] * 1e5)),
            int(round(x['lng'] * 1e5)),
            x['t_idx'],
            x['b_idx'],
            x['flags'],
            x['name'],
            x['hours'],
            x['phone'],
            x['website'],
        ], 6)
        for x in sd_kept
    ]
    write_compact_json('jp-super-drugs.json', {'meta': {'count': len(sd_rows)}, 't': SD_TYPES, 'b': SD_BRANDS, 's': sd_rows})

    print(f'Done building all 6 commerce JSONs in {time.time() - t0:.1f}s!')


if __name__ == '__main__':
    main()
