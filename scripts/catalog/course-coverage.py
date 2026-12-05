"""List all itinerary research regions and their official route evidence status."""
import csv
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
dataset = json.loads((ROOT / 'docs/research/korea-tour-courses/korea-tour-courses-358.json').read_text(encoding='utf-8'))
verified_code = (ROOT / 'src/data/verifiedCourses.ts').read_text(encoding='utf-8')
routes = dict(re.findall(r'\{ region: "([^"]+)".*?sourceUrl: "([^"]+)"', verified_code))
ids = {row['id'] for row in dataset['regions']}
if len(ids) != len(dataset['regions']) or len(ids) != dataset['totalRegions']:
    raise SystemExit('Duplicate or missing legacy region rows')
if not routes.keys() <= ids:
    raise SystemExit(f'Unknown route regions: {routes.keys() - ids}')
writer = csv.writer(sys.stdout)
writer.writerow(['area', 'region_id', 'name', 'evidence_status', 'official_route_source'])
for row in sorted(dataset['regions'], key=lambda r: (r['area'], r['id'])):
    source = routes.get(row['id'], '')
    writer.writerow([row['area'], row['id'], row['name'], 'route-evidence' if source else 'pending', source])
