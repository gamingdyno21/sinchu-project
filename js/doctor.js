// =====================================================
// DOCTOR PORTAL LOGIC
// =====================================================

// ── PIN Login ──
const loginOverlay = document.getElementById("login-overlay");
const pinForm = document.getElementById("pin-form");
const pinInput = document.getElementById("pin-input");
const pinError = document.getElementById("pin-error");

pinInput.focus();

pinForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const entered = pinInput.value.trim();
  if (entered === DOCTOR_PIN) {
    loginOverlay.style.display = "none";
    initDoctorPortal();
  } else {
    pinError.style.display = "block";
    pinInput.value = "";
    pinInput.focus();
    setTimeout(() => pinError.style.display = "none", 3000);
  }
});

// ── Doctor Portal Initialization ──
let currentPatient = null;
let allPatients = {};

function initDoctorPortal() {
  // Listen to all patients
  PATIENTS_REF.on("value", (snap) => {
    allPatients = snap.val() || {};
    updateDoctorView();
  });
}

function updateDoctorView() {
  const patients = allPatients;
  let serving = null;
  let waiting = [];
  let doneCount = 0;

  const sorted = Object.entries(patients).sort((a, b) => {
    return parseInt(a[0].replace("T","")) - parseInt(b[0].replace("T",""));
  });

  sorted.forEach(([token, p]) => {
    if (p.status === "serving" || p.status === "arrived") serving = { token, ...p };
    else if (p.status === "waiting" || p.status === "registered") waiting.push({ token, ...p });
    if (p.status === "completed" || p.status === "dispensed") doneCount++;
  });

  // Stats
  document.getElementById("doc-stat-serving").textContent = serving ? serving.token : "—";
  document.getElementById("doc-stat-waiting").textContent = waiting.length;
  document.getElementById("doc-stat-done").textContent = doneCount;

  // Current patient display
  if (serving) {
    showCurrentPatient(serving);
    currentPatient = serving;
  } else {
    document.getElementById("no-patient-card").style.display = "block";
    document.getElementById("patient-card").style.display = "none";
    currentPatient = null;
  }

  // Waiting list
  const waitingList = document.getElementById("doctor-waiting-list");
  if (waiting.length === 0) {
    waitingList.innerHTML = `<div class="empty-state" style="padding:2rem 1rem;"><div class="empty-icon">✅</div><p>No one waiting</p></div>`;
  } else {
    waitingList.innerHTML = waiting.map((p, i) => `
      <div class="queue-item ${i === 0 ? 'next' : ''}">
        <div class="queue-item-token">${p.token}</div>
        <div class="queue-item-info">
          <div class="queue-item-name">${escapeHtml(p.name)}</div>
          <div class="queue-item-meta">${p.age}y · ${p.gender} · ${p.complaint ? escapeHtml(p.complaint) : 'No complaint listed'}</div>
        </div>
        <span class="badge badge-waiting">#${i + 1}</span>
      </div>
    `).join("");
  }
}

function showCurrentPatient(patient) {
  document.getElementById("no-patient-card").style.display = "none";
  document.getElementById("patient-card").style.display = "block";

  document.getElementById("doc-patient-token").textContent = patient.token;
  document.getElementById("doc-patient-meta").textContent = `${patient.name} · Registered at ${formatTime(patient.registeredAt)}`;

  // Info chips
  const chips = [
    { label: "Name", value: patient.name },
    { label: "Age", value: patient.age + " years" },
    { label: "Gender", value: patient.gender },
    { label: "Phone", value: patient.phone },
    { label: "Address", value: patient.address },
    { label: "Complaint", value: patient.complaint || "Not specified" },
  ];
  document.getElementById("patient-info-chips").innerHTML = chips.map(c => `
    <div class="info-chip">
      <div class="info-chip-label">${c.label}</div>
      <div class="info-chip-value">${escapeHtml(String(c.value))}</div>
    </div>
  `).join("");

  // Pre-fill if prescription exists
  document.getElementById("doc-diagnosis").value = patient.diagnosis || "";
  document.getElementById("doc-notes").value = patient.notes || "";

  // Medicines
  const medList = document.getElementById("medicine-list");
  medList.innerHTML = "";
  const meds = (patient.medicines && patient.medicines.length > 0) ? patient.medicines : [""];
  meds.forEach(m => addMedicineRow(m));
}

// ── Save Prescription ──
const rxForm = document.getElementById("prescription-form");
rxForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentPatient) return;

  const diagnosis = document.getElementById("doc-diagnosis").value.trim();
  const notes = document.getElementById("doc-notes").value.trim();
  const medicines = Array.from(document.querySelectorAll(".med-input"))
    .map(i => i.value.trim()).filter(v => v.length > 0);

  if (!diagnosis) { showToast("Please enter a diagnosis.", "error"); return; }
  if (medicines.length === 0) { showToast("Add at least one medicine.", "error"); return; }

  const saveBtn = document.getElementById("save-rx-btn");
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<span class="spinner"></span> Saving...';

  try {
    await PATIENTS_REF.child(currentPatient.token).update({
      diagnosis,
      medicines,
      notes,
      status: "completed",
      prescribedAt: Date.now()
    });

    await QUEUE_REF.update({ lastUpdated: Date.now() });

    showToast(`✅ Prescription saved for ${currentPatient.token}`, "success");
    playChime();

    // Auto call next after 1.5s
    setTimeout(() => autoCallNext(), 1500);

  } catch (err) {
    console.error(err);
    showToast("Failed to save. Try again.", "error");
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = "💾 Save Prescription";
  }
});

// ── Call Next Patient ──
async function callNext() {
  try {
    const snap = await PATIENTS_REF.orderByChild("status").equalTo("waiting").once("value");
    const waiting = [];
    snap.forEach(child => waiting.push({ token: child.key, ...child.val() }));
    waiting.sort((a, b) => parseInt(a.token.replace("T","")) - parseInt(b.token.replace("T","")));

    if (waiting.length === 0) {
      showToast("No waiting patients.", "info");
      await QUEUE_REF.update({ currentToken: "—", lastUpdated: Date.now() });
      return;
    }

    const next = waiting[0];
    await PATIENTS_REF.child(next.token).update({ status: "serving" });
    await QUEUE_REF.update({ currentToken: next.token, lastUpdated: Date.now() });

    playChime();
    speak(`Token ${next.token}, please enter the doctor room. Token ${next.token}.`);
    showToast(`📣 Called ${next.token} — ${next.name}`, "info");

  } catch (err) {
    console.error(err);
    showToast("Error calling next patient.", "error");
  }
}

async function autoCallNext() {
  await callNext();
}

// ── Medicine Row Helpers ──
function addMedicineRow(value = "") {
  const medList = document.getElementById("medicine-list");
  const row = document.createElement("div");
  row.className = "medicine-input-row";
  row.innerHTML = `
    <input class="form-control med-input" type="text" placeholder="e.g. Paracetamol 500mg – 1 tab TDS x 5 days" value="${escapeHtml(value)}" />
    <button type="button" class="remove-med" onclick="removeMedicineRow(this)">✕</button>
  `;
  medList.appendChild(row);
}

function removeMedicineRow(btn) {
  const rows = document.querySelectorAll(".medicine-input-row");
  if (rows.length <= 1) { showToast("At least one medicine is required.", "warning"); return; }
  btn.parentElement.remove();
}

function escapeHtml(str) {
  const d = document.createElement("div");
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}
