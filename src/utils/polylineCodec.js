// Google Encoded Polyline5 codec (factor 1e5 ≈ 1.1 m precision)
export function decodePolyline(str, factor = 1e5) {
  if (!str || typeof str !== 'string') return [];
  const coords = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  const len = str.length;

  while (index < len) {
    let result = 0;
    let shift = 0;
    let b;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < len);
    lat += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    if (index >= len) break;
    result = 0;
    shift = 0;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < len);
    lng += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

    coords.push([lat / factor, lng / factor]);
  }
  return coords;
}

export function decodeRailGeo(raw) {
  if (!raw) return raw;
  const out = { shinkansen: {}, urban: {}, limited_express: {} };

  if (raw.shinkansen) {
    Object.entries(raw.shinkansen).forEach(([k, v]) => {
      out.shinkansen[k] = {
        segments: v.p ? v.p.map((s) => decodePolyline(s)) : v.segments || [],
        continuous: v.cp ? decodePolyline(v.cp) : v.continuous || [],
      };
    });
  }
  if (raw.urban) {
    Object.entries(raw.urban).forEach(([k, v]) => {
      out.urban[k] = {
        segments: v.p ? v.p.map((s) => decodePolyline(s)) : v.segments || [],
      };
    });
  }
  if (raw.limited_express) {
    Object.entries(raw.limited_express).forEach(([k, v]) => {
      out.limited_express[k] = {
        segments: v.p ? v.p.map((s) => decodePolyline(s)) : v.segments || [],
      };
    });
  }
  return out;
}

export function decodeExpresswaysGeo(raw) {
  if (!raw) return raw;
  const out = {};
  Object.entries(raw).forEach(([k, v]) => {
    out[k] = {
      segments: v.p ? v.p.map((s) => decodePolyline(s)) : v.segments || [],
    };
  });
  return out;
}

export function decodeAllRailways(raw) {
  if (!raw || !Array.isArray(raw.lines)) return raw;
  return {
    ...raw,
    lines: raw.lines.map((ln) => ({
      ...ln,
      s: ln.p ? ln.p.map((str) => decodePolyline(str)) : ln.s || [],
    })),
  };
}
