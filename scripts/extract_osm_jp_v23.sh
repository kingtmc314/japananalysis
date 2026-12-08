#!/usr/bin/env bash
set -euo pipefail

OSM_DIR="/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c766b532-5748-41e7-97d3-9f75f9f5d5f2/scratch/osm"
mkdir -p "$OSM_DIR"

REGIONS=(shikoku hokkaido chugoku tohoku kyushu kansai chubu kanto)

for r in "${REGIONS[@]}"; do
  RAIL_GEO="$OSM_DIR/${r}-rail-v23.geojsonseq"
  RAIL_OPL="$OSM_DIR/${r}-rail-v23-rels.opl"
  AMEN_GEO="$OSM_DIR/${r}-amenities.geojsonseq"
  BR_GEO="$OSM_DIR/${r}-bridges.geojsonseq"

  if [[ -s "$RAIL_GEO" && -s "$RAIL_OPL" && -s "$AMEN_GEO" ]] && grep -m1 -q '"id":"' "$RAIL_GEO" && grep -m1 -q '"id":"' "$AMEN_GEO"; then
    if [[ "$r" != "chugoku" && "$r" != "kyushu" ]] || ([[ -s "$BR_GEO" ]] && grep -m1 -q '"id":"' "$BR_GEO"); then
      echo "=== [$r] Already extracted (with id), skipping ==="
      continue
    fi
  fi

  TMP_PBF="$OSM_DIR/${r}-tmp.osm.pbf"
  rm -f "$TMP_PBF" "$OSM_DIR/${r}-rail-v23.osm.pbf" "$OSM_DIR/${r}-bridges.osm.pbf" "$OSM_DIR/${r}-amenities.osm.pbf"

  echo "=== [$r] Downloading PBF from osm.fr ==="
  curl -fsSL --retry 3 --retry-delay 4 "https://download.openstreetmap.fr/extracts/asia/japan/${r}-latest.osm.pbf" -o "$TMP_PBF"

  echo "=== [$r] Extracting rail + aerialway + guideway + stations ==="
  osmium tags-filter "$TMP_PBF" \
    w/railway \
    w/aerialway=cable_car,gondola,mixed_lift,chair_lift \
    w/highway=bus_guideway \
    n/railway=station,halt,tram_stop,stop \
    n/public_transport=station,stop_position \
    n/aerialway=station \
    r/route=railway,train,subway,light_rail,tram,monorail,funicular,aerialway,trolleybus \
    -o "$OSM_DIR/${r}-rail-v23.osm.pbf" --overwrite
  osmium export "$OSM_DIR/${r}-rail-v23.osm.pbf" -u type_id -f geojsonseq -o "$RAIL_GEO" --overwrite
  osmium cat "$OSM_DIR/${r}-rail-v23.osm.pbf" -t relation -f opl -o "$RAIL_OPL" --overwrite
  rm -f "$OSM_DIR/${r}-rail-v23.osm.pbf"

  if [[ "$r" == "chugoku" || "$r" == "kyushu" ]]; then
    echo "=== [$r] Extracting bridges (Tsunoshima / Irabu) ==="
    osmium tags-filter "$TMP_PBF" w/bridge=yes 'w/name=*角島大橋*' 'w/name=*伊良部大橋*' -o "$OSM_DIR/${r}-bridges.osm.pbf" --overwrite
    osmium export "$OSM_DIR/${r}-bridges.osm.pbf" -u type_id -f geojsonseq -o "$BR_GEO" --overwrite
    rm -f "$OSM_DIR/${r}-bridges.osm.pbf"
  fi

  echo "=== [$r] Extracting amenities (Michi-no-Eki, SA/PA, Fuel, EV, Toilets, Water) ==="
  osmium tags-filter "$TMP_PBF" \
    nwr/highway=services,rest_area \
    nwr/designation=Michi-no-Eki \
    'nwr/name=*道の駅*' \
    nwr/amenity=fuel,charging_station,toilets,drinking_water,water_point,services \
    nwr/natural=spring \
    -o "$OSM_DIR/${r}-amenities.osm.pbf" --overwrite
  osmium export "$OSM_DIR/${r}-amenities.osm.pbf" -u type_id -f geojsonseq -o "$AMEN_GEO" --overwrite
  rm -f "$OSM_DIR/${r}-amenities.osm.pbf"

  rm -f "$TMP_PBF"
  ls -lh "$RAIL_GEO" "$AMEN_GEO"
done

echo "=== ALL 8 REGIONS EXTRACTED SUCCESSFULLY ==="
