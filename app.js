let treeData = null;
let map = null;
let markersLayer = null;
let clusterIndex = null;
let allSpeciesList = []; // populated after bootstrap
let activeFilter = null; // null = show all

// ── SPECIES COLOR MAP ──────────────────────────
const SPECIES_COLORS = {
  'Tabebuia Rosea (Bertol.) DC.': '#f472b6',
  'Jacaranda Mimosifolia D. Don': '#a78bfa',
  'Peltophorum Pterocarpum (DC.) Baker Ex. K. Heyne': '#fbbf24',
  'Mangifera Indica L.': '#34d399',
  'Azadirachta Indica A. Juss.': '#10b981',
  'Spathodea Campanulata Beauv.': '#ef4444',
  'Delonix Regia (Boj. Ex Hook.) Raf.': '#f97316',
  'Pongamia Pinnata (L.) Pierre': '#2dd4bf',
  'Ficus Religiosa L.': '#60a5fa',
  'Ficus Benghalensis L.': '#818cf8',
  'Cassia Fistula L.': '#facc15',
  'Polyalthia Longifolia (Sonn.) Thw.': '#4ade80',
  'Samanea Saman (Jacq.) Merr.': '#fb923c',
  'Swietenia Mahagoni (L.) Jacq.': '#a3e635',
  'Albizia Lebbeck (L.) Benth.': '#22d3ee',
  'Acacia Auriculiformis Cunn. Ex Benth': '#c084fc',
  'Terminalia Catappa L.': '#fda4af',
  'Millingtonia Hortensis L.F.': '#e2e8f0',
  'Bauhinia Purpurea L.': '#d946ef',
};

const FALLBACK_COLORS = [
  '#6ee7b7','#93c5fd','#fca5a5','#fdba74','#c4b5fd',
  '#a5b4fc','#86efac','#fcd34d','#f9a8d4','#67e8f9',
  '#bef264','#e879f9'
];

function getSpeciesColor(name, fallbackIdx) {
  if (SPECIES_COLORS[name]) return SPECIES_COLORS[name];
  if (typeof fallbackIdx === 'number') return FALLBACK_COLORS[fallbackIdx % FALLBACK_COLORS.length];
  // Hash-based fallback for consistent colors
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

// Popular species for filter bar
const POPULAR_SPECIES = [
  { name: 'Tabebuia Rosea (Bertol.) DC.', label: '🌸 Tabebuia Rosea', color: '#f472b6' },
  { name: 'Jacaranda Mimosifolia D. Don', label: '💜 Jacaranda', color: '#a78bfa' },
  { name: 'Mangifera Indica L.', label: '🥭 Mango', color: '#34d399' },
  { name: 'Delonix Regia (Boj. Ex Hook.) Raf.', label: '🌺 Gulmohar', color: '#f97316' },
  { name: 'Azadirachta Indica A. Juss.', label: '🌿 Neem', color: '#10b981' },
  { name: 'Ficus Religiosa L.', label: '🍃 Peepal', color: '#60a5fa' },
];

// ── MAP INITIALIZATION ─────────────────────────
function initMap() {
  if (map) return;

  map = L.map('map-view', {
    preferCanvas: true,
    zoomSnap: 0.5,
    zoomDelta: 1,
    maxZoom: 22,
    updateWhenZooming: false,
    updateWhenIdle: true
  }).setView([12.9716, 77.5946], 12);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    subdomains: 'abcd',
    maxZoom: 22
  }).addTo(map);

  markersLayer = L.geoJSON(null, {
    pointToLayer: createMarker,
    onEachFeature: bindPopup
  }).addTo(map);

  map.on('moveend', updateClusters);
  map.on('zoomend', updateClusters);

  // Build filter bar
  buildMapControls();
}

// ── MARKER CREATION (color-coded by species) ───
function createMarker(feature, latlng) {
  const isCluster = feature.properties && feature.properties.cluster;

  if (isCluster) {
    const count = feature.properties.point_count;
    let size = count < 100 ? 12 : count < 1000 ? 16 : count < 10000 ? 24 : 36;
    let opacity = count < 100 ? 0.6 : count < 1000 ? 0.7 : count < 10000 ? 0.8 : 0.9;

    const icon = L.divIcon({
      className: 'tree-cluster-icon',
      html: `<div style="
            width: ${size}px; 
            height: ${size}px; 
            background: rgba(16, 185, 129, ${opacity}); 
            border: 2px solid rgba(16, 185, 129, ${opacity + 0.1});
            box-shadow: 0 0 ${size / 2}px rgba(16, 185, 129, 0.4);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #fff;
            font-size: ${Math.max(10, size / 2.5)}px;
            font-weight: 700;
            margin-left: -${size / 2}px;
            margin-top: -${size / 2}px;
        ">${count >= 1000 ? (count / 1000).toFixed(1) + 'k' : count}</div>`
    });

    return L.marker(latlng, { icon: icon });
  } else {
    // Color-coded individual tree
    const treeName = (feature.properties['TreeName'] || 'Unknown').trim();
    const color = getSpeciesColor(treeName);

    return L.circleMarker(latlng, {
      radius: 4,
      fillColor: color,
      color: color,
      weight: 1,
      opacity: 0.9,
      fillOpacity: 0.85
    });
  }
}

// ── POPUP (single-line title, no Status, navigate button) ──
function bindPopup(feature, layer) {
  if (feature.properties && feature.properties.cluster) {
    layer.on('click', function () {
      const expansionZoom = clusterIndex.getClusterExpansionZoom(feature.properties.cluster_id);
      map.flyTo(layer.getLatLng(), Math.min(expansionZoom, 20), { duration: 0.5 });
    });
    return;
  }

  if (feature.properties && !feature.properties.cluster) {
    layer.on('click', function () {
      const props = feature.properties;
      const treeName = props['TreeName'] || 'Tree Specimen';
      const objId = props['OBJECTID'] || props['OBEJCTID'] || '';
      const titleText = objId ? `${treeName} (ObjectID: ${objId})` : treeName;
      const treeColor = getSpeciesColor(treeName);

      // Get coordinates for navigate
      const coords = feature.geometry.coordinates; // [lng, lat]
      const lat = coords[1];
      const lng = coords[0];
      const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

      let popupContent = `<div style="font-family:'Inter',sans-serif; min-width:220px; max-width:320px;">`;
      popupContent += `<header style="border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:8px; margin-bottom:10px;">
        <span style="color:${treeColor}; font-weight:700; font-size:14px; display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${titleText}">🌲 ${titleText}</span>
      </header>`;

      // Show properties except Status
      const skipKeys = ['Status', 'status'];
      for (let key in props) {
        if (skipKeys.includes(key)) continue;
        let val = props[key];
        if (val !== null && val !== undefined && val !== 'null' && val !== '') {
          let displayKey = key;
          if (key === 'OBJECTID' || key === 'OBEJCTID') displayKey = 'Object ID';
          if (key === 'KGISTreeID') displayKey = 'KGIS Tree ID';
          if (key === 'KGISCode') displayKey = 'KGIS Code';
          if (key === 'WardNumber') displayKey = 'Ward Number';
          if (key === 'KGISVillageID') displayKey = 'Village ID';
          if (key === 'DepartmentCode') displayKey = 'Department';

          popupContent += `<div style="margin-bottom:6px; font-size:12px; display:flex; flex-direction:column; gap:1px;">
            <span style="color:#a1a1aa; font-weight:500;">${displayKey}</span>
            <span style="color:#e4e4e7; word-break:break-all;">${val}</span>
          </div>`;
        }
      }

      // Navigate button
      popupContent += `<a href="${gmapsUrl}" target="_blank" rel="noopener" style="
        display:flex; align-items:center; justify-content:center; gap:6px;
        margin-top:12px; padding:8px 0; border-radius:8px;
        background:rgba(16,185,129,0.15); color:#10b981;
        text-decoration:none; font-weight:600; font-size:13px;
        border:1px solid rgba(16,185,129,0.3);
        transition:background 0.2s;
      " onmouseover="this.style.background='rgba(16,185,129,0.25)'" onmouseout="this.style.background='rgba(16,185,129,0.15)'">
        🧭 Navigate
      </a>`;

      popupContent += `</div>`;

      layer.bindPopup(popupContent, {
        className: 'custom-popup',
        offset: [0, -2]
      }).openPopup();
    });
  }
}

// ── MAP CONTROLS (filter bar + search) ─────────
function buildMapControls() {
  const controlsEl = document.getElementById('map-controls');
  if (!controlsEl) return;

  controlsEl.innerHTML = `
    <div class="filter-bar">
      <button class="filter-pill active" data-species="all">All</button>
      ${POPULAR_SPECIES.map(s => `
        <button class="filter-pill" data-species="${s.name}" style="--pill-color:${s.color};">
          ${s.label}
        </button>
      `).join('')}
    </div>
    <div class="search-container">
      <input type="text" id="species-search" placeholder="🔍 Search 236 species..." autocomplete="off" />
      <div id="search-results" class="search-results"></div>
    </div>
  `;

  // Filter pill clicks
  controlsEl.querySelectorAll('.filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      controlsEl.querySelectorAll('.filter-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const species = btn.dataset.species;
      applySpeciesFilter(species === 'all' ? null : species);
      // Clear search
      document.getElementById('species-search').value = '';
      document.getElementById('search-results').style.display = 'none';
    });
  });

  // Search input
  const searchInput = document.getElementById('species-search');
  const resultsEl = document.getElementById('search-results');

  searchInput.addEventListener('input', () => {
    const query = searchInput.value.trim().toLowerCase();
    if (query.length < 2) {
      resultsEl.style.display = 'none';
      return;
    }

    const matches = allSpeciesList.filter(s => s.name.toLowerCase().includes(query)).slice(0, 20);
    if (matches.length === 0) {
      resultsEl.innerHTML = '<div class="search-item disabled">No species found</div>';
    } else {
      resultsEl.innerHTML = matches.map(s => `
        <div class="search-item" data-species="${s.name}">
          <span class="search-dot" style="background:${getSpeciesColor(s.name)};"></span>
          <span class="search-name">${s.name}</span>
          <span class="search-count">${s.count.toLocaleString()}</span>
        </div>
      `).join('');
    }
    resultsEl.style.display = 'block';

    // Click handler on results
    resultsEl.querySelectorAll('.search-item[data-species]').forEach(item => {
      item.addEventListener('click', () => {
        const species = item.dataset.species;
        searchInput.value = species;
        resultsEl.style.display = 'none';
        // Deactivate pills
        controlsEl.querySelectorAll('.filter-pill').forEach(b => b.classList.remove('active'));
        applySpeciesFilter(species);
      });
    });
  });

  // Close search on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-container')) {
      resultsEl.style.display = 'none';
    }
  });
}

// ── FILTER LOGIC ───────────────────────────────
function applySpeciesFilter(speciesName) {
  activeFilter = speciesName;

  if (!speciesName) {
    // Reset to full dataset
    clusterIndex = new Supercluster({ radius: 80, maxZoom: 14 });
    clusterIndex.load(treeData.features);
  } else {
    const filtered = treeData.features.filter(f => {
      return (f.properties['TreeName'] || '').trim() === speciesName;
    });
    clusterIndex = new Supercluster({ radius: 80, maxZoom: 14 });
    clusterIndex.load(filtered);
  }

  updateClusters();
}

// ── CLUSTER RENDERING ──────────────────────────
function updateClusters() {
  if (!map || !clusterIndex) return;

  const bounds = map.getBounds();
  const zoom = map.getZoom();

  const bbox = [
    Math.max(-180, bounds.getWest()),
    Math.max(-90, bounds.getSouth()),
    Math.min(180, bounds.getEast()),
    Math.min(90, bounds.getNorth())
  ];

  const activeFeatures = clusterIndex.getClusters(bbox, zoom);

  markersLayer.clearLayers();
  markersLayer.addData(activeFeatures);
}

// ── UI VIEW MANAGER ────────────────────────────
function setViewMode(mode) {
  const btnAnalytics = document.getElementById('btn-analytics');
  const btnMap = document.getElementById('btn-map');
  if (btnAnalytics) btnAnalytics.classList.toggle('active', mode === 'analytics');
  if (btnMap) btnMap.classList.toggle('active', mode === 'map');

  const analyticsView = document.getElementById('analytics-view');
  const mapView = document.getElementById('map-view');

  if (mode === 'analytics') {
    if (analyticsView) analyticsView.style.display = 'block';
    if (mapView) mapView.style.display = 'none';
  } else {
    if (analyticsView) analyticsView.style.display = 'none';
    if (mapView) mapView.style.display = 'block';

    if (!map) initMap();
    else {
      setTimeout(() => map.invalidateSize(), 50);
    }
  }
}

// ── BOOTSTRAP ──────────────────────────────────
const DATA_URL = './bbmp_tree_census_jan2026.geojson';

async function bootstrap() {
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error('Network response was not ok');

    treeData = await response.json();

    clusterIndex = new Supercluster({
      radius: 80,
      maxZoom: 14
    });

    clusterIndex.load(treeData.features);

    document.getElementById('loading').style.display = 'none';
    document.getElementById('app').style.display = 'flex';
    setViewMode('map');

    if (map) updateClusters();

    // Build species list for search + analytics
    const speciesMap = {};
    for (let i = 0; i < treeData.features.length; i++) {
      const sp = (treeData.features[i].properties['TreeName'] || 'Unknown').trim();
      speciesMap[sp] = (speciesMap[sp] || 0) + 1;
    }
    allSpeciesList = Object.entries(speciesMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    setTimeout(initAnalytics, 100);

  } catch (error) {
    console.error('Bootstrapping error:', error);
    const loadingEl = document.getElementById('loading');
    if (loadingEl) {
      loadingEl.innerHTML = `
        <div style="text-align:center; padding:40px;">
          <div style="color:#ef4444; font-size:48px; margin-bottom:16px;">⚠️</div>
          <h2 style="color:#ef4444; margin-bottom:8px;">Failed to load tree data</h2>
          <p style="color:#a1a1aa; max-width:300px; margin:0 auto 24px;">${error.message}</p>
          <button onclick="location.reload()" style="background:#10b981; color:#fff; border:none; padding:10px 20px; border-radius:8px; cursor:pointer; font-weight:600;">Retry</button>
        </div>
      `;
    }
  }
}

// ── ANALYTICS ──────────────────────────────────
let analyticsInitialized = false;

function initAnalytics() {
  if (analyticsInitialized || !treeData || !treeData.features || allSpeciesList.length === 0) return;

  const features = treeData.features;
  const total = features.length;

  // Aggregate
  const wardMap = {};
  const villageSet = new Set();

  for (let i = 0; i < total; i++) {
    const p = features[i].properties;
    const ward = p['WardNumber'] || 'Unknown';
    const village = p['KGISVillageID'];
    wardMap[ward] = (wardMap[ward] || 0) + 1;
    if (village && village !== 'null') villageSet.add(village);
  }

  const validWards = Object.keys(wardMap).filter(k => k !== 'Unknown' && k !== 'null');

  // Stat cards
  document.getElementById('stat-total').textContent = total.toLocaleString();
  document.getElementById('stat-species').textContent = allSpeciesList.length.toLocaleString();
  document.getElementById('stat-wards').textContent = validWards.length.toLocaleString();
  document.getElementById('stat-villages').textContent = villageSet.size.toLocaleString();

  // ── Species showcase (top 11 + Others) ───────
  const top11 = allSpeciesList.slice(0, 11);
  const othersCount = allSpeciesList.slice(11).reduce((s, x) => s + x.count, 0);
  const othersList = allSpeciesList.slice(11);
  const maxCount = top11[0].count;

  const gridEl = document.getElementById('species-grid');
  gridEl.innerHTML = '';

  top11.forEach((sp, i) => {
    const color = getSpeciesColor(sp.name, i);
    const pct = ((sp.count / maxCount) * 100).toFixed(1);
    const delay = 0.15 + i * 0.04;

    const pane = document.createElement('div');
    pane.className = 'species-pane';
    pane.style.animationDelay = `${delay}s`;
    pane.innerHTML = `
      <style>.species-pane:nth-child(${i + 1})::before { background: ${color}; }</style>
      <div class="species-pane-header">
        <div class="species-dot" style="background:${color}; box-shadow:0 0 8px ${color}60;"></div>
        <span class="species-name">${sp.name}</span>
        <span class="species-count" style="background:${color}20; color:${color};">${sp.count.toLocaleString()}</span>
      </div>
      <div class="species-bar-track">
        <div class="species-bar-fill" style="background:${color};" data-width="${pct}%"></div>
      </div>
    `;
    pane.addEventListener('mouseenter', () => { pane.style.boxShadow = `0 8px 32px ${color}25, 0 0 0 1px ${color}30`; });
    pane.addEventListener('mouseleave', () => { pane.style.boxShadow = ''; });
    gridEl.appendChild(pane);
  });

  // "Others" pane
  const othersPane = document.createElement('div');
  othersPane.className = 'species-pane others-pane';
  othersPane.style.animationDelay = `${0.15 + 11 * 0.04}s`;
  othersPane.innerHTML = `
    <style>.species-pane.others-pane::before { background: #71717a; }</style>
    <div class="species-pane-header">
      <div class="species-dot" style="background:#71717a;"></div>
      <span class="species-name">Others (${othersList.length} species)</span>
      <span class="species-count" style="background:rgba(113,113,122,0.2); color:#71717a;">${othersCount.toLocaleString()}</span>
    </div>
    <div class="species-bar-track">
      <div class="species-bar-fill" style="background:#71717a;" data-width="${((othersCount / maxCount) * 100).toFixed(1)}%"></div>
    </div>
    <div class="others-dropdown" id="others-dropdown" style="display:none;"></div>
  `;

  othersPane.addEventListener('click', () => {
    const dd = document.getElementById('others-dropdown');
    if (dd.style.display === 'none') {
      dd.style.display = 'block';
      dd.innerHTML = othersList.map(s => {
        const c = getSpeciesColor(s.name);
        return `<div class="others-item">
          <span class="others-dot" style="background:${c};"></span>
          <span class="others-name">${s.name}</span>
          <span class="others-count">${s.count.toLocaleString()}</span>
        </div>`;
      }).join('');
    } else {
      dd.style.display = 'none';
    }
  });
  gridEl.appendChild(othersPane);

  // Animate bars
  requestAnimationFrame(() => {
    setTimeout(() => {
      document.querySelectorAll('.species-bar-fill').forEach(bar => {
        bar.style.width = bar.dataset.width;
      });
    }, 200);
  });

  // ── Chart.js defaults ────────────────────────
  Chart.defaults.color = '#a1a1aa';
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.borderColor = 'rgba(255,255,255,0.04)';

  const top10 = allSpeciesList.slice(0, 10);
  const top10Labels = top10.map(s => s.name);
  const top10Data = top10.map(s => s.count);
  const top10Colors = top10.map((s, i) => getSpeciesColor(s.name, i));

  // 1) Doughnut
  new Chart(document.getElementById('speciesDoughnut'), {
    type: 'doughnut',
    data: {
      labels: top10Labels,
      datasets: [{
        data: top10Data,
        backgroundColor: top10Colors,
        borderWidth: 2,
        borderColor: '#121218',
        hoverOffset: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '70%',
      plugins: {
        legend: {
          position: 'right',
          labels: { boxWidth: 12, usePointStyle: true, pointStyle: 'circle', padding: 14, font: { size: 11 } }
        },
        tooltip: {
          backgroundColor: '#1e1e2e',
          titleFont: { weight: '600' },
          padding: 12,
          cornerRadius: 8,
          callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed.toLocaleString()} trees` }
        }
      }
    }
  });

  // 2) Horizontal Bar (Wards)
  const topWards = Object.entries(wardMap)
    .filter(w => w[0] !== 'Unknown' && w[0] !== 'null')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15);

  new Chart(document.getElementById('wardBarChart'), {
    type: 'bar',
    data: {
      labels: topWards.map(w => `Ward ${w[0]}`),
      datasets: [{
        label: 'Trees',
        data: topWards.map(w => w[1]),
        backgroundColor: topWards.map((_, i) => `rgba(16, 185, 129, ${1 - i * 0.04})`),
        borderRadius: 6,
        borderSkipped: false
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: '#1e1e2e', padding: 12, cornerRadius: 8, callbacks: { label: ctx => ` ${ctx.parsed.x.toLocaleString()} trees` } }
      },
      scales: {
        x: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.03)' } },
        y: { grid: { display: false }, ticks: { font: { size: 11 } } }
      }
    }
  });

  // 3) Polar Area
  const top8 = allSpeciesList.slice(0, 8);
  new Chart(document.getElementById('speciesPolar'), {
    type: 'polarArea',
    data: {
      labels: top8.map(s => s.name),
      datasets: [{
        data: top8.map(s => s.count),
        backgroundColor: top8.map((s, i) => getSpeciesColor(s.name, i) + '99'),
        borderColor: top8.map((s, i) => getSpeciesColor(s.name, i)),
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'right',
          labels: { boxWidth: 12, usePointStyle: true, pointStyle: 'circle', padding: 12, font: { size: 10 } }
        },
        tooltip: { backgroundColor: '#1e1e2e', padding: 12, cornerRadius: 8, callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed.r.toLocaleString()} trees` } }
      },
      scales: { r: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { display: false } } }
    }
  });

  analyticsInitialized = true;
}

bootstrap();
