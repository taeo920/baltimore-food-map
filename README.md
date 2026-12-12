# Baltimore Foodie

A static Baltimore restaurant atlas. Browse the directory and OpenStreetMap side by side, or switch between the list and map on a phone. Open a restaurant from either view to see its hours, parking, prices, menu and website.

## Run locally

From this folder, run `python3 -m http.server 4178 --directory docs` and visit [the local atlas](http://localhost:4178/). The site needs a static HTTP server and has no build step.

## Update the guide

Edit [docs/restaurants.json](docs/restaurants.json). Each restaurant has a permanent ID, a name, a neighborhood, a street address, coordinates in latitude/longitude order, a cuisine, tags, dietary options, and a price tier from 1 (budget) to 4 (splurge). Price is an editorial estimate. The default guide order follows the array. Each menu has a label and URL. Leave `knownFor` empty to hide that section and set `photo` to `null` to use the cuisine illustration.

Give each branch its own ID and add its city and state in `locality`. The map opens over Baltimore. **Fit restaurants on map** shows the full extent of the current results, including branches outside the city.

The starter addresses and regular hours were checked in December 2026 against the linked restaurant sites and listings. Coordinates are address-level matches from the [US Census Geocoder](https://geocoding.geo.census.gov/geocoder/). Dietary categories indicate menu options. Restaurant-specific notes appear where published.

Favorites, visits and want-to-go entries use browser local storage. Each browser profile keeps its own lists. Keep restaurant IDs stable when editing the directory.

## GitHub Pages

The publishing directory is `/docs` on `main`. In Settings → Pages, choose **Deploy from a branch**, **main**, and **/docs**, then save. Updates to the directory publish with each push. All site assets and data use relative paths.

## Map and photo credits

The bundled Baltimore overview is a rendered work from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), distributed through [OpenFreeMap](https://openfreemap.org/) in the [OpenMapTiles schema](https://openmaptiles.org/). The source vector tiles for this extent use [OpenFreeMap's November 22, 2026 snapshot](https://tiles.openfreemap.org/planet/20261122_124456_pt/12/1176/1560.pbf) at zoom 12, x 1174–1178, y 1558–1563. The underlying map data is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Closer zooms and areas outside the overview load standard OpenStreetMap tiles.

Restaurant photographs are resized copies from Wikimedia Commons. Each photo record links to the original, creator and license, and the restaurant detail displays the credit. Crops in the interface use CSS. The crest and harbor illustration were generated for this guide. Leaflet and Lucide license files accompany their assets in `docs/vendor`.
