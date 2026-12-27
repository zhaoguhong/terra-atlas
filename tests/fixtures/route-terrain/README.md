# Route elevation fixtures

The PNG paths preserve the real Terrarium zoom, column and row. Each PNG contains the sampled pixels and a one-pixel collar from the original tile. Unsampled pixels are transparent. Mapzen / Tilezen processed the source elevation data, including USGS SRTM and GMTED2010 and NOAA ETOPO1. The tiles retain their original attribution and data terms. [Terrain Tiles attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)

`routes.json` records longitude, latitude and waypoint order. `expected.json` records both Terrarium measurements and the Copernicus reference. Stop pairs are in metres, Terrarium first. `inputs.sha256.json` pins the original PNGs and GeoTIFFs. The optional `--refine` comparison also checks seven higher zoom tiles against `refinement.sha256.json`. Those tiles stay in the raw cache. The independent sampling method, reproduction commands and scope of the checks are in the [route audit](../../../docs/route-terrain-audit.md).

Copernicus reference values produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. [Product licence and attribution](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)
