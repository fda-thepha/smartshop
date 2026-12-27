// Main Application Controller & Views

const AppState = {
  user: null,
  view: 'home',
  page: 1,
  pageSize: 20,
  filters: {
    q: '',
    pcu: '',
    tambon: '',
    status: '',
    year: ''
  },
  charts: [],
  map: null
};

const VIEW_TITLES = {
  home: 'หน้าแรก — คบส.เทพา Smart App',
  stores: 'ทะเบียนร้านชำ อ.เทพา',
  survey: 'แบบสำรวจร้านชำ (เจ้าหน้าที่)',
  surveyVhv: 'แบบสำรวจร้านชำ (อสม.)',
  homeVisit: 'เยี่ยมบ้านผู้ป่วย (ผลิตภัณฑ์สุขภาพ)',
  reports: 'รายงานต่างๆ และสถิติภาพรวม'
};

document.addEventListener('DOMContentLoaded', async () => {
  await AppDB.init();

  // Check saved session
  const savedUser = localStorage.getItem('thepha_fda_user');
  if (savedUser) {
    try {
      AppState.user = JSON.parse(savedUser);
      enterApp();
    } catch {
      localStorage.removeItem('thepha_fda_user');
    }
  }

  // Login form
  document.getElementById('loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const phone = document.getElementById('loginPhone').value;
    const pass = document.getElementById('loginPass').value;
    attemptLogin(phone, pass);
  });

  // Navigation
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchView(btn.dataset.view);
      document.getElementById('sidebar').classList.remove('open');
    });
  });

  document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  document.getElementById('btnLogout').addEventListener('click', () => {
    localStorage.removeItem('thepha_fda_user');
    AppState.user = null;
    document.getElementById('appShell').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
  });

  document.getElementById('btnExportXlsx').addEventListener('click', () => {
    AppDB.exportExcel(AppState.user);
    showToast('กำลังดาวน์โหลดไฟล์ Excel ตามสิทธิ์...');
  });

  document.getElementById('btnQuickAdd').addEventListener('click', () => {
    const isVhv = AppState.user && AppState.user.level === 'อสม.';
    openInspectionForm(isVhv ? 'แบบสำรวจ อสม.' : 'แบบสำรวจ');
  });

  document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
  document.getElementById('modalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') closeModal();
  });

  // Online / Offline & Auto Sync Queue
  window.addEventListener('online', async () => {
    await updateNetworkStatus();
    const synced = await AppDB.processSyncQueue();
    if (synced > 0) showToast(`กลับมาออนไลน์แล้ว: ซิงค์ข้อมูลค้างส่ง ${synced} รายการสำเร็จ!`);
    await updateNetworkStatus();
  });
  window.addEventListener('offline', () => {
    updateNetworkStatus();
    showToast('ไม่มีสัญญาณอินเทอร์เน็ต — ระบบเข้าสู่โหมดออฟไลน์ ข้อมูลที่บันทึกจะถูกเก็บในเครื่องและซิงค์อัตโนมัติเมื่อมีสัญญาณ');
  });
  updateNetworkStatus();
  if (navigator.onLine) {
    AppDB.processSyncQueue().then((n) => {
      if (n > 0) {
        showToast(`ซิงค์ข้อมูลค้างส่ง ${n} รายการเรียบร้อย`);
        updateNetworkStatus();
      }
    });
  }
});

async function updateNetworkStatus() {
  const el = document.getElementById('netStatusBadge');
  if (!el) return;
  const pending = await AppDB.getPendingSyncCount();
  if (navigator.onLine) {
    el.className = 'badge badge-success';
    el.textContent = pending > 0 ? `🟢 ออนไลน์ (กำลังซิงค์ ${pending})` : '🟢 ออนไลน์';
  } else {
    el.className = 'badge badge-warning';
    el.textContent = pending > 0 ? `🟠 ออฟไลน์ (รอซิงค์ ${pending})` : '🟠 ออฟไลน์';
  }
}

function quickLogin(phone, pass) {
  document.getElementById('loginPhone').value = phone;
  document.getElementById('loginPass').value = pass;
  attemptLogin(phone, pass);
}

function attemptLogin(phone, pass) {
  const user = AppDB.authenticate(phone, pass);
  const errEl = document.getElementById('loginError');
  if (!user) {
    errEl.textContent = 'เบอร์โทรหรือรหัสผ่านไม่ถูกต้อง';
    errEl.classList.remove('hidden');
    return;
  }
  errEl.classList.add('hidden');
  AppState.user = user;
  localStorage.setItem('thepha_fda_user', JSON.stringify(user));
  enterApp();
}

function enterApp() {
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');

  const name = AppState.user['ชื่อ-สกุล'] || 'ผู้ใช้งาน';
  const unit = AppState.user['หน่วยบริการ'] || '-';
  const level = AppState.user.level || '-';
  let scopeText = `${level} • ${unit}`;
  if (level === 'Admin') {
    scopeText = `Admin • ดูข้อมูลได้ทั้งหมด`;
  } else if (level === 'อสม.') {
    const moos = AppDB.getUserAllowedMoos(AppState.user);
    scopeText = moos && moos.length > 0
      ? `อสม. • ${unit} (หมู่ ${moos.join(', ')})`
      : `อสม. • ${unit}`;
  }
  document.getElementById('userAvatar').textContent = name.charAt(0);
  document.getElementById('userName').textContent = name;
  document.getElementById('userRole').textContent = scopeText;

  // Hide จนท. menu items when logged in as อสม.
  const isVhvUser = level === 'อสม.';
  document.querySelectorAll('[data-view="survey"]').forEach((el) => {
    el.classList.toggle('hidden', isVhvUser);
  });

  updateNavBadges();
  switchView('home');
}

function updateNavBadges() {
  document.getElementById('badgeStores').textContent = AppDB.getScopedRows('ทะเบียนร้านชำ', AppState.user).length;
  document.getElementById('badgeSurvey').textContent = AppDB.getScopedRows('แบบสำรวจ', AppState.user).length;
  document.getElementById('badgeSurveyVhv').textContent = AppDB.getScopedRows('แบบสำรวจ อสม.', AppState.user).length;
  document.getElementById('badgeHomeVisit').textContent = AppDB.getScopedRows('เยี่ยมบ้าน', AppState.user).length;
}

function switchView(viewName) {
  AppState.view = viewName;
  AppState.page = 1;
  AppState.filters = { q: '', pcu: '', tambon: '', status: '', year: '' };

  document.querySelectorAll('[data-view]').forEach((el) => {
    el.classList.toggle('active', el.dataset.view === viewName);
  });
  document.getElementById('pageTitle').textContent = VIEW_TITLES[viewName] || viewName;
  renderCurrentView();
}

function renderCurrentView() {
  updateNavBadges();
  updateNetworkStatus();
  // Destroy old charts
  AppState.charts.forEach((c) => c.destroy());
  AppState.charts = [];

  const main = document.getElementById('mainContent');
  switch (AppState.view) {
    case 'home': renderHome(main); break;
    case 'stores': renderStores(main); break;
    case 'survey': renderSurveys(main, 'แบบสำรวจ'); break;
    case 'surveyVhv': renderSurveys(main, 'แบบสำรวจ อสม.'); break;
    case 'homeVisit': renderHomeVisits(main); break;
    case 'reports': renderReports(main); break;
  }
}

// ==================== HOME VIEW ====================
function renderHome(container) {
  const isVhvUser = AppState.user && AppState.user.level === 'อสม.';
  const stores = AppDB.getScopedRows('ทะเบียนร้านชำ', AppState.user);
  const surveys = isVhvUser ? [] : AppDB.getScopedRows('แบบสำรวจ', AppState.user);
  const vhvSurveys = AppDB.getScopedRows('แบบสำรวจ อสม.', AppState.user);
  const visits = AppDB.getScopedRows('เยี่ยมบ้าน', AppState.user);

  const openStores = stores.filter(s => s['สถานะร้าน'] === 'เปิด').length;
  const needFollowUp = [...surveys, ...vhvSurveys].filter(
    r => String(r['เห็นควรให้เจ้าหน้าที่ รพ.สต./อำเภอตรวจร้านชำเพิ่มเติม'] || '').includes('เห็นสมควร')
  ).length;

  const mapPcus = Array.from(new Set(stores.map(s => String(s['รพ.สต./PCU'] || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'th'));
  const mapTambons = Array.from(new Set(stores.map(s => String(s['ตำบล'] || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'th'));
  const mapMoos = Array.from(new Set(stores.map(s => String(s['หมู่'] || '').trim()).filter(Boolean))).sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0));
  const mapYears = Array.from(new Set([...surveys, ...vhvSurveys].map(r => String(r['ปีงบประมาณ'] || '').trim()).filter(Boolean))).sort((a, b) => b.localeCompare(a, 'th'));

  container.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card" onclick="switchView('stores')">
        <div class="kpi-icon" style="background:#e7f4ec; color:#0b6b3a;">🏪</div>
        <div>
          <div class="kpi-val">${stores.length.toLocaleString()}</div>
          <div class="kpi-label">ร้านชำทั้งหมด (เปิด ${openStores})</div>
        </div>
      </div>
      ${isVhvUser ? '' : `
      <div class="kpi-card" onclick="switchView('survey')">
        <div class="kpi-icon" style="background:#e0f2fe; color:#0369a1;">📋</div>
        <div>
          <div class="kpi-val">${surveys.length.toLocaleString()}</div>
          <div class="kpi-label">แบบสำรวจ (เจ้าหน้าที่)</div>
        </div>
      </div>`}
      <div class="kpi-card" onclick="switchView('surveyVhv')">
        <div class="kpi-icon" style="background:#fef3c7; color:#d97706;">🤝</div>
        <div>
          <div class="kpi-val">${vhvSurveys.length.toLocaleString()}</div>
          <div class="kpi-label">แบบสำรวจ (อสม.)</div>
        </div>
      </div>
      <div class="kpi-card" onclick="switchView('homeVisit')">
        <div class="kpi-icon" style="background:#f3e8ff; color:#7e22ce;">🏡</div>
        <div>
          <div class="kpi-val">${visits.length.toLocaleString()}</div>
          <div class="kpi-label">บันทึกเยี่ยมบ้าน</div>
        </div>
      </div>
      <div class="kpi-card" onclick="switchView('reports')">
        <div class="kpi-icon" style="background:#fdecea; color:#d93025;">⚠️</div>
        <div>
          <div class="kpi-val">${needFollowUp.toLocaleString()}</div>
          <div class="kpi-label">ควรตรวจซ้ำ / ติดตาม</div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div class="card-title">เมนูหลัก (คบส.เทพา Smart App)</div>
      </div>
      <div class="menu-grid" style="margin-bottom:0;">
        ${isVhvUser ? '' : `
        <button class="menu-tile" onclick="openInspectionForm('แบบสำรวจ')">
          <div class="menu-tile-icon">📝</div>
          <div>
            <div class="menu-tile-title">บันทึกตรวจร้านชำ (จนท.)</div>
            <div class="menu-tile-desc">แบบสำรวจสถานที่ ผลิตภัณฑ์ ยา ความรู้</div>
          </div>
        </button>`}
        <button class="menu-tile" onclick="openInspectionForm('แบบสำรวจ อสม.')">
          <div class="menu-tile-icon" style="background:#d97706;">🤝</div>
          <div>
            <div class="menu-tile-title">บันทึกตรวจร้านชำ (อสม.)</div>
            <div class="menu-tile-desc">สำหรับ อสม. คุ้มครองผู้บริโภค</div>
          </div>
        </button>
        <button class="menu-tile" onclick="openStoreForm()">
          <div class="menu-tile-icon" style="background:#0369a1;">🏪</div>
          <div>
            <div class="menu-tile-title">ขึ้นทะเบียนร้านชำใหม่</div>
            <div class="menu-tile-desc">เพิ่มร้านค้า พร้อมพิกัด GPS และรูปถ่าย</div>
          </div>
        </button>
        <button class="menu-tile" onclick="openHomeVisitForm()">
          <div class="menu-tile-icon" style="background:#7e22ce;">🏡</div>
          <div>
            <div class="menu-tile-title">บันทึกเยี่ยมบ้านผู้ป่วย</div>
            <div class="menu-tile-desc">ตรวจผลิตภัณฑ์สุขภาพและชุดทดสอบสเตียรอยด์</div>
          </div>
        </button>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">🗺️ แผนที่ดาวเทียมพิกัดร้านชำ อำเภอเทพา</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <span class="badge badge-danger" id="mapRedBadge">🔴 มียาอันตราย: 0</span>
          <span class="badge badge-success" id="mapGreenBadge">🟢 ไม่พบยาอันตราย: 0</span>
          <span class="badge badge-info" id="mapCountBadge">กำลังโหลดแผนที่...</span>
        </div>
      </div>
      <div class="toolbar" style="margin-bottom:12px;">
        <select id="mapFilterPcu" class="form-control filter-select">
          <option value="">ทุกสถานพยาบาล (รพ.สต./PCU)</option>
          ${mapPcus.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('')}
        </select>
        <select id="mapFilterTambon" class="form-control filter-select">
          <option value="">ทุกตำบล</option>
          ${mapTambons.map(t => `<option value="${escapeHtml(t)}">ต.${escapeHtml(t)}</option>`).join('')}
        </select>
        <select id="mapFilterMoo" class="form-control filter-select">
          <option value="">ทุกหมู่บ้าน</option>
          ${mapMoos.map(m => `<option value="${escapeHtml(m)}">หมู่ ${escapeHtml(m)}</option>`).join('')}
        </select>
        <select id="mapFilterYear" class="form-control filter-select">
          <option value="">ทุกปีงบประมาณ</option>
          ${mapYears.map(y => `<option value="${escapeHtml(y)}">ปีงบฯ ${escapeHtml(y)}</option>`).join('')}
        </select>
      </div>
      <div id="homeMap" class="map-box"></div>
    </div>
  `;

  initHomeMap(stores);
}

function storeHasDangerousDrugs(inspList) {
  const noKeys = [
    '2.ไม่จำหน่ายยาอันตราย เช่น NSAID (ยาแก้ปวดเมื่อย ยาบรูเฟน)  ยาปฏิชีวนะ',
    '3.ไม่จำหน่ายยาควบคุมพิเศษ เช่น สเตียรอยด์',
    '4.ไม่จำหน่ายยาบรรจุเสร็จที่มิใช่ยาอันตรายหรือยาควบคุมพิเศษ',
    '5.ไม่จำหน่ายยาชุด'
  ];
  const listKeys = [
    'กลุ่มยาปฏิชีวนะ',
    'กลุ่มยาแก้ปวด',
    'กลุ่มยาห้ามจำหน่ายอื่นๆ',
    'กลุ่มยาไม่มีเลขทะเบียนยา',
    'ยาอันตรายอื่นๆ (ระบุ)'
  ];
  for (const r of inspList) {
    for (const k of noKeys) {
      if (String(r[k] || '').trim() === 'ไม่ใช่') return true;
    }
    for (const k of listKeys) {
      const v = String(r[k] || '').trim();
      if (v && v !== '-' && v !== '_' && v !== 'ไม่มี' && v !== 'ไม่มียาจำหน่าย') return true;
    }
  }
  return false;
}

function initHomeMap(stores) {
  const mapEl = document.getElementById('homeMap');
  if (!mapEl || typeof L === 'undefined') {
    document.getElementById('mapCountBadge').textContent = 'ไม่พบไลบรารีแผนที่ (โหมดออฟไลน์)';
    return;
  }

  const isVhvUser = AppState.user && AppState.user.level === 'อสม.';
  const allInsp = [
    ...(isVhvUser ? [] : AppDB.getScopedRows('แบบสำรวจ', AppState.user)),
    ...AppDB.getScopedRows('แบบสำรวจ อสม.', AppState.user)
  ];

  const satelliteLayer = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { attribution: 'Tiles &copy; Esri', maxZoom: 19 }
  );
  const labelsLayer = L.tileLayer(
    'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19 }
  );
  const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap',
    maxZoom: 19
  });

  const map = L.map('homeMap', {
    center: [6.8615, 100.925],
    zoom: 11,
    layers: [satelliteLayer, labelsLayer]
  });

  L.control.layers(
    { '🛰️ ภาพดาวเทียม': satelliteLayer, '🗺️ แผนที่ถนน': osmLayer },
    { '🏷️ ชื่อสถานที่': labelsLayer }
  ).addTo(map);

  const markerLayer = L.layerGroup().addTo(map);
  const scopedStoresWithIdx = AppDB.getScopedRowsWithIndex('ทะเบียนร้านชำ', AppState.user);

  const renderMapMarkers = () => {
    markerLayer.clearLayers();
    const fPcu = (document.getElementById('mapFilterPcu') || {}).value || '';
    const fTambon = (document.getElementById('mapFilterTambon') || {}).value || '';
    const fMoo = (document.getElementById('mapFilterMoo') || {}).value || '';
    const fYear = (document.getElementById('mapFilterYear') || {}).value || '';

    const inspByStore = {};
    allInsp.forEach((r) => {
      if (fYear && String(r['ปีงบประมาณ'] || '').trim() !== fYear) return;
      const name = String(r['ชื่อร้าน'] || '').trim().toLowerCase();
      if (!name) return;
      if (!inspByStore[name]) inspByStore[name] = [];
      inspByStore[name].push(r);
    });

    let plotted = 0;
    let redCount = 0;
    let greenCount = 0;
    const bounds = [];

    scopedStoresWithIdx.forEach(({ r: s, idx }) => {
      if (fPcu && String(s['รพ.สต./PCU'] || '').trim() !== fPcu) return;
      if (fTambon && String(s['ตำบล'] || '').trim() !== fTambon) return;
      if (fMoo && String(s['หมู่'] || '').trim() !== fMoo) return;

      const key = String(s['ชื่อร้าน'] || '').trim().toLowerCase();
      const storeInsp = inspByStore[key] || [];
      if (fYear && storeInsp.length === 0) return;

      const coords = parseCoords(s['พิกัด']);
      if (!coords) return;
      plotted++;
      bounds.push(coords);

      const hasDanger = storeHasDangerousDrugs(storeInsp);
      if (hasDanger) redCount++;
      else greenCount++;

      const marker = L.circleMarker(coords, {
        radius: 7,
        color: hasDanger ? '#991b1b' : '#14532d',
        fillColor: hasDanger ? '#ef4444' : '#22c55e',
        fillOpacity: 0.9,
        weight: 2
      }).addTo(markerLayer);

      marker.bindPopup(`
        <div style="font-family:Sarabun,sans-serif; min-width:200px;">
          <strong>${escapeHtml(s['ชื่อร้าน'])}</strong><br/>
          <small>${escapeHtml(s['รพ.สต./PCU'])} • ม.${escapeHtml(s['หมู่'])} ต.${escapeHtml(s['ตำบล'])}</small><br/>
          <div style="margin:4px 0;">
            <span style="display:inline-block; padding:2px 8px; border-radius:999px; font-size:12px; font-weight:700; background:${hasDanger ? '#fdecea' : '#dcfce7'}; color:${hasDanger ? '#d93025' : '#15803d'};">
              ${hasDanger ? '🔴 พบยาอันตราย' : '🟢 ไม่พบยาอันตราย'}
            </span>
          </div>
          <button onclick="openStoreDetail(${idx})" style="margin-top:4px; padding:5px 10px; background:#0b6b3a; color:#fff; border:none; border-radius:6px; cursor:pointer; width:100%;">ดูรายละเอียด / ตรวจร้าน</button>
        </div>
      `);
    });

    if (bounds.length > 0 && (fPcu || fTambon || fMoo || fYear)) {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    }

    document.getElementById('mapRedBadge').textContent = `🔴 มียาอันตราย: ${redCount.toLocaleString()}`;
    document.getElementById('mapGreenBadge').textContent = `🟢 ไม่พบยาอันตราย: ${greenCount.toLocaleString()}`;
    document.getElementById('mapCountBadge').textContent = `รวม ${plotted.toLocaleString()} ร้าน`;
  };

  ['mapFilterPcu', 'mapFilterTambon', 'mapFilterMoo', 'mapFilterYear'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', renderMapMarkers);
  });

  renderMapMarkers();
}

// ==================== STORES VIEW ====================
function renderStores(container) {
  const scopedRows = AppDB.getScopedRowsWithIndex('ทะเบียนร้านชำ', AppState.user);
  const pcus = Array.from(new Set(scopedRows.map(x => String(x.r['รพ.สต./PCU'] || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'th'));
  const tambons = Array.from(new Set(scopedRows.map(x => String(x.r['ตำบล'] || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'th'));

  const q = AppState.filters.q.toLowerCase();
  const filtered = scopedRows
    .filter(({ r }) => {
      if (AppState.filters.pcu && r['รพ.สต./PCU'] !== AppState.filters.pcu) return false;
      if (AppState.filters.tambon && r['ตำบล'] !== AppState.filters.tambon) return false;
      if (AppState.filters.status && r['สถานะร้าน'] !== AppState.filters.status) return false;
      if (q) {
        const hay = `${r['ชื่อร้าน']} ${r['ชื่อเจ้าของร้าน']} ${r['รพ.สต./PCU']} ${r['ตำบล']} ${r['จำหน่าย']} ${r['อสม.รับผิดชอบ']}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / AppState.pageSize));
  if (AppState.page > totalPages) AppState.page = totalPages;
  const start = (AppState.page - 1) * AppState.pageSize;
  const pageItems = filtered.slice(start, start + AppState.pageSize);

  container.innerHTML = `
    <div class="toolbar">
      <div class="search-box">
        <input type="text" id="filterQ" class="form-control" placeholder="ค้นหาชื่อร้าน, เจ้าของ, สินค้าที่จำหน่าย..." value="${escapeHtml(AppState.filters.q)}" />
      </div>
      <select id="filterPcu" class="form-control filter-select">
        <option value="">ทุก รพ.สต./PCU</option>
        ${pcus.map(p => `<option value="${escapeHtml(p)}" ${AppState.filters.pcu === p ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
      </select>
      <select id="filterTambon" class="form-control filter-select">
        <option value="">ทุกตำบล</option>
        ${tambons.map(t => `<option value="${escapeHtml(t)}" ${AppState.filters.tambon === t ? 'selected' : ''}>ต.${escapeHtml(t)}</option>`).join('')}
      </select>
      <select id="filterStatus" class="form-control filter-select">
        <option value="">ทุกสถานะ</option>
        <option value="เปิด" ${AppState.filters.status === 'เปิด' ? 'selected' : ''}>เปิด</option>
        <option value="ปิด" ${AppState.filters.status === 'ปิด' ? 'selected' : ''}>ปิด</option>
      </select>
      <button class="btn btn-primary" onclick="openStoreForm()">➕ เพิ่มร้านชำ</button>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>ชื่อร้าน</th>
            <th>เจ้าของร้าน</th>
            <th>รพ.สต./PCU</th>
            <th>ที่ตั้ง</th>
            <th>จำหน่าย</th>
            <th>สถานะ</th>
          </tr>
        </thead>
        <tbody>
          ${pageItems.length === 0 ? `<tr><td colspan="7" style="text-align:center; padding:28px; color:var(--text-muted);">ไม่พบข้อมูลร้านชำ</td></tr>` :
            pageItems.map(({ r, idx }) => `
              <tr onclick="openStoreDetail(${idx})">
                <td>${escapeHtml(r.ID)}</td>
                <td><strong>${escapeHtml(r['ชื่อร้าน'])}</strong></td>
                <td>${escapeHtml(r['ชื่อเจ้าของร้าน'])}</td>
                <td>${escapeHtml(r['รพ.สต./PCU'])}</td>
                <td>${escapeHtml(r['เลขที่ตั้ง'])} ม.${escapeHtml(r['หมู่'])} ต.${escapeHtml(r['ตำบล'])}</td>
                <td><small>${escapeHtml(r['จำหน่าย'] || '-')}</small></td>
                <td><span class="badge ${r['สถานะร้าน'] === 'เปิด' ? 'badge-success' : 'badge-danger'}">${escapeHtml(r['สถานะร้าน'] || '-')}</span></td>
              </tr>
            `).join('')}
        </tbody>
      </table>
      <div class="mobile-card-list">
        ${pageItems.length === 0 ? `<div class="card" style="text-align:center; color:var(--text-muted);">ไม่พบข้อมูลร้านชำ</div>` :
          pageItems.map(({ r, idx }) => `
            <div class="m-card" onclick="openStoreDetail(${idx})">
              <div class="m-card-top">
                <div>
                  <div class="m-card-title">${escapeHtml(r['ชื่อร้าน'])}</div>
                  <div class="m-card-sub">${escapeHtml(r['ชื่อเจ้าของร้าน'] || '-')} • ${escapeHtml(r['รพ.สต./PCU'])}</div>
                </div>
                <span class="badge ${r['สถานะร้าน'] === 'เปิด' ? 'badge-success' : 'badge-danger'}">${escapeHtml(r['สถานะร้าน'] || '-')}</span>
              </div>
              <div class="m-card-meta">
                <span>📍 ${escapeHtml(r['เลขที่ตั้ง'])} ม.${escapeHtml(r['หมู่'])} ต.${escapeHtml(r['ตำบล'])}</span>
                ${r['จำหน่าย'] ? `<span class="badge badge-neutral">${escapeHtml(r['จำหน่าย'])}</span>` : ''}
              </div>
              <div class="m-card-actions" onclick="event.stopPropagation()">
                ${AppState.user && AppState.user.level === 'อสม.' ? '' : `<button class="btn btn-primary btn-sm" onclick="openInspectionForm('แบบสำรวจ', null, AppDB.getRows('ทะเบียนร้านชำ')[${idx}])">📋 ตรวจ (จนท.)</button>`}
                <button class="btn btn-accent btn-sm" onclick="openInspectionForm('แบบสำรวจ อสม.', null, AppDB.getRows('ทะเบียนร้านชำ')[${idx}])">🤝 ตรวจ (อสม.)</button>
              </div>
            </div>
          `).join('')}
      </div>
      ${renderPagination(filtered.length, totalPages)}
    </div>
  `;

  bindFilterEvents();
}

function openStoreDetail(idx) {
  const r = AppDB.getRows('ทะเบียนร้านชำ')[idx];
  if (!r) return;
  const coords = parseCoords(r['พิกัด']);
  const body = `
    <div class="grid-2" style="margin-bottom:14px;">
      <div><strong>รหัสอ้างอิง:</strong> ${escapeHtml(r.ID)}</div>
      <div><strong>สถานะ:</strong> <span class="badge ${r['สถานะร้าน'] === 'เปิด' ? 'badge-success' : 'badge-danger'}">${escapeHtml(r['สถานะร้าน'] || '-')}</span></div>
      <div><strong>ชื่อร้าน:</strong> ${escapeHtml(r['ชื่อร้าน'])}</div>
      <div><strong>เจ้าของร้าน:</strong> ${escapeHtml(r['ชื่อเจ้าของร้าน'])}</div>
      <div><strong>รพ.สต./PCU:</strong> ${escapeHtml(r['รพ.สต./PCU'])}</div>
      <div><strong>ที่อยู่:</strong> ${escapeHtml(r['เลขที่ตั้ง'])} หมู่ ${escapeHtml(r['หมู่'])} ต.${escapeHtml(r['ตำบล'])}</div>
      <div><strong>เบอร์โทร:</strong> ${escapeHtml(r['เบอร์โทร'] || '-')}</div>
      <div><strong>สินค้าที่จำหน่าย:</strong> ${escapeHtml(r['จำหน่าย'] || '-')}</div>
      <div><strong>อสม.รับผิดชอบ:</strong> ${escapeHtml(r['อสม.รับผิดชอบ'] || '-')} (${escapeHtml(r['เบอร์โทร อสม.'] || '-')})</div>
      <div><strong>พิกัด GPS:</strong> ${escapeHtml(r['พิกัด'] || '-')} ${coords ? `<a href="https://maps.google.com/?q=${coords[0]},${coords[1]}" target="_blank" style="color:var(--primary); font-weight:600;">[เปิด Google Maps]</a>` : ''}</div>
    </div>
    ${r['รูปภาพร้าน'] && r['รูปภาพร้าน'].startsWith('data:image') ? `<img src="${r['รูปภาพร้าน']}" style="max-width:100%; max-height:240px; border-radius:10px;" />` : ''}
  `;
  const footer = `
    <button class="btn btn-outline" onclick="closeModal(); openStoreForm(${idx})">✏️ แก้ไขข้อมูล</button>
    <button class="btn btn-accent" onclick="closeModal(); openInspectionForm('แบบสำรวจ อสม.', null, AppDB.getRows('ทะเบียนร้านชำ')[${idx}])">🤝 ตรวจร้าน (อสม.)</button>
    ${AppState.user && AppState.user.level === 'อสม.' ? '' : `<button class="btn btn-primary" onclick="closeModal(); openInspectionForm('แบบสำรวจ', null, AppDB.getRows('ทะเบียนร้านชำ')[${idx}])">📋 ตรวจร้าน (จนท.)</button>`}
  `;
  openModal(`🏪 ${r['ชื่อร้าน']}`, body, footer);
}

// ==================== SURVEYS VIEW (จนท. & อสม.) ====================
function renderSurveys(container, tableName) {
  const isVhv = tableName === 'แบบสำรวจ อสม.';
  const scopedRows = AppDB.getScopedRowsWithIndex(tableName, AppState.user);
  const pcus = Array.from(new Set(scopedRows.map(x => String(x.r['รพ.สต./PCU'] || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'th'));
  const years = Array.from(new Set(scopedRows.map(x => String(x.r['ปีงบประมาณ'] || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'th'));

  const q = AppState.filters.q.toLowerCase();
  const filtered = scopedRows
    .filter(({ r }) => {
      if (AppState.filters.pcu && r['รพ.สต./PCU'] !== AppState.filters.pcu) return false;
      if (AppState.filters.year && r['ปีงบประมาณ'] !== AppState.filters.year) return false;
      if (AppState.filters.status && r['สรุปผลการตรวจ'] !== AppState.filters.status) return false;
      if (q) {
        const hay = `${r['ชื่อร้าน']} ${r['ชื่อเจ้าของ/ผู้ดูแลร้าน']} ${r['รพ.สต./PCU']} ${r['ตำบล']}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / AppState.pageSize));
  if (AppState.page > totalPages) AppState.page = totalPages;
  const start = (AppState.page - 1) * AppState.pageSize;
  const pageItems = filtered.slice(start, start + AppState.pageSize);

  container.innerHTML = `
    <div class="toolbar">
      <div class="search-box">
        <input type="text" id="filterQ" class="form-control" placeholder="ค้นหาชื่อร้าน, เจ้าของร้าน, ตำบล..." value="${escapeHtml(AppState.filters.q)}" />
      </div>
      <select id="filterPcu" class="form-control filter-select">
        <option value="">ทุก รพ.สต./PCU</option>
        ${pcus.map(p => `<option value="${escapeHtml(p)}" ${AppState.filters.pcu === p ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
      </select>
      <select id="filterYear" class="form-control filter-select">
        <option value="">ทุกปีงบฯ</option>
        ${years.map(y => `<option value="${escapeHtml(y)}" ${AppState.filters.year === y ? 'selected' : ''}>ปี ${escapeHtml(y)}</option>`).join('')}
      </select>
      <select id="filterStatus" class="form-control filter-select">
        <option value="">ทุกผลการตรวจ</option>
        <option value="ผ่าน" ${AppState.filters.status === 'ผ่าน' ? 'selected' : ''}>ผ่าน</option>
        <option value="ไม่ผ่าน" ${AppState.filters.status === 'ไม่ผ่าน' ? 'selected' : ''}>ไม่ผ่าน</option>
      </select>
      <button class="btn btn-primary" onclick="openInspectionForm('${tableName}')">➕ บันทึกตรวจใหม่</button>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>วันที่ตรวจ</th>
            <th>ปีงบฯ / ครั้งที่</th>
            <th>ชื่อร้าน</th>
            <th>เจ้าของร้าน</th>
            <th>รพ.สต./PCU</th>
            <th>สรุปผล</th>
            <th>ตรวจเพิ่มเติม</th>
          </tr>
        </thead>
        <tbody>
          ${pageItems.length === 0 ? `<tr><td colspan="7" style="text-align:center; padding:28px; color:var(--text-muted);">ไม่พบข้อมูลแบบสำรวจ</td></tr>` :
            pageItems.map(({ r, idx }) => {
              const res = r['สรุปผลการตรวจ'] || '-';
              const follow = r['เห็นควรให้เจ้าหน้าที่ รพ.สต./อำเภอตรวจร้านชำเพิ่มเติม'] || '-';
              return `
                <tr onclick="openSurveyDetail('${tableName}', ${idx})">
                  <td><small>${escapeHtml(r['ว/ด/ป:เวลา ที่ตรวจ'] || '-')}</small></td>
                  <td>${escapeHtml(r['ปีงบประมาณ'] || '-')} (ครั้งที่ ${escapeHtml(r['ตรวจครั้งที่'] || '1')})</td>
                  <td><strong>${escapeHtml(r['ชื่อร้าน'])}</strong></td>
                  <td>${escapeHtml(r['ชื่อเจ้าของ/ผู้ดูแลร้าน'])}</td>
                  <td>${escapeHtml(r['รพ.สต./PCU'])}</td>
                  <td><span class="badge ${res === 'ผ่าน' ? 'badge-success' : (res === 'ไม่ผ่าน' ? 'badge-danger' : 'badge-neutral')}">${escapeHtml(res)}</span></td>
                  <td><span class="badge ${follow.includes('เห็นสมควร') ? 'badge-warning' : 'badge-neutral'}">${escapeHtml(follow)}</span></td>
                </tr>
              `;
            }).join('')}
        </tbody>
      </table>
      <div class="mobile-card-list">
        ${pageItems.length === 0 ? `<div class="card" style="text-align:center; color:var(--text-muted);">ไม่พบข้อมูลแบบสำรวจ</div>` :
          pageItems.map(({ r, idx }) => {
            const res = r['สรุปผลการตรวจ'] || '-';
            const follow = r['เห็นควรให้เจ้าหน้าที่ รพ.สต./อำเภอตรวจร้านชำเพิ่มเติม'] || '-';
            return `
              <div class="m-card" onclick="openSurveyDetail('${tableName}', ${idx})">
                <div class="m-card-top">
                  <div>
                    <div class="m-card-title">${escapeHtml(r['ชื่อร้าน'])}</div>
                    <div class="m-card-sub">${escapeHtml(r['ชื่อเจ้าของ/ผู้ดูแลร้าน'] || '-')} • ${escapeHtml(r['รพ.สต./PCU'])}</div>
                  </div>
                  <span class="badge ${res === 'ผ่าน' ? 'badge-success' : (res === 'ไม่ผ่าน' ? 'badge-danger' : 'badge-neutral')}">${escapeHtml(res)}</span>
                </div>
                <div class="m-card-meta">
                  <span>🗓️ ${escapeHtml(r['ว/ด/ป:เวลา ที่ตรวจ'] || '-')}</span>
                  <span class="badge badge-info">ปี ${escapeHtml(r['ปีงบประมาณ'] || '-')} ครั้งที่ ${escapeHtml(r['ตรวจครั้งที่'] || '1')}</span>
                  ${follow.includes('เห็นสมควร') ? `<span class="badge badge-warning">⚠️ ${escapeHtml(follow)}</span>` : ''}
                </div>
              </div>
            `;
          }).join('')}
      </div>
      ${renderPagination(filtered.length, totalPages)}
    </div>
  `;

  bindFilterEvents();
}

function openSurveyDetail(tableName, idx) {
  const r = AppDB.getRows(tableName)[idx];
  if (!r) return;
  const entries = Object.entries(r).filter(([k, v]) => v !== '' && v !== null && v !== undefined);
  const body = `
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:10px;">
      ${entries.map(([k, v]) => {
        if (String(v).startsWith('data:image')) {
          return `<div style="grid-column:1/-1; border:1px solid var(--border); padding:8px; border-radius:8px;">
            <div style="font-size:0.8rem; color:var(--text-muted); margin-bottom:4px;">${escapeHtml(k)}</div>
            <img src="${v}" style="max-height:110px;" />
          </div>`;
        }
        return `<div style="background:var(--surface-2); padding:8px 10px; border-radius:8px; border:1px solid #edf2ef;">
          <div style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(k)}</div>
          <div style="font-weight:600; font-size:0.9rem;">${escapeHtml(v)}</div>
        </div>`;
      }).join('')}
    </div>
  `;
  const footer = `
    <button class="btn btn-outline" onclick="closeModal()">ปิด</button>
    <button class="btn btn-primary" onclick="closeModal(); openInspectionForm('${tableName}', ${idx})">✏️ แก้ไขแบบสำรวจ</button>
  `;
  openModal(`📋 รายละเอียด${tableName}: ${r['ชื่อร้าน'] || ''}`, body, footer);
}

// ==================== HOME VISIT VIEW ====================
function renderHomeVisits(container) {
  const scopedRows = AppDB.getScopedRowsWithIndex('เยี่ยมบ้าน', AppState.user);
  const pcus = Array.from(new Set(scopedRows.map(x => String(x.r['รพ.สต.'] || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'th'));
  const q = AppState.filters.q.toLowerCase();

  const filtered = scopedRows
    .filter(({ r }) => {
      if (AppState.filters.pcu && r['รพ.สต.'] !== AppState.filters.pcu) return false;
      if (q) {
        const hay = `${r['ชื่อ-สกุล ผู้ป่วย']} ${r['โรคประจำตัว']} ${r['รพ.สต.']} ${r['ชื่อผลิตภัณฑ์1']}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / AppState.pageSize));
  if (AppState.page > totalPages) AppState.page = totalPages;
  const start = (AppState.page - 1) * AppState.pageSize;
  const pageItems = filtered.slice(start, start + AppState.pageSize);

  container.innerHTML = `
    <div class="toolbar">
      <div class="search-box">
        <input type="text" id="filterQ" class="form-control" placeholder="ค้นหาชื่อผู้ป่วย, โรคประจำตัว, ผลิตภัณฑ์..." value="${escapeHtml(AppState.filters.q)}" />
      </div>
      <select id="filterPcu" class="form-control filter-select">
        <option value="">ทุก รพ.สต.</option>
        ${pcus.map(p => `<option value="${escapeHtml(p)}" ${AppState.filters.pcu === p ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
      </select>
      <button class="btn btn-primary" onclick="openHomeVisitForm()">➕ บันทึกเยี่ยมบ้าน</button>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>วันที่เยี่ยม</th>
            <th>ชื่อ-สกุล ผู้ป่วย</th>
            <th>อายุ</th>
            <th>โรคประจำตัว</th>
            <th>รพ.สต.</th>
            <th>ผลการตรวจเยี่ยม</th>
          </tr>
        </thead>
        <tbody>
          ${pageItems.length === 0 ? `<tr><td colspan="7" style="text-align:center; padding:28px; color:var(--text-muted);">ไม่พบข้อมูลเยี่ยมบ้าน</td></tr>` :
            pageItems.map(({ r, idx }) => {
              const res = r['2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน'] || '-';
              return `
                <tr onclick="openHomeVisitForm(${idx})">
                  <td>${escapeHtml(r.ID)}</td>
                  <td><small>${escapeHtml(r['วันที่เยี่ยมบ้าน'] || '-')}</small></td>
                  <td><strong>${escapeHtml(r['ชื่อ-สกุล ผู้ป่วย'])}</strong></td>
                  <td>${escapeHtml(r['อายุ(ปี)'] || '-')}</td>
                  <td><small>${escapeHtml(r['โรคประจำตัว'] || '-')}</small></td>
                  <td>${escapeHtml(r['รพ.สต.'] || '-')}</td>
                  <td><span class="badge ${res.includes('ไม่พบ') ? 'badge-success' : 'badge-danger'}">${escapeHtml(res)}</span></td>
                </tr>
              `;
            }).join('')}
        </tbody>
      </table>
      <div class="mobile-card-list">
        ${pageItems.length === 0 ? `<div class="card" style="text-align:center; color:var(--text-muted);">ไม่พบข้อมูลเยี่ยมบ้าน</div>` :
          pageItems.map(({ r, idx }) => {
            const res = r['2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน'] || '-';
            return `
              <div class="m-card" onclick="openHomeVisitForm(${idx})">
                <div class="m-card-top">
                  <div>
                    <div class="m-card-title">${escapeHtml(r['ชื่อ-สกุล ผู้ป่วย'])} (${escapeHtml(r['อายุ(ปี)'] || '-')} ปี)</div>
                    <div class="m-card-sub">${escapeHtml(r['โรคประจำตัว'] || '-')} • ${escapeHtml(r['รพ.สต.'] || '-')}</div>
                  </div>
                  <span class="badge ${res.includes('ไม่พบ') ? 'badge-success' : 'badge-danger'}">${escapeHtml(res)}</span>
                </div>
                <div class="m-card-meta">
                  <span>🗓️ ${escapeHtml(r['วันที่เยี่ยมบ้าน'] || '-')}</span>
                  ${r['ชื่อผลิตภัณฑ์1'] ? `<span class="badge badge-neutral">💊 ${escapeHtml(r['ชื่อผลิตภัณฑ์1'])}</span>` : ''}
                </div>
              </div>
            `;
          }).join('')}
      </div>
      ${renderPagination(filtered.length, totalPages)}
    </div>
  `;

  bindFilterEvents();
}

// ==================== REPORTS VIEW ====================
function renderReports(container) {
  const isVhvUser = AppState.user && AppState.user.level === 'อสม.';
  const stores = AppDB.getScopedRows('ทะเบียนร้านชำ', AppState.user);
  const surveys = isVhvUser ? [] : AppDB.getScopedRows('แบบสำรวจ', AppState.user);
  const vhv = AppDB.getScopedRows('แบบสำรวจ อสม.', AppState.user);
  const isAdmin = AppState.user && AppState.user.level === 'Admin';

  const pcuMap = {};
  const ensure = (k) => {
    const key = k || 'ไม่ระบุ';
    if (!pcuMap[key]) pcuMap[key] = { stores: 0, open: 0, survey: 0, vhv: 0, pass: 0 };
    return pcuMap[key];
  };

  stores.forEach(s => {
    const p = ensure(s['รพ.สต./PCU']);
    p.stores++;
    if (s['สถานะร้าน'] === 'เปิด') p.open++;
  });
  surveys.forEach(s => {
    const p = ensure(s['รพ.สต./PCU']);
    p.survey++;
    if (s['สรุปผลการตรวจ'] === 'ผ่าน') p.pass++;
  });
  vhv.forEach(s => {
    const p = ensure(s['รพ.สต./PCU']);
    p.vhv++;
    if (s['สรุปผลการตรวจ'] === 'ผ่าน') p.pass++;
  });

  const pcuRows = Object.entries(pcuMap).sort((a, b) => b[1].stores - a[1].stores);

  container.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div class="card-title">📊 สรุปผลการดำเนินงานและส่งออกข้อมูล</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <span class="badge ${AppDB.cloudConnected ? 'badge-success' : 'badge-warning'}">
            ${AppDB.cloudConnected ? '☁️ เชื่อมต่อ Supabase แล้ว' : (AppDB.cloudError ? '⚠️ Supabase: ' + escapeHtml(AppDB.cloudError) : '💾 โหมดออฟไลน์ (ยังไม่ตั้งค่า Supabase)')}
          </span>
          ${isAdmin && AppDB.cloudConnected ? `<button class="btn btn-accent btn-sm" id="btnSeedSupabase" onclick="runSeedSupabase()">☁️ ซิงค์ข้อมูลตั้งต้นขึ้น Supabase</button>` : ''}
          ${isAdmin ? `<button class="btn btn-outline btn-sm" onclick="testTelegramNotify()">📲 ทดสอบแจ้งเตือน Telegram</button>` : ''}
          <button class="btn btn-primary btn-sm" onclick="AppDB.exportExcel(AppState.user)">📥 ส่งออก Excel (.xlsx)</button>
          ${isAdmin ? `<button class="btn btn-danger btn-sm" onclick="confirmResetDb()">🔄 รีเซ็ตกลับเป็นฐานข้อมูลตั้งต้น</button>` : ''}
        </div>
      </div>
      <div class="chart-grid">
        <div style="height:280px;"><canvas id="chartPcu"></canvas></div>
        <div style="height:280px;"><canvas id="chartResult"></canvas></div>
      </div>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>หน่วยบริการ (รพ.สต./PCU)</th>
            <th>ร้านชำทั้งหมด</th>
            <th>เปิดกิจการ</th>
            <th>แบบสำรวจ (จนท.)</th>
            <th>แบบสำรวจ (อสม.)</th>
            <th>รวมตรวจ (ผ่าน)</th>
          </tr>
        </thead>
        <tbody>
          ${pcuRows.map(([name, st]) => `
            <tr>
              <td><strong>${escapeHtml(name)}</strong></td>
              <td>${st.stores}</td>
              <td>${st.open}</td>
              <td>${st.survey}</td>
              <td>${st.vhv}</td>
              <td><span class="badge badge-success">${st.pass} / ${st.survey + st.vhv}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  if (typeof Chart !== 'undefined') {
    const top10 = pcuRows.slice(0, 10);
    AppState.charts.push(new Chart(document.getElementById('chartPcu'), {
      type: 'bar',
      data: {
        labels: top10.map(x => x[0]),
        datasets: [
          { label: 'ร้านชำทั้งหมด', data: top10.map(x => x[1].stores), backgroundColor: '#0b6b3a' },
          { label: 'ตรวจแล้ว (จนท.+อสม.)', data: top10.map(x => x[1].survey + x[1].vhv), backgroundColor: '#f5c400' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { title: { display: true, text: 'จำนวนร้านชำและการตรวจราย รพ.สต. (Top 10)' } } }
    }));

    const allInsp = [...surveys, ...vhv];
    const passCount = allInsp.filter(r => r['สรุปผลการตรวจ'] === 'ผ่าน').length;
    const failCount = allInsp.filter(r => r['สรุปผลการตรวจ'] === 'ไม่ผ่าน').length;
    const otherCount = allInsp.length - passCount - failCount;

    AppState.charts.push(new Chart(document.getElementById('chartResult'), {
      type: 'doughnut',
      data: {
        labels: ['ผ่าน', 'ไม่ผ่าน', 'ไม่ระบุ'],
        datasets: [{
          data: [passCount, failCount, otherCount],
          backgroundColor: ['#15803d', '#d93025', '#cbd5e1']
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { title: { display: true, text: 'สัดส่วนสรุปผลการตรวจร้านชำทั้งหมด' } } }
    }));
  }
}

async function testTelegramNotify() {
  const cfg = window.APP_CONFIG || {};
  if (!cfg.TELEGRAM_BOT_TOKEN || !cfg.TELEGRAM_CHAT_ID) {
    alert('กรุณาใส่ TELEGRAM_BOT_TOKEN และ TELEGRAM_CHAT_ID ในไฟล์ js/config.js ก่อนครับ');
    return;
  }
  const body = `
    <p style="margin-bottom:12px; color:var(--text-muted);">กดเลือกกิจกรรมที่ต้องการส่งข้อความทดสอบเข้ากลุ่ม Telegram (ระบบจะส่งเฉพาะข้อความทดสอบ โดยไม่บันทึกลงฐานข้อมูลจริง)</p>
    <div class="grid-2">
      <button type="button" class="btn btn-outline" onclick="sendDemoTelegram('เพิ่มร้านใหม่')">🏪 ทดสอบ: เพิ่มร้านใหม่</button>
      <button type="button" class="btn btn-outline" onclick="sendDemoTelegram('จนท.ตรวจร้าน')">📋 ทดสอบ: จนท.ตรวจร้าน</button>
      <button type="button" class="btn btn-outline" onclick="sendDemoTelegram('อสม.ตรวจร้าน')">🤝 ทดสอบ: อสม.ตรวจร้าน</button>
      <button type="button" class="btn btn-outline" onclick="sendDemoTelegram('เยี่ยมบ้าน')">🏡 ทดสอบ: เยี่ยมบ้าน</button>
    </div>
    <div style="margin-top:12px;">
      <button type="button" class="btn btn-primary btn-block" onclick="sendDemoTelegram('all')">🚀 ส่งทดสอบครบทั้ง 4 กิจกรรม</button>
    </div>
  `;
  openModal('📲 ทดสอบแจ้งเตือน Telegram แยกตามกิจกรรม', body, `<button class="btn btn-outline" onclick="closeModal()">ปิด</button>`);
}

async function sendDemoTelegram(type) {
  const sampleStore = {
    'รพ.สต./PCU': AppState.user['หน่วยบริการ'] || 'รพ.สต.ทุ่งโดน',
    'ชื่อร้าน': 'ร้านทดสอบ คบส.เทพา',
    'เลขที่ตั้ง': '99/1',
    'หมู่': '1',
    'ตำบล': 'เทพา'
  };
  const sampleInsp = {
    'รพ.สต./PCU': AppState.user['หน่วยบริการ'] || 'รพ.สต.ทุ่งโดน',
    'ชื่อร้าน': 'ร้านทดสอบ คบส.เทพา',
    'ปีงบประมาณ': currentFiscalYearBE(),
    'ตรวจครั้งที่': '1',
    'สรุปผลการตรวจ': 'ผ่าน'
  };
  const sampleVisit = {
    'รพ.สต.': AppState.user['หน่วยบริการ'] || 'รพ.สต.ทุ่งโดน',
    'ชื่อ-สกุล ผู้ป่วย': 'นายสมชาย ทดสอบ',
    'ปีงบประมาณ': currentFiscalYearBE(),
    'ครั้งที่': '1',
    '2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน': 'ไม่พบปัญหา'
  };

  if (type === 'all') {
    await sendTelegramNotification('เพิ่มร้านใหม่', sampleStore, AppState.user);
    await sendTelegramNotification('จนท.ตรวจร้าน', sampleInsp, AppState.user);
    await sendTelegramNotification('อสม.ตรวจร้าน', sampleInsp, AppState.user);
    await sendTelegramNotification('เยี่ยมบ้าน', sampleVisit, AppState.user);
    showToast('ส่งข้อความทดสอบครบทั้ง 4 กิจกรรมแล้ว');
  } else if (type === 'เพิ่มร้านใหม่') {
    await sendTelegramNotification('เพิ่มร้านใหม่', sampleStore, AppState.user);
    showToast('ส่งทดสอบ "เพิ่มร้านใหม่" แล้ว');
  } else if (type === 'จนท.ตรวจร้าน') {
    await sendTelegramNotification('จนท.ตรวจร้าน', sampleInsp, AppState.user);
    showToast('ส่งทดสอบ "จนท.ตรวจร้าน" แล้ว');
  } else if (type === 'อสม.ตรวจร้าน') {
    await sendTelegramNotification('อสม.ตรวจร้าน', sampleInsp, AppState.user);
    showToast('ส่งทดสอบ "อสม.ตรวจร้าน" แล้ว');
  } else if (type === 'เยี่ยมบ้าน') {
    await sendTelegramNotification('เยี่ยมบ้าน', sampleVisit, AppState.user);
    showToast('ส่งทดสอบ "เยี่ยมบ้าน" แล้ว');
  }
}

async function runSeedSupabase() {
  const btn = document.getElementById('btnSeedSupabase');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังอัปโหลด...'; }
  try {
    await AppDB.seedToSupabase((msg) => {
      if (btn) btn.textContent = '⏳ ' + msg;
    });
    showToast('อัปโหลดข้อมูลทั้งหมดขึ้น Supabase เรียบร้อย!');
    renderCurrentView();
  } catch (err) {
    alert('เกิดข้อผิดพลาด: ' + err.message);
    if (btn) { btn.disabled = false; btn.textContent = '☁️ ซิงค์ข้อมูลตั้งต้นขึ้น Supabase'; }
  }
}

async function confirmResetDb() {
  if (confirm('ต้องการล้างข้อมูลที่บันทึกใหม่ในเครื่องและกลับไปใช้ข้อมูลตั้งต้นจากไฟล์ Excel หรือไม่?')) {
    await AppDB.resetToInitial();
    showToast('รีเซ็ตฐานข้อมูลเรียบร้อย');
    renderCurrentView();
  }
}

// ==================== PAGINATION & FILTER BINDING ====================
function renderPagination(total, totalPages) {
  return `
    <div class="pagination">
      <span>ทั้งหมด ${total.toLocaleString()} รายการ • หน้า ${AppState.page} / ${totalPages}</span>
      <div style="display:flex; gap:6px;">
        <button class="btn btn-outline btn-sm" ${AppState.page <= 1 ? 'disabled' : ''} onclick="goPage(${AppState.page - 1})">◀ ก่อนหน้า</button>
        <button class="btn btn-outline btn-sm" ${AppState.page >= totalPages ? 'disabled' : ''} onclick="goPage(${AppState.page + 1})">ถัดไป ▶</button>
      </div>
    </div>
  `;
}

function goPage(p) {
  AppState.page = p;
  renderCurrentView();
}

function bindFilterEvents() {
  const qEl = document.getElementById('filterQ');
  const pcuEl = document.getElementById('filterPcu');
  const tambonEl = document.getElementById('filterTambon');
  const statusEl = document.getElementById('filterStatus');
  const yearEl = document.getElementById('filterYear');

  if (qEl) {
    qEl.addEventListener('input', (e) => {
      AppState.filters.q = e.target.value;
      AppState.page = 1;
      renderCurrentView();
      // Keep focus on search input
      const nextQ = document.getElementById('filterQ');
      if (nextQ) { nextQ.focus(); nextQ.setSelectionRange(nextQ.value.length, nextQ.value.length); }
    });
  }
  if (pcuEl) pcuEl.addEventListener('change', (e) => { AppState.filters.pcu = e.target.value; AppState.page = 1; renderCurrentView(); });
  if (tambonEl) tambonEl.addEventListener('change', (e) => { AppState.filters.tambon = e.target.value; AppState.page = 1; renderCurrentView(); });
  if (statusEl) statusEl.addEventListener('change', (e) => { AppState.filters.status = e.target.value; AppState.page = 1; renderCurrentView(); });
  if (yearEl) yearEl.addEventListener('change', (e) => { AppState.filters.year = e.target.value; AppState.page = 1; renderCurrentView(); });
}
