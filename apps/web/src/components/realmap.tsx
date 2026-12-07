import { useEffect, useRef, useState } from 'react';
import { RouteMap } from './transport';

/** True while the browser window matches a media query (used to render one layout, not both). */
export function useMedia(q: string) {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => { const l = window.matchMedia(q); const f = () => setM(l.matches); f(); l.addEventListener('change', f); return () => l.removeEventListener('change', f); }, [q]);
  return m;
}

export interface MapPoint { lat: number; lng: number; label?: string }

const TILES = '/maps/canada.pmtiles';
let tilesOk: Promise<boolean> | null = null;
/** True when the self-hosted map file exists on the server (checked once). Otherwise we show the simple schematic map. */
export function haveTiles() {
  tilesOk ??= fetch(TILES, { headers: { Range: 'bytes=0-1' } }).then((r) => (r.status === 206 || r.status === 200) && !(r.headers.get('content-type') ?? '').includes('html')).catch(() => false);
  return tilesOk;
}

/** Straight-line distance plus ~25% for roads: always shown as "about". */
export function roadKm(points: MapPoint[]) {
  let km = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], r = Math.PI / 180;
    const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
    km += 12742 * Math.asin(Math.sqrt(h));
  }
  return Math.round((km * 1.25) / 5) * 5;
}

/** Real street map from our own tile file (no outside map company). City-level pins only; exact addresses are never plotted. */
export function RealMap({ points, height = 200, circle = false, showKm = true, km: kmIn, road }: { points: MapPoint[]; height?: number; circle?: boolean; showKm?: boolean; km?: number; road?: [number, number][] | null }) {
  const el = useRef<HTMLDivElement>(null);
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { let on = true; haveTiles().then((v) => on && setOk(v)); return () => { on = false; }; }, []);
  const key = points.map((p) => `${p.lat},${p.lng}`).join('|') + (road?.length ? `|road${road.length}` : '');
  useEffect(() => {
    if (!ok || !el.current) return;
    let map: import('maplibre-gl').Map | undefined, dead = false;
    (async () => {
      const { mapLib } = await import('./maplibre-loader'); const { maplibregl, baseLayers } = mapLib();
      if (dead || !el.current) return;
      // Place names are drawn by us as pins, so the base map needs no fonts or sprites.
      const base = baseLayers();
      const m = map = new maplibregl.Map({
        container: el.current, attributionControl: { compact: true },
        style: { version: 8, sources: { protomaps: { type: 'vector', url: `pmtiles://${location.origin}${TILES}`, attribution: '© <a href="https://openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors' } }, layers: base },
        cooperativeGestures: true, dragRotate: false, pitchWithRotate: false, touchPitch: false,
      } as any);
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      const bounds = new maplibregl.LngLatBounds();
      road?.forEach(([x, y]) => bounds.extend([x, y]));
      points.forEach((p, i) => {
        bounds.extend([p.lng, p.lat]);
        const n = document.createElement('div');
        n.className = 'rmpin' + (i === 0 ? ' a' : i === points.length - 1 ? ' b' : ' w');
        n.innerHTML = `<i></i>${i === 0 || i === points.length - 1 ? `<b>${(p.label ?? '').replace(/</g, '&lt;')}</b>` : ''}`;
        new maplibregl.Marker({ element: n, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(m);
      });
      m.on('load', () => {
        if (points.length > 1) {
          m.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: road?.length ? road : points.map((p) => [p.lng, p.lat]) } } });
          m.addLayer({ id: 'route-casing', type: 'line', source: 'route', paint: { 'line-color': '#fff', 'line-width': road?.length ? 8 : 0 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
          m.addLayer({ id: 'route', type: 'line', source: 'route', paint: road?.length ? { 'line-color': '#0F766E', 'line-width': 4.5 } : { 'line-color': '#0F766E', 'line-width': 4, 'line-dasharray': [1, 1.6] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
        }
        if (circle) { // approximate area, not a point
          m.addSource('area', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [points[0].lng, points[0].lat] } } });
          m.addLayer({ id: 'area', type: 'circle', source: 'area', paint: { 'circle-radius': 38, 'circle-color': '#2563EB', 'circle-opacity': 0.12, 'circle-stroke-color': '#2563EB', 'circle-stroke-width': 1.5 } });
        }
      });
      if (points.length > 1) m.fitBounds(bounds, { padding: { top: 56, bottom: 64, left: 60, right: 64 }, duration: 0, maxZoom: 12 });
      else m.jumpTo({ center: [points[0].lng, points[0].lat], zoom: 9 });
    })().catch(() => setOk(false));
    return () => { dead = true; map?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, key, circle]);
  if (ok === false) return <RouteMap points={points} height={height} />;
  const km = kmIn ?? (points.length > 1 ? roadKm(points) : 0);
  return (
    <div className="rmwrap" style={{ height }}>
      <div ref={el} className="rmmap" role="img" aria-label={`Map from ${points[0]?.label} to ${points[points.length - 1]?.label}`} />
      {ok === null && <div className="rmload">Loading map…</div>}
      {showKm && km > 0 && <span className="rmkm">about {km} km</span>}
    </div>
  );
}

export interface CityCount { city: string; lat: number; lng: number; drivers: number; requests: number }

/** Small Home map: numbered circles per city (drivers leaving = teal, open requests = blue). City level only. Hidden until real tiles exist. */
export function HomeMap({ cities, onPick, height = 190 }: { cities: CityCount[]; onPick: (c: CityCount, kind: 'drivers' | 'requests') => void; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const [ok, setOk] = useState<boolean | null>(null);
  const pick = useRef(onPick); pick.current = onPick;
  useEffect(() => { let on = true; haveTiles().then((v) => on && setOk(v)); return () => { on = false; }; }, []);
  const key = cities.map((c) => `${c.city}${c.drivers}/${c.requests}`).join('|');
  useEffect(() => {
    if (!ok || !el.current || !cities.length) return;
    let map: import('maplibre-gl').Map | undefined, dead = false;
    (async () => {
      const { mapLib } = await import('./maplibre-loader'); const { maplibregl, baseLayers } = mapLib();
      if (dead || !el.current) return;
      const base = baseLayers();
      const m = map = new maplibregl.Map({
        container: el.current, attributionControl: { compact: true },
        style: { version: 8, sources: { protomaps: { type: 'vector', url: `pmtiles://${location.origin}${TILES}`, attribution: '© <a href="https://openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors' } }, layers: base },
        cooperativeGestures: true, dragRotate: false, pitchWithRotate: false, touchPitch: false,
      } as any);
      const bounds = new maplibregl.LngLatBounds();
      for (const c of cities) {
        bounds.extend([c.lng, c.lat]);
        const n = document.createElement('div'); n.className = 'rmcity';
        const name = c.city.replace(/</g, '&lt;');
        n.innerHTML = `${c.drivers ? `<button type="button" class="rmc d" aria-label="${c.drivers} drivers leaving ${name}">${c.drivers}</button>` : ''}${c.requests ? `<button type="button" class="rmc r" aria-label="${c.requests} open requests in ${name}">${c.requests}</button>` : ''}<b>${name}</b>`;
        n.querySelector('.d')?.addEventListener('click', () => pick.current(c, 'drivers'));
        n.querySelector('.r')?.addEventListener('click', () => pick.current(c, 'requests'));
        new maplibregl.Marker({ element: n, anchor: 'center' }).setLngLat([c.lng, c.lat]).addTo(m);
      }
      if (cities.length > 1) m.fitBounds(bounds, { padding: 50, duration: 0, maxZoom: 9 }); else m.jumpTo({ center: [cities[0].lng, cities[0].lat], zoom: 8 });
    })().catch(() => setOk(false));
    return () => { dead = true; map?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, key]);
  if (!ok || !cities.length) return null;
  return (
    <div className="rmwrap rmhome" style={{ height }}>
      <div ref={el} className="rmmap" role="group" aria-label="Map of drivers and requests by city" />
      <span className="rmleg"><i className="d" />drivers leaving <i className="r" />open requests</span>
    </div>
  );
}
