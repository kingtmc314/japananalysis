// Screen-Space Parallel Polyline Offset Engine for Overlapping Transit Corridors
// Shifts co-traveling routes side-by-side in screen pixels inside Leaflet's _project()
// while automatically scaling with zoom level and keeping perpendicular crossings unshifted.

const PARALLEL_CLASS_CACHE = new WeakMap();

export function getParallelZoomScale(z) {
  return (
    z <= 6 ? 0.55 :
    z <= 9 ? 0.82 :
    z <= 12 ? 0.95 :
    z === 13 ? 0.78 :
    z === 14 ? 0.58 :
    z === 15 ? 0.40 :
    z === 16 ? 0.25 :
    0.16
  );
}

function getParallelPolylineClass(L) {
  if (!L) return null;
  if (PARALLEL_CLASS_CACHE.has(L)) return PARALLEL_CLASS_CACHE.get(L);

  const ParallelPolyline = L.Polyline.extend({
    _project() {
      L.Polyline.prototype._project.call(this);
      const pOffs = this.options.parallelOffsets;
      const scalarOff = typeof this.options.offset === 'number' ? this.options.offset : 0;
      if (!pOffs && !scalarOff) return;
      if (!this._rings?.length) return;

      const z = this._map ? this._map.getZoom() : 10;
      const zScale = getParallelZoomScale(z);

      const segNormal = (a, b) => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        return d > 1e-4 ? [-dy / d, dx / d] : null;
      };

      const findPrevNormal = (ring, idx) => {
        for (let k = idx - 1; k >= 0; k--) {
          const n = segNormal(ring[k], ring[idx]);
          if (n) return n;
        }
        return null;
      };

      const findNextNormal = (ring, idx) => {
        for (let k = idx + 1; k < ring.length; k++) {
          const n = segNormal(ring[idx], ring[k]);
          if (n) return n;
        }
        return null;
      };

      const pxBounds = new L.Bounds();

      for (let r = 0; r < this._rings.length; r++) {
        const ring = this._rings[r];
        const len = ring.length;
        if (len === 0) continue;
        if (len === 1) {
          pxBounds.extend(ring[0]);
          continue;
        }
        const ringOff = Array.isArray(pOffs) ? pOffs[r] : null;
        const useRingArr = ringOff && ringOff.length === len;
        const outRing = new Array(len);

        for (let i = 0; i < len; i++) {
          const rawOff = useRingArr ? ringOff[i] : scalarOff;
          const off = rawOff * zScale;
          if (Math.abs(off) < 0.05) {
            outRing[i] = ring[i];
            pxBounds.extend(ring[i]);
            continue;
          }
          const n1 = i > 0 ? findPrevNormal(ring, i) : null;
          const n2 = i < len - 1 ? findNextNormal(ring, i) : null;
          let nx = 0;
          let ny = 0;
          let miter = 1;

          if (n1 && n2) {
            const mx = n1[0] + n2[0];
            const my = n1[1] + n2[1];
            const md = Math.hypot(mx, my);
            if (md > 0.25) {
              nx = mx / md;
              ny = my / md;
              const cosHalf = nx * n1[0] + ny * n1[1];
              miter = Math.min(1.25, 1 / Math.max(0.5, cosHalf));
            } else {
              nx = n1[0];
              ny = n1[1];
            }
          } else if (n1) {
            nx = n1[0];
            ny = n1[1];
          } else if (n2) {
            nx = n2[0];
            ny = n2[1];
          }

          const pt = L.point(ring[i].x + nx * off * miter, ring[i].y + ny * off * miter);
          outRing[i] = pt;
          pxBounds.extend(pt);
        }
        this._rings[r] = outRing;
      }

      if (pxBounds.isValid()) {
        this._rawPxBounds = pxBounds;
        this._updateBounds();
      }
    },
  });

  PARALLEL_CLASS_CACHE.set(L, ParallelPolyline);
  return ParallelPolyline;
}

export function createParallelPolyline(L, latlngs, options = {}) {
  const ParallelPolyline = getParallelPolylineClass(L);
  if (!ParallelPolyline) return null;
  return new ParallelPolyline(latlngs, options);
}

const BIN_AXIS_X = [1, Math.SQRT1_2, 0, -Math.SQRT1_2];
const BIN_AXIS_Y = [0, Math.SQRT1_2, 1, Math.SQRT1_2];

function quantizeOrientationBin(dLat, dLng) {
  const ang = ((Math.atan2(dLat, dLng) * 180) / Math.PI + 180) % 180;
  return Math.round(ang / 45) % 4;
}

/**
 * Compute per-vertex screen-pixel parallel offsets for overlapping polylines.
 *
 * @param {Array<{ id: string, segments: Array<Array<[number, number]>>, priority?: number }>} items
 * @param {object} opts
 * @returns {Map<string, Array<Float32Array>>}
 */
export function computeParallelLineOffsets(items, opts = {}) {
  const {
    cellDeg = 0.0022,
    spacingPx = 3.2,
    maxHalfSlots = 4.2,
    smoothPasses = 2,
  } = opts;

  const result = new Map();
  if (!Array.isArray(items) || items.length === 0) return result;

  if (items.length === 1) {
    const it = items[0];
    result.set(
      it.id,
      (it.segments || []).map((seg) => new Float32Array(seg?.length || 0))
    );
    return result;
  }

  // Deterministic global ordering: lower priority renders further left/top consistently
  const ordered = [...items].sort((a, b) => {
    const pa = a.priority ?? 5;
    const pb = b.priority ?? 5;
    if (pa !== pb) return pa - pb;
    return String(a.id).localeCompare(String(b.id));
  });

  // Use 30-bit V8 SMI integer keys whenever grid extent fits cleanly (zero HeapNumber boxing)
  const useSmi = cellDeg >= 0.002;
  const gridKey = useSmi
    ? (cLa, cLn, bin) => (((cLa & 16383) << 16) | ((cLn & 16383) << 2) | bin)
    : (cLa, cLn, bin) => ((cLa + 524288) * 1048576 + (cLn + 524288)) * 8 + bin;
  const grid = new Map();

  for (let itIdx = 0; itIdx < ordered.length; itIdx++) {
    const segs = ordered[itIdx].segments || [];
    let lastGk = -1;
    for (let sIdx = 0; sIdx < segs.length; sIdx++) {
      const seg = segs[sIdx];
      if (!seg || seg.length < 2) continue;
      for (let i = 0; i < seg.length - 1; i++) {
        const a = seg[i];
        const b = seg[i + 1];
        const dLat = b[0] - a[0];
        const dLng = b[1] - a[1];
        const edgeLen = Math.hypot(dLat, dLng);
        if (edgeLen < 1e-7) continue;

        const bin = quantizeOrientationBin(dLat, dLng);
        const steps = edgeLen <= cellDeg * 0.75 ? 1 : Math.min(20, Math.ceil(edgeLen / (cellDeg * 0.85)));

        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const cLa = Math.floor((a[0] + dLat * t) / cellDeg);
          const cLn = Math.floor((a[1] + dLng * t) / cellDeg);
          const gk = gridKey(cLa, cLn, bin);
          if (gk === lastGk) continue;
          lastGk = gk;
          const bucket = grid.get(gk);
          if (!bucket) {
            grid.set(gk, [itIdx]);
          } else if (!bucket.includes(itIdx)) {
            bucket.push(itIdx);
          }
        }
      }
    }
  }

  const coIdxs = [];
  for (let itIdx = 0; itIdx < ordered.length; itIdx++) {
    const it = ordered[itIdx];
    const segs = it.segments || [];
    const segOffsets = [];

    for (let sIdx = 0; sIdx < segs.length; sIdx++) {
      const seg = segs[sIdx];
      const len = seg?.length || 0;
      const offs = new Float32Array(len);
      if (len < 2) {
        segOffsets.push(offs);
        continue;
      }

      for (let i = 0; i < len; i++) {
        const pPrev = seg[Math.max(0, i - 1)];
        const pNext = seg[Math.min(len - 1, i + 1)];
        const tLat = pNext[0] - pPrev[0];
        const tLng = pNext[1] - pPrev[1];
        const tLen = Math.hypot(tLat, tLng);
        if (tLen < 1e-7) continue;

        const bin = quantizeOrientationBin(tLat, tLng);
        const cLa = Math.floor(seg[i][0] / cellDeg);
        const cLn = Math.floor(seg[i][1] / cellDeg);

        // Check center cell first, then 8 neighbors for fast early exit
        const centerB = grid.get(gridKey(cLa, cLn, bin));
        let hasOther = Boolean(centerB && (centerB.length > 1 || centerB[0] !== itIdx));
        if (!hasOther) {
          for (let dLa = -1; dLa <= 1 && !hasOther; dLa++) {
            const baseLa = cLa + dLa;
            for (let dLn = -1; dLn <= 1; dLn++) {
              if (dLa === 0 && dLn === 0) continue;
              const b = grid.get(gridKey(baseLa, cLn + dLn, bin));
              if (b && (b.length > 1 || b[0] !== itIdx)) {
                hasOther = true;
                break;
              }
            }
          }
        }
        if (!hasOther) continue;

        const uLat = tLat / tLen;
        const uLng = tLng / tLen;
        coIdxs.length = 0;
        let selfSeen = false;

        for (let dLa = -1; dLa <= 1; dLa++) {
          const baseLa = cLa + dLa;
          for (let dLn = -1; dLn <= 1; dLn++) {
            const b = grid.get(gridKey(baseLa, cLn + dLn, bin));
            if (!b) continue;
            for (let k = 0; k < b.length; k++) {
              const nid = b[k];
              if (coIdxs.includes(nid)) continue;
              coIdxs.push(nid);
              if (nid === itIdx) {
                selfSeen = true;
              }
            }
          }
        }

        const K = coIdxs.length + (selfSeen ? 0 : 1);
        if (K <= 1) continue;

        let rank = 0;
        for (let j = 0; j < coIdxs.length; j++) {
          if (coIdxs[j] < itIdx) rank++;
        }

        const dot = uLng * BIN_AXIS_X[bin] + uLat * BIN_AXIS_Y[bin];
        const alignSign = dot >= 0 ? 1 : -1;
        const rawSlot = rank - (K - 1) / 2;
        const clampedSlot = Math.max(-maxHalfSlots, Math.min(maxHalfSlots, rawSlot));
        offs[i] = clampedSlot * spacingPx * alignSign;
      }

      // Suppress isolated 1-vertex boundary sign flips before smoothing
      for (let i = 1; i < len - 1; i++) {
        if (offs[i - 1] * offs[i + 1] > 0.25 && offs[i] * offs[i - 1] < -0.25) {
          offs[i] = -offs[i];
        }
      }

      // Smooth transitions where parallel lines join or diverge
      let cur = offs;
      for (let pass = 0; pass < smoothPasses && len >= 3; pass++) {
        const nxt = new Float32Array(len);
        nxt[0] = cur[0] * 0.75 + cur[1] * 0.25;
        for (let i = 1; i < len - 1; i++) {
          nxt[i] = cur[i - 1] * 0.25 + cur[i] * 0.5 + cur[i + 1] * 0.25;
        }
        nxt[len - 1] = cur[len - 2] * 0.25 + cur[len - 1] * 0.75;
        cur = nxt;
      }

      segOffsets.push(cur);
    }

    result.set(it.id, segOffsets);
  }

  return result;
}
