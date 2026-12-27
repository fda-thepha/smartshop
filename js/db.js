// Data layer: Loads initial data from window.INITIAL_DB and persists changes in IndexedDB
const DB_NAME = 'ThephaSmartFDA_DB';
const DB_VERSION = 2;
const TABLES = ['Account', 'ทะเบียนร้านชำ', 'แบบสำรวจ', 'แบบสำรวจ อสม.', 'เยี่ยมบ้าน'];
const SB_TABLE_MAP = {
  'Account': 'accounts',
  'ทะเบียนร้านชำ': 'stores',
  'แบบสำรวจ': 'surveys',
  'แบบสำรวจ อสม.': 'surveys_vhv',
  'เยี่ยมบ้าน': 'home_visits'
};

const AppDB = {
  idb: null,
  supabase: null,
  cloudConnected: false,
  data: {
    Account: [],
    'ทะเบียนร้านชำ': [],
    'แบบสำรวจ': [],
    'แบบสำรวจ อสม.': [],
    'เยี่ยมบ้าน': []
  },
  headers: {},

  async init() {
    const raw = window.INITIAL_DB || {};
    for (const t of TABLES) {
      this.headers[t] = (raw[t] && raw[t].headers) ? raw[t].headers : [];
      this.data[t] = (raw[t] && raw[t].rows) ? raw[t].rows : [];
    }

    await this.openIDB();
    // Load any saved overrides/additions from IndexedDB
    for (const t of TABLES) {
      const saved = await this.idbGet('tables', t);
      if (saved && Array.isArray(saved.rows) && saved.rows.length > 0) {
        this.data[t] = saved.rows;
      }
    }

    // Connect to Supabase if configured
    await this.initSupabase();
  },

  async initSupabase() {
    const cfg = window.APP_CONFIG || {};
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      this.cloudError = 'ยังไม่ได้ใส่ URL หรือ Key ใน js/config.js';
      return;
    }
    if (typeof window.supabase === 'undefined') {
      this.cloudError = 'โหลด Supabase SDK ไม่สำเร็จ (ตรวจสอบอินเทอร์เน็ต)';
      return;
    }
    try {
      const cleanUrl = String(cfg.SUPABASE_URL).trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
      this.supabase = window.supabase.createClient(cleanUrl, cfg.SUPABASE_ANON_KEY.trim());
      // Test connection & load tables if non-empty
      const { data: testStores, error } = await this.supabase.from('stores').select('id').limit(1);
      if (error) {
        this.cloudError = error.message;
        console.warn('Supabase error:', error.message);
        return;
      }
      this.cloudConnected = true;
      this.cloudError = '';
      if (testStores && testStores.length > 0) {
        await this.loadAllFromSupabase();
      }
    } catch (e) {
      this.cloudError = e.message;
      console.warn('Supabase init failed:', e);
    }
  },

  async fetchAllRowsSupabase(sbTable) {
    let all = [];
    let from = 0;
    const step = 1000;
    while (true) {
      const { data, error } = await this.supabase
        .from(sbTable)
        .select('id, data')
        .order('id', { ascending: false })
        .range(from, from + step - 1);
      if (error || !data || data.length === 0) break;
      all = all.concat(data.map(item => ({ ...item.data, _sb_id: item.id })));
      if (data.length < step) break;
      from += step;
    }
    return all;
  },

  async loadAllFromSupabase() {
    if (!this.supabase) return;
    for (const t of TABLES) {
      const sbTable = SB_TABLE_MAP[t];
      const rows = await this.fetchAllRowsSupabase(sbTable);
      if (rows.length > 0) {
        this.data[t] = rows;
        await this.saveTable(t);
      }
    }
  },

  async seedToSupabase(onProgress) {
    if (!this.supabase) throw new Error('ยังไม่ได้ตั้งค่า Supabase ในไฟล์ js/config.js');
    const raw = window.INITIAL_DB || {};
    for (const t of TABLES) {
      const sbTable = SB_TABLE_MAP[t];
      const { count } = await this.supabase.from(sbTable).select('*', { count: 'exact', head: true });
      if (count && count > 0) continue; // skip already seeded tables
      const rows = (raw[t] && raw[t].rows) ? raw[t].rows : [];
      const batchSize = 100;
      for (let i = 0; i < rows.length; i += batchSize) {
        const chunk = rows.slice(i, i + batchSize).map(r => {
          if (t === 'Account') return { phone: String(r.phone || ''), data: r };
          if (t === 'ทะเบียนร้านชำ') return { store_id: String(r.ID || ''), data: r };
          return { data: r };
        });
        const { error } = await this.supabase.from(sbTable).insert(chunk);
        if (error) throw error;
        if (onProgress) onProgress(`กำลังอัปโหลด ${t}: ${Math.min(i + batchSize, rows.length)} / ${rows.length}`);
      }
    }
    await this.loadAllFromSupabase();
  },

  openIDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('tables')) {
          db.createObjectStore('tables', { keyPath: 'name' });
        }
        if (!db.objectStoreNames.contains('sync_queue')) {
          db.createObjectStore('sync_queue', { keyPath: 'qid', autoIncrement: true });
        }
      };
      req.onsuccess = (e) => {
        this.idb = e.target.result;
        resolve();
      };
      req.onerror = () => resolve(); // fallback to in-memory if IDB unavailable
    });
  },

  idbGet(storeName, key) {
    return new Promise((resolve) => {
      if (!this.idb) return resolve(null);
      try {
        const tx = this.idb.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  },

  idbPut(storeName, value) {
    return new Promise((resolve) => {
      if (!this.idb) return resolve();
      try {
        const tx = this.idb.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  idbAddQueue(item) {
    return new Promise((resolve) => {
      if (!this.idb) return resolve();
      try {
        const tx = this.idb.transaction('sync_queue', 'readwrite');
        tx.objectStore('sync_queue').add({ ...item, queuedAt: Date.now() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  idbGetAllQueue() {
    return new Promise((resolve) => {
      if (!this.idb) return resolve([]);
      try {
        const tx = this.idb.transaction('sync_queue', 'readonly');
        const req = tx.objectStore('sync_queue').getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  },

  idbDeleteQueue(qid) {
    return new Promise((resolve) => {
      if (!this.idb) return resolve();
      try {
        const tx = this.idb.transaction('sync_queue', 'readwrite');
        tx.objectStore('sync_queue').delete(qid);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async getPendingSyncCount() {
    const q = await this.idbGetAllQueue();
    return q.length;
  },

  async processSyncQueue() {
    if (!navigator.onLine) return 0;
    const queue = await this.idbGetAllQueue();
    if (queue.length === 0) return 0;

    if (!this.cloudConnected && window.APP_CONFIG && window.APP_CONFIG.SUPABASE_URL) {
      await this.initSupabase();
    }

    let synced = 0;
    for (const item of queue) {
      try {
        if (item.type === 'supabase_insert' && this.cloudConnected && this.supabase) {
          const sbTable = SB_TABLE_MAP[item.tableName];
          const { error } = await this.supabase.from(sbTable).insert(item.payload);
          if (!error) {
            await this.idbDeleteQueue(item.qid);
            synced++;
          }
        } else if (item.type === 'supabase_update' && this.cloudConnected && this.supabase) {
          const sbTable = SB_TABLE_MAP[item.tableName];
          const { error } = await this.supabase.from(sbTable).update({ data: item.clean, updated_at: new Date().toISOString() }).eq('id', item.sbId);
          if (!error) {
            await this.idbDeleteQueue(item.qid);
            synced++;
          }
        } else if (item.type === 'telegram') {
          const res = await fetch(item.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.body)
          });
          if (res.ok) {
            await this.idbDeleteQueue(item.qid);
            synced++;
          }
        }
      } catch {
        // Keep in queue for next online retry
      }
    }
    return synced;
  },

  async saveTable(tableName) {
    await this.idbPut('tables', { name: tableName, rows: this.data[tableName], updatedAt: Date.now() });
  },

  getRows(tableName) {
    return this.data[tableName] || [];
  },

  getUserAllowedMoos(user) {
    if (!user || user.level !== 'อสม.') return null;
    if (user._selectedMoo) return [String(user._selectedMoo).trim()];

    const unit = String(user['หน่วยบริการ'] || '').trim();
    const phone = String(user.phone || '').trim().replace(/-/g, '');
    const name = String(user['ชื่อ-สกุล'] || '').trim();
    const moos = new Set();

    // Check ทะเบียนร้านชำ
    for (const r of this.getRows('ทะเบียนร้านชำ')) {
      if (unit && String(r['รพ.สต./PCU'] || '').trim() !== unit) continue;
      const rPhone = String(r['เบอร์โทร อสม.'] || '').trim().replace(/-/g, '');
      const recPhone = String(r['ผู้บันทึก'] || '').trim().replace(/-/g, '');
      const rName = String(r['อสม.รับผิดชอบ'] || '').trim();
      if ((phone && (rPhone === phone || recPhone === phone)) || (name && rName && (rName.includes(name) || name.includes(rName)))) {
        const m = String(r['หมู่'] || '').trim();
        if (m) moos.add(m);
      }
    }

    // Check แบบสำรวจ อสม.
    for (const r of this.getRows('แบบสำรวจ อสม.')) {
      if (unit && String(r['รพ.สต./PCU'] || '').trim() !== unit) continue;
      const recPhone = String(r['ผู้บันทึก'] || '').trim().replace(/-/g, '');
      const n1 = String(r['ชื่อ-สกุล อสม.(1)'] || '').trim();
      const n2 = String(r['ชื่อ-สกุล อสม.(2)'] || '').trim();
      if ((phone && recPhone === phone) || (name && (n1.includes(name) || n2.includes(name)))) {
        const m = String(r['หมู่'] || '').trim();
        if (m) moos.add(m);
      }
    }

    return Array.from(moos);
  },

  canAccessRow(tableName, row, user) {
    if (!user) return false;
    if (user.level === 'Admin') return true;

    const unit = String(user['หน่วยบริการ'] || '').trim();
    const rowUnit = String(row['รพ.สต./PCU'] || row['รพ.สต.'] || '').trim();

    if (user.level === 'เจ้าหน้าที่') {
      if (!unit) return true;
      return rowUnit === unit;
    }

    if (user.level === 'อสม.') {
      if (unit && rowUnit !== unit) return false;
      const allowedMoos = this.getUserAllowedMoos(user);
      if (allowedMoos && allowedMoos.length > 0) {
        const rowMoo = String(row['หมู่'] || row['หมู่ที่'] || '').trim();
        return allowedMoos.includes(rowMoo);
      }
      // If อสม. has no village assigned yet in DB, restrict to their own unit
      return true;
    }

    return true;
  },

  getScopedRowsWithIndex(tableName, user) {
    const rows = this.getRows(tableName);
    const result = [];
    for (let i = 0; i < rows.length; i++) {
      if (this.canAccessRow(tableName, rows[i], user)) {
        result.push({ r: rows[i], idx: i });
      }
    }
    return result;
  },

  getScopedRows(tableName, user) {
    return this.getScopedRowsWithIndex(tableName, user).map(item => item.r);
  },

  async addRow(tableName, rowObj) {
    if (!this.data[tableName]) this.data[tableName] = [];
    const clean = { ...rowObj };
    delete clean._sb_id;
    const sbTable = SB_TABLE_MAP[tableName];
    const payload = tableName === 'Account'
      ? { phone: String(clean.phone || ''), data: clean }
      : tableName === 'ทะเบียนร้านชำ'
        ? { store_id: String(clean.ID || ''), data: clean }
        : { data: clean };

    let syncedNow = false;
    if (navigator.onLine && this.cloudConnected && this.supabase) {
      try {
        const { data, error } = await this.supabase.from(sbTable).insert(payload).select('id').single();
        if (!error && data) {
          clean._sb_id = data.id;
          syncedNow = true;
        }
      } catch {}
    }
    if (!syncedNow && window.APP_CONFIG && window.APP_CONFIG.SUPABASE_URL) {
      await this.idbAddQueue({ type: 'supabase_insert', tableName, payload });
    }
    this.data[tableName].unshift(clean);
    await this.saveTable(tableName);
  },

  async updateRow(tableName, index, rowObj) {
    if (this.data[tableName] && this.data[tableName][index]) {
      const sbId = this.data[tableName][index]._sb_id || rowObj._sb_id;
      const clean = { ...rowObj };
      delete clean._sb_id;
      let syncedNow = false;
      if (navigator.onLine && this.cloudConnected && this.supabase && sbId) {
        try {
          const sbTable = SB_TABLE_MAP[tableName];
          const { error } = await this.supabase.from(sbTable).update({ data: clean, updated_at: new Date().toISOString() }).eq('id', sbId);
          if (!error) syncedNow = true;
        } catch {}
      }
      if (!syncedNow && sbId && window.APP_CONFIG && window.APP_CONFIG.SUPABASE_URL) {
        await this.idbAddQueue({ type: 'supabase_update', tableName, sbId, clean });
      }
      if (sbId) clean._sb_id = sbId;
      this.data[tableName][index] = clean;
      await this.saveTable(tableName);
    }
  },

  async deleteRow(tableName, index) {
    if (this.data[tableName] && this.data[tableName][index]) {
      const sbId = this.data[tableName][index]._sb_id;
      if (this.cloudConnected && this.supabase && sbId) {
        const sbTable = SB_TABLE_MAP[tableName];
        await this.supabase.from(sbTable).delete().eq('id', sbId);
      }
      this.data[tableName].splice(index, 1);
      await this.saveTable(tableName);
    }
  },

  async resetToInitial() {
    const raw = window.INITIAL_DB || {};
    for (const t of TABLES) {
      this.data[t] = (raw[t] && raw[t].rows) ? JSON.parse(JSON.stringify(raw[t].rows)) : [];
      await this.saveTable(t);
    }
  },

  authenticate(phone, password) {
    const p = String(phone || '').trim();
    const pw = String(password || '').trim();
    return this.data.Account.find(
      (u) => String(u.phone || '').trim() === p && String(u.password || '').trim() === pw && String(u.status || '').trim() !== 'Disabled'
    ) || null;
  },

  getUniqueValues(tableName, field) {
    const set = new Set();
    for (const r of this.getRows(tableName)) {
      const v = String(r[field] || '').trim();
      if (v) set.add(v);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  },

  nextId(tableName, idField = 'ID') {
    let maxId = 0;
    for (const r of this.getRows(tableName)) {
      const n = parseInt(r[idField], 10);
      if (!isNaN(n) && n > maxId) maxId = n;
    }
    return String(maxId + 1);
  },

  exportExcel(user = null) {
    if (typeof XLSX === 'undefined') {
      alert('ไม่สามารถโหลดไลบรารี SheetJS ได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
      return;
    }
    const wb = XLSX.utils.book_new();
    const isAdmin = !user || user.level === 'Admin';
    const isVhvUser = user && user.level === 'อสม.';
    const exportTables = isAdmin
      ? TABLES
      : TABLES.filter((t) => t !== 'Account' && !(isVhvUser && t === 'แบบสำรวจ'));

    for (const t of exportTables) {
      const rawRows = user ? this.getScopedRows(t, user) : this.getRows(t);
      const cleanRows = rawRows.map((r) => {
        const copy = { ...r };
        delete copy._sb_id;
        return copy;
      });
      const ws = XLSX.utils.json_to_sheet(cleanRows);
      XLSX.utils.book_append_sheet(wb, ws, t.substring(0, 31));
    }
    const dateStr = new Date().toISOString().slice(0, 10);
    const scopeName = isAdmin ? 'อ.เทพา' : String(user['หน่วยบริการ'] || 'พื้นที่รับผิดชอบ').replace(/[\\/:*?"<>|]/g, '_');
    XLSX.writeFile(wb, `ทะเบียนร้านชำ_${scopeName}_Export_${dateStr}.xlsx`);
  }
};

// Utility helpers
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function nowThaiDateTime() {
  const d = new Date();
  const dd = d.getDate();
  const mm = d.getMonth() + 1;
  const yyyy = d.getFullYear() + 543;
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
}

function currentFiscalYearBE() {
  const d = new Date();
  const m = d.getMonth() + 1;
  const be = d.getFullYear() + 543;
  return String(m >= 10 ? be + 1 : be);
}

function parseCoords(str) {
  if (!str) return null;
  const parts = String(str).split(',').map((s) => parseFloat(s.trim()));
  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    if (parts[0] >= 5 && parts[0] <= 21 && parts[1] >= 97 && parts[1] <= 106) {
      return parts;
    }
  }
  return null;
}

function showToast(msg) {
  const c = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

async function sendTelegramNotification(activityType, record, user) {
  const cfg = window.APP_CONFIG || {};
  const token = String(cfg.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(cfg.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return;

  const actor = user ? `${user['ชื่อ-สกุล'] || '-'} (${user.level || '-'})` : '-';
  const unit = (record && (record['รพ.สต./PCU'] || record['รพ.สต.'])) || (user && user['หน่วยบริการ']) || '-';
  const timeStr = nowThaiDateTime();
  let text = '';

  if (activityType === 'เพิ่มร้านใหม่') {
    text = [
      `🏪 <b>เพิ่มร้านใหม่</b>`,
      `🏥 ${escapeHtml(unit)} มีการเพิ่มร้านใหม่`,
      `🏬 ชื่อร้าน: <b>${escapeHtml(record['ชื่อร้าน'] || '-')}</b>`,
      `📍 บ้านเลขที่ ${escapeHtml(record['เลขที่ตั้ง'] || '-')} หมู่ที่ ${escapeHtml(record['หมู่'] || '-')} ตำบล ${escapeHtml(record['ตำบล'] || '-')}`,
      `👤 ผู้บันทึก: ${escapeHtml(actor)}`,
      `🕒 เวลา: ${timeStr}`
    ].join('\n');
  } else if (activityType === 'จนท.ตรวจร้าน') {
    const result = record['สรุปผลการตรวจ'] || '-';
    const resIcon = result === 'ผ่าน' ? '✅' : (result === 'ไม่ผ่าน' ? '🚨' : '📌');
    text = [
      `📋 <b>จนท.ตรวจร้าน</b>`,
      `🏥 ${escapeHtml(unit)} มีการตรวจร้าน`,
      `🏬 ชื่อร้าน: <b>${escapeHtml(record['ชื่อร้าน'] || '-')}</b>`,
      `📅 ประจำปี ${escapeHtml(record['ปีงบประมาณ'] || currentFiscalYearBE())} ครั้งที่ ${escapeHtml(record['ตรวจครั้งที่'] || '1')}`,
      `${resIcon} ผลการตรวจ: <b>${escapeHtml(result)}</b>`,
      `👤 ผู้ตรวจ: ${escapeHtml(actor)}`,
      `🕒 เวลา: ${timeStr}`
    ].join('\n');
  } else if (activityType === 'อสม.ตรวจร้าน') {
    const result = record['สรุปผลการตรวจ'] || '-';
    const resIcon = result === 'ผ่าน' ? '✅' : (result === 'ไม่ผ่าน' ? '🚨' : '📌');
    text = [
      `🤝 <b>อสม.ตรวจร้าน</b>`,
      `🏥 อสม.${escapeHtml(unit)} มีการตรวจร้าน`,
      `🏬 ชื่อร้าน: <b>${escapeHtml(record['ชื่อร้าน'] || '-')}</b>`,
      `📅 ประจำปี ${escapeHtml(record['ปีงบประมาณ'] || currentFiscalYearBE())} ครั้งที่ ${escapeHtml(record['ตรวจครั้งที่'] || '1')}`,
      `${resIcon} ผลการตรวจ: <b>${escapeHtml(result)}</b>`,
      `👤 ผู้ตรวจ: ${escapeHtml(actor)}`,
      `🕒 เวลา: ${timeStr}`
    ].join('\n');
  } else if (activityType === 'เยี่ยมบ้าน') {
    const res = record['2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน'] || '-';
    const resIcon = res.includes('ไม่พบ') ? '✅' : (res.includes('พบ') ? '🚨' : '📌');
    text = [
      `🏡 <b>เยี่ยมบ้าน</b>`,
      `🏥 อสม.${escapeHtml(unit)} มีการเยี่ยมบ้าน`,
      `🧑 ผู้ป่วย: <b>${escapeHtml(record['ชื่อ-สกุล ผู้ป่วย'] || '-')}</b>`,
      `📅 ประจำปี ${escapeHtml(record['ปีงบประมาณ'] || currentFiscalYearBE())} ครั้งที่ ${escapeHtml(record['ครั้งที่'] || '1')}`,
      `${resIcon} ผลการตรวจ: <b>${escapeHtml(res)}</b>`,
      `👤 ผู้ตรวจเยี่ยม: ${escapeHtml(actor)}`,
      `🕒 เวลา: ${timeStr}`
    ].join('\n');
  } else {
    text = `🔔 <b>${escapeHtml(activityType)}</b>\n• ผู้บันทึก: ${escapeHtml(actor)}\n• เวลา: ${timeStr}`;
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const body = { chat_id: chatId, text, parse_mode: 'HTML' };
  let sent = false;
  if (navigator.onLine) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (res.ok) sent = true;
    } catch (e) {
      console.warn('Telegram notify failed:', e);
    }
  }
  if (!sent) {
    await AppDB.idbAddQueue({ type: 'telegram', url, body });
  }
}
