// Form builders, GPS capture, image compression, and digital signature pads

function jumpToSec(id) {
  const el = document.getElementById(id);
  if (el) {
    const body = el.querySelector('.form-section-body');
    if (body) body.classList.remove('hidden');
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function quickFillAllGood() {
  const form = document.getElementById('inspectionForm');
  if (!form) return;
  form.querySelectorAll('.pill-option.opt-good input[type="radio"]').forEach((inp) => {
    inp.checked = true;
  });
  showToast('เลือก "ดี / ใช่ / ผ่าน" ให้ทุกข้อแล้ว (ปรับแก้เฉพาะข้อที่พบปัญหาได้ทันที)');
}

function openModal(title, bodyHtml, footerHtml) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  document.getElementById('modalFooter').innerHTML = footerHtml || '';
  document.getElementById('modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
  document.getElementById('modalBody').innerHTML = '';
  document.getElementById('modalFooter').innerHTML = '';
}

function captureGPS(inputId) {
  const inp = document.getElementById(inputId);
  if (!navigator.geolocation) {
    showToast('เบราว์เซอร์ไม่รองรับ GPS');
    return;
  }
  showToast('กำลังดึงพิกัด GPS...');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const val = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
      if (inp) inp.value = val;
      showToast('บันทึกพิกัดเรียบร้อย: ' + val);
    },
    (err) => {
      showToast('ไม่สามารถดึงพิกัดได้: ' + err.message);
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

function readImageCompressed(file, maxW = 720) {
  return new Promise((resolve) => {
    if (!file) return resolve('');
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function initSignaturePad(canvasId, initialDataUrl) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  // Set internal resolution
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width > 0 ? rect.width : 360;
  canvas.height = 130;
  ctx.strokeStyle = '#0b6b3a';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let hasDrawn = false;
  if (initialDataUrl && initialDataUrl.startsWith('data:image')) {
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.src = initialDataUrl;
    hasDrawn = true;
  }

  let drawing = false;
  const getPos = (e) => {
    const r = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - r.left, y: clientY - r.top };
  };

  const start = (e) => {
    drawing = true;
    hasDrawn = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    e.preventDefault();
  };
  const move = (e) => {
    if (!drawing) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    e.preventDefault();
  };
  const end = () => { drawing = false; };

  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  window.addEventListener('mouseup', end);
  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', end);

  return {
    clear: () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasDrawn = false;
    },
    toDataURL: () => (hasDrawn ? canvas.toDataURL('image/png') : (initialDataUrl || ''))
  };
}

const OTC_DRUG_GROUPS = [
  {
    key: 'กลุ่มยาแก้ปวดลดไข้',
    icon: '💊',
    items: ['พาราเซตามอล 500 mg แบบแผง', 'ยาพาราเซตามอลชนิดน้ำ ขนาด 120 mg/5 ml เช่น ซาร่าขวดสีชมพู', 'แผ่นแปะตราเสือ', 'นีโอบันแผ่นแปะแก้ปวด']
  },
  {
    key: 'กลุ่มยาใส่แผล/ล้างแผล',
    icon: '🩹',
    items: ['เบต้าดีน/ยาเหลืองใส่แผล', 'แอลกอฮอล์ทำแผล', 'น้ำเกลือล้างแผล', 'เจนเชี่ยลไวโอเลต', 'ไฮโดรเจนล้างแผล']
  },
  {
    key: 'กลุ่มยาแก้ท้องเสีย',
    icon: '🤢',
    items: ['คาร์บอนแก้ท้องเสีย', 'เกลือแร่ท้องเสีย']
  },
  {
    key: 'กลุ่มยาแก้ปวดท้อง',
    icon: '🫄',
    items: ['ยาธาตุน้ำขาว', 'ยาธาตุน้ำแดง', 'มหาหิงค์', 'แอร์เอ็กซ์ (Air-X)', 'ขมิ้นชันแคปซูล', 'ไกร๊ปวอเตอร์/เบบี้ดอล', 'กาวิสคอน', 'อีโนลดกรด', 'แอนตาซิลแบบเม็ด', 'แอนตาซิลแบบน้ำ']
  },
  {
    key: 'กลุ่มยาดม ยาทา เเก้วิงเวียน คัดจมูก',
    icon: '👃',
    items: ['ยาดมโป๊ยเซียน', 'พิมเสนน้ำโป๊ยเซียน', 'ยาดมหงส์ไทย', 'แซมบัค', 'วิคส์วาเปอรัป', 'ทิฟฟี่รัป']
  },
  {
    key: 'กลุ่มยาแก้ไอ',
    icon: '🗣️',
    items: ['ยาแก้ไออาปาเช่', 'ยาแก้ไอน้ำดำเสือดาว', 'ยาแก้ไอสำหรับเด็กอ้วยอันโอสถ', 'ยาอมมะแว้ง/มะขามป้อม', 'ไอฟี่ยาสมุนไพรแก้ไอ', 'ยาอมอาปาเช่', 'ยาอมสเตรปซิล', 'ยาอมมายซิน Throat', 'ยาอมสมุนไพรมังกรทอง']
  },
  {
    key: 'กลุ่มยาลดน้ำมูก/แก้แพ้',
    icon: '🤧',
    items: ['CPM ขนาด 2 mg เช่น มูกฟี่']
  },
  {
    key: 'กลุ่มยาแก้วิงเวียน',
    icon: '💫',
    items: ['Dimenhydrinate 50 mg แบบแผง 2 เม็ด']
  },
  {
    key: 'กลุ่มยาระบาย',
    icon: '🚽',
    items: ['ยาสวนเด็ก/ผู้ใหญ่ยูนิสัน', 'มะขามแขก']
  },
  {
    key: 'กลุ่มยาทาแก้คัน',
    icon: '🧴',
    items: ['คาลาไมน์ทาค้น']
  },
  {
    key: 'กลุ่มยาหม่อง',
    icon: '🫙',
    items: ['ยาหม่องตราถ้วยทอง', 'ยาหม่องขาวตราลิงถือลูกท้อ', 'Kopain นวดแก้ปวดยันฮี', 'ยาหม่องเสลดพังพอนสำเภาทอง']
  },
  {
    key: 'ผลิตภัณฑ์สมุนไพร',
    icon: '🌿',
    items: ['ฟ้าทะลายโจร', 'ยาหอมเทพจิต', 'ยาหอมตราเด็กในพานทอง']
  }
];

const BANNED_DRUG_GROUPS = [
  {
    key: 'กลุ่มยาปฏิชีวนะ',
    icon: '🚫',
    items: ['เตตระไซคลิน (ฮ็อคมัยซิน/Rotexin)', 'ผงพิเศษตราร่มชูชีพ', 'ยาซัลฟา (Roactim)', 'ยาห้าแสน', 'ยาทีซีมัยซิน']
  },
  {
    key: 'กลุ่มยาแก้ปวด',
    icon: '⚠️',
    items: ['พอนสแตน (Ponstan)', 'ไอบูโพรเฟน (Ibuprofen)', 'ไดโคลฟีแนค (Diclofenac)', 'ไพรอกซิแคม (Piroxicam)', 'ยาแก้ปวดเมื่อย/คลายกล้ามเนื้อ']
  },
  {
    key: 'กลุ่มยาห้ามจำหน่ายอื่นๆ',
    icon: '⛔',
    items: ['ยาคุมแบบเม็ด', 'ยาซีม่าแบบโลชั่น', 'ยาซีม่าแบบครีม', 'ยาหยุดถ่ายน็อกซี่', 'ยาชุดแก้หวัด', 'ยาอันตรายสำหรับสัตว์']
  },
  {
    key: 'กลุ่มยาไม่มีเลขทะเบียนยา',
    icon: '❌',
    items: ['ยาเหยียบยา', 'ยาลมหมอชีพ']
  }
];

function enumListHtml(group, currentVal, isBanned = false) {
  const selected = String(currentVal || '').split(',').map(s => s.trim()).filter(Boolean);
  return `
    <div class="enum-group-box ${isBanned ? 'banned' : ''}">
      <div class="enum-group-title">
        <span>${group.icon} ${escapeHtml(group.key)}</span>
      </div>
      <div class="enum-chips">
        ${group.items.map(item => `
          <label class="enum-chip">
            <input type="checkbox" class="enum-list-chk" data-field="${escapeHtml(group.key)}" value="${escapeHtml(item)}" ${selected.includes(item) ? 'checked' : ''} />
            <span>${escapeHtml(item)}</span>
          </label>
        `).join('')}
      </div>
    </div>
  `;
}

function openDrugReferenceModal(section = 'all') {
  const otcHtml = `
    <div style="margin-bottom:14px;">
      <h4 style="color:var(--success); margin-bottom:8px;">✅ ตัวอย่างยาสามัญประจำบ้าน (จำหน่ายในร้านชำได้)</h4>
      <div class="drug-ref-grid">
        ${OTC_DRUG_GROUPS.map(g => `
          <div class="drug-ref-card">
            <div class="drug-ref-head"><span>${g.icon}</span><span>${escapeHtml(g.key)}</span></div>
            <ul style="padding-left:18px; font-size:0.84rem; color:var(--text-muted);">
              ${g.items.map(i => `<li>${escapeHtml(i)}</li>`).join('')}
            </ul>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  const bannedHtml = `
    <div>
      <h4 style="color:var(--danger); margin-bottom:8px;">🚫 ตัวอย่างยาห้ามจำหน่ายในร้านชำ (ยาอันตราย/ยาชุด/ไม่มีทะเบียน)</h4>
      <div class="drug-ref-grid">
        ${BANNED_DRUG_GROUPS.map(g => `
          <div class="drug-ref-card banned">
            <div class="drug-ref-head" style="color:var(--danger);"><span>${g.icon}</span><span>${escapeHtml(g.key)}</span></div>
            <ul style="padding-left:18px; font-size:0.84rem; color:#7f1d1d;">
              ${g.items.map(i => `<li>${escapeHtml(i)}</li>`).join('')}
            </ul>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  const body = section === 'otc' ? otcHtml : (section === 'banned' ? bannedHtml : otcHtml + bannedHtml);
  const title = section === 'otc'
    ? '📖 คู่มือตัวอย่างยาสามัญประจำบ้าน'
    : (section === 'banned' ? '📖 คู่มือตัวอย่างยาห้ามจำหน่ายในร้านชำ' : '📖 คู่มือตัวอย่างยาสามัญประจำบ้าน และยาห้ามจำหน่ายในร้านชำ');
  const win = window.open('', '_blank', 'width=820,height=680');
  if (win) {
    win.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="stylesheet" href="styles/app.css"></head><body style="padding:18px; background:#f3f7f4;"><div class="card"><div class="card-header"><div class="card-title">${title}</div><button class="btn btn-outline btn-sm" onclick="window.close()">ปิดหน้าต่าง</button></div>${body}</div></body></html>`);
    win.document.close();
  }
}

function pillRadioHtml(name, options, currentVal) {
  return `<div class="pill-group">` + options.map((opt) => {
    const val = typeof opt === 'string' ? opt : opt.value;
    const label = typeof opt === 'string' ? opt : opt.label;
    const cls = typeof opt === 'string' ? '' : (opt.cls || '');
    const checked = String(currentVal || '').trim() === val ? 'checked' : '';
    return `<label class="pill-option ${cls}">
      <input type="radio" name="${escapeHtml(name)}" value="${escapeHtml(val)}" ${checked} />
      <span>${escapeHtml(label)}</span>
    </label>`;
  }).join('') + `</div>`;
}

function photoUploadGroupHtml(title, fieldNames, row) {
  return `
    <div class="form-group">
      <label class="form-label">📷 ${escapeHtml(title)}</label>
      <div class="photo-grid">
        ${fieldNames.map((fname, i) => {
          const val = String(row[fname] || '');
          const isImg = val.startsWith('data:image');
          return `
            <div class="photo-slot" data-photo-field="${escapeHtml(fname)}">
              <input type="hidden" name="${escapeHtml(fname)}" value="${escapeHtml(val)}" />
              <input type="file" accept="image/*" class="photo-file-input hidden" />
              ${isImg
                ? `<img src="${val}" class="photo-preview" /><button type="button" class="photo-remove" title="ลบรูป">✕</button>`
                : `<div class="photo-cam-ico">📷</div><div class="photo-slot-lbl">รูปที่ ${i + 1}</div>`
              }
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function bindPhotoSlots(rootEl) {
  rootEl.querySelectorAll('.photo-slot').forEach((slot) => {
    const fileInp = slot.querySelector('.photo-file-input');
    const hiddenInp = slot.querySelector('input[type="hidden"]');

    const renderSlot = (dataUrl) => {
      hiddenInp.value = dataUrl || '';
      const oldImg = slot.querySelector('img.photo-preview');
      const oldBtn = slot.querySelector('.photo-remove');
      const oldIco = slot.querySelector('.photo-cam-ico');
      const oldLbl = slot.querySelector('.photo-slot-lbl');
      if (oldImg) oldImg.remove();
      if (oldBtn) oldBtn.remove();
      if (oldIco) oldIco.remove();
      if (oldLbl) oldLbl.remove();

      if (dataUrl && dataUrl.startsWith('data:image')) {
        const img = document.createElement('img');
        img.src = dataUrl;
        img.className = 'photo-preview';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'photo-remove';
        btn.title = 'ลบรูป';
        btn.textContent = '✕';
        btn.onclick = (e) => {
          e.stopPropagation();
          fileInp.value = '';
          renderSlot('');
        };
        slot.appendChild(img);
        slot.appendChild(btn);
      } else {
        const idxLabel = Array.from(slot.parentElement.children).indexOf(slot) + 1;
        const ico = document.createElement('div');
        ico.className = 'photo-cam-ico';
        ico.textContent = '📷';
        const lbl = document.createElement('div');
        lbl.className = 'photo-slot-lbl';
        lbl.textContent = `รูปที่ ${idxLabel}`;
        slot.appendChild(ico);
        slot.appendChild(lbl);
      }
    };

    const existingRemove = slot.querySelector('.photo-remove');
    if (existingRemove) {
      existingRemove.onclick = (e) => {
        e.stopPropagation();
        fileInp.value = '';
        renderSlot('');
      };
    }

    slot.addEventListener('click', (e) => {
      if (e.target.classList.contains('photo-remove')) return;
      fileInp.click();
    });

    fileInp.addEventListener('change', async () => {
      if (fileInp.files && fileInp.files[0]) {
        showToast('กำลังย่อขนาดรูปภาพ...');
        const dataUrl = await readImageCompressed(fileInp.files[0], 720);
        renderSlot(dataUrl);
      }
    });
  });
}

// ==================== 1. STORE FORM ====================
function openStoreForm(editIndex = null) {
  const isEdit = editIndex !== null;
  const row = isEdit ? { ...AppDB.getRows('ทะเบียนร้านชำ')[editIndex] } : {
    ID: AppDB.nextId('ทะเบียนร้านชำ'),
    'รพ.สต./PCU': AppState.user['หน่วยบริการ'] || '',
    'ชื่อร้าน': '',
    'ชื่อเจ้าของร้าน': '',
    'เลขที่ตั้ง': '',
    'พิกัด': '',
    'หมู่': '',
    'ตำบล': '',
    'เบอร์โทร': '',
    'จำหน่าย': '',
    'อสม.รับผิดชอบ': AppState.user.level === 'อสม.' ? AppState.user['ชื่อ-สกุล'] : '',
    'เบอร์โทร อสม.': AppState.user.level === 'อสม.' ? AppState.user.phone : '',
    'รูปภาพร้าน': '',
    'สถานะร้าน': 'เปิด',
    'ผู้บันทึก': AppState.user.phone || ''
  };

  const pcuOpts = AppDB.getUniqueValues('ทะเบียนร้านชำ', 'รพ.สต./PCU');
  const tambonOpts = AppDB.getUniqueValues('ทะเบียนร้านชำ', 'ตำบล');
  const sellItems = ['ยา', 'เครื่องสำอางค์', 'อาหาร/เครื่องดื่ม', 'บุหรี่', 'เครื่องดื่มแอลกอฮอล์', 'วัตถุอันตราย'];
  const currentSell = String(row['จำหน่าย'] || '');

  const body = `
    <form id="storeForm">
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">รหัสอ้างอิง (ID)</label>
          <input type="text" class="form-control" name="ID" value="${escapeHtml(row.ID)}" readonly style="background:#f3f7f4;" />
        </div>
        <div class="form-group">
          <label class="form-label">รพ.สต./PCU <span class="req">*</span></label>
          <input type="text" list="pcuList" class="form-control" name="รพ.สต./PCU" value="${escapeHtml(row['รพ.สต./PCU'])}" required />
          <datalist id="pcuList">${pcuOpts.map(p => `<option value="${escapeHtml(p)}">`).join('')}</datalist>
        </div>
        <div class="form-group">
          <label class="form-label">ชื่อร้าน <span class="req">*</span></label>
          <input type="text" class="form-control" name="ชื่อร้าน" value="${escapeHtml(row['ชื่อร้าน'])}" required />
        </div>
        <div class="form-group">
          <label class="form-label">ชื่อเจ้าของร้าน</label>
          <input type="text" class="form-control" name="ชื่อเจ้าของร้าน" value="${escapeHtml(row['ชื่อเจ้าของร้าน'])}" />
        </div>
        <div class="form-group">
          <label class="form-label">เลขที่ตั้ง</label>
          <input type="text" class="form-control" name="เลขที่ตั้ง" value="${escapeHtml(row['เลขที่ตั้ง'])}" />
        </div>
        <div class="form-group">
          <label class="form-label">หมู่</label>
          <input type="text" class="form-control" name="หมู่" value="${escapeHtml(row['หมู่'])}" />
        </div>
        <div class="form-group">
          <label class="form-label">ตำบล</label>
          <input type="text" list="tambonList" class="form-control" name="ตำบล" value="${escapeHtml(row['ตำบล'])}" />
          <datalist id="tambonList">${tambonOpts.map(t => `<option value="${escapeHtml(t)}">`).join('')}</datalist>
        </div>
        <div class="form-group">
          <label class="form-label">เบอร์โทรร้าน</label>
          <input type="text" class="form-control" name="เบอร์โทร" value="${escapeHtml(row['เบอร์โทร'])}" />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">พิกัด GPS (ละติจูด, ลองจิจูด)</label>
        <div style="display:flex; gap:8px;">
          <input type="text" id="storeCoordsInput" class="form-control" name="พิกัด" value="${escapeHtml(row['พิกัด'])}" placeholder="เช่น 6.861465, 100.887555" />
          <button type="button" class="btn btn-outline" onclick="captureGPS('storeCoordsInput')">📍 จับพิกัด</button>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">สินค้าที่จำหน่าย</label>
        <div style="display:flex; flex-wrap:wrap; gap:10px; padding:8px 0;">
          ${sellItems.map(item => `
            <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
              <input type="checkbox" class="sell-chk" value="${escapeHtml(item)}" ${currentSell.includes(item) ? 'checked' : ''} />
              <span>${escapeHtml(item)}</span>
            </label>
          `).join('')}
        </div>
      </div>

      <div class="grid-3">
        <div class="form-group">
          <label class="form-label">อสม.รับผิดชอบ</label>
          <input type="text" class="form-control" name="อสม.รับผิดชอบ" value="${escapeHtml(row['อสม.รับผิดชอบ'])}" />
        </div>
        <div class="form-group">
          <label class="form-label">เบอร์โทร อสม.</label>
          <input type="text" class="form-control" name="เบอร์โทร อสม." value="${escapeHtml(row['เบอร์โทร อสม.'])}" />
        </div>
        <div class="form-group">
          <label class="form-label">สถานะร้าน</label>
          ${pillRadioHtml('สถานะร้าน', [
            { value: 'เปิด', label: 'เปิดกิจการ', cls: 'opt-good' },
            { value: 'ปิด', label: 'ปิดกิจการ', cls: 'opt-poor' }
          ], row['สถานะร้าน'] || 'เปิด')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">รูปภาพร้าน (อัปโหลดใหม่ถ้าต้องการเปลี่ยน)</label>
        <input type="file" id="storePhotoFile" accept="image/*" class="form-control" />
        ${row['รูปภาพร้าน'] && row['รูปภาพร้าน'].startsWith('data:image') ? `<img src="${row['รูปภาพร้าน']}" style="margin-top:8px; max-height:120px; border-radius:8px;" />` : ''}
      </div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-outline" onclick="closeModal()">ยกเลิก</button>
    <button type="button" class="btn btn-primary" id="btnSaveStore">💾 บันทึกข้อมูลร้านชำ</button>
  `;

  openModal(isEdit ? `แก้ไขข้อมูลร้าน: ${row['ชื่อร้าน']}` : '➕ เพิ่มร้านชำใหม่', body, footer);

  document.getElementById('btnSaveStore').onclick = async () => {
    const form = document.getElementById('storeForm');
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const updated = { ...row };
    for (const [k, v] of fd.entries()) updated[k] = v;
    const sellChecked = Array.from(form.querySelectorAll('.sell-chk:checked')).map(c => c.value);
    updated['จำหน่าย'] = sellChecked.join(' , ');
    updated['ผู้บันทึก'] = AppState.user.phone || updated['ผู้บันทึก'];

    const fileInput = document.getElementById('storePhotoFile');
    if (fileInput.files && fileInput.files[0]) {
      updated['รูปภาพร้าน'] = await readImageCompressed(fileInput.files[0]);
    }

    if (isEdit) {
      await AppDB.updateRow('ทะเบียนร้านชำ', editIndex, updated);
      showToast('อัปเดตข้อมูลร้านชำเรียบร้อย');
    } else {
      await AppDB.addRow('ทะเบียนร้านชำ', updated);
      sendTelegramNotification('เพิ่มร้านใหม่', updated, AppState.user);
      showToast('เพิ่มร้านชำใหม่เรียบร้อย');
    }
    closeModal();
    renderCurrentView();
  };
}

// ==================== 2. INSPECTION FORM (จนท. & อสม.) ====================
function openInspectionForm(tableName = 'แบบสำรวจ', editIndex = null, prefillStore = null) {
  const isVhv = tableName === 'แบบสำรวจ อสม.';
  const isEdit = editIndex !== null;
  const existing = isEdit ? { ...AppDB.getRows(tableName)[editIndex] } : {};

  const row = {
    'ว/ด/ป:เวลา ที่ตรวจ': existing['ว/ด/ป:เวลา ที่ตรวจ'] || nowThaiDateTime(),
    'ปีงบประมาณ': existing['ปีงบประมาณ'] || currentFiscalYearBE(),
    'ตรวจครั้งที่': existing['ตรวจครั้งที่'] || '1',
    'รพ.สต./PCU': existing['รพ.สต./PCU'] || (prefillStore ? prefillStore['รพ.สต./PCU'] : AppState.user['หน่วยบริการ'] || ''),
    'หมู่': existing['หมู่'] || (prefillStore ? prefillStore['หมู่'] : ''),
    'ชื่อร้าน': existing['ชื่อร้าน'] || (prefillStore ? prefillStore['ชื่อร้าน'] : ''),
    'ชื่อเจ้าของ/ผู้ดูแลร้าน': existing['ชื่อเจ้าของ/ผู้ดูแลร้าน'] || (prefillStore ? prefillStore['ชื่อเจ้าของร้าน'] : ''),
    'เลขที่ตั้ง': existing['เลขที่ตั้ง'] || (prefillStore ? prefillStore['เลขที่ตั้ง'] : ''),
    'พิกัด': existing['พิกัด'] || (prefillStore ? prefillStore['พิกัด'] : ''),
    'ตำบล': existing['ตำบล'] || (prefillStore ? prefillStore['ตำบล'] : ''),
    'โทรศัพท์': existing['โทรศัพท์'] || (prefillStore ? prefillStore['เบอร์โทร'] : ''),
    ...existing
  };

  if (isVhv && !row.ID) row.ID = AppDB.nextId('แบบสำรวจ อสม.');

  const scoreOpts = isVhv
    ? [{ value: 'ดี', label: 'ดี', cls: 'opt-good' }, { value: 'พอใช้', label: 'พอใช้', cls: 'opt-fair' }, { value: 'ปรับปรุง', label: 'ปรับปรุง', cls: 'opt-poor' }]
    : [{ value: 'ดี(2)', label: 'ดี (2)', cls: 'opt-good' }, { value: 'พอใช้(1)', label: 'พอใช้ (1)', cls: 'opt-fair' }, { value: 'ปรับปรุง(0)', label: 'ปรับปรุง (0)', cls: 'opt-poor' }];

  const yesNoOpts = [
    { value: 'ใช่', label: 'ใช่ (ถูกต้อง)', cls: 'opt-good' },
    { value: 'ไม่ใช่', label: 'ไม่ใช่ (พบปัญหา)', cls: 'opt-poor' }
  ];

  const passFailOpts = [
    { value: 'ผ่าน', label: 'ผ่าน', cls: 'opt-good' },
    { value: 'ไม่ผ่าน', label: 'ไม่ผ่าน', cls: 'opt-poor' }
  ];

  const stores = AppDB.getScopedRows('ทะเบียนร้านชำ', AppState.user);

  const qPlace = [
    '1.พื้นร้าน/ชั้นวางของ สะอาด เรียบร้อย ร้านมีแสงสว่างเพียงพอ',
    '2.จัดวางสินค้าเป็นหมวดหมู่ เป็นระเบียบ แยกเก็บอาหารของใช้ และวัตถุอันตรายออกจากกัน/เป็นสัดส่วน',
    '3.จัดวางสินค้าประเภทอาหารไว้บนชั้นหรือพาเลทสูงจากพื้น',
    '4.โฆษณาผลิตภัณฑ์สุขภาพในร้านถูกต้อง ไม่หลอกลวง หรือโอ้อวดสรรพคุณเกินจริง'
  ];

  const qFood = [
    '1.ไม่มีผลิตภัณฑ์เสริมอาหารที่อวดอ้างสรรพคุณเกินจริง',
    '2.ไม่มีผลิตภัณฑ์อาหารที่หมดอายุ/เสื่อมคุณภาพวางจำหน่าย',
    '3.เก็บอาหารได้อย่างเหมาะสม (สะอาด/แสงแดดส่องไม่ถึง/อุณหภูมิเหมาะสม)'
  ];

  const qCosmetic = [
    '1.ไม่มีการจำหน่ายเครื่องสำอางที่ผสมสารห้ามใช้และผลิตภัณฑ์ที่ห้ามใช้ตามประกาศฯ',
    '2.เครื่องสำอางที่วางจำหน่ายมีฉลากภาษาไทย ครบถ้วน ถูกต้อง'
  ];

  const qHazard = [
    '1.วัตถุอันตรายที่วางจำหน่ายมีฉลากภาษาไทยครบถ้วนถูกต้อง',
    '2.จัดเก็บวัตถุอันตรายเเยกออกจากผลิตภัณฑ์อาหารเป็นสัดส่วน'
  ];

  const qDrug = [
    '1. มีการจำหน่ายยาเฉพาะยาสามัญประจำบ้าน',
    '2.ไม่จำหน่ายยาอันตราย เช่น NSAID (ยาแก้ปวดเมื่อย ยาบรูเฟน)  ยาปฏิชีวนะ',
    '3.ไม่จำหน่ายยาควบคุมพิเศษ เช่น สเตียรอยด์',
    '4.ไม่จำหน่ายยาบรรจุเสร็จที่มิใช่ยาอันตรายหรือยาควบคุมพิเศษ',
    '5.ไม่จำหน่ายยาชุด',
    '6.ไม่จำหน่ายยาหมดอายุ/เสื่อมคุณภาพ',
    '7.ไม่จำหน่ายยาไม่มีเลขทะเบียนตำรับยา/ถูกยกเลิก/ถูกเพิกถอน',
    '8. จัดเก็บยาได้อย่างเหมาะสม (สะอาด/ไม่ชื้น/เเสงเเดดส่องไม่ถึง)'
  ];

  const qKnow = [
    '1.การดูเครื่องหมาย อย.บนฉลากอาหาร',
    '2.การดูเลขที่ใบรับเเจ้งบนฉลากเครื่องสำอาง',
    '3.การดูวันที่ผลิตเเละวันหมดอายุ',
    '4.การดูเลขทะเบียนยาบนฉลากยา',
    '5.การดูฉลากยาเพื่อบ่งขี้ว่าเป็นยาสามัญประจำบ้าน',
    '6.รู้ข้อกฎหมายห้ามจำหน่ายยาอันตราย เช่น ยาแก้อักเสบ ยาปฏิชีวนะและยาชุดในร้านชำ'
  ];

  const getHeaderKey = (colPrefix) => {
    const hdrs = AppDB.headers[tableName] || [];
    const found = hdrs.find(h => h.trim() === colPrefix.trim() || h.trim().startsWith(colPrefix.trim().slice(0, 24)));
    return found || colPrefix;
  };

  const body = `
    <div class="form-jump-bar">
      <button type="button" class="form-jump-chip" onclick="jumpToSec('secInfo')">🏪 ข้อมูลร้าน</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('secPlace')">🧹 1. สถานที่</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('secFood')">🥫 2.1 อาหาร</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('secCosm')">🧴 2.2-2.3 คสอ./วัตถุฯ</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('secDrug')">💊 2.4 ยา</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('secKnow')">📚 3. ความรู้</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('secSign')">✍️ สรุป/เซ็น</button>
      <button type="button" class="form-jump-chip" style="background:#fef3c7; color:#92400e;" onclick="quickFillAllGood()">⚡ ติ๊กดี/ผ่านทั้งหมด</button>
    </div>
    <form id="inspectionForm">
      <!-- เลือกร้านจากทะเบียน -->
      <div class="form-section" id="secInfo">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>🏪 ข้อมูลทั่วไปของร้านชำ</span><span>▾</span>
        </div>
        <div class="form-section-body">
          <div class="form-group">
            <label class="form-label">ค้นหาและดึงข้อมูลจากทะเบียนร้านชำ (อัตโนมัติ)</label>
            <input type="text" id="storePickerInput" list="storePickerList" class="form-control" placeholder="พิมพ์ชื่อร้านเพื่อดึงข้อมูล..." />
            <datalist id="storePickerList">
              ${stores.map((s, idx) => `<option value="${escapeHtml(s['ชื่อร้าน'])} (${escapeHtml(s['รพ.สต./PCU'])} ม.${escapeHtml(s['หมู่'])})" data-idx="${idx}">`).join('')}
            </datalist>
          </div>
          <div class="grid-3">
            <div class="form-group">
              <label class="form-label">ว/ด/ป:เวลา ที่ตรวจ</label>
              <input type="text" class="form-control" name="ว/ด/ป:เวลา ที่ตรวจ" value="${escapeHtml(row['ว/ด/ป:เวลา ที่ตรวจ'])}" />
            </div>
            <div class="form-group">
              <label class="form-label">ปีงบประมาณ</label>
              <input type="text" class="form-control" name="ปีงบประมาณ" value="${escapeHtml(row['ปีงบประมาณ'])}" />
            </div>
            <div class="form-group">
              <label class="form-label">ตรวจครั้งที่</label>
              <input type="number" class="form-control" name="ตรวจครั้งที่" value="${escapeHtml(row['ตรวจครั้งที่'])}" min="1" />
            </div>
          </div>
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">ชื่อร้าน <span class="req">*</span></label>
              <input type="text" class="form-control" id="inspStoreName" name="ชื่อร้าน" value="${escapeHtml(row['ชื่อร้าน'])}" required />
            </div>
            <div class="form-group">
              <label class="form-label">ชื่อเจ้าของ/ผู้ดูแลร้าน</label>
              <input type="text" class="form-control" id="inspOwner" name="ชื่อเจ้าของ/ผู้ดูแลร้าน" value="${escapeHtml(row['ชื่อเจ้าของ/ผู้ดูแลร้าน'])}" />
            </div>
            <div class="form-group">
              <label class="form-label">รพ.สต./PCU</label>
              <input type="text" class="form-control" id="inspPcu" name="รพ.สต./PCU" value="${escapeHtml(row['รพ.สต./PCU'])}" />
            </div>
            <div class="form-group">
              <label class="form-label">เลขที่ตั้ง / หมู่ / ตำบล</label>
              <div style="display:grid; grid-template-columns:1fr 70px 1fr; gap:6px;">
                <input type="text" class="form-control" id="inspAddr" name="เลขที่ตั้ง" placeholder="เลขที่" value="${escapeHtml(row['เลขที่ตั้ง'])}" />
                <input type="text" class="form-control" id="inspMoo" name="หมู่" placeholder="หมู่" value="${escapeHtml(row['หมู่'])}" />
                <input type="text" class="form-control" id="inspTambon" name="ตำบล" placeholder="ตำบล" value="${escapeHtml(row['ตำบล'])}" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">โทรศัพท์</label>
              <input type="text" class="form-control" id="inspPhone" name="โทรศัพท์" value="${escapeHtml(row['โทรศัพท์'])}" />
            </div>
            <div class="form-group">
              <label class="form-label">พิกัด GPS</label>
              <div style="display:flex; gap:6px;">
                <input type="text" class="form-control" id="inspCoords" name="พิกัด" value="${escapeHtml(row['พิกัด'])}" />
                <button type="button" class="btn btn-outline btn-sm" onclick="captureGPS('inspCoords')">📍</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- หมวด 1 -->
      <div class="form-section" id="secPlace">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>🧹 1. หมวดสถานที่</span><span>▾</span>
        </div>
        <div class="form-section-body">
          ${qPlace.map(q => {
            const k = getHeaderKey(q);
            return `<div class="form-group">
              <label class="form-label">${escapeHtml(q)}</label>
              ${pillRadioHtml(k, scoreOpts, row[k])}
            </div>`;
          }).join('')}
          <div class="form-group">
            <label class="form-label">ข้อเสนอแนะ/คำแนะนำหมวดสถานที่</label>
            <textarea class="form-control" name="ข้อเสนอแนะ/คำแนะนำหมวดสถานที่">${escapeHtml(row['ข้อเสนอแนะ/คำแนะนำหมวดสถานที่'] || '')}</textarea>
          </div>
        </div>
      </div>

      <!-- หมวด 2.1 อาหาร -->
      <div class="form-section" id="secFood">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>🥫 2.1 อาหาร</span><span>▾</span>
        </div>
        <div class="form-section-body">
          ${qFood.map(q => {
            const k = getHeaderKey(q);
            return `<div class="form-group">
              <label class="form-label">${escapeHtml(q)}</label>
              ${pillRadioHtml(k, scoreOpts, row[k])}
            </div>`;
          }).join('')}
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">ชื่อผลิตภัณฑ์อาหารที่พบว่ามีปัญหา</label>
              <input type="text" class="form-control" name="ชื่อผลิตภัณฑ์อาหารที่พบว่ามีปัญหา" value="${escapeHtml(row['ชื่อผลิตภัณฑ์อาหารที่พบว่ามีปัญหา'] || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">ข้อบกพร่อง</label>
              <input type="text" class="form-control" name="ข้อบกพร่อง" value="${escapeHtml(row['ข้อบกพร่อง'] || '')}" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">ข้อเสนอแนะ/คำแนะนำ (อาหาร)</label>
            <textarea class="form-control" name="ข้อเสนอแนะ/คำแนะนำ(ยกตัวอย่างข้อบกพร่อง รายการอาหารที่พบไม่ถูกต้อง)">${escapeHtml(row['ข้อเสนอแนะ/คำแนะนำ(ยกตัวอย่างข้อบกพร่อง รายการอาหารที่พบไม่ถูกต้อง)'] || '')}</textarea>
          </div>
          ${photoUploadGroupHtml('ภาพผลิตภัณฑ์อาหาร (สูงสุด 3 รูป)', ['ภาพผลิตภัณฑ์อาหาร(1)', 'ภาพผลิตภัณฑ์อาหาร(2)', 'ภาพผลิตภัณฑ์อาหาร(3)'], row)}
        </div>
      </div>

      <!-- หมวด 2.2 เครื่องสำอาง & 2.3 วัตถุอันตราย -->
      <div class="form-section" id="secCosm">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>🧴 2.2 เครื่องสำอาง และ 2.3 วัตถุอันตราย</span><span>▾</span>
        </div>
        <div class="form-section-body">
          ${qCosmetic.map(q => {
            const k = getHeaderKey(q);
            return `<div class="form-group">
              <label class="form-label">${escapeHtml(q)}</label>
              ${pillRadioHtml(k, scoreOpts, row[k])}
            </div>`;
          }).join('')}
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">ผลิตภัณฑ์เครื่องสำอางที่พบว่ามีปัญหา</label>
              <input type="text" class="form-control" name="ผลิตภัณฑ์เครื่องสำอางที่พบว่ามีปัญหา" value="${escapeHtml(row['ผลิตภัณฑ์เครื่องสำอางที่พบว่ามีปัญหา'] || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">ข้อเสนอแนะ/คำแนะนำผลิตภัณฑ์เครื่องสำอาง</label>
              <input type="text" class="form-control" name="ข้อเสนอแนะ/คำแนะนำผลิตภัณฑ์เครื่องสำอาง" value="${escapeHtml(row['ข้อเสนอแนะ/คำแนะนำผลิตภัณฑ์เครื่องสำอาง'] || '')}" />
            </div>
          </div>
          ${photoUploadGroupHtml('ภาพผลิตภัณฑ์เครื่องสำอาง (สูงสุด 3 รูป)', ['ภาพผลิตภัณฑ์เครื่องสำอาง(1)', 'ภาพผลิตภัณฑ์เครื่องสำอาง(2)', 'ภาพผลิตภัณฑ์เครื่องสำอาง(3)'], row)}
          <hr style="border:none; border-top:1px dashed var(--border); margin:12px 0;" />
          ${qHazard.map(q => {
            const k = getHeaderKey(q);
            return `<div class="form-group">
              <label class="form-label">${escapeHtml(q)}</label>
              ${pillRadioHtml(k, scoreOpts, row[k])}
            </div>`;
          }).join('')}
          ${photoUploadGroupHtml('ภาพวัตถุอันตราย (สูงสุด 3 รูป)', ['ภาพวัตถุอันตราย(1)', 'ภาพวัตถุอันตราย(2)', 'ภาพวัตถุอันตราย(3)'], row)}
        </div>
      </div>

      <!-- หมวด 2.4 ยา -->
      <div class="form-section" id="secDrug">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>💊 2.4 ยา (ยาสามัญประจำบ้าน และยาห้ามจำหน่าย)</span><span>▾</span>
        </div>
        <div class="form-section-body">
          ${qDrug.map(q => {
            const k = getHeaderKey(q);
            return `<div class="form-group">
              <label class="form-label">${escapeHtml(q)}</label>
              ${pillRadioHtml(k, yesNoOpts, row[k])}
            </div>`;
          }).join('')}

          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin:14px 0 8px;">
            <h4 style="color:var(--primary-dark); margin:0;">✅ รายการยาสามัญประจำบ้านที่พบ</h4>
            <button type="button" class="btn btn-outline btn-sm" onclick="openDrugReferenceModal('otc')">📖 ดูคู่มือตัวอย่างยาสามัญ</button>
          </div>
          ${OTC_DRUG_GROUPS.map(g => enumListHtml(g, row[g.key], false)).join('')}

          <div class="form-group">
            <label class="form-label">ยาสามัญอื่นๆ (ระบุ)</label>
            <input type="text" class="form-control" name="ยาสามัญอื่นๆ(ระบุ)" value="${escapeHtml(row['ยาสามัญอื่นๆ(ระบุ)'] || '')}" />
          </div>
          ${photoUploadGroupHtml('รูปภาพยาสามัญ (สูงสุด 3 รูป)', ['รูปภาพยาสามัญ(1)', 'รูปภาพยาสามัญ(2)', 'รูปภาพยาสามัญ(3)'], row)}

          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin:16px 0 8px;">
            <h4 style="color:var(--danger); margin:0;">🚫 รายการยาห้ามจำหน่ายในร้านชำที่พบ</h4>
            <button type="button" class="btn btn-danger btn-sm" onclick="openDrugReferenceModal('banned')">📖 ดูคู่มือตัวอย่างยาห้ามจำหน่าย</button>
          </div>
          ${BANNED_DRUG_GROUPS.map(g => enumListHtml(g, row[g.key], true)).join('')}

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">ยาอันตรายอื่นๆ (ระบุ)</label>
              <input type="text" class="form-control" name="ยาอันตรายอื่นๆ (ระบุ)" value="${escapeHtml(row['ยาอันตรายอื่นๆ (ระบุ)'] || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">แหล่งที่มาของยา</label>
              <select class="form-control" name="แหล่งที่มาของยา">
                <option value="">-- เลือกแหล่งที่มาของยา --</option>
                ${['ร้านขายยาต่างจังหวัด', 'ร้านขายยาต่างอำเภอ', 'ร้านขายยาในอำเภอ', 'รถขนยามาส่ง', 'ร้านชำขายส่ง', 'ไม่มียาจำหน่าย']
                  .concat(row['แหล่งที่มาของยา'] && !['ร้านขายยาต่างจังหวัด', 'ร้านขายยาต่างอำเภอ', 'ร้านขายยาในอำเภอ', 'รถขนยามาส่ง', 'ร้านชำขายส่ง', 'ไม่มียาจำหน่าย'].includes(row['แหล่งที่มาของยา']) ? [row['แหล่งที่มาของยา']] : [])
                  .map(opt => `<option value="${escapeHtml(opt)}" ${row['แหล่งที่มาของยา'] === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`)
                  .join('')}
              </select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">ระบุรายละเอียดที่มา (ชื่อร้าน/ป้ายทะเบียนรถ)</label>
            <input type="text" class="form-control" name="ระบุ (รายละเอียดที่มา เช่น ชื่อร้าน ป้ายทะเบียนรถ)" value="${escapeHtml(row['ระบุ (รายละเอียดที่มา เช่น ชื่อร้าน ป้ายทะเบียนรถ)'] || '')}" />
          </div>
          ${photoUploadGroupHtml('รูปภาพยาห้ามจำหน่าย (สูงสุด 3 รูป)', ['รูปภาพยาห้ามจำหน่าย(1)', 'รูปภาพยาห้ามจำหน่าย(2)', 'รูปภาพยาห้ามจำหน่าย(3)'], row)}
        </div>
      </div>

      <!-- หมวด 3 ความรู้ -->
      <div class="form-section" id="secKnow">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>📚 3. หมวดความรู้และการปฏิบัติของผู้จำหน่าย</span><span>▾</span>
        </div>
        <div class="form-section-body">
          ${qKnow.map(q => {
            const k = getHeaderKey(q);
            return `<div class="form-group">
              <label class="form-label">${escapeHtml(q)}</label>
              ${pillRadioHtml(k, passFailOpts, row[k])}
            </div>`;
          }).join('')}
          <div class="form-group">
            <label class="form-label">ข้อเสนอแนะเรื่องความรู้และการปฏิบัติของผู้จำหน่าย</label>
            <textarea class="form-control" name="ข้อเสนอแนะเรื่องความรู้และการปฏิบัติของผู้จำหน่าย">${escapeHtml(row['ข้อเสนอแนะเรื่องความรู้และการปฏิบัติของผู้จำหน่าย'] || '')}</textarea>
          </div>
        </div>
      </div>

      <!-- สรุปผล & ลายเซ็น -->
      <div class="form-section" id="secSign">
        <div class="form-section-head">
          <span>✍️ สรุปผลการตรวจและลายมือชื่อ</span>
        </div>
        <div class="form-section-body">
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">สรุปผลการตรวจ <span class="req">*</span></label>
              ${pillRadioHtml('สรุปผลการตรวจ', passFailOpts, row['สรุปผลการตรวจ'] || 'ผ่าน')}
            </div>
            <div class="form-group">
              <label class="form-label">เห็นควรให้เจ้าหน้าที่ รพ.สต./อำเภอตรวจร้านชำเพิ่มเติม</label>
              ${pillRadioHtml('เห็นควรให้เจ้าหน้าที่ รพ.สต./อำเภอตรวจร้านชำเพิ่มเติม', [
                { value: 'ไม่จำเป็น', label: 'ไม่จำเป็น', cls: 'opt-good' },
                { value: 'เห็นสมควร', label: 'เห็นสมควร', cls: 'opt-poor' }
              ], row['เห็นควรให้เจ้าหน้าที่ รพ.สต./อำเภอตรวจร้านชำเพิ่มเติม'] || 'ไม่จำเป็น')}
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">เหตุผลที่ให้ จนท.ตรวจเพิ่มเติม (ถ้ามี)</label>
            <input type="text" class="form-control" name="เหตุผลที่ให้ จนท.ตรวจเพิ่มเติม" value="${escapeHtml(row['เหตุผลที่ให้ จนท.ตรวจเพิ่มเติม'] || '')}" />
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">ชื่อ-สกุล ผู้ดำเนินกิจการ</label>
              <input type="text" class="form-control" name="ชื่อ-สกุล ผู้ดำเนินกิจการ" value="${escapeHtml(row['ชื่อ-สกุล ผู้ดำเนินกิจการ'] || row['ชื่อเจ้าของ/ผู้ดูแลร้าน'] || '')}" />
              <div class="sig-box" style="margin-top:6px;">
                <canvas id="sigOwner" class="sig-canvas"></canvas>
                <div style="display:flex; justify-content:space-between; margin-top:4px;">
                  <small style="color:var(--text-muted);">ลายมือชื่อผู้ดำเนินกิจการ</small>
                  <button type="button" class="btn btn-sm btn-outline" id="clearSigOwner">ล้างลายเซ็น</button>
                </div>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">${isVhv ? 'ชื่อ-สกุล อสม.(1)' : 'ชื่อ-สกุล พนักงานเจ้าหน้าที่(1)'}</label>
              <input type="text" class="form-control" name="${isVhv ? 'ชื่อ-สกุล อสม.(1)' : 'ชื่อ-สกุล พนักงานเจ้าหน้าที่(1)'}" value="${escapeHtml(row[isVhv ? 'ชื่อ-สกุล อสม.(1)' : 'ชื่อ-สกุล พนักงานเจ้าหน้าที่(1)'] || AppState.user['ชื่อ-สกุล'] || '')}" />
              <div class="sig-box" style="margin-top:6px;">
                <canvas id="sigOfficer" class="sig-canvas"></canvas>
                <div style="display:flex; justify-content:space-between; margin-top:4px;">
                  <small style="color:var(--text-muted);">${isVhv ? 'ลายมือชื่อ อสม.(1)' : 'ลายมือชื่อพนักงานเจ้าหน้าที่(1)'}</small>
                  <button type="button" class="btn btn-sm btn-outline" id="clearSigOfficer">ล้างลายเซ็น</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-outline" onclick="closeModal()">ยกเลิก</button>
    <button type="button" class="btn btn-primary" id="btnSaveInspection">💾 บันทึกแบบสำรวจ</button>
  `;

  openModal(isEdit ? `แก้ไข${tableName}: ${row['ชื่อร้าน']}` : `➕ บันทึก${tableName}ใหม่`, body, footer);

  // Store auto-fill picker
  const picker = document.getElementById('storePickerInput');
  picker.addEventListener('change', () => {
    const val = picker.value;
    const match = stores.find(s => `${s['ชื่อร้าน']} (${s['รพ.สต./PCU']} ม.${s['หมู่']})` === val);
    if (match) {
      document.getElementById('inspStoreName').value = match['ชื่อร้าน'] || '';
      document.getElementById('inspOwner').value = match['ชื่อเจ้าของร้าน'] || '';
      document.getElementById('inspPcu').value = match['รพ.สต./PCU'] || '';
      document.getElementById('inspAddr').value = match['เลขที่ตั้ง'] || '';
      document.getElementById('inspMoo').value = match['หมู่'] || '';
      document.getElementById('inspTambon').value = match['ตำบล'] || '';
      document.getElementById('inspPhone').value = match['เบอร์โทร'] || '';
      document.getElementById('inspCoords').value = match['พิกัด'] || '';
      showToast('ดึงข้อมูลร้าน "' + match['ชื่อร้าน'] + '" แล้ว');
    }
  });

  // Init photo upload slots
  bindPhotoSlots(document.getElementById('inspectionForm'));

  // Init signature pads
  const padOwner = initSignaturePad('sigOwner', row['ลายมือชื่อผู้ดำเนินกิจการ']);
  const offSigKey = isVhv ? 'ลายมือชื่อ อสม.(1)' : 'ลายมือชื่อพนักงานเจ้าหน้าที่(1)';
  const padOfficer = initSignaturePad('sigOfficer', row[offSigKey]);
  document.getElementById('clearSigOwner').onclick = () => padOwner && padOwner.clear();
  document.getElementById('clearSigOfficer').onclick = () => padOfficer && padOfficer.clear();

  document.getElementById('btnSaveInspection').onclick = async () => {
    const form = document.getElementById('inspectionForm');
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const updated = { ...row };
    for (const [k, v] of fd.entries()) updated[k] = v;

    // Collect multi-select EnumList drug groups
    const enumMap = {};
    [...OTC_DRUG_GROUPS, ...BANNED_DRUG_GROUPS].forEach(g => { enumMap[g.key] = []; });
    form.querySelectorAll('.enum-list-chk:checked').forEach(chk => {
      const f = chk.dataset.field;
      if (enumMap[f]) enumMap[f].push(chk.value);
    });
    for (const [k, arr] of Object.entries(enumMap)) {
      updated[k] = arr.join(' , ');
    }

    updated['ผู้บันทึก'] = AppState.user.phone || '';
    if (isVhv) updated['dateupdate'] = nowThaiDateTime();
    if (padOwner) updated['ลายมือชื่อผู้ดำเนินกิจการ'] = padOwner.toDataURL();
    if (padOfficer) updated[offSigKey] = padOfficer.toDataURL();

    if (isEdit) {
      await AppDB.updateRow(tableName, editIndex, updated);
      showToast('อัปเดตแบบสำรวจเรียบร้อย');
    } else {
      await AppDB.addRow(tableName, updated);
      sendTelegramNotification(isVhv ? 'อสม.ตรวจร้าน' : 'จนท.ตรวจร้าน', updated, AppState.user);
      showToast('บันทึกแบบสำรวจใหม่เรียบร้อย');
    }
    closeModal();
    renderCurrentView();
  };
}

// ==================== 3. HOME VISIT FORM ====================
function openHomeVisitForm(editIndex = null) {
  const isEdit = editIndex !== null;
  const row = isEdit ? { ...AppDB.getRows('เยี่ยมบ้าน')[editIndex] } : {
    ID: AppDB.nextId('เยี่ยมบ้าน'),
    'วันที่เยี่ยมบ้าน': new Date().toLocaleDateString('en-US'),
    'ครั้งที่': '1',
    'ชื่อ-สกุล ผู้ป่วย': '',
    'อายุ(ปี)': '',
    'โรคประจำตัว': '',
    'รพ.สต.': AppState.user['หน่วยบริการ'] || '',
    'บ้านเลขที่': '',
    'หมู่ที่': '',
    'ตำบล': '',
    'พิกัด': '',
    '2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน': 'ไม่พบปัญหา',
    'ตรวจด้วยชุดทดสอบสเตียรอยด์เบื้องต้น': 'ไม่พบ',
    '6.รายงานผลการตรวจผลิตภัณฑ์สุขภาพที่ไม่ปลอดภัยผ่านช่องทางต่างๆ': '',
    'ชือ-สกุล ผู้ตรวจเยี่ยม': AppState.user['ชื่อ-สกุล'] || '',
    'ตำแหน่ง': AppState.user.level || ''
  };

  const foundOpts = [
    { value: 'ไม่พบ', label: 'ไม่พบ', cls: 'opt-good' },
    { value: 'พบ', label: 'พบ', cls: 'opt-poor' }
  ];

  const hvPassOpts = [
    { value: 'ผ่าน', label: 'ผ่าน', cls: 'opt-good' },
    { value: 'ไม่ผ่าน', label: 'ไม่ผ่าน', cls: 'opt-poor' }
  ];

  const hvIssues = [
    'ไม่ได้ขออนุญาต (ไม่มีเลขที่อนุญาต : เลข อย. เลขทะเบียนยา เลขที่จดแจ้ง)',
    'โฆษณาอวดอ้างสรรพคุณเกินจริง',
    'สงสัยมีสารปนเปื้อน',
    'เกิดอาการข้างเคียงจากการใช้ผลิตภัณฑ์สุขภาพ'
  ];

  const hvKnows = [
    '4.1 การดูเครื่องหมาย อย.บนฉลากอาหาร',
    '4.2 ผลิตภัณฑ์เสริมอาหารต้องมีเลข อย.',
    '4.3 การดูวันผลิตและวันหมดอายุ',
    '4.4 ผลิตภัณฑ์เสริมอาหารไม่สามารถป้องกันและรักษาโรคได้',
    '4.5 การดูเลขทะเบียนยาบนฉลากยา',
    '4.6 อันตรายรายของยาชุด ยาลูกกลอน ที่มีสเตียรอยด์ ทำให้เกิดกระเพาะอาหารทะลุ กระดูกพรุน และตัวบวมได้',
    '4.7 ยาปฏิชีวนะกับยาแก้อักเสบไม่ใช่ยาตัวเดียวกัน',
    '4.8 หากรับประทานยาปฏิชีวนะไม่ครบตามกำหนดทำให้เกิดเชื้อดื้อยาได้'
  ];

  const productBlockHtml = (idxNum, collapsed = false) => `
    <div class="form-section" style="margin-top:10px;">
      <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')" style="background:#f3f7f4;">
        <span>📦 รายละเอียดผลิตภัณฑ์ ${idxNum}</span><span>▾</span>
      </div>
      <div class="form-section-body ${collapsed ? 'hidden' : ''}">
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">ชื่อผลิตภัณฑ์${idxNum}</label>
            <input type="text" class="form-control" name="ชื่อผลิตภัณฑ์${idxNum}" value="${escapeHtml(row[`ชื่อผลิตภัณฑ์${idxNum}`] || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">สถานที่ผลิต${idxNum}</label>
            <input type="text" class="form-control" name="สถานที่ผลิต${idxNum}" value="${escapeHtml(row[`สถานที่ผลิต${idxNum}`] || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">เลขที่อนุญาต${idxNum}</label>
            <input type="text" class="form-control" name="เลขที่อนุญาต${idxNum}" value="${escapeHtml(row[`เลขที่อนุญาต${idxNum}`] || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">แหล่งที่ซื้อ${idxNum}</label>
            <input type="text" class="form-control" name="แหล่งที่ซื้อ${idxNum}" value="${escapeHtml(row[`แหล่งที่ซื้อ${idxNum}`] || '')}" />
          </div>
        </div>
        ${photoUploadGroupHtml(`ภาพผลิตภัณฑ์ (${idxNum}) สูงสุด 3 รูป`, [`ภาพผลิตภัณฑ์(${idxNum})1`, `ภาพผลิตภัณฑ์(${idxNum})2`, `ภาพผลิตภัณฑ์(${idxNum})3`], row)}
      </div>
    </div>
  `;

  const body = `
    <div class="form-jump-bar">
      <button type="button" class="form-jump-chip" onclick="jumpToSec('hvSec1')">🧑 1. ผู้ป่วย</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('hvSec2')">📦 2. ผลตรวจ</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('hvSec3')">⚠️ 3. ปัญหา/ผลิตภัณฑ์</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('hvSec4')">📚 4. ความรอบรู้</button>
      <button type="button" class="form-jump-chip" onclick="jumpToSec('hvSec5')">🧪 5-6. สเตียรอยด์/รายงาน</button>
    </div>
    <form id="homeVisitForm">
      <!-- 1. รายละเอียดผู้ป่วย -->
      <div class="form-section" id="hvSec1">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>🧑 1. รายละเอียดผู้ป่วย</span><span>▾</span>
        </div>
        <div class="form-section-body">
          <div class="grid-3">
            <div class="form-group">
              <label class="form-label">ID</label>
              <input type="text" class="form-control" name="ID" value="${escapeHtml(row.ID)}" readonly style="background:#f3f7f4;" />
            </div>
            <div class="form-group">
              <label class="form-label">วันที่เยี่ยมบ้าน</label>
              <input type="text" class="form-control" name="วันที่เยี่ยมบ้าน" value="${escapeHtml(row['วันที่เยี่ยมบ้าน'])}" />
            </div>
            <div class="form-group">
              <label class="form-label">ครั้งที่</label>
              <input type="number" class="form-control" name="ครั้งที่" value="${escapeHtml(row['ครั้งที่'])}" min="1" />
            </div>
          </div>
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">ชื่อ-สกุล ผู้ป่วย <span class="req">*</span></label>
              <input type="text" class="form-control" name="ชื่อ-สกุล ผู้ป่วย" value="${escapeHtml(row['ชื่อ-สกุล ผู้ป่วย'])}" required />
            </div>
            <div class="form-group">
              <label class="form-label">อายุ (ปี)</label>
              <input type="number" class="form-control" name="อายุ(ปี)" value="${escapeHtml(row['อายุ(ปี)'])}" />
            </div>
            <div class="form-group">
              <label class="form-label">โรคประจำตัว</label>
              <input type="text" class="form-control" name="โรคประจำตัว" value="${escapeHtml(row['โรคประจำตัว'])}" placeholder="เช่น เบาหวาน ความดัน DLP" />
            </div>
            <div class="form-group">
              <label class="form-label">รพ.สต.</label>
              <input type="text" class="form-control" name="รพ.สต." value="${escapeHtml(row['รพ.สต.'])}" />
            </div>
            <div class="form-group">
              <label class="form-label">บ้านเลขที่ / หมู่ที่ / ตำบล</label>
              <div style="display:grid; grid-template-columns:1fr 70px 1fr; gap:6px;">
                <input type="text" class="form-control" name="บ้านเลขที่" placeholder="บ้านเลขที่" value="${escapeHtml(row['บ้านเลขที่'])}" />
                <input type="text" class="form-control" name="หมู่ที่" placeholder="หมู่" value="${escapeHtml(row['หมู่ที่'])}" />
                <input type="text" class="form-control" name="ตำบล" placeholder="ตำบล" value="${escapeHtml(row['ตำบล'])}" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">พิกัด GPS</label>
              <div style="display:flex; gap:6px;">
                <input type="text" id="hvCoords" class="form-control" name="พิกัด" value="${escapeHtml(row['พิกัด'])}" />
                <button type="button" class="btn btn-outline btn-sm" onclick="captureGPS('hvCoords')">📍</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน -->
      <div class="form-section" id="hvSec2">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>📦 2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน</span><span>▾</span>
        </div>
        <div class="form-section-body">
          <div class="form-group">
            <label class="form-label">2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน</label>
            ${pillRadioHtml('2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน', [
              { value: 'ไม่พบปัญหา', label: 'ไม่พบปัญหา', cls: 'opt-good' },
              { value: 'พบปัญหา', label: 'พบปัญหา', cls: 'opt-poor' }
            ], row['2. ผลการตรวจเยี่ยมผลิตภัณฑ์สุขภาพที่ใช้ในบ้าน'])}
          </div>
          <div class="form-group">
            <label class="form-label">อื่นๆ</label>
            <input type="text" class="form-control" name="อื่นๆ" value="${escapeHtml(row['อื่นๆ'] || '')}" />
          </div>
        </div>
      </div>

      <!-- 3. สภาพปัญหาผลิตภัณฑ์ที่พบ -->
      <div class="form-section" id="hvSec3">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>⚠️ 3. สภาพปัญหาผลิตภัณฑ์ที่พบ และรายละเอียดผลิตภัณฑ์</span><span>▾</span>
        </div>
        <div class="form-section-body">
          ${hvIssues.map(q => `
            <div class="form-group">
              <label class="form-label">${escapeHtml(q)}</label>
              ${pillRadioHtml(q, foundOpts, row[q])}
            </div>
          `).join('')}
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">ระบุอาการ (กรณีเกิดอาการข้างเคียง)</label>
              <input type="text" class="form-control" name="ระบุอาการ" value="${escapeHtml(row['ระบุอาการ'] || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">สภาพปัญหาอื่นๆที่พบ</label>
              <input type="text" class="form-control" name="สภาพปัญหาอื่นๆที่พบ" value="${escapeHtml(row['สภาพปัญหาอื่นๆที่พบ'] || '')}" />
            </div>
          </div>
          ${productBlockHtml(1, false)}
          ${productBlockHtml(2, !row['ชื่อผลิตภัณฑ์2'])}
          ${productBlockHtml(3, !row['ชื่อผลิตภัณฑ์3'])}
          ${productBlockHtml(4, !row['ชื่อผลิตภัณฑ์4'])}
        </div>
      </div>

      <!-- 4. ผู้ป่วยมีความรอบรู้เกี่ยวกับผลิตภัณฑ์สุขภาพ -->
      <div class="form-section" id="hvSec4">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>📚 4. ผู้ป่วยมีความรอบรู้เกี่ยวกับผลิตภัณฑ์สุขภาพ</span><span>▾</span>
        </div>
        <div class="form-section-body">
          ${hvKnows.map(q => `
            <div class="form-group">
              <label class="form-label">${escapeHtml(q)}</label>
              ${pillRadioHtml(q, hvPassOpts, row[q] === 'มีความรู้' ? 'ผ่าน' : row[q])}
            </div>
          `).join('')}
        </div>
      </div>

      <!-- 5-6. สเตียรอยด์ & รายงานผล -->
      <div class="form-section" id="hvSec5">
        <div class="form-section-head" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <span>🧪 5-6. ชุดทดสอบสเตียรอยด์ และผู้ตรวจเยี่ยม</span><span>▾</span>
        </div>
        <div class="form-section-body">
          <div class="form-group">
            <label class="form-label">5. ตรวจด้วยชุดทดสอบสเตียรอยด์เบื้องต้น</label>
            ${pillRadioHtml('ตรวจด้วยชุดทดสอบสเตียรอยด์เบื้องต้น', foundOpts, row['ตรวจด้วยชุดทดสอบสเตียรอยด์เบื้องต้น'])}
          </div>
          <div class="form-group">
            <label class="form-label">6. รายงานผลการตรวจผลิตภัณฑ์สุขภาพที่ไม่ปลอดภัยผ่านช่องทางต่างๆ</label>
            <input type="text" list="hvReportChannels" class="form-control" name="6.รายงานผลการตรวจผลิตภัณฑ์สุขภาพที่ไม่ปลอดภัยผ่านช่องทางต่างๆ" value="${escapeHtml(row['6.รายงานผลการตรวจผลิตภัณฑ์สุขภาพที่ไม่ปลอดภัยผ่านช่องทางต่างๆ'] || '')}" placeholder="เช่น ปลอดภัย / แจ้ง รพ.สต. / Line กลุ่ม คบส. / อย.สายด่วน 1556" />
            <datalist id="hvReportChannels">
              <option value="ปลอดภัย">
              <option value="แจ้ง รพ.สต./สสอ.เทพา">
              <option value="แจ้งกลุ่ม คบส.เทพา">
              <option value="สายด่วน อย. 1556">
            </datalist>
          </div>
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">ชื่อ-สกุล ผู้ตรวจเยี่ยม</label>
              <input type="text" class="form-control" name="ชือ-สกุล ผู้ตรวจเยี่ยม" value="${escapeHtml(row['ชือ-สกุล ผู้ตรวจเยี่ยม'] || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">ตำแหน่ง</label>
              <input type="text" class="form-control" name="ตำแหน่ง" value="${escapeHtml(row['ตำแหน่ง'] || '')}" />
            </div>
          </div>
        </div>
      </div>
    </form>
  `;

  const footer = `
    <button type="button" class="btn btn-outline" onclick="closeModal()">ยกเลิก</button>
    <button type="button" class="btn btn-primary" id="btnSaveHV">💾 บันทึกข้อมูลเยี่ยมบ้าน</button>
  `;

  openModal(isEdit ? `แก้ไขข้อมูลเยี่ยมบ้าน: ${row['ชื่อ-สกุล ผู้ป่วย']}` : '➕ บันทึกเยี่ยมบ้านใหม่', body, footer);
  bindPhotoSlots(document.getElementById('homeVisitForm'));

  document.getElementById('btnSaveHV').onclick = async () => {
    const form = document.getElementById('homeVisitForm');
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const updated = { ...row };
    for (const [k, v] of fd.entries()) updated[k] = v;
    if (isEdit) {
      await AppDB.updateRow('เยี่ยมบ้าน', editIndex, updated);
      showToast('อัปเดตข้อมูลเยี่ยมบ้านเรียบร้อย');
    } else {
      await AppDB.addRow('เยี่ยมบ้าน', updated);
      sendTelegramNotification('เยี่ยมบ้าน', updated, AppState.user);
      showToast('บันทึกข้อมูลเยี่ยมบ้านเรียบร้อย');
    }
    closeModal();
    renderCurrentView();
  };
}
