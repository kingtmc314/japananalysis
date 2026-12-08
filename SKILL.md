---
name: jp-infomap-pro
description: Development, data-pipeline, disaster monitoring, Shinkansen routing, geocoding, and deployment guide for JP InfoMap Pro (kingtmc314/japananalysis). Use whenever editing map layers, JMA/P2PQuake/AMeDAS/Himawari/GSI Hazard feeds, Shinkansen/Expressway/Airport/Ski/Marine drawers, Leaflet popups, or deploying updates to GitHub Pages and Vercel.
---
# JP InfoMap Pro (`kingtmc314/japananalysis`) — v2.0.0

## 1. Repository & Live Deployments
- **Workspace**: `/home/antigravity/kingtmc314/japananalysis`
- **Stack**: React 19 + Vite 8 (`base: './'`) + pure Leaflet 1.9.4 (no react-leaflet) + `lucide-react` + `chart.js` + `react-chartjs-2` + Python 3.12 data scripts.
- **GitHub Pages Live Domain**: `https://kingtmc314.github.io/japananalysis/`
- **Hourly Auto-Refresh Note**: `.github/workflows/refresh-data.yml` commits updated `public/data/jp-city-live.json` to `main`. Always run `git pull --rebase origin main && git push origin main` if a push is rejected.

## 2. Core Architecture & File Map
| Area | Key Files | Notes |
| --- | --- | --- |
| App State & Drawers | `src/App.jsx` | 35 overlay toggles (all `false` by default), `activeMetric` (`'none'` default), 16 drawers, 4 full-page views (`command`/`compare`/`finder`/`analytics`), `measureMode`, and 4-min live polling. |
| Interactive Map | `src/components/JPMapCanvas.jsx` | Z-ordered panes (`prefPane`, `himawariPane`, `radarPane`, `hazardPane`, `expresswayPane`, `railTrackPane`, `poiPane`, `poiBadgePane`, `railStationPane`), GSI basemaps, MLIT/GSI Flood/Tsunami/Landslide rasters, Himawari-9 IR, animated +60m JMA Rain Radar, animated Shinkansen live trains, distance/radius measure tool, and universal `popupopen` + `MutationObserver` `"詳情 ›"` footer injection. |
| Drawers (16) | `PoiDetailDrawer.jsx`, `ShinkansenDrawer.jsx`, `QuakeVolcanoDrawer.jsx`, `WeatherForecastDrawer.jsx`, `CityAlertsDrawer.jsx`, `ExpresswaysDrawer.jsx`, `AirportDrawer.jsx`, `RouteSearchDrawer.jsx`, `EventsDrawer.jsx`, `TravelToolkitDrawer.jsx`, `SmartOutdoorDrawer.jsx`, `SkiSnowMarineDrawer.jsx`, `JourneyPlannerDrawer.jsx`, `InspectorDrawer.jsx`, `NearbyLocationDrawer.jsx` | Stage-2 side drawers opened after clicking `"詳情 ›"` in map popups or from TopBar/sidebar actions. |
| Full-Page Views (4) | `DisasterCommandView.jsx`, `ComparisonView.jsx`, `SmartFinderView.jsx`, `AnalyticsView.jsx` | 47-Prefecture War Room Command Center, Radar/Bar Comparison, JPY Rent/Commute Finder, and 24-Indicator Scatter + Table. |
| Main Stylesheet | `src/styles/index.css` | Includes `.jp-popup-detail-footer`, `.jp-popup-detail-btn`, `@keyframes jpPinPulse`, `.kpi-desktop-only`, `.desktop-only-tool`, `.legend-clean-hidden`, `.mobile-bottom-nav`. |
| Changelog & Version | `src/data/changelogData.js` | Exports `APP_VERSION` (`v2.0.0`), `APP_RELEASE_DATE`, `CHANGELOG_RELEASES`, `QUICK_GUIDE_SECTIONS`. |
| 47 Prefectures & Extended Data | `src/data/jpData.js`, `src/data/jpExtendedData.js`, `src/data/jpPoisData.js`, `scripts/build_jp_geodata.py` | Simplified 47-prefecture polygons (145.5 KB), 10 power grids, all 26 UNESCO sites, 12 original castles, 34 National Parks, 45 airports, 18 cruise ports, 20 SA/PA, 8 JR Limited Express, 50 universities, 24 shopping/outlets, 47 gourmet markets, 47 evacuation hubs, 24 webcams, 15 outdoor trails, 20 marine points, 50 onsen/ski, 42 events, 117 JMA volcanoes. |
| Shinkansen & Expressways | `src/data/shinkansenData.js`, `src/data/expresswaysData.js`, `src/utils/jpJourneyPlanner.js` | All 10 Shinkansen lines (108 stations), 55 expressways/bridges/tunnels with 4-state live polyline evaluator, and Shinkansen/Flight/Drive JPY planner. |
| Live Disaster, Weather & Marine APIs | `src/services/jpRealtimeApi.js` | P2PQuake, JMA Volcanoes, JMA Warnings, ~250 AMeDAS stations, Himawari-9, Forecast Radar N2, Typhoon, Open-Meteo AQI/7d/72h Ski Snowfall/Marine Waves, and JPY FX. |
| Live News, Transit, METAR & Power | `src/services/jpLiveApi.js`, `api/jp-live.js`, `scripts/fetch_jp_feeds.py` -> `public/data/jp-city-live.json` | NHK Live RSS (4 feeds), Yahoo Transit alerts, AviationWeather METAR (22 airports), TEPCO cp932 CSV power grid, JMA radar timestamps, and JPY FX snapshot. |
| Vector Map Pins & Math | `src/utils/mapPinIcons.js`, `src/utils/metrics.js` | Crisp geometric SVG markers (`buildVectorPinHtml`), 24 indicators (`METRICS`), and `haversineKm([lat1, lon1], [lat2, lon2])` array-pair signature. |

## 3. Domain Rules & Invariants
1. **Clean-Start Defaults & Mobile-First HUD (`<= 820px`)**: `activeMetric` defaults to `'none'` and all 35 overlays default to `false`. Mobile TopBar keeps 5 core KPI chips via `.kpi-desktop-only`, toolbar keeps `定位`/`車程`/`全日本`, clean legend hides on mobile via `.legend-clean-hidden`, and bottom nav provides 5 tabs.
2. **Universal 2-Stage Map Info Card UX**: Tapping any map marker first opens its Leaflet popup with injected **`詳情 ›` / `Details ›`** button; clicking it opens the full side drawer.
3. **No Traditional Emoji Map Markers**: Always use `buildVectorPinHtml` / SVG markers on the map.
4. **Google-Maps-Style Expressway Polylines**: Always render highways/bridges/tunnels as colored road polylines, never circle halos.
5. **Tiny Geocode De-Overlap Jitter**: Keep jitter within `±0.0005°` / `±0.0025°`.

## 4. Mandatory Pre-Commit & Post-Deploy Checklist
1. **Lint (`no-undef`)**: `npx oxlint -A all -D no-undef src/ ...` -> `OXlint no-undef clean!`
2. **Build**: `npm run build`
3. **Push**: `git push origin main || (git pull --rebase origin main && git push origin main)`
4. **Watch Deploy**: `gh run watch "$RUN_ID" -R kingtmc314/japananalysis --exit-status`
5. **Verify Live Domain**: Check `https://kingtmc314.github.io/japananalysis/` returns HTTP 200 and serves `v2.0.0`.
