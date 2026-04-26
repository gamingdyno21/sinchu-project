# Sinchana Clinic — Queue System Setup Guide

## ✅ Files Created
```
sinchu project/
├── index.html         ← Patient Registration (Point QR here)
├── queue.html         ← Live Queue Display (for waiting room TV)
├── doctor.html        ← Doctor Portal (PIN: 0905)
├── medicine.html      ← Pharmacy Counter
├── admin.html         ← Admin Panel (PIN: 0905)
├── css/styles.css     ← Shared design
├── js/
│   ├── firebase-config.js
│   ├── patient.js
│   ├── queue.js
│   ├── doctor.js
│   ├── medicine.js
│   └── admin.js
├── esp32/clinic_queue.ino  ← Flash to ESP32
└── database.rules.json     ← Firebase rules
```

---

## 🔑 STEP 1: Add Your Firebase Config

Open `js/firebase-config.js` and replace the placeholder values:

```javascript
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",           // ← Replace this
  authDomain: "patient-queue-0905.firebaseapp.com",
  databaseURL: "https://patient-queue-0905-default-rtdb.firebaseio.com",
  projectId: "patient-queue-0905",
  storageBucket: "patient-queue-0905.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",  // ← Replace this
  appId: "YOUR_APP_ID"              // ← Replace this
};
```

**Where to find it:**
1. Go to: https://console.firebase.google.com/u/0/project/patient-queue-0905/settings/general
2. Scroll to "Your apps" → Add web app if none exists → copy the `firebaseConfig` object

---

## 🗄️ STEP 2: Enable Realtime Database

1. Go to: https://console.firebase.google.com/u/0/project/patient-queue-0905/database
2. Click **"Create database"**
3. Choose **"Start in test mode"** → Enable
4. Copy the database URL (should be: `https://patient-queue-0905-default-rtdb.firebaseio.com`)
5. Paste it into `firebase-config.js` as `databaseURL`

**Set Database Rules** (in Firebase Console → Realtime Database → Rules):
```json
{
  "rules": {
    "clinic": {
      ".read": true,
      ".write": true
    }
  }
}
```

---

## 🌐 STEP 3: Open Pages in Browser

Open these files directly in Chrome/Edge:
- **Patient registration:** `index.html`
- **Queue display (TV):** `queue.html`
- **Doctor portal:** `doctor.html` → PIN: `0905`
- **Pharmacy:** `medicine.html`
- **Admin:** `admin.html` → PIN: `0905`

---

## 📱 STEP 4: Generate & Print QR Code

1. Open `admin.html` → enter PIN `0905`
2. Scroll to "Patient Registration QR" section
3. The QR code is auto-generated pointing to `index.html`
4. Click **"Print QR"** to print it

> Note: The QR code only works over the internet if you host the files. For local use, patients must be on the same WiFi network or you can use VS Code Live Server.

---

## 🔌 STEP 5: ESP32 Setup

1. Open `esp32/clinic_queue.ino` in Arduino IDE
2. Edit these two lines:
   ```cpp
   const char* WIFI_SSID     = "YOUR_WIFI_SSID";
   const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
   ```
3. Install dependencies (Arduino Library Manager):
   - **ArduinoJson** by Benoit Blanchon (v6.x)
4. Select **Board:** `ESP32 Dev Module`
5. Upload to ESP32

**Wiring:**
| Component | ESP32 Pin |
|-----------|-----------|
| IR Sensor 1 OUT (Entry) | GPIO 4 |
| IR Sensor 2 OUT (Exit) | GPIO 5 |
| VCC both sensors | 3.3V or 5V |
| GND both sensors | GND |

---

## 🚀 Optional: Host Online (Free)

To make the QR code work from anywhere:
1. Install Firebase CLI: `npm install -g firebase-tools`
2. Run: `firebase login`
3. Run: `firebase init hosting` in your project folder
4. Run: `firebase deploy`
5. Your site will be at: `https://patient-queue-0905.web.app`

---

## 🎯 Quick Test Checklist

- [ ] Firebase config added to `firebase-config.js`
- [ ] Realtime Database created in test mode
- [ ] Open `index.html` → fill form → see token appear
- [ ] Open `queue.html` → see live updates
- [ ] Open `doctor.html` (PIN: 0905) → see patient, write prescription
- [ ] Open `medicine.html` → see prescription, dispense
- [ ] Open `admin.html` → view all patients, download CSV
- [ ] ESP32 flashed and IR sensors wired
