import { useEffect, useRef, useState } from 'react';
import {
  Map as MapLibre,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { BlockEvent } from '../../shared/event.ts';
import { eventStatus, timeRangeLabel } from '../../shared/status.ts';
import { eventPath, navigate } from '../router.tsx';
import type { Theme } from '../theme.ts';
import { placeTitle } from './EventRow.tsx';

// The bundler renames files, so the library cannot find its own worker.
setWorkerUrl(new URL(workerUrl, window.location.href).href);

const STYLE_URL: Record<Theme, string> = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
const CENTER_BOUNDS: [[number, number], [number, number]] = [[34.3, 31.2], [35.6, 33.1]];
const CREDIT_OPEN_MS = 6_000;
const CLOSE_ZOOM = { place: 14.5, city: 11.5 } as const;

/** The free style prints Latin and local names together. Hebrew readers need one. */
function withHebrewLabels(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    layers: style.layers.map((layer) => {
      const field = layer.type === 'symbol' ? JSON.stringify(layer.layout?.['text-field'] ?? '') : '';
      if (layer.type !== 'symbol' || !field.includes('name')) return layer;
      return {
        ...layer,
        layout: { ...layer.layout, 'text-field': ['coalesce', ['get', 'name:he'], ['get', 'name']] },
      };
    }),
  };
}

function groupByPoint(events: readonly BlockEvent[]): BlockEvent[][] {
  const groups = new globalThis.Map<string, BlockEvent[]>();
  for (const event of events) {
    if (!event.coords) continue;
    const key = event.coords.map((value) => value.toFixed(4)).join();
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  return [...groups.values()];
}

interface Pin {
  eventId: string;
  coords: [number, number];
  tone: string;
  precision: string;
  isSelected: boolean;
  count: number;
  label: string;
}

function describePin(group: readonly BlockEvent[], selectedId: string | null, now: number): Pin {
  const event = group.find((item) => item.id === selectedId) ?? group[0]!;
  const status = eventStatus(event, now);
  const more = group.length > 1 ? `, ועוד ${group.length - 1} באותו מקום` : '';
  return {
    eventId: event.id,
    coords: event.coords!,
    tone: status.tone,
    precision: event.coordsPrecision ?? 'city',
    isSelected: event.id === selectedId,
    count: group.length,
    label: `${placeTitle(event)}, ${timeRangeLabel(event)}, ${status.label}${more}`,
  };
}

function createPinElement(pin: Pin): HTMLElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'pin';
  element.dataset.tone = pin.tone;
  element.dataset.precision = pin.precision;
  if (pin.isSelected) element.dataset.selected = 'true';
  if (pin.count > 1) element.textContent = String(pin.count);
  element.setAttribute('aria-label', pin.label);
  element.addEventListener('click', () => navigate(eventPath(pin.eventId)));
  return element;
}

interface MapViewProps {
  events: readonly BlockEvent[];
  selected: BlockEvent | null;
  /** Events of the town the reader opened. */
  focused: readonly BlockEvent[];
  theme: Theme;
  now: number;
}

export default function MapView({ events, selected, focused, theme, now }: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!container.current) return;
    let instance: MapLibre;
    try {
      instance = new MapLibre({
        container: container.current,
        bounds: CENTER_BOUNDS,
        maxBounds: [[32, 28], [38, 35]],
        cooperativeGestures: window.matchMedia('(pointer: coarse)').matches,
        dragRotate: false,
        locale: {
          'NavigationControl.ZoomIn': 'הגדלה',
          'NavigationControl.ZoomOut': 'הקטנה',
          'Map.Title': 'מפת חסימות והפגנות',
          'AttributionControl.ToggleAttribution': 'זכויות יוצרים של המפה',
          'CooperativeGesturesHandler.MobileHelpText': 'הזיזו את המפה בשתי אצבעות',
        },
      });
    } catch (error) {
      console.error('The map could not start', error);
      setHasFailed(true);
      return;
    }
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-left');
    setMap(instance);
    // On a phone the open credit line covers pins. OpenStreetMap allows folding it after five seconds.
    const foldCredit = window.setTimeout(() => {
      instance.getContainer().querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
    }, CREDIT_OPEN_MS);
    return () => {
      window.clearTimeout(foldCredit);
      setMap(null);
      instance.remove();
    };
  }, []);

  useEffect(() => {
    map?.setStyle(STYLE_URL[theme], { transformStyle: (_, next) => withHebrewLabels(next) });
  }, [map, theme]);

  const isListed = !selected || events.some((event) => event.id === selected.id);
  const pinned = isListed ? events : [...events, selected];
  // Compared as text, so pins are rebuilt (and lose keyboard focus) only when one really changes.
  const pinsText = JSON.stringify(groupByPoint(pinned).map((group) => describePin(group, selected?.id ?? null, now)));
  useEffect(() => {
    if (!map) return;
    const markers = (JSON.parse(pinsText) as Pin[]).map((pin) =>
      new Marker({ element: createPinElement(pin) }).setLngLat(pin.coords).addTo(map),
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [map, pinsText]);

  const inView = focused.some((event) => event.coords) ? focused : events;
  const points = inView.flatMap((event) => (event.coords ? [event.coords.join()] : [])).join(';');
  const focus = selected?.coords ? `${selected.coords.join()}|${selected.coordsPrecision}` : null;
  useEffect(() => {
    if (!map) return;
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (focus) {
      const [coords, precision] = focus.split('|') as [string, 'place' | 'city'];
      const [lng, lat] = coords.split(',').map(Number) as [number, number];
      map.easeTo({ center: [lng, lat], zoom: CLOSE_ZOOM[precision], animate });
      return;
    }
    const all = points ? points.split(';').map((point) => point.split(',').map(Number) as [number, number]) : [];
    if (all.length === 0) {
      map.fitBounds(CENTER_BOUNDS, { animate });
      return;
    }
    const lngs = all.map(([lng]) => lng);
    const lats = all.map(([, lat]) => lat);
    map.fitBounds(
      [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      { padding: 56, maxZoom: 12, animate },
    );
  }, [map, points, focus]);

  if (hasFailed) return <p className="map-message">המפה לא נטענה בדפדפן הזה. כל המידע נמצא ברשימה.</p>;
  return <div ref={container} className="map-canvas" />;
}
