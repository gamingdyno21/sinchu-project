/*
 * =====================================================
 * SINCHANA CLINIC — ESP32 Queue Controller
 * =====================================================
 * Hardware:
 *   - ESP32 Dev Board (any variant)
 *   - IR Sensor 1 (Entry) → GPIO 4
 *   - IR Sensor 2 (Exit)  → GPIO 5
 *   - Built-in LED         → GPIO 2 (status indicator)
 *
 * IR Sensor wiring:
 *   VCC  → 3.3V or 5V
 *   GND  → GND
 *   OUT  → GPIO (LOW when object detected)
 *
 * Dependencies (install via Arduino Library Manager):
 *   - ArduinoJson by Benoit Blanchon (v6.x)
 *   - WiFi (built-in ESP32)
 *   - HTTPClient (built-in ESP32)
 * =====================================================
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// ── WiFi Credentials ──────────────────────────────────
const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// ── Firebase Config ───────────────────────────────────
// Replace with your actual Firebase project URL
const char* FIREBASE_HOST = "https://patient-queue-0905-default-rtdb.firebaseio.com";

// If you set Realtime Database rules to require auth, add your DB secret here.
// For test mode, leave empty "".
const char* FIREBASE_SECRET = "";

// ── Pin Definitions ───────────────────────────────────
const int IR_ENTRY_PIN = 4;   // IR Sensor 1: Entry gate
const int IR_EXIT_PIN  = 5;   // IR Sensor 2: Exit gate
const int LED_PIN      = 2;   // Built-in LED (status)

// ── State ─────────────────────────────────────────────
bool lastEntryState = HIGH;   // HIGH = no object (IR sensor)
bool lastExitState  = HIGH;
unsigned long lastHeartbeat = 0;
unsigned long lastEntryTrigger = 0;
unsigned long lastExitTrigger  = 0;
const unsigned long DEBOUNCE_MS  = 800;   // Min ms between triggers
const unsigned long HEARTBEAT_MS = 30000; // Heartbeat every 30s

// ─────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  Serial.println("\n============================");
  Serial.println("  Sinchana Clinic ESP32");
  Serial.println("============================");

  pinMode(IR_ENTRY_PIN, INPUT);
  pinMode(IR_EXIT_PIN,  INPUT);
  pinMode(LED_PIN,      OUTPUT);

  // Blink LED while connecting
  connectWiFi();
}

// ─────────────────────────────────────────────────────
void loop() {
  // Reconnect if disconnected
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[WIFI] Disconnected. Reconnecting...");
    connectWiFi();
  }

  unsigned long now = millis();

  // ── Read IR sensors ──
  bool entryState = digitalRead(IR_ENTRY_PIN);
  bool exitState  = digitalRead(IR_EXIT_PIN);

  // ── Entry IR triggered (LOW = object detected) ──
  if (entryState == LOW && lastEntryState == HIGH) {
    if (now - lastEntryTrigger > DEBOUNCE_MS) {
      lastEntryTrigger = now;
      Serial.println("[IR] ENTRY detected → patient entered room");
      flashLED(2, 100);
      markPatientArrived();
    }
  }

  // ── Exit IR triggered ──
  if (exitState == LOW && lastExitState == HIGH) {
    if (now - lastExitTrigger > DEBOUNCE_MS) {
      lastExitTrigger = now;
      Serial.println("[IR] EXIT detected → patient left room");
      flashLED(3, 80);
      markPatientCompleted();
    }
  }

  lastEntryState = entryState;
  lastExitState  = exitState;

  // ── Heartbeat ──
  if (now - lastHeartbeat >= HEARTBEAT_MS) {
    lastHeartbeat = now;
    sendHeartbeat();
  }

  delay(50);
}

// ─────────────────────────────────────────────────────
// Mark current patient as ARRIVED (entered room)
void markPatientArrived() {
  // Get current token first
  String currentToken = getCurrentToken();
  if (currentToken == "" || currentToken == "—") {
    Serial.println("[DB] No active token, skipping entry update.");
    return;
  }

  Serial.println("[DB] Marking arrived: " + currentToken);

  // Update patient status to 'arrived'
  String url = String(FIREBASE_HOST) + "/clinic/patients/" + currentToken + ".json";
  if (String(FIREBASE_SECRET).length() > 0) {
    url += "?auth=" + String(FIREBASE_SECRET);
  }

  String payload = "{\"status\":\"arrived\"}";
  patchFirebase(url, payload);

  // Update ESP32 node — roomOccupied = true persists across page refreshes
  String esp32Url = String(FIREBASE_HOST) + "/clinic/esp32.json";
  if (String(FIREBASE_SECRET).length() > 0) esp32Url += "?auth=" + String(FIREBASE_SECRET);
  String espPayload = "{\"irEntry\":true,\"roomOccupied\":true,\"lastPing\":" + String(millis()) + "}";
  patchFirebase(esp32Url, espPayload);
}

// ─────────────────────────────────────────────────────
// Mark current patient as COMPLETED (left room) and trigger next
void markPatientCompleted() {
  String currentToken = getCurrentToken();
  if (currentToken == "" || currentToken == "—") {
    Serial.println("[DB] No active token, skipping exit update.");
    return;
  }

  Serial.println("[DB] Marking completed: " + currentToken);

  // Update patient status to 'completed'
  String url = String(FIREBASE_HOST) + "/clinic/patients/" + currentToken + ".json";
  if (String(FIREBASE_SECRET).length() > 0) url += "?auth=" + String(FIREBASE_SECRET);
  String payload = "{\"status\":\"completed\"}";
  patchFirebase(url, payload);

  // Update ESP32 node — roomOccupied = false, patient has left
  String esp32Url = String(FIREBASE_HOST) + "/clinic/esp32.json";
  if (String(FIREBASE_SECRET).length() > 0) esp32Url += "?auth=" + String(FIREBASE_SECRET);
  String espPayload = "{\"irExit\":true,\"roomOccupied\":false,\"lastPing\":" + String(millis()) + "}";
  patchFirebase(esp32Url, espPayload);

  // Call next patient (advance queue)
  advanceQueue(currentToken);
}

// ─────────────────────────────────────────────────────
// Advance queue to next waiting patient
void advanceQueue(String completedToken) {
  Serial.println("[QUEUE] Advancing to next patient...");

  // We read the full patients node and find the next 'waiting' token
  String url = String(FIREBASE_HOST) + "/clinic/patients.json";
  if (String(FIREBASE_SECRET).length() > 0) url += "?auth=" + String(FIREBASE_SECRET);

  HTTPClient http;
  http.begin(url);
  int code = http.GET();

  if (code == 200) {
    String response = http.getString();

    DynamicJsonDocument doc(8192);
    DeserializationError err = deserializeJson(doc, response);

    if (!err) {
      String nextToken = "";
      int completedNum = tokenToInt(completedToken);

      // Find lowest token number with status 'waiting'
      int lowestNum = 9999;
      for (JsonPair kv : doc.as<JsonObject>()) {
        String tok = kv.key().c_str();
        String status = kv.value()["status"].as<String>();
        int num = tokenToInt(tok);

        if (status == "waiting" && num < lowestNum) {
          lowestNum = num;
          nextToken = tok;
        }
      }

      if (nextToken != "") {
        Serial.println("[QUEUE] Next token: " + nextToken);
        // Set status to serving
        String patUrl = String(FIREBASE_HOST) + "/clinic/patients/" + nextToken + ".json";
        if (String(FIREBASE_SECRET).length() > 0) patUrl += "?auth=" + String(FIREBASE_SECRET);
        patchFirebase(patUrl, "{\"status\":\"serving\"}");

        // Update queue current token
        String queueUrl = String(FIREBASE_HOST) + "/clinic/queue.json";
        if (String(FIREBASE_SECRET).length() > 0) queueUrl += "?auth=" + String(FIREBASE_SECRET);
        String qPayload = "{\"currentToken\":\"" + nextToken + "\",\"lastUpdated\":" + String(millis()) + "}";
        patchFirebase(queueUrl, qPayload);

      } else {
        Serial.println("[QUEUE] No waiting patients. Queue complete.");
        String queueUrl = String(FIREBASE_HOST) + "/clinic/queue.json";
        if (String(FIREBASE_SECRET).length() > 0) queueUrl += "?auth=" + String(FIREBASE_SECRET);
        patchFirebase(queueUrl, "{\"currentToken\":\"—\",\"status\":\"idle\"}");
      }
    }
  } else {
    Serial.println("[DB] Failed to read patients: " + String(code));
  }
  http.end();
}

// ─────────────────────────────────────────────────────
// Get current serving token from Firebase
String getCurrentToken() {
  String url = String(FIREBASE_HOST) + "/clinic/queue/currentToken.json";
  if (String(FIREBASE_SECRET).length() > 0) url += "?auth=" + String(FIREBASE_SECRET);

  HTTPClient http;
  http.begin(url);
  int code = http.GET();
  String token = "";

  if (code == 200) {
    String resp = http.getString();
    resp.replace("\"", "");
    resp.trim();
    token = resp;
    Serial.println("[DB] Current token: " + token);
  } else {
    Serial.println("[DB] Failed to get current token: " + String(code));
  }
  http.end();
  return token;
}

// ─────────────────────────────────────────────────────
// Send heartbeat to Firebase
void sendHeartbeat() {
  Serial.println("[HEARTBEAT] Sending ping...");
  String url = String(FIREBASE_HOST) + "/clinic/esp32.json";
  if (String(FIREBASE_SECRET).length() > 0) url += "?auth=" + String(FIREBASE_SECRET);

  String payload = "{\"lastPing\":" + String(millis()) + ",\"wifiRSSI\":" + String(WiFi.RSSI()) + ",\"online\":true}";
  patchFirebase(url, payload);
}

// ─────────────────────────────────────────────────────
// PATCH request to Firebase (partial update)
void patchFirebase(String url, String payload) {
  HTTPClient http;
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  int code = http.PATCH(payload);

  if (code > 0) {
    Serial.println("[HTTP] PATCH " + String(code) + " → " + url);
  } else {
    Serial.println("[HTTP] PATCH failed: " + http.errorToString(code));
  }
  http.end();
}

// ─────────────────────────────────────────────────────
// Connect to WiFi
void connectWiFi() {
  Serial.print("[WIFI] Connecting to: ");
  Serial.println(WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(500);
    Serial.print(".");
    digitalWrite(LED_PIN, !digitalRead(LED_PIN)); // blink
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[WIFI] Connected! IP: " + WiFi.localIP().toString());
    digitalWrite(LED_PIN, HIGH); // solid ON = connected
  } else {
    Serial.println("\n[WIFI] Failed to connect. Will retry...");
    digitalWrite(LED_PIN, LOW);
  }
}

// ─────────────────────────────────────────────────────
// Flash LED n times
void flashLED(int times, int delayMs) {
  for (int i = 0; i < times; i++) {
    digitalWrite(LED_PIN, LOW);
    delay(delayMs);
    digitalWrite(LED_PIN, HIGH);
    delay(delayMs);
  }
}

// ─────────────────────────────────────────────────────
// Convert token string "T001" to integer 1
int tokenToInt(String token) {
  token.replace("T", "");
  token.trim();
  return token.toInt();
}
