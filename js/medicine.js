// =====================================================
// MEDICINE COUNTER LOGIC
// =====================================================

let currentTab = "pending";
let allPatientsData = {};

PATIENTS_REF.on("value", (snap) => {
  allPatientsData = snap.val() || {};
  renderMedicineView();
});

function renderMedicineView() {
  const patients = allPatientsData;
  const pending = [];
  const dispensed = [];

  const sorted = Object.entries(patients).sort((a, b) =>
    parseInt(a[0].replace("T","")) - parseInt(b[0].replace("T",""))
  );

  sorted.forEach(([token, p]) => {
    // Only show patients who have a prescription (completed status or dispensed)
    if (p.diagnosis && p.medicines && p.medicines.length > 0) {
      if (p.dispensed) {
        dispensed.push({ token, ...p });
      } else if (p.status === "completed") {
        pending.push({ token, ...p });
      }
    }
  });

  // Stats
  document.getElementById("med-stat-pending").textContent = pending.length;
  document.getElementById("med-stat-dispensed").textContent = dispensed.length;
  document.getElementById("med-stat-total").textContent = pending.length + dispensed.length;

  // Render pending list
  const pendingEl = document.getElementById("pending-list");
  if (pending.length === 0) {
    pendingEl.innerHTML = `<div class="empty-state"><div class="empty-icon">✅</div><p>All prescriptions dispensed!</p></div>`;
  } else {
    pendingEl.innerHTML = pending.map(p => renderRxCard(p, false)).join("");
  }

  // Render dispensed list
  const dispEl = document.getElementById("dispensed-list");
  if (dispensed.length === 0) {
    dispEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>No dispensed prescriptions yet</p></div>`;
  } else {
    dispEl.innerHTML = dispensed.map(p => renderRxCard(p, true)).join("");
  }
}

function renderRxCard(p, isDispensed) {
  const meds = p.medicines || [];
  return `
    <div class="rx-card ${isDispensed ? 'dispensed-card' : 'pending'}">
      <div class="rx-header">
        <div>
          <div class="rx-token-label">${p.token}</div>
          <div class="rx-patient-name">${escapeHtml(p.name)}</div>
          <div class="rx-patient-meta">${p.age}y · ${p.gender} · 📞 ${p.phone}</div>
        </div>
        <div style="text-align:right;">
          <span class="badge ${isDispensed ? 'badge-dispensed' : 'badge-completed'}">${isDispensed ? 'Dispensed' : 'Pending'}</span>
          ${!isDispensed ? `
            <div style="margin-top:0.75rem;">
              <button class="btn btn-success btn-sm" onclick="markDispensed('${p.token}')">
                ✅ Mark Dispensed
              </button>
            </div>
          ` : `<div class="rx-time">Dispensed</div>`}
        </div>
      </div>

      <div class="divider" style="margin:0.75rem 0;"></div>

      <div class="rx-body">
        <div>
          <div class="rx-section-label">Diagnosis</div>
          <div class="rx-diagnosis">${escapeHtml(p.diagnosis || "—")}</div>
          ${p.notes ? `<div class="rx-notes">📝 ${escapeHtml(p.notes)}</div>` : ""}
          <div class="rx-time">Prescribed at ${formatTime(p.prescribedAt)}</div>
        </div>
        <div>
          <div class="rx-section-label">Medicines (${meds.length})</div>
          <div class="medicine-list">
            ${meds.map(m => `<span class="medicine-tag">💊 ${escapeHtml(m)}</span>`).join("")}
          </div>
        </div>
      </div>
    </div>
  `;
}

async function markDispensed(token) {
  try {
    await PATIENTS_REF.child(token).update({
      dispensed: true,
      status: "dispensed",
      dispensedAt: Date.now()
    });
    playChime();
    showToast(`✅ Medicines dispensed for ${token}`, "success");
  } catch (err) {
    console.error(err);
    showToast("Error updating status. Try again.", "error");
  }
}

function switchTab(tab) {
  currentTab = tab;
  document.getElementById("pending-list").style.display = tab === "pending" ? "block" : "none";
  document.getElementById("dispensed-list").style.display = tab === "dispensed" ? "block" : "none";
  document.getElementById("tab-pending").classList.toggle("active", tab === "pending");
  document.getElementById("tab-dispensed").classList.toggle("active", tab === "dispensed");
}

function escapeHtml(str) {
  const d = document.createElement("div");
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}
