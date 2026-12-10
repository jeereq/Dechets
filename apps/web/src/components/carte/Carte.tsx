'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Map as CarteLeaflet, LayerGroup, Marker } from 'leaflet';

/** Centre de Kinshasa, quand on n'a encore aucun point. */
export const KINSHASA = { latitude: -4.325, longitude: 15.322 };

export interface PointCarte {
  id: string;
  latitude: number;
  longitude: number;
  /** Texte de la bulle (nom, adresse…). */
  titre: string;
  detail?: string;
  /** Couleur du point (un abonné actif, à valider…). */
  couleur?: string;
}

/**
 * Carte OpenStreetMap (Leaflet, chargé seulement dans le navigateur).
 * Deux usages : afficher des points (carte des abonnés), ou placer et déplacer un seul repère
 * (positionner un abonné), avec `repere` et `onDeplacer`.
 */
export function Carte({
  points = [],
  repere,
  onDeplacer,
  onChoisir,
  hauteur = 420,
  etiquette,
  zoom = 13,
}: {
  points?: PointCarte[];
  /** Le repère à placer : clic sur la carte ou glisser le repère pour le déplacer. */
  repere?: { latitude: number; longitude: number } | null;
  onDeplacer?: (latitude: number, longitude: number) => void;
  onChoisir?: (id: string) => void;
  hauteur?: number;
  etiquette: string;
  zoom?: number;
}) {
  const boite = useRef<HTMLDivElement>(null);
  const carte = useRef<CarteLeaflet | null>(null);
  const couche = useRef<LayerGroup | null>(null);
  const marque = useRef<Marker | null>(null);
  const L = useRef<typeof import('leaflet') | null>(null);
  const rappels = useRef({ onDeplacer, onChoisir });
  rappels.current = { onDeplacer, onChoisir };
  const pret = useRef<Promise<void> | null>(null);

  // Création de la carte, une seule fois.
  useEffect(() => {
    let annule = false;
    pret.current = (async () => {
      const leaflet = (await import('leaflet')).default;
      if (annule || !boite.current) return;
      L.current = leaflet;
      const depart = repere ?? points[0] ?? KINSHASA;
      const m = leaflet.map(boite.current, { zoomControl: true, attributionControl: true }).setView([depart.latitude, depart.longitude], zoom);
      leaflet
        .tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        })
        .addTo(m);
      couche.current = leaflet.layerGroup().addTo(m);
      m.on('click', (e) => rappels.current.onDeplacer?.(e.latlng.lat, e.latlng.lng));
      carte.current = m;
    })();
    return () => {
      annule = true;
      carte.current?.remove();
      carte.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Les points.
  useEffect(() => {
    void pret.current?.then(() => {
      const leaflet = L.current;
      const m = carte.current;
      if (!leaflet || !m || !couche.current) return;
      couche.current.clearLayers();
      for (const p of points) {
        const rond = leaflet.circleMarker([p.latitude, p.longitude], {
          radius: 7,
          weight: 2,
          color: '#ffffff',
          fillColor: p.couleur ?? '#0f7a3d',
          fillOpacity: 0.95,
        });
        const bulle = document.createElement('div');
        const t = document.createElement('strong');
        t.textContent = p.titre;
        bulle.appendChild(t);
        if (p.detail) {
          const d = document.createElement('div');
          d.textContent = p.detail;
          bulle.appendChild(d);
        }
        rond.bindTooltip(bulle, { direction: 'top', offset: [0, -6] });
        rond.on('click', () => rappels.current.onChoisir?.(p.id));
        rond.addTo(couche.current);
      }
      if (points.length > 1 && !repere) {
        m.fitBounds(leaflet.latLngBounds(points.map((p) => [p.latitude, p.longitude] as [number, number])), { padding: [30, 30], maxZoom: 16 });
      } else if (points.length === 1 && !repere) {
        m.setView([points[0]!.latitude, points[0]!.longitude], 16);
      }
    });
  }, [points, repere]);

  // Le repère déplaçable.
  useEffect(() => {
    void pret.current?.then(() => {
      const leaflet = L.current;
      const m = carte.current;
      if (!leaflet || !m) return;
      if (!repere) {
        marque.current?.remove();
        marque.current = null;
        return;
      }
      const pos: [number, number] = [repere.latitude, repere.longitude];
      if (!marque.current) {
        const icone = leaflet.divIcon({ className: 'carte-repere', html: '<span></span>', iconSize: [30, 42], iconAnchor: [15, 40] });
        marque.current = leaflet.marker(pos, { draggable: Boolean(rappels.current.onDeplacer), icon: icone, keyboard: true, title: etiquette }).addTo(m);
        marque.current.on('dragend', () => {
          const p = marque.current!.getLatLng();
          rappels.current.onDeplacer?.(p.lat, p.lng);
        });
        m.setView(pos, Math.max(m.getZoom(), 17));
      } else {
        marque.current.setLatLng(pos);
      }
    });
  }, [repere, etiquette]);

  return <div ref={boite} className="carte" style={{ height: hauteur }} role="region" aria-label={etiquette} />;
}

export { lienItineraire, positionDuTelephone } from '@/lib/geo';
