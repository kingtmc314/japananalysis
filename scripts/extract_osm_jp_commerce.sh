#!/usr/bin/env bash
set -euo pipefail

OSM_DIR="/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c766b532-5748-41e7-97d3-9f75f9f5d5f2/scratch/osm"
mkdir -p "$OSM_DIR"

REGIONS=(shikoku hokkaido chugoku tohoku kyushu kansai chubu kanto)

for r in "${REGIONS[@]}"; do
  COMM_GEO="$OSM_DIR/${r}-commerce.geojsonseq"

  if [[ -s "$COMM_GEO" ]] && grep -m1 -q '"geometry":' "$COMM_GEO"; then
    echo "=== [$r] Commerce already extracted, skipping ==="
    continue
  fi

  TMP_PBF="$OSM_DIR/${r}-comm-tmp.osm.pbf"
  COMM_PBF="$OSM_DIR/${r}-commerce.osm.pbf"
  rm -f "$TMP_PBF" "$COMM_PBF"

  echo "=== [$r] Downloading PBF from osm.fr ==="
  curl -fsSL --retry 3 --retry-delay 4 "https://download.openstreetmap.fr/extracts/asia/japan/${r}-latest.osm.pbf" -o "$TMP_PBF"

  echo "=== [$r] Extracting malls, hotels, konbini, restaurants, cafes, supermarkets & drugstores ==="
  osmium tags-filter "$TMP_PBF" \
    nwr/shop=mall,department_store,shopping_centre,wholesale,electronics,convenience,supermarket,chemist,drugstore,variety_store,discount,general,bakery,pastry,confectionery \
    nwr/tourism=hotel,motel,hostel,guest_house,chalet,apartment,alpine_hut,resort \
    nwr/amenity=restaurant,fast_food,cafe,izakaya,food_court,pub,bar,ice_cream,pharmacy \
    -o "$COMM_PBF" --overwrite

  osmium export "$COMM_PBF" -u type_id -f geojsonseq -o "$COMM_GEO" --overwrite
  rm -f "$TMP_PBF" "$COMM_PBF"
  ls -lh "$COMM_GEO"
done

echo "=== ALL 8 REGIONS COMMERCE EXTRACTED SUCCESSFULLY ==="
