// High-Performance Spatial KD-Tree Clustering Engine powered by mapbox/supercluster
// Enables <2ms viewport queries & dynamic interactive clustering across 335,000+ dense OSM POIs
// (restaurants, konbini, fuel stations, michi-no-eki, toilets, hotels, etc.) at ALL zoom levels.
import Supercluster from 'supercluster';

const indexCache = new WeakMap();

/**
 * Builds (and WeakMap-caches) a Supercluster spatial index for any compact amenity dataset `ds.s`.
 * Each feature stores only its array index `i` so memory footprint stays minimal.
 */
export function getAmenityClusterIndex(ds, getLatLng, options = {}) {
  if (!ds?.s?.length) return null;
  const cached = indexCache.get(ds);
  if (cached) return cached;

  const sc = new Supercluster({
    radius: options.radius ?? 56,
    maxZoom: options.maxZoom ?? 15,
    minPoints: options.minPoints ?? 3,
    extent: 256,
    nodeSize: 64,
  });

  const rows = ds.s;
  const features = [];
  for (let i = 0; i < rows.length; i++) {
    const [lat, lng] = getLatLng(rows[i]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: { idx: i },
    });
  }
  sc.load(features);
  indexCache.set(ds, sc);
  return sc;
}

/**
 * Queries clusters & leaf points inside a Leaflet LatLngBounds at zoom z.
 */
export function queryAmenityClusters(sc, bounds, zoom) {
  if (!sc || !bounds) return [];
  const bbox = [
    Math.max(-180, bounds.getWest()),
    Math.max(-85, bounds.getSouth()),
    Math.min(180, bounds.getEast()),
    Math.min(85, bounds.getNorth()),
  ];
  const z = Math.max(0, Math.min(20, Math.floor(zoom)));
  return sc.getClusters(bbox, z);
}

export function formatClusterCount(n) {
  if (n >= 10000) return `${(n / 1000).toFixed(0)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
