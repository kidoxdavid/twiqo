import 'maplibre-gl/dist/maplibre-gl.css';
import * as maplibregl from 'maplibre-gl';
const { setWorkerUrl } = maplibregl;
import { Protocol } from 'pmtiles';
import { layers, namedFlavor } from '@protomaps/basemaps';

// The map's background worker is served from /maplibre/ (a copy of the library's own files), so no blob workers are needed.
let ready = false;
export function mapLib() {
  if (!ready) {
    setWorkerUrl(`${location.origin}/maplibre/maplibre-gl-worker.mjs`);
    maplibregl.addProtocol('pmtiles', new Protocol().tile);
    ready = true;
  }
  return { maplibregl, baseLayers: () => layers('protomaps', namedFlavor('light'), { lang: 'en' }).filter((l) => l.type !== 'symbol') };
}
