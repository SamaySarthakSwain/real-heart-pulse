import { useNavigate, useSearch } from "@tanstack/react-router";
import { ConnectionWizard } from "@/components/dashboard/connection/ConnectionWizard";
import { HardwareTest } from "@/components/dashboard/diagnostics/HardwareTest";
import { MedicalDisclaimer } from "@/components/dashboard/MedicalDisclaimer";
import { Firmware } from "@/pages/Firmware";
import { Diagnostics } from "@/pages/Diagnostics";

const MAX_PINS: Array<[string, string, string]> = [
  ["VIN", "3.3V", "Power supply"],
  ["GND", "GND", "Ground"],
  ["SDA", "GPIO 21", "I²C data (shared bus)"],
  ["SCL", "GPIO 22", "I²C clock (shared bus)"],
];

const AD8232_PINS: Array<[string, string, string]> = [
  ["OUTPUT", "GPIO 34", "Analog ECG signal (ADC1_CH6, input-only)"],
  ["LO+", "GPIO 32", "Lead-off detect positive (INPUT_PULLUP)"],
  ["LO-", "GPIO 33", "Lead-off detect negative (INPUT_PULLUP)"],
  ["3.3V / GND", "3.3V / GND", "Power & ground"],
];

const EXTRA_PINS: Array<[string, string, string]> = [
  ["LM35 Vout", "GPIO 35", "Analog body temperature sensor (ADC1_CH7)"],
  ["BMI323 IMU", "GPIO 21 / 22", "Shared I²C bus (addr 0x68 or 0x69, 20 Hz)"],
  ["SSD1306 OLED", "GPIO 21 / 22", "Shared I²C bus (addr 0x3C, 128×64 display)"],
];

type DeviceTab = "hardware" | "firmware" | "diagnostics";

export function HardwareSetup() {
  const { tab: searchTab } = useSearch({ from: "/hardware" });
  const navigate = useNavigate();
  const activeTab: DeviceTab = searchTab ?? "hardware";

  const handleTabChange = (nextTab: DeviceTab) => {
    void navigate({
      to: "/hardware",
      search: nextTab === "hardware" ? {} : { tab: nextTab },
      replace: true,
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Header & Subgroup Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary text-xl">
              🔌
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                Device Hub
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-muted-foreground">
                ESP32 hardware wiring diagrams, firmware flashing sketch, and live stream diagnostics.
              </p>
            </div>
          </div>
        </div>

        {/* Segmented Subgroup Switcher */}
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-muted/70 p-1 border border-border/60 shadow-inner max-w-full">
          <button
            type="button"
            onClick={() => handleTabChange("hardware")}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all ${
              activeTab === "hardware"
                ? "bg-card text-foreground shadow-sm border border-border/60"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>🔌</span> Hardware Setup
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("firmware")}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all ${
              activeTab === "firmware"
                ? "bg-card text-foreground shadow-sm border border-border/60"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>💾</span> Firmware Sketch
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("diagnostics")}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all ${
              activeTab === "diagnostics"
                ? "bg-card text-foreground shadow-sm border border-border/60"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>🛠️</span> Diagnostics
          </button>
        </div>
      </div>

      {/* Subgroup 1: Hardware Setup & Wiring */}
      {activeTab === "hardware" && (
        <div className="space-y-5">
          {/* Overview */}
          <section className="rounded-2xl border bg-card p-5">
            <div className="flex items-start gap-3 mb-4">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary text-xl">
                🔌
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">Hardware Architecture</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Reference firmware:{" "}
                  <span className="text-primary font-medium">
                    HEART Embedded Systems
                  </span>
                  . This dashboard accepts telemetry from the ESP32 over USB serial at 115200 baud or optional Wi-Fi WebSocket on port <code className="rounded bg-muted px-1 font-mono text-xs">:81</code>.
                </p>
              </div>
            </div>
            <pre className="overflow-auto rounded-xl border border-border bg-background p-4 font-mono text-xs text-muted-foreground leading-relaxed">
              {`PHYSICAL SENSORS (AD8232 + MAX30102 + BMI323 + LM35)
   → ESP32 (acquisition + Maxim HR/SpO₂ + SSD1306 OLED @ 0x3C)
   → USB Serial @ 115200 baud  OR  Wi-Fi WebSocket :81
   → Browser (Web Serial API / WebSocket)
   → Parser → Validator → Sensor Store → Real-time Dashboard`}
            </pre>
          </section>

          {/* Quick Jump to Firmware & Diagnostics */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm">
            <div className="flex items-center gap-3">
              <span className="text-2xl">💾</span>
              <div>
                <p className="font-semibold text-foreground">Ready to flash or monitor your ESP32?</p>
                <p className="text-xs text-muted-foreground">
                  View the full C++ Arduino sketch or inspect live packet stream telemetry.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleTabChange("firmware")}
                className="inline-flex items-center justify-center rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
              >
                Firmware Sketch →
              </button>
              <button
                type="button"
                onClick={() => handleTabChange("diagnostics")}
                className="inline-flex items-center justify-center rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-accent transition-colors"
              >
                Diagnostics →
              </button>
            </div>
          </div>

          {/* MAX30102 pinout */}
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <span className="text-base">🔴</span> MAX30102 → ESP32 Pin Mapping
            </h2>
            <div className="mt-4 overflow-auto rounded-xl border border-border">
              <table className="w-full text-left font-mono text-sm">
                <thead className="bg-muted/60">
                  <tr>
                    {["MAX30102", "ESP32", "Notes"].map((h) => (
                      <th
                        key={h}
                        className="px-4 py-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {MAX_PINS.map(([a, b, c]) => (
                    <tr key={a} className="border-t border-border hover:bg-accent/40 transition-colors">
                      <td className="px-4 py-2.5 font-semibold text-primary">{a}</td>
                      <td className="px-4 py-2.5 text-foreground">{b}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{c}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              I²C runs at 400 kHz (<code>I2C_SPEED_FAST</code>), shared by MAX30102, BMI323, and SSD1306. Combined dashboard packets stream at 10 Hz (<code>firmware.ino</code>); MAX30102 internal FIFO averages 4× from 100 sps to 25 sps.
            </p>
          </section>

          {/* AD8232 + auxiliary sensors pinout */}
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <span className="text-base">📈</span> AD8232 ECG & Auxiliary Sensors → ESP32
            </h2>
            <div className="mt-4 overflow-auto rounded-xl border border-border">
              <table className="w-full text-left font-mono text-sm">
                <thead className="bg-muted/60">
                  <tr>
                    {["Signal / Module", "ESP32", "Notes"].map((h) => (
                      <th
                        key={h}
                        className="px-4 py-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...AD8232_PINS, ...EXTRA_PINS].map(([a, b, c]) => (
                    <tr key={a} className="border-t border-border hover:bg-accent/40 transition-colors">
                      <td className="px-4 py-2.5 font-semibold text-primary">{a}</td>
                      <td className="px-4 py-2.5 text-foreground">{b}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{c}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              <code>firmware/firmware.ino</code> samples the AD8232 at 500 Hz (<code>ECG_INTERVAL_US = 2000</code>); the in-app Firmware tab sketch samples at 250 Hz (<code>ECG_SAMPLE_HZ = 250</code>) and emits JSON packets at 50 Hz.
            </p>
          </section>

          {/* Serial formats */}
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <span className="text-base">📡</span> Serial & WebSocket Formats Supported
            </h2>
            <pre className="mt-4 overflow-auto rounded-xl border border-border bg-background p-4 font-mono text-xs leading-relaxed">
              {`firmware.ino (10 Hz)      ECG:2048, IR_Signal:52341, Red_Signal:48213, Finger:1, HR_Raw:76, HR_Valid:1, BPM:76.0, SpO2_Raw:98, SpO2_Valid:1, SpO2:98.0, BMI_AX:0.02, BMI_AY:-0.01, BMI_AZ:0.99, BMI_GX:0.4, BMI_GY:-0.2, BMI_GZ:0.1, AccMag:0.99, LM35:36.6, BMI_Temp:31.2, Motion:Still, LeadsOff:0
Max3010x_Raw_Values.ino   IR=52341\tRED=48213
Max3010x_BPM.ino          Signal:120, Threshold:80, BeatMarker:0
Max3010x_SpO2.ino         IR_Signal:120, Threshold:80, Beat:0, BPM:76, SpO2:98
JSON (Firmware tab)       {"timestamp":123456,"ecg":2048,"ir":52341,"red":48213,"finger":1,"bpm":76,"spo2":98}
CSV                       123456,2048,52341,48213,76,98`}
            </pre>
            <p className="mt-3 text-xs text-muted-foreground">
              Both <code>firmware.ino</code> and the Firmware tab sketch emit true unscaled{" "}
              <code className="rounded bg-muted px-1 font-mono text-xs">BPM</code> and{" "}
              <code className="rounded bg-muted px-1 font-mono text-xs">SpO₂</code> values, so the
              default plotter scale in Settings is{" "}
              <code className="rounded bg-muted px-1 font-mono text-xs">1</code>. If you flash an
              older Serial Plotter sketch that divides values by 2, change the scale factor in Settings.
            </p>
          </section>

          <ConnectionWizard />
          <HardwareTest />
          <MedicalDisclaimer />
        </div>
      )}

      {/* Subgroup 2: ESP32 Firmware & Sketch */}
      {activeTab === "firmware" && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-sm">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🔌</span>
              <div>
                <p className="font-semibold text-foreground">Looking for wiring & connection tests?</p>
                <p className="text-xs text-muted-foreground">
                  Check pin mappings, test live baud rates, or run the hardware diagnostic connection wizard.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleTabChange("hardware")}
                className="inline-flex items-center justify-center rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent transition-colors"
              >
                ← Hardware Setup
              </button>
              <button
                type="button"
                onClick={() => handleTabChange("diagnostics")}
                className="inline-flex items-center justify-center rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent transition-colors"
              >
                Diagnostics →
              </button>
            </div>
          </div>

          <Firmware />
        </div>
      )}

      {/* Subgroup 3: Live Diagnostics */}
      {activeTab === "diagnostics" && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-sm">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🛠️</span>
              <div>
                <p className="font-semibold text-foreground">Live Telemetry & Pipeline Diagnostics</p>
                <p className="text-xs text-muted-foreground">
                  Monitoring packet throughput, latency, sample rates, and raw serial stream data.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleTabChange("hardware")}
                className="inline-flex items-center justify-center rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent transition-colors"
              >
                ← Hardware Setup
              </button>
              <button
                type="button"
                onClick={() => handleTabChange("firmware")}
                className="inline-flex items-center justify-center rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent transition-colors"
              >
                Firmware Sketch
              </button>
            </div>
          </div>

          <Diagnostics />
        </div>
      )}
    </div>
  );
}
