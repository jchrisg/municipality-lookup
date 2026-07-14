// Maps the raw NAME field from the boundary data to a friendly label + tax jurisdiction name.
const MUNICIPALITY_LABELS = {
  'Larchmont': 'Village of Larchmont',
  'Mamaroneck Village': 'Village of Mamaroneck',
  'Mamaroneck Town': 'Town of Mamaroneck (unincorporated)',
};

// Standard ray-casting point-in-polygon test for a single ring.
function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects = (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygon(x, y, geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const poly of polygons) {
    const [outer, ...holes] = poly;
    if (!pointInRing(x, y, outer)) continue;
    const inHole = holes.some((hole) => pointInRing(x, y, hole));
    if (!inHole) return true;
  }
  return false;
}

function findMunicipality(lon, lat) {
  for (const feature of MUNICIPAL_BOUNDARIES.features) {
    if (pointInPolygon(lon, lat, feature.geometry)) {
      return MUNICIPALITY_LABELS[feature.properties.NAME] || feature.properties.NAME;
    }
  }
  return null;
}

// Geocoding via Nominatim (OpenStreetMap). Free, no API key, CORS-enabled for
// direct browser calls. Usage policy: max 1 request/sec, which a single-user
// lookup tool like this comfortably stays under.
async function geocodeAddress({ street, city, state, zip }) {
  const params = new URLSearchParams({
    format: 'jsonv2',
    addressdetails: '1',
    limit: '1',
    countrycodes: 'us',
    street,
    city,
    state,
    postalcode: zip,
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error('Geocoding service unavailable. Please try again.');
  const results = await res.json();
  if (!results.length) throw new Error('Could not find that address. Check the spelling and try again.');
  const { lat, lon, display_name } = results[0];
  return { lat: parseFloat(lat), lon: parseFloat(lon), displayName: display_name };
}

const form = document.getElementById('address-form');
const resultEl = document.getElementById('result');
const submitBtn = document.getElementById('submit-btn');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const street = document.getElementById('street').value.trim();
  const city = document.getElementById('city').value.trim();
  const state = document.getElementById('state').value.trim();
  const zip = document.getElementById('zip').value.trim();

  resultEl.className = '';
  resultEl.textContent = '';
  submitBtn.disabled = true;
  submitBtn.textContent = 'Looking up…';

  try {
    const { lat, lon, displayName } = await geocodeAddress({ street, city, state, zip });
    const municipality = findMunicipality(lon, lat);

    resultEl.className = 'result ' + (municipality ? 'result-found' : 'result-outside');
    resultEl.innerHTML = municipality
      ? `<strong>${municipality}</strong><div class="result-detail">Matched to: ${displayName}</div>`
      : `<strong>Outside Larchmont, Mamaroneck Village, and the Town of Mamaroneck</strong><div class="result-detail">Matched to: ${displayName}</div>`;
  } catch (err) {
    resultEl.className = 'result result-error';
    resultEl.textContent = err.message || 'Something went wrong. Please try again.';
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Find municipality';
  }
});
