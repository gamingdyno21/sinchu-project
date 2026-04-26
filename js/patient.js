// =====================================================
// PATIENT REGISTRATION LOGIC
// =====================================================

const form = document.getElementById("registration-form");
const submitBtn = document.getElementById("submit-btn");
const btnText = document.getElementById("btn-text");
const formSection = document.getElementById("form-section");
const resultSection = document.getElementById("result-section");

let registeredToken = null;

// ── Submit Registration ──
form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = document.getElementById("pat-name").value.trim();
  const age = parseInt(document.getElementById("pat-age").value);
  const gender = document.getElementById("pat-gender").value;
  const phone = document.getElementById("pat-phone").value.trim();
  const address = document.getElementById("pat-address").value.trim();
  const complaint = document.getElementById("pat-complaint").value.trim();

  // Validation
  if (!name || !age || !gender || !phone || !address) {
    showToast("Please fill all required fields.", "error");
    return;
  }
  if (!/^\d{10}$/.test(phone)) {
    showToast("Enter a valid 10-digit phone number.", "error");
    return;
  }

  // Loading state
  submitBtn.disabled = true;
  btnText.innerHTML = '<span class="spinner"></span> Registering...';

  try {
    const token = await getNextToken();

    const patientData = {
      name, age, gender, phone, address,
      complaint: complaint || "",
      token,
      status: "waiting",
      registeredAt: Date.now(),
      diagnosis: "",
      medicines: [],
      notes: "",
      prescribedAt: null,
      dispensed: false
    };

    // Save patient
    await PATIENTS_REF.child(token).set(patientData);

    // Count waiting patients for position
    const qSnap = await PATIENTS_REF.orderByChild("status").equalTo("waiting").once("value");
    const waitingCount = qSnap.numChildren();

    // Update queue meta
    const queueSnap = await QUEUE_REF.once("value");
    const queueData = queueSnap.val() || {};
    if (!queueData.currentToken) {
      await QUEUE_REF.update({
        currentToken: token,
        status: "active",
        lastUpdated: Date.now()
      });
    }
    await QUEUE_REF.update({ totalWaiting: waitingCount, lastUpdated: Date.now() });

    registeredToken = token;
    showResult(token, waitingCount);
    playChime();
    showToast(`Token ${token} assigned successfully!`, "success");

  } catch (err) {
    console.error(err);
    showToast("Something went wrong. Please try again.", "error");
    submitBtn.disabled = false;
    btnText.innerHTML = '🎫 Get My Token';
  }
});

// ── Show Result Page ──
function showResult(token, waitingAhead) {
  formSection.style.display = "none";
  resultSection.style.display = "block";
  document.getElementById("result-token").textContent = token;
  document.getElementById("result-time").textContent = formatTime(Date.now());
  document.getElementById("res-waiting").textContent = Math.max(0, waitingAhead - 1);
  startLiveTracking(token);
}

// ── Live Queue Tracking ──
function startLiveTracking(myToken) {
  QUEUE_REF.on("value", (snap) => {
    const q = snap.val() || {};
    const current = q.currentToken || "—";
    document.getElementById("res-current").textContent = current;

    // Count how many tokens before mine
    countAhead(myToken).then(count => {
      document.getElementById("res-waiting").textContent = count;
    });

    // Is it my turn?
    if (current === myToken) {
      document.getElementById("your-turn-banner").style.display = "block";
      playChime();
      speak(`Token ${myToken}, it is your turn. Please proceed to the doctor's room.`);
    }
  });
}

async function countAhead(myToken) {
  const snap = await PATIENTS_REF.once("value");
  const patients = snap.val() || {};
  const myNum = parseInt(myToken.replace("T", ""));
  let count = 0;
  for (const key in patients) {
    const p = patients[key];
    const num = parseInt(key.replace("T", ""));
    if (num < myNum && (p.status === "waiting" || p.status === "serving" || p.status === "arrived")) {
      count++;
    }
  }
  return count;
}
