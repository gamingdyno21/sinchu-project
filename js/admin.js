// =====================================================
// ADMIN PANEL LOGIC
// =====================================================

// ── PIN Login ──
document.getElementById("pin-input").focus();
document.getElementById("pin-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const entered = document.getElementById("pin-input").value.trim();
  if (entered === DOCTOR_PIN) {
    document.getElementById("login-overlay").style.display = "none";
    initAdmin();
  } else {
    const err = document.getElementById("pin-error");
    err.style.display = "block";
    document.getElementById("pin-input").value = "";
    setTimeout(() => err.style.display = "none", 3000);
  }
});

let allData = {};

function initAdmin() {
  // Generate QR code for registration page
  generateQR();

  // Listen to all patients
  PATIENTS_REF.on("value", (snap) => {
    allData = snap.val() || {};
    applyFilters();
    updateStats();
  });
}

// ── QR Code ──
function generateQR() {
  const url = window.location.origin + window.location.pathname.replace("admin.html", "index.html");
  document.getElementById("qr-url-label").textContent = url;

  new QRCode(document.getElementById("qrcode"), {
    text: url,
    width: 200, height: 200,
    colorDark: "#000000", colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });
}

// ── Stats ──
function updateStats() {
  let total = 0, waiting = 0, serving = 0, completed = 0, dispensed = 0;
  for (const token in allData) {
    const p = allData[token];
    total++;
    const s = p.status;
    if (s === "waiting" || s === "registered") waiting++;
    else if (s === "serving" || s === "arrived") serving++;
    else if (s === "completed") completed++;
    else if (s === "dispensed") dispensed++;
  }
  document.getElementById("a-total").textContent = total;
  document.getElementById("a-waiting").textContent = waiting;
  document.getElementById("a-serving").textContent = serving;
  document.getElementById("a-completed").textContent = completed;
  document.getElementById("a-dispensed").textContent = dispensed;
}

// ── Patient Table ──
function applyFilters() {
  const statusFilter = document.getElementById("filter-status").value;
  const searchFilter = document.getElementById("filter-search").value.toLowerCase();

  let patients = Object.entries(allData).map(([token, p]) => ({ token, ...p }));

  // Sort by token number
  patients.sort((a, b) => parseInt(a.token.replace("T","")) - parseInt(b.token.replace("T","")));

  // Filter
  if (statusFilter) patients = patients.filter(p => p.status === statusFilter);
  if (searchFilter) patients = patients.filter(p =>
    p.name.toLowerCase().includes(searchFilter) || p.token.toLowerCase().includes(searchFilter)
  );

  const tbody = document.getElementById("admin-patient-table");
  if (patients.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--color-text2);">No patients found</td></tr>`;
    return;
  }

  tbody.innerHTML = patients.map(p => `
    <tr>
      <td><strong style="color:var(--color-primary);font-family:var(--font-display);">${p.token}</strong></td>
      <td>${escapeHtml(p.name)}</td>
      <td>${p.age}y / ${p.gender}</td>
      <td>${p.phone}</td>
      <td>
        <span class="status-dot sd-${p.status}"></span>
        <span style="text-transform:capitalize;font-size:0.85rem;">${p.status}</span>
      </td>
      <td style="font-size:0.8rem;color:var(--color-text2);">${formatTime(p.registeredAt)}</td>
      <td>
        <button class="btn btn-outline btn-sm" onclick="deletePatient('${p.token}')" style="color:var(--color-danger);border-color:rgba(255,95,109,0.3);">
          🗑️
        </button>
      </td>
    </tr>
  `).join("");
}

// ── Delete Patient ──
async function deletePatient(token) {
  if (!confirm(`Remove patient ${token} from today's records?`)) return;
  try {
    await PATIENTS_REF.child(token).remove();
    showToast(`Removed ${token}`, "info");
  } catch (err) {
    showToast("Error removing patient.", "error");
  }
}

// ── Reset Queue ──
async function resetQueue() {
  if (!confirm("⚠️ This will clear ALL patients from today's records and reset the token counter to 0. This cannot be undone. Continue?")) return;

  try {
    await PATIENTS_REF.remove();
    await QUEUE_REF.set({
      tokenCounter: 0,
      currentToken: "—",
      status: "idle",
      totalWaiting: 0,
      lastUpdated: Date.now()
    });
    showToast("✅ Queue reset! Ready for new day.", "success");
    playChime();
  } catch (err) {
    console.error(err);
    showToast("Error resetting queue.", "error");
  }
}

// ── Call Next ──
async function callNextAdmin() {
  try {
    const snap = await PATIENTS_REF.orderByChild("status").equalTo("waiting").once("value");
    const waiting = [];
    snap.forEach(child => waiting.push({ token: child.key, ...child.val() }));
    waiting.sort((a, b) => parseInt(a.token.replace("T","")) - parseInt(b.token.replace("T","")));

    if (waiting.length === 0) {
      showToast("No waiting patients.", "info");
      return;
    }
    const next = waiting[0];
    await PATIENTS_REF.child(next.token).update({ status: "serving" });
    await QUEUE_REF.update({ currentToken: next.token, lastUpdated: Date.now() });
    speak(`Token ${next.token}, please enter the doctor room.`);
    showToast(`📣 Called ${next.token} — ${next.name}`, "info");
  } catch (err) {
    showToast("Error calling next patient.", "error");
  }
}

// ── Download CSV ──
function downloadCSV() {
  const patients = Object.entries(allData).map(([token, p]) => ({ token, ...p }));
  patients.sort((a, b) => parseInt(a.token.replace("T","")) - parseInt(b.token.replace("T","")));

  if (patients.length === 0) { showToast("No data to export.", "warning"); return; }

  const headers = ["Token","Name","Age","Gender","Phone","Address","Complaint","Status","Registered","Diagnosis","Medicines","Notes","Dispensed"];
  const rows = patients.map(p => [
    p.token,
    p.name,
    p.age,
    p.gender,
    p.phone,
    (p.address || "").replace(/,/g, ";"),
    (p.complaint || ""),
    p.status,
    formatDateTime(p.registeredAt),
    (p.diagnosis || ""),
    (p.medicines || []).join(" | "),
    (p.notes || ""),
    p.dispensed ? "Yes" : "No"
  ]);

  const csv = [headers, ...rows].map(r => r.map(c => `"${c}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `sinchana-clinic-${new Date().toLocaleDateString("en-GB").replace(/\//g,"-")}.csv`;
  link.click();
  showToast("📥 CSV downloaded!", "success");
}

function escapeHtml(str) {
  const d = document.createElement("div");
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}
