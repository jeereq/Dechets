/** Outils de position sans la carte (pas de Leaflet ici : chargeable partout). */

/** Lien d'itinéraire (Google Maps) jusqu'à une position. */
export const lienItineraire = (latitude: number, longitude: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;

/**
 * La position du téléphone, avec sa précision. Refus, pas de GPS ou trop long : un message clair.
 */
export function positionDuTelephone(textes: { indisponible: string; refuse: string; delai: string }) {
  return new Promise<{ latitude: number; longitude: number; precision: number }>((resoudre, rejeter) => {
    if (!('geolocation' in navigator)) return rejeter(new Error(textes.indisponible));
    navigator.geolocation.getCurrentPosition(
      (p) => resoudre({ latitude: p.coords.latitude, longitude: p.coords.longitude, precision: p.coords.accuracy }),
      (e) => rejeter(new Error(e.code === e.PERMISSION_DENIED ? textes.refuse : e.code === e.TIMEOUT ? textes.delai : textes.indisponible)),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}
