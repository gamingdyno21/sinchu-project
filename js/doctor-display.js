// =====================================================
// SINCHANA CLINIC — Doctor Display Logic
// Reads from Firebase in real-time:
//   /clinic/patients  → current + waiting patients
//   /clinic/esp32     → IR sensor room occupancy state
// =====================================================

// ── Clock & Date ──
function updateClock() {
  const now = new Date();
  document.getElementById('clock').textContent = now.toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
  document.getElementById('date-display').textContent = now.toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
}
setInterval(updateClock, 1000);
updateClock();

// ── State ──
let currentPatient = null;
let roomOccupied   = false;

// ── ESP32 / IR Sensor Listener ──
// The ESP32 pushes to /clinic/esp32 via Firebase PATCH.
// roomOccupied: true  = patient entered room (IR entry triggered)
// roomOccupied: false = patient left room (IR exit triggered)
ESP32_REF.on('value', (snap) => {
  const esp = snap.val() || {};
  const online       = esp.online === true;
  const occupied     = esp.roomOccupied === true;
  const lastPingMs   = esp.lastPing || 0;
  const rssi         = esp.wifiRSSI  || '—';

  // Consider offline if no ping in last 60 seconds
  const secondsSincePing = lastPingMs ? Math.floor((Date.now() - lastPingMs * 1) / 1000) : 999;
  const isOnline = online && (secondsSincePing < 60);

  // Update ESP pill
  const pill = document.getElementById('esp-status');
  const pillText = document.getElementById('esp-status-text');
  if (isOnline) {
    pill.className = 'esp-pill online';
    pillText.textContent = `Sensor Online · ${rssi} dBm`;
  } else {
    pill.className = 'esp-pill offline';
    pillText.textContent = 'Sensor Offline';
  }

  // Update room banner & panel border
  roomOccupied = occupied;
  updateRoomStatus();
});

// ── Patients Listener ──
PATIENTS_REF.on('value', (snap) => {
  const patients = snap.val() || {};
  let serving  = null;
  let waiting  = [];

  const sorted = Object.entries(patients).sort((a, b) =>
    parseInt(a[0].replace('T', '')) - parseInt(b[0].replace('T', ''))
  );

  sorted.forEach(([token, p]) => {
    const st = p.status;
    if (st === 'serving' || st === 'arrived') {
      serving = { token, ...p };
    } else if (st === 'waiting' || st === 'registered') {
      waiting.push({ token, ...p });
    }
  });

  currentPatient = serving;
  renderCurrentPatient(serving);
  renderQueuePanel(waiting);
});

// ── Room Status Banner + Panel Border ──
function updateRoomStatus() {
  const banner = document.getElementById('room-banner');
  const panel  = document.getElementById('current-panel');

  if (roomOccupied || (currentPatient && currentPatient.status === 'arrived')) {
    banner.className = 'room-banner occupied';
    banner.innerHTML = '🔴 &nbsp; Patient In Consultation — Please Wait';
    panel.className  = 'current-panel occupied-state';
  } else if (currentPatient) {
    banner.className = 'room-banner occupied';
    banner.style.background = 'linear-gradient(90deg,rgba(59,158,255,0.12),rgba(59,158,255,0.06),rgba(59,158,255,0.12))';
    banner.style.color = 'var(--primary)';
    banner.style.borderBottomColor = 'rgba(59,158,255,0.25)';
    banner.innerHTML = '🔵 &nbsp; Patient Called — Ready to Enter';
    panel.className  = 'current-panel ready-state';
  } else {
    banner.className = 'room-banner ready';
    banner.innerHTML = '🟢 &nbsp; Room Ready — Waiting for Patient';
    banner.style.background = '';
    banner.style.color      = '';
    banner.style.borderBottomColor = '';
    panel.className  = 'current-panel ready-state';
  }
}

// ── Render Current Patient ──
function renderCurrentPatient(patient) {
  const infoDiv    = document.getElementById('patient-info');
  const noPatDiv   = document.getElementById('no-patient-msg');

  if (patient) {
    infoDiv.style.display  = 'flex';
    noPatDiv.style.display = 'none';

    document.getElementById('dp-token').textContent    = patient.token;
    document.getElementById('dp-name').textContent     = patient.name || '—';
    document.getElementById('dp-meta').textContent     =
      `Registered at ${formatTime(patient.registeredAt)}`;
    document.getElementById('dp-age').textContent      = patient.age ? patient.age + ' years' : '—';
    document.getElementById('dp-gender').textContent   = patient.gender || '—';
    document.getElementById('dp-phone').textContent    = patient.phone  || '—';
    document.getElementById('dp-address').textContent  = patient.address || '—';
    document.getElementById('dp-complaint').textContent =
      patient.complaint || 'Not specified';

    // Animate in
    infoDiv.classList.remove('anim-in');
    void infoDiv.offsetWidth;
    infoDiv.classList.add('anim-in');
  } else {
    infoDiv.style.display  = 'none';
    noPatDiv.style.display = 'flex';
  }

  // Room status may depend on patient state too
  updateRoomStatus();
}

// ── Render Queue Panel ──
function renderQueuePanel(waiting) {
  const countEl  = document.getElementById('dp-wait-count');
  const nextTok  = document.getElementById('dp-next-token');
  const nextName = document.getElementById('dp-next-name');
  const nextMeta = document.getElementById('dp-next-meta');
  const listEl   = document.getElementById('dp-wait-list');

  countEl.textContent = `${waiting.length} patient${waiting.length !== 1 ? 's' : ''}`;

  if (waiting.length > 0) {
    const next = waiting[0];
    nextTok.textContent  = next.token;
    nextName.textContent = next.name || '—';
    nextMeta.textContent = `${next.age}y · ${next.gender} · Registered ${formatTime(next.registeredAt)}`;

    // Show remaining (skip first, already in "next" card)
    const rest = waiting.slice(1);
    if (rest.length === 0) {
      listEl.innerHTML = `<div class="empty-waiting"><div class="empty-waiting-icon">✅</div><div>Only one patient waiting</div></div>`;
    } else {
      listEl.innerHTML = rest.map((p, i) => `
        <div class="waiting-row">
          <div class="wr-pos">${i + 2}</div>
          <div class="wr-token">${p.token}</div>
          <div class="wr-name">${escapeHtml(p.name)}</div>
          <div class="wr-meta">${p.age}y · ${p.gender}</div>
        </div>
      `).join('');
    }
  } else {
    nextTok.textContent  = '—';
    nextName.textContent = 'No one waiting';
    nextMeta.textContent = '';
    listEl.innerHTML = `<div class="empty-waiting"><div class="empty-waiting-icon">✅</div><div>Queue is clear</div></div>`;
  }
}

// ── Utility ──
function escapeHtml(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str || ''));
  return d.innerHTML;
}
