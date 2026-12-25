import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Radio,
  Activity,
  Thermometer,
  Droplets,
  Heart,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Clock,
  Check,
} from "lucide-react";
import { SearchableSelect } from "./SearchableSelect";
import { SYMPTOMS_LIST, ACUTE_EMERGENCY_SYMPTOMS } from "./medicalCatalog";
import { useSensorStore } from "@/store/sensorStore";
import type { CardiacAssessmentData } from "@/types/patient";

interface Step4SymptomsWearableProps {
  data: CardiacAssessmentData;
  onChange: (patch: Partial<CardiacAssessmentData>) => void;
  onNext: () => void;
  onBack: () => void;
  hideNavButtons?: boolean;
}

export function Step4SymptomsWearable({
  data,
  onChange,
  onNext,
  onBack,
  hideNavButtons = false,
}: Step4SymptomsWearableProps) {
  // Live hardware state from sensorStore
  const connectionState = useSensorStore((s) => s.connectionState);
  const liveBpm = useSensorStore((s) => s.bpm);
  const liveSpo2 = useSensorStore((s) => s.spo2);
  const liveTemp = useSensorStore((s) => s.temperature);
  const liveQuality = useSensorStore((s) => s.signalQuality);
  const lastPacketTime = useSensorStore((s) => s.lastPacketTime);

  const [hasCapturedWearable, setHasCapturedWearable] = useState(false);

  // Check if any acute emergency symptoms are currently selected
  const hasAcuteSymptoms = (data.symptoms || []).some((s) =>
    ACUTE_EMERGENCY_SYMPTOMS.includes(s)
  );

  const handleCaptureVitals = () => {
    if (connectionState === "CONNECTED") {
      onChange({
        wearableData: {
          connected: true,
          heartRate: liveBpm,
          spo2: liveSpo2,
          temperature: liveTemp,
          signalQuality: liveQuality,
          ppgStatus: liveQuality && liveQuality > 80 ? "Optimal Pulsatile Trace" : "Adequate",
          capturedAt: new Date().toISOString(),
        },
      });
      setHasCapturedWearable(true);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── SECTION 1: Patient-Reported Symptoms ────────────────────────────── */}
      <div className="space-y-4">
        <div className="border-b border-border pb-2">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <span>Current Patient-Reported Symptoms</span>
          </h3>
          <p className="text-xs text-muted-foreground">
            Select any symptoms experienced in the past 48 hours.
          </p>
        </div>

        <div className="space-y-2">
          <SearchableSelect
            id="field-symptoms"
            label="Reported Cardiac & General Symptoms"
            options={SYMPTOMS_LIST}
            selected={data.symptoms || []}
            onChange={(val) => onChange({ symptoms: val as string[] })}
            isMulti
            allowCustom
            placeholder="Search symptoms (e.g. Palpitations, Shortness of breath)..."
            helperText="Multiple selections supported"
          />

          {data.symptoms?.includes("Other") && (
            <div className="mt-2">
              <label className="block text-xs font-semibold text-foreground mb-1">
                Please describe your other symptoms:
              </label>
              <textarea
                rows={2}
                value={data.symptomsOther || ""}
                onChange={(e) => onChange({ symptomsOther: e.target.value })}
                placeholder="Specify other symptoms..."
                className="w-full rounded-xl border border-input-border bg-input-bg py-2 px-3 text-sm text-foreground placeholder:text-input-placeholder focus:outline-none focus:border-input-focus focus:ring-2 focus:ring-ring/20"
              />
            </div>
          )}
        </div>

        {/* ── EMERGENCY WARNING BANNER ──────────────────────────────────────── */}
        {hasAcuteSymptoms && (
          <div
            role="alert"
            className="rounded-2xl border-2 border-alert-error-border bg-alert-error-bg p-4 space-y-3 animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-destructive text-destructive-foreground shadow-sm">
                <AlertTriangle className="h-5 w-5 animate-pulse" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-alert-error">
                  CRITICAL MEDICAL ATTENTION ADVISORY
                </h4>
                <p className="text-xs text-foreground leading-relaxed">
                  You have reported symptoms associated with acute coronary or hemodynamic distress (such as <strong>Chest discomfort</strong>, <strong>Shortness of breath</strong>, or <strong>Fainting</strong>).
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-card p-3 text-xs text-foreground font-medium space-y-1 border border-alert-error-border">
              <p>
                🚨 If you are experiencing sudden crushing pressure, pain radiating to your left arm, jaw, or back, difficulty breathing, or dizziness:
              </p>
              <p className="font-bold text-alert-error">
                DO NOT WAIT FOR AN AI PREDICTION OR FINISH THIS FORM. Call emergency services immediately: 112 / 108 (India) or 911 (US) or go to the nearest emergency department.
              </p>
            </div>

            <label className="flex items-center gap-2 cursor-pointer pt-1 text-xs text-alert-error font-medium">
              <input
                type="checkbox"
                checked={data.emergencyWarningAcknowledged || false}
                onChange={(e) =>
                  onChange({ emergencyWarningAcknowledged: e.target.checked })
                }
                className="rounded border-alert-error-border text-destructive accent-destructive h-4 w-4"
              />
              <span>I have read this medical warning and understand the urgency of acute symptoms.</span>
            </label>
          </div>
        )}
      </div>

      {/* ── SECTION 2: Ear-to-Heart Biosensor Telemetry ──────────────────────── */}
      <div className="space-y-4 pt-2">
        <div className="border-b border-border pb-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Radio className="h-4 w-4 text-primary" />
              <span>HEART Biosensor Wearable Integration</span>
            </h3>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                connectionState === "CONNECTED"
                  ? "bg-status-ok-bg text-status-ok border-status-ok-border"
                  : "bg-status-idle-bg text-status-idle border-status-idle-border"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connectionState === "CONNECTED"
                    ? "bg-status-ok animate-ping"
                    : "bg-status-idle"
                }`}
              />
              <span>
                {connectionState === "CONNECTED" ? "Wearable Connected" : "Wearable Disconnected"}
              </span>
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Real hardware signals from your ESP32 photoplethysmography & ECG biosensor.
          </p>
        </div>

        {connectionState === "CONNECTED" ? (
          /* Live Connected Stream Card */
          <div className="rounded-2xl border border-status-ok-border bg-status-ok-bg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-status-ok" />
                <span className="text-xs font-bold text-status-ok">
                  Live Sensor Stream Active (Web Serial API)
                </span>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" />
                <span>Last packet: {lastPacketTime ? new Date(lastPacketTime).toLocaleTimeString() : "Just now"}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-card p-3 border border-border shadow-xs text-center">
                <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                  Heart Rate
                </span>
                <span className="text-xl font-bold text-signal-red">
                  {liveBpm !== null ? `${liveBpm} BPM` : "Reading..."}
                </span>
              </div>

              <div className="rounded-xl bg-card p-3 border border-border shadow-xs text-center">
                <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                  Blood Oxygen
                </span>
                <span className="text-xl font-bold text-signal-ir">
                  {liveSpo2 !== null ? `${liveSpo2}%` : "Reading..."}
                </span>
              </div>

              <div className="rounded-xl bg-card p-3 border border-border shadow-xs text-center">
                <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                  Temperature
                </span>
                <span className="text-xl font-bold text-status-warn">
                  {liveTemp !== null ? `${liveTemp}°C` : "N/A"}
                </span>
              </div>

              <div className="rounded-xl bg-card p-3 border border-border shadow-xs text-center">
                <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                  Signal Quality
                </span>
                <span className="text-xl font-bold text-foreground">
                  {liveQuality !== null ? `${liveQuality}%` : "N/A"}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-muted-foreground">
                {data.wearableData?.capturedAt
                  ? `Snapshot recorded at ${new Date(data.wearableData.capturedAt).toLocaleTimeString()}`
                  : "Click below to lock current sensor telemetry into your baseline clinical profile."}
              </span>
              <button
                type="button"
                onClick={handleCaptureVitals}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground px-3.5 py-1.5 text-xs font-semibold shadow-xs transition-colors"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Capture Current Vitals</span>
              </button>
            </div>
          </div>
        ) : (
          /* Disconnected Hardware State Card */
          <div className="rounded-2xl border border-border bg-surface-inset p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
                <Radio className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-foreground">
                  Hardware Biosensor Not Currently Streaming
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Your physical ESP32 HEART biosensor is not connected on this browser session. You can complete your medical profile now, and plug in the sensor later on the Live Dashboard to stream real-time ECG and PPG.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border">
              <span>Zero simulated data rule enforced: No fake readings are recorded.</span>
              <span className="font-mono text-muted-foreground">Web Serial API Ready</span>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Buttons */}
      {!hideNavButtons && (
        <div className="pt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-secondary hover:bg-secondary-hover px-5 py-2.5 text-sm font-semibold text-secondary-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={onNext}
            className="inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-primary-hover px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Continue to Review & Submit</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
