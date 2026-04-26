// =====================================================
// LIVE QUEUE DASHBOARD LOGIC
// =====================================================

let soundEnabled = true;
let previousToken = null;

// ── Sound Toggle ──
const soundBtn = document.getElementById("sound-toggle");
soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundBtn.textContent = soundEnabled ? "🔊 Sound ON" : "🔇 Sound OFF";
  soundBtn.classList.toggle("muted", !soundEnabled);
});

// ── Listen to queue data ──
QUEUE_REF.on("value", (snap) => {
  const q = snap.val() || {};
  const currentToken = q.currentToken || "—";

  document.getElementById("current-token").textContent = currentToken;

  // Announce if token changed
  if (currentToken !== previousToken && currentToken !== "—") {
    if (soundEnabled) {
      playChime();
      setTimeout(() => {
        speak(`Now serving token ${currentToken}. Token ${currentToken}, please enter the doctor room.`);
      }, 1200);
    }
    previousToken = currentToken;
  }
});

// ── Listen to all patients ──
PATIENTS_REF.on("value", (snap) => {
  const patients = snap.val() || {};

  let waiting = [];
  let serving = null;
  let next = null;
  let totalCount = 0;
  let completedCount = 0;
  let waitingCount = 0;

  // Sort by token number
  const sorted = Object.entries(patients).sort((a, b) => {
    const na = parseInt(a[0].replace("T", ""));
    const nb = parseInt(b[0].replace("T", ""));
    return na - nb;
  });

  sorted.forEach(([token, p]) => {
    totalCount++;
    if (p.status === "completed" || p.status === "dispensed") completedCount++;
    if (p.status === "waiting" || p.status === "registered") {
      waitingCount++;
      waiting.push({ token, ...p });
    }
    if (p.status === "serving" || p.status === "arrived") serving = { token, ...p };
  });

  // Now serving
  if (serving) {
    document.getElementById("current-token").textContent = serving.token;
    document.getElementById("current-patient-name").textContent =
      `${serving.name} · ${serving.age}y ${serving.gender}`;
  } else {
    document.getElementById("current-patient-name").textContent = "";
  }

  // Next patient
  if (waiting.length > 0) {
    next = waiting[0];
    document.getElementById("next-token").textContent = next.token;
    document.getElementById("next-patient-name").textContent = `${next.name} · ${next.age}y`;
  } else {
    document.getElementById("next-token").textContent = "—";
    document.getElementById("next-patient-name").textContent = "No one waiting";
  }

  // Stats
  document.getElementById("stat-total").textContent = totalCount;
  document.getElementById("stat-waiting").textContent = waitingCount;
  document.getElementById("stat-completed").textContent = completedCount;
  document.getElementById("waiting-count").textContent =
    `${waitingCount} patient${waitingCount !== 1 ? "s" : ""}`;

  // Queue list body
  const listBody = document.getElementById("queue-list-body");
  if (waiting.length === 0) {
    listBody.innerHTML = `<div class="empty-state"><div class="empty-icon">✅</div><p>No patients waiting</p></div>`;
    return;
  }
  listBody.innerHTML = waiting.map((p, i) => `
    <div class="queue-item ${i === 0 ? 'next' : ''}">
      <div class="queue-item-token">${p.token}</div>
      <div class="queue-item-info">
        <div class="queue-item-name">${escapeHtml(p.name)}</div>
        <div class="queue-item-meta">${p.age}y · ${p.gender} · ${formatTime(p.registeredAt)}</div>
      </div>
      <span class="badge badge-waiting">Waiting</span>
    </div>
  `).join("");
});

// ── ESP32 IR Sensor → Room Status Banner ──
// When patient enters doctor room: roomOccupied = true → red "In Consultation" banner
// When patient exits doctor room:  roomOccupied = false → banner hides / next called
ESP32_REF.on("value", (snap) => {
  const esp = snap.val() || {};
  const occupied = esp.roomOccupied === true;

  const banner     = document.getElementById("ir-banner");
  const bannerText = document.getElementById("ir-banner-text");
  const servingLbl = document.getElementById("serving-label-text");

  if (occupied) {
    // Patient is inside the room — show red pulsing banner
    banner.className = "ir-banner show occupied";
    bannerText.textContent = "🔴  Patient Currently In Consultation — Please Wait in Your Seat";
    servingLbl.textContent = "In Consultation";
  } else {
    // Room is free — hide banner or show "room ready"
    banner.className = "ir-banner";
    servingLbl.textContent = "Now Serving";
  }
});

function escapeHtml(str) {
  const d = document.createElement("div");
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}
