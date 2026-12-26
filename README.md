# Bengaluru Tree Map

More than 600,000 trees from Bengaluru's BBMP tree census, on one interactive map.

- **Map:** zoom from city-wide clusters down to single trees, coloured by species.
- **Analytics:** total trees, species and wards, the most common species, and the wards with the most trees.

Built with plain JavaScript, [Leaflet](https://leafletjs.com), [Supercluster](https://github.com/mapbox/supercluster) and [Chart.js](https://www.chartjs.org). There is no build step.

## Run it

The census file is about 240 MB and stored with [Git LFS](https://git-lfs.com), so install that first.

```bash
git lfs install
git clone https://github.com/adityapokuri229/BengaluruTreeMap.git
cd BengaluruTreeMap
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). The first load takes a while because the browser reads the whole census.

## Data

Trees come from the BBMP tree census. Coverage varies between wards, so an empty area on the map may simply not have been surveyed.

For a score that combines trees with parks, buses and metro, see the [Bengaluru Livability Index](https://blrindex.vercel.app).
