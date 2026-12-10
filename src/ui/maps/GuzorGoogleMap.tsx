import { useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, Map as GoogleMap, AdvancedMarker, Pin, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type { MapMouseEvent } from '@vis.gl/react-google-maps';
import { useGame } from '@/stores/gameStore';
import { gameRef } from '@/game/Game';
import { NAV } from '@/game/nav/Navigator';
import { POIS } from '@/game/world/cityLayout';
import { GUZOR_CENTER, latLngToWorld, worldToLatLng, type LatLngLiteral } from '@/game/world/guzor/geo';

const API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

type MapTypeId = 'hybrid' | 'satellite' | 'roadmap';

interface ComputedRouteLike {
  distanceMeters?: number;
  durationMillis?: number;
  path?: google.maps.LatLng[];
  createPolylines?: () => google.maps.Polyline[];
}

interface RoutesLibraryLike {
  Route?: {
    computeRoutes: (req: {
      origin: LatLngLiteral;
      destination: LatLngLiteral;
      travelMode: string;
      fields: string[];
    }) => Promise<{ routes?: ComputedRouteLike[] }>;
  };
}

interface PlaceResultLike {
  displayName?: string;
  formattedAddress?: string;
  location?: google.maps.LatLng | { lat: () => number; lng: () => number };
}

interface PlacesLibraryLike {
  Place?: {
    searchByText: (req: {
      textQuery: string;
      fields: string[];
      locationBias?: { center: LatLngLiteral; radius: number };
      maxResultCount?: number;
    }) => Promise<{ places?: PlaceResultLike[] }>;
  };
}

function isQuotaError(err: unknown): boolean {
  const s = String(err ?? '');
  return s.includes('RESOURCE_EXHAUSTED') || s.includes('OVER_QUERY_LIMIT') || s.includes('QuotaExceeded');
}

function RouteOverlay({
  origin,
  destination,
  onSummary,
}: {
  origin: LatLngLiteral;
  destination: LatLngLiteral | null;
  onSummary: (info: string | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as RoutesLibraryLike | null;
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const inFlightRef = useRef(false);
  const lastKeyRef = useRef('');

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    if (!map || !routesLib?.Route || !destination) {
      onSummary(null);
      lastKeyRef.current = '';
      return;
    }

    const key = `${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}->${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;
    if (key === lastKeyRef.current || inFlightRef.current) return;

    let cancelled = false;
    inFlightRef.current = true;
    lastKeyRef.current = key;

    routesLib.Route.computeRoutes({
      origin,
      destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis'],
    })
      .then((res) => {
        if (cancelled) return;
        const primary = res?.routes?.[0];
        if (!primary) {
          onSummary(null);
          return;
        }
        let drawn: google.maps.Polyline[] = [];
        if (typeof primary.createPolylines === 'function') {
          drawn = primary.createPolylines();
          drawn.forEach((p) => p.setMap(map));
        } else if (primary.path && primary.path.length > 1) {
          const line = new google.maps.Polyline({
            path: primary.path,
            strokeColor: '#2bb3c0',
            strokeOpacity: 0.9,
            strokeWeight: 5,
            map,
          });
          drawn = [line];
        }
        polylinesRef.current = drawn;
        const km = ((primary.distanceMeters ?? 0) / 1000).toFixed(2);
        const min = Math.max(1, Math.round((primary.durationMillis ?? 0) / 60000));
        onSummary(`Yo‘nalish: ${km} km (~${min} daq)`);
      })
      .catch((err) => {
        if (cancelled) return;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onSummary(null);
      })
      .finally(() => {
        inFlightRef.current = false;
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routesLib, origin.lat, origin.lng, destination?.lat, destination?.lng, onSummary]);

  return null;
}

function PlaceSearchBar({
  onSelectPlace,
}: {
  onSelectPlace: (loc: LatLngLiteral, name: string) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places') as PlacesLibraryLike | null;
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<{ name: string; addr: string; loc: LatLngLiteral }[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || !placesLib?.Place || busy) return;
    setBusy(true);
    setSearchError(null);
    try {
      const fullQuery = q.toLowerCase().includes('guzor') || q.toLowerCase().includes('g‘uzor') ? q : `${q}, G'uzor, Qashqadaryo`;
      const res = await placesLib.Place.searchByText({
        textQuery: fullQuery,
        fields: ['displayName', 'location', 'formattedAddress'],
        locationBias: { center: GUZOR_CENTER, radius: 6000 },
        maxResultCount: 5,
      });
      const list = (res?.places ?? [])
        .map((p) => {
          const locObj = p.location;
          if (!locObj) return null;
          const lat = typeof locObj.lat === 'function' ? locObj.lat() : Number(locObj.lat);
          const lng = typeof locObj.lng === 'function' ? locObj.lng() : Number(locObj.lng);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          return {
            name: p.displayName || q,
            addr: p.formattedAddress || 'G‘uzor',
            loc: { lat, lng },
          };
        })
        .filter((x): x is { name: string; addr: string; loc: LatLngLiteral } => x !== null);
      setResults(list);
      if (list.length === 0) setSearchError('Joy topilmadi.');
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setSearchError('Qidiruvda xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <form className="gmap-search" onSubmit={handleSubmit}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="G‘uzor manzilini qidiring (masalan: Hokimiyat, Bozor)…"
        />
        <button type="submit" className="btn primary" disabled={busy || !query.trim()}>
          {busy ? '…' : 'Izlash'}
        </button>
      </form>
      {searchError && <span className="k" style={{ color: '#ff9a92' }}>{searchError}</span>}
      {results.length > 0 && (
        <div className="gmap-results">
          {results.map((r, i) => (
            <button
              key={`${r.name}-${i}`}
              type="button"
              className="li"
              onClick={() => {
                map?.panTo(r.loc);
                map?.setZoom(16);
                onSelectPlace(r.loc, r.name);
                setResults([]);
              }}
            >
              <b>{r.name}</b>
              <span>{r.addr}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function GuzorGoogleMap({ onFallback2D }: { onFallback2D?: () => void }) {
  const waypoint = useGame((s) => s.waypoint);
  const mission = useGame((s) => s.mission);
  const [mapType, setMapType] = useState<MapTypeId>('hybrid');
  const [showRoute, setShowRoute] = useState(true);
  const [routeSummary, setRouteSummary] = useState<string | null>(null);
  const [searchPin, setSearchPin] = useState<{ pos: LatLngLiteral; name: string } | null>(null);

  const g = gameRef.current;
  const playerPos = g?.playerPos ?? { x: 0, z: 0 };
  const playerLatLng = useMemo(() => worldToLatLng(playerPos.x, playerPos.z), [playerPos.x, playerPos.z]);
  const waypointLatLng = useMemo(() => (waypoint ? worldToLatLng(waypoint.x, waypoint.z) : null), [waypoint?.x, waypoint?.z]);
  const missionStep = mission?.steps[mission.stepIndex];
  const missionLatLng = useMemo(
    () => (missionStep ? worldToLatLng(missionStep.pos.x, missionStep.pos.z) : null),
    [missionStep?.pos.x, missionStep?.pos.z],
  );
  const routeTarget = waypointLatLng ?? missionLatLng;

  const setWorldWaypoint = (lat: number, lng: number, label = 'Google Maps manzili') => {
    const { pos, clamped } = latLngToWorld(lat, lng);
    useGame.setState({ waypoint: pos });
    NAV.setTarget(pos);
    useGame.getState().notify(
      clamped ? `${label} o‘yin chegarasiga yaqinlashtirilib belgilandi` : `GPS: ${label}`,
      'info',
    );
  };

  const handleMapClick = (e: MapMouseEvent) => {
    const ll = e.detail?.latLng;
    if (!ll) return;
    setSearchPin(null);
    setWorldWaypoint(ll.lat, ll.lng);
  };

  if (!API_KEY) {
    return (
      <div className="card">
        <b>Google Maps API kaliti sozlanmagan</b>
        <span className="k">
          Real G‘uzor xaritasi uchun <code>VITE_GOOGLE_MAPS_API_KEY</code> muhit o‘zgaruvchisini kiriting. Hozircha 2D shahar chizmasidan foydalanishingiz mumkin.
        </span>
        {onFallback2D && (
          <div className="row">
            <button className="btn primary" onClick={onFallback2D}>2D chizmani ochish</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="gmap-shell">
      <APIProvider apiKey={API_KEY} language="uz" region="UZ">
        <PlaceSearchBar
          onSelectPlace={(loc, name) => {
            setSearchPin({ pos: loc, name });
            setWorldWaypoint(loc.lat, loc.lng, name);
          }}
        />
        <div className="gmap-toolbar">
          <div className="seg">
            {([
              ['hybrid', 'Gibrid (Sputnik + Yo‘llar)'],
              ['satellite', 'Sputnik'],
              ['roadmap', 'Xarita'],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" className={mapType === id ? 'on' : ''} onClick={() => setMapType(id)}>
                {label}
              </button>
            ))}
          </div>
          <span className="spacer" />
          <button type="button" className={`btn ${showRoute ? 'primary' : ''}`} onClick={() => setShowRoute((v) => !v)}>
            {showRoute ? 'Yo‘nalish yoniq' : 'Yo‘nalish o‘chiq'}
          </button>
          {waypoint && (
            <button type="button" className="btn" onClick={() => useGame.setState({ waypoint: null })}>
              Manzilni o‘chirish
            </button>
          )}
        </div>

        <div className="gmap-canvas">
          <GoogleMap
            defaultCenter={playerLatLng}
            defaultZoom={15}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            mapTypeId={mapType}
            gestureHandling="greedy"
            onClick={handleMapClick}
            style={{ width: '100%', height: '100%' }}
          >
            <AdvancedMarker position={playerLatLng} title="Sizning joylashuvingiz">
              <Pin background="#2bb3c0" borderColor="#0e1b2c" glyphColor="#ffffff" scale={1.15} />
            </AdvancedMarker>

            {missionLatLng && (
              <AdvancedMarker
                position={missionLatLng}
                title={missionStep?.label ?? 'Joriy ish'}
                onClick={() => missionStep && setWorldWaypoint(missionLatLng.lat, missionLatLng.lng, missionStep.label)}
              >
                <Pin background="#e9b44c" borderColor="#0e1b2c" glyphColor="#0e1b2c" />
              </AdvancedMarker>
            )}

            {waypointLatLng && (
              <AdvancedMarker position={waypointLatLng} title="Belgilangan GPS manzili">
                <Pin background="#4fb06d" borderColor="#0e1b2c" glyphColor="#ffffff" />
              </AdvancedMarker>
            )}

            {searchPin && (
              <AdvancedMarker position={searchPin.pos} title={searchPin.name}>
                <Pin background="#c8423b" borderColor="#ffffff" glyphColor="#ffffff" />
              </AdvancedMarker>
            )}

            {POIS.filter((p) => p.kind !== 'property').slice(0, 12).map((p) => {
              const pos = worldToLatLng(p.pos.x, p.pos.z);
              return (
                <AdvancedMarker
                  key={p.id}
                  position={pos}
                  title={p.name}
                  onClick={() => setWorldWaypoint(pos.lat, pos.lng, p.name)}
                >
                  <div
                    style={{
                      background: 'rgba(14, 27, 44, 0.88)',
                      color: '#ede6d8',
                      border: '1px solid rgba(43,179,192,0.7)',
                      borderRadius: 6,
                      padding: '2px 5px',
                      fontSize: 10,
                      fontWeight: 800,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
                    }}
                  >
                    {p.glyph}
                  </div>
                </AdvancedMarker>
              );
            })}

            {showRoute && (
              <RouteOverlay
                origin={playerLatLng}
                destination={routeTarget}
                onSummary={setRouteSummary}
              />
            )}
          </GoogleMap>
        </div>

        <div className="gmap-meta">
          <span>Firuza: siz · Yashil: GPS · Sariq: ish</span>
          {routeSummary && <span className="badge ok">{routeSummary}</span>}
          <span className="spacer" />
          <span style={{ fontSize: 11 }}>
            G‘uzor: {playerLatLng.lat.toFixed(4)}°N, {playerLatLng.lng.toFixed(4)}°E
          </span>
        </div>
      </APIProvider>
    </div>
  );
}
