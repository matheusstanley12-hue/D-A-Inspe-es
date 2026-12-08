// Serviço de Roteamento Rodoviário e Urbano Real (Curvas e Vias reais - Estilo Google Maps)
// Utiliza o motor OSRM com cache inteligente em memória e fallback seguro offline

const routeCache = new Map<string, { coords: [number, number][]; distanceKm: number; durationMin: number }>();

/**
 * Calcula a distância em KM entre dois pontos de coordenadas (Haversine)
 */
export function calculateHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Raio da Terra em km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Busca a geometria real do trajeto que segue ruas, avenidas e rodovias reais
 * @param waypoints Array de coordenadas [latitude, longitude]
 */
export async function fetchRoadRoute(
  waypoints: [number, number][]
): Promise<{ coords: [number, number][]; distanceKm: number; durationMin: number }> {
  if (!waypoints || waypoints.length < 2) {
    return { coords: waypoints || [], distanceKm: 0, durationMin: 0 };
  }

  // Chave de cache baseada nas coordenadas com 4 casas decimais (~11 metros de precisão)
  const cacheKey = waypoints.map(pt => `${pt[0].toFixed(4)},${pt[1].toFixed(4)}`).join(';');
  const cached = routeCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    let totalOfflineKm = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      totalOfflineKm += calculateHaversineKm(waypoints[i][0], waypoints[i][1], waypoints[i + 1][0], waypoints[i + 1][1]);
    }
    return {
      coords: waypoints,
      distanceKm: Math.round(totalOfflineKm * 10) / 10,
      durationMin: Math.round((totalOfflineKm / 40) * 60),
    };
  }

  try {
    // OSRM espera formato longitude,latitude separados por ponto-e-vírgula
    const coordinatesQuery = waypoints.map(pt => `${pt[1]},${pt[0]}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordinatesQuery}?overview=full&geometries=geojson`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        // OSRM retorna geojson [longitude, latitude]. Inverte para Leaflet [latitude, longitude]
        const roadCoords: [number, number][] = route.geometry.coordinates.map((c: [number, number]) => [c[1], c[0]]);
        const distanceKm = Math.round((route.distance / 1000) * 10) / 10;
        const durationMin = Math.round(route.duration / 60);

        const result = { coords: roadCoords, distanceKm, durationMin };
        routeCache.set(cacheKey, result);
        return result;
      }
    }
  } catch (err) {
    console.warn('Roteador rodoviário offline ou demorou. Utilizando interpolação suave.', err);
  }

  // Fallback: cálculo Haversine ponto a ponto se serviço de rota estiver inacessível
  let totalKm = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    totalKm += calculateHaversineKm(waypoints[i][0], waypoints[i][1], waypoints[i + 1][0], waypoints[i + 1][1]);
  }

  const fallbackResult = {
    coords: waypoints,
    distanceKm: Math.round(totalKm * 10) / 10,
    durationMin: Math.round((totalKm / 40) * 60)
  };
  return fallbackResult;
}

/**
 * Resolução de Coordenadas para Cidades e Polos Industriais
 */
export function resolveOrderCoordinates(locationOrClient?: string, index: number = 0): [number, number] {
  if (!locationOrClient) return [-19.9208, -43.9378];
  const q = locationOrClient.toLowerCase();
  if (q.includes('betim')) return [-19.9678, -44.1983];
  if (q.includes('contagem')) return [-19.9387, -44.0298];
  if (q.includes('nova lima')) return [-19.9858, -43.8469];
  if (q.includes('santa luzia')) return [-19.7698, -43.8514];
  if (q.includes('sabará') || q.includes('sabara')) return [-19.8898, -43.8058];
  if (q.includes('sete lagoas')) return [-19.4608, -44.2468];
  if (q.includes('ipatinga')) return [-19.4688, -42.5367];
  if (q.includes('ouro branco')) return [-20.5218, -43.6914];
  if (q.includes('congonhas')) return [-20.4997, -43.8569];
  if (q.includes('são paulo') || q.includes('sao paulo') || q.includes(' sp')) return [-23.5505, -46.6333];
  if (q.includes('rio de janeiro') || q.includes(' rj')) return [-22.9068, -43.1729];
  if (q.includes('macaé') || q.includes('macae')) return [-22.3768, -41.7869];
  if (q.includes('santos')) return [-23.9618, -46.3322];
  if (q.includes('vitória') || q.includes('vitoria') || q.includes('tubarão') || q.includes('tubarao')) return [-20.3155, -40.3128];

  // Variação determinística no anel metropolitano da Sede (BH)
  const angle = (index * 65 * Math.PI) / 180;
  const radius = 0.035 + (index * 0.015);
  return [
    -19.9320 + Math.sin(angle) * radius,
    -43.9380 + Math.cos(angle) * radius
  ];
}

/**
 * Abrir Navegação GPS Oficial no Google Maps
 */
export function openGoogleMapsTurnByTurn(target: string | [number, number]) {
  const destination = Array.isArray(target)
    ? `${target[0]},${target[1]}`
    : encodeURIComponent(target);
  window.open(`https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`, '_blank', 'noopener,noreferrer');
}

/**
 * Abrir Navegação no Waze
 */
export function openWazeTurnByTurn(target: string | [number, number]) {
  const q = Array.isArray(target)
    ? `${target[0]},${target[1]}`
    : encodeURIComponent(target);
  window.open(`https://waze.com/ul?q=${q}&navigate=yes`, '_blank', 'noopener,noreferrer');
}
