// =====================================================
// SINCHANA CLINIC — Firebase Configuration
// =====================================================

const firebaseConfig = {
  apiKey: "AIzaSyARorV58e7xOisdPOXFHEYuR_QMH2xMCTs",
  authDomain: "patient-queue-0905.firebaseapp.com",
  databaseURL: "https://patient-queue-0905-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "patient-queue-0905",
  storageBucket: "patient-queue-0905.firebasestorage.app",
  messagingSenderId: "379782809720",
  appId: "1:379782809720:web:d2bd99b797b6a03029c58d",
  measurementId: "G-6WCRLP0VLK"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// =====================================================
// CLINIC SETTINGS
// =====================================================
const CLINIC_NAME = "Sinchana Clinic";
const DOCTOR_PIN = "0905";
const QUEUE_REF = db.ref("clinic/queue");
const PATIENTS_REF = db.ref("clinic/patients");
const ESP32_REF = db.ref("clinic/esp32");

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

/**
 * Generate next token number: T001, T002, ...
 */
async function getNextToken() {
  const snapshot = await QUEUE_REF.child("tokenCounter").once("value");
  const current = snapshot.val() || 0;
  const next = current + 1;
  await QUEUE_REF.child("tokenCounter").set(next);
  return "T" + String(next).padStart(3, "0");
}

/**
 * Format timestamp to readable time
 */
function formatTime(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Format timestamp to readable date + time
 */
function formatDateTime(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  return d.toLocaleDateString("en-IN") + " " + d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Play notification chime
 */
function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [523, 659, 784, 1047]; // C5-E5-G5-C6
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = "sine";
      gain.gain.setValueAtTime(0.3, ctx.currentTime + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.35);
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.4);
    });
  } catch (e) { /* audio not supported */ }
}

/**
 * Speak text using browser Speech API
 */
function speak(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-IN";
  u.rate = 0.9;
  u.pitch = 1.0;
  window.speechSynthesis.speak(u);
}

/**
 * Show toast notification
 */
function showToast(msg, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.classList.add("show"), 10);
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 400);
  }, 4000);
}
