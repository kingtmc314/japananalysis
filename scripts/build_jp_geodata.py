#!/usr/bin/env python3
"""
Build static geospatial base files for JP InfoMap Pro:
1. public/data/jp-47-prefectures.geojson (simplified from dataofjapan/land/master/japan.geojson to ~250-450 KB)
2. public/data/jp-volcanoes-base.json (JMA 111 active volcanoes catalog)
"""

import json
import math
import os
import urllib.request

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT_DIR, "public", "data")
os.makedirs(OUT_DIR, exist_ok=True)


def fetch_json(url: str, timeout: int = 30):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "JPInfoMapPro/1.0 (+https://github.com/kingtmc314/japananalysis)"
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def perp_dist(pt, start, end):
    x, y = pt[0], pt[1]
    x1, y1 = start[0], start[1]
    x2, y2 = end[0], end[1]
    dx = x2 - x1
    dy = y2 - y1
    if dx == 0 and dy == 0:
        return math.hypot(x - x1, y - y1)
    t = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    proj_x = x1 + t * dx
    proj_y = y1 + t * dy
    return math.hypot(x - proj_x, y - proj_y)


def douglas_peucker(pts, tol: float):
    if len(pts) <= 4:
        return pts
    # Iterative stack-based Douglas-Peucker to avoid recursion limits on huge coastlines
    keep = [False] * len(pts)
    keep[0] = True
    keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        s, e = stack.pop()
        if e - s <= 1:
            continue
        max_d = -1.0
        idx = -1
        p_s = pts[s]
        p_e = pts[e]
        for i in range(s + 1, e):
            d = perp_dist(pts[i], p_s, p_e)
            if d > max_d:
                max_d = d
                idx = i
        if max_d > tol and idx != -1:
            keep[idx] = True
            stack.append((s, idx))
            stack.append((idx, e))
    out = [pts[i] for i, flag in enumerate(keep) if flag]
    return out


def ring_bbox_span(ring):
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return max(max(xs) - min(xs), max(ys) - min(ys))


def simplify_ring(ring, tol: float):
    if len(ring) < 4:
        return None
    closed = ring[0][0] == ring[-1][0] and ring[0][1] == ring[-1][1]
    pts = ring[:-1] if closed else list(ring)
    if len(pts) < 3:
        return None
    simp = douglas_peucker(pts, tol)
    if len(simp) < 3:
        # Fallback: sample up to 6 points so valid polygon survives
        step = max(1, len(pts) // 5)
        simp = pts[::step]
        if len(simp) < 3:
            simp = pts[:3]
    rounded = [[round(p[0], 4), round(p[1], 4)] for p in simp]
    if rounded[0] != rounded[-1]:
        rounded.append(list(rounded[0]))
    if len(rounded) < 4:
        return None
    return rounded


def simplify_polygon_coords(poly_coords, tol: float, min_hole_span: float = 0.04):
    if not poly_coords:
        return None
    outer = simplify_ring(poly_coords[0], tol)
    if not outer:
        return None
    rings = [outer]
    for hole in poly_coords[1:]:
        if ring_bbox_span(hole) >= min_hole_span:
            sh = simplify_ring(hole, tol)
            if sh:
                rings.append(sh)
    return rings


def simplify_geometry(geom, tol: float = 0.012, min_island_span: float = 0.03):
    gtype = geom.get("type")
    coords = geom.get("coordinates", [])
    if gtype == "Polygon":
        sp = simplify_polygon_coords(coords, tol)
        return {"type": "Polygon", "coordinates": sp} if sp else None
    elif gtype == "MultiPolygon":
        # Sort polygons by outer ring bbox span descending so mainland always kept
        scored = []
        for poly in coords:
            if not poly or not poly[0]:
                continue
            scored.append((ring_bbox_span(poly[0]), poly))
        scored.sort(key=lambda x: x[0], reverse=True)
        kept = []
        for idx, (span, poly) in enumerate(scored):
            # Keep top 2 polygons unconditionally, or any island >= min_island_span
            # Use finer tolerance for smaller prefectures/islands if needed
            if idx == 0 or span >= min_island_span:
                local_tol = tol if span > 0.25 else min(tol, span * 0.08)
                sp = simplify_polygon_coords(poly, local_tol)
                if sp:
                    kept.append(sp)
        if not kept and scored:
            sp = simplify_polygon_coords(scored[0][1], 0.002)
            if sp:
                kept.append(sp)
        if not kept:
            return None
        if len(kept) == 1:
            return {"type": "Polygon", "coordinates": kept[0]}
        return {"type": "MultiPolygon", "coordinates": kept}
    return geom


def build_prefectures_geojson():
    url = "https://raw.githubusercontent.com/dataofjapan/land/master/japan.geojson"
    print(f"Downloading {url} ...")
    raw = fetch_json(url, timeout=45)
    features = []
    seen_ids = set()
    for feat in raw.get("features", []):
        props = feat.get("properties", {})
        pid = int(props.get("id"))
        seen_ids.add(pid)
        geom = simplify_geometry(feat.get("geometry", {}), tol=0.012, min_island_span=0.03)
        if not geom:
            raise RuntimeError(f"Empty geometry after simplification for pref id={pid}")
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "id": pid,
                    "code": f"{pid:02d}",
                    "nam": props.get("nam", ""),
                    "nam_ja": props.get("nam_ja", ""),
                },
                "geometry": geom,
            }
        )
    features.sort(key=lambda f: f["properties"]["id"])
    assert len(seen_ids) == 47 and seen_ids == set(range(1, 48)), f"Missing prefs: {set(range(1,48)) - seen_ids}"

    out_fc = {"type": "FeatureCollection", "features": features}
    out_path = os.path.join(OUT_DIR, "jp-47-prefectures.geojson")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out_fc, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"Wrote {out_path} ({len(features)} prefectures, {size_kb:.1f} KB)")


def build_volcanoes_base():
    url = "https://www.jma.go.jp/bosai/volcano/const/volcano_list.json"
    print(f"Downloading {url} ...")
    raw = fetch_json(url, timeout=20)
    volcanoes = []
    for item in raw:
        latlon = item.get("latlon")
        if not latlon or len(latlon) < 2:
            continue
        try:
            lat = round(float(latlon[0]), 4)
            lng = round(float(latlon[1]), 4)
        except (TypeError, ValueError):
            continue
        volcanoes.append(
            {
                "code": str(item.get("code", "")),
                "name_ja": item.get("name_jp", ""),
                "name_en": item.get("name_en", ""),
                "lat": lat,
                "lng": lng,
            }
        )
    out_path = os.path.join(OUT_DIR, "jp-volcanoes-base.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump({"count": len(volcanoes), "volcanoes": volcanoes}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {out_path} ({len(volcanoes)} volcanoes)")


if __name__ == "__main__":
    build_prefectures_geojson()
    build_volcanoes_base()
