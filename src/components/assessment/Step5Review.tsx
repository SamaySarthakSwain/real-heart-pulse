import React, { useState } from "react";
import {
  User,
  Phone,
  ShieldCheck,
  HeartPulse,
  Activity,
  Radio,
  Edit3,
  CheckCircle2,
  Lock,
  Loader2,
  ArrowLeft,
  Save,
  Check,
} from "lucide-react";
import type {
  PatientProfileData,
  PatientContactData,
  EmergencyContactData,
  CardiacAssessmentData,
} from "@/types/patient";

interface Step5ReviewProps {
  profile: PatientProfileData;
  contact: PatientContactData;
  emergency: EmergencyContactData;
  assessment: CardiacAssessmentData;
  onJumpToStep: (step: number) => void;
  onSubmit: (markComplete: boolean) => Promise<void>;
  onBack: () => void;
  hideBackButton?: boolean;
}

export function Step5Review({
  profile,
  contact,
  emergency,
  assessment,
  onJumpToStep,
  onSubmit,
  onBack,
  hideBackButton = false,
}: Step5ReviewProps) {
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleComplete = async () => {
    if (!privacyConsent) {
      setConsentError(true);
      return;
    }
    setConsentError(false);
    setIsSubmitting(true);
    try {
      await onSubmit(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFinishLater = async () => {
    setIsSubmitting(true);
    try {
      await onSubmit(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Intro Header */}
      <div className="border-b border-border pb-3">
        <h3 className="text-base font-bold text-foreground">
          Review Clinical Profile & Health Assessment
        </h3>
        <p className="text-xs text-muted-foreground">
          Please review the summary below before completing your intake. You can edit any section at any time.
        </p>
      </div>

      {/* ── CARD GRID: Organized Healthcare Summary ─────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* CARD 1: Personal Information */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <User className="h-4 w-4 text-primary" />
              <span>Personal Information</span>
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(1)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <Edit3 className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-full bg-primary/12 border border-primary/25 flex items-center justify-center overflow-hidden text-primary font-bold shrink-0">
              {profile.profilePhoto ? (
                <img
                  src={profile.profilePhoto}
                  alt={profile.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                profile.fullName?.charAt(0) || "P"
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">
                {profile.fullName || "Not provided"}
              </p>
              <p className="text-xs text-muted-foreground">
                {profile.age ? `${profile.age} years old` : "Age not specified"} • {profile.gender}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-border text-xs">
            <div>
              <span className="text-[10px] text-muted-foreground block">Blood Group</span>
              <span className="font-semibold text-foreground">
                {profile.bloodGroup || "Unknown"}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">Height</span>
              <span className="font-semibold text-foreground">
                {profile.heightCm ? `${profile.heightCm} cm` : "N/A"}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-muted-foreground block">Weight</span>
              <span className="font-semibold text-foreground">
                {profile.weightKg ? `${profile.weightKg} kg` : "N/A"}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 2: Contact Information */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <Phone className="h-4 w-4 text-primary" />
              <span>Contact Details</span>
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(2)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <Edit3 className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email:</span>
              <span className="font-medium text-foreground font-mono">
                {contact.email}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Mobile:</span>
              <span className="font-medium text-foreground font-mono">
                {contact.countryCode} {contact.mobileNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Location:</span>
              <span className="font-medium text-foreground">
                {[contact.city, contact.state, contact.country].filter(Boolean).join(", ") ||
                  "Not specified"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Preferred:</span>
              <span className="font-medium text-foreground">
                {contact.preferredCommunication} ({contact.preferredLanguage})
              </span>
            </div>
          </div>
        </div>

        {/* CARD 3: Emergency Contact */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-status-critical" />
              <span>Emergency Proxy</span>
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(2)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <Edit3 className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Name:</span>
              <span className="font-medium text-foreground">
                {emergency.contactName || "None provided"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Relationship:</span>
              <span className="font-medium text-foreground">
                {emergency.relationship || "None"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Phone:</span>
              <span className="font-medium text-foreground font-mono">
                {emergency.countryCode} {emergency.contactNumber}
              </span>
            </div>
            <div
              className={`flex items-center gap-1.5 font-medium pt-1 ${
                emergency.consentGranted
                  ? "text-status-ok"
                  : "text-status-warn"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {emergency.consentGranted
                  ? "Emergency Notification Consent Granted"
                  : "Emergency Consent Not Granted"}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 4: Medical & Laboratory History */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <HeartPulse className="h-4 w-4 text-primary" />
              <span>Vitals & Medical History</span>
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(3)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <Edit3 className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Blood Pressure:</span>
              <span className="font-semibold text-foreground">
                {assessment.bloodPressureUnknown
                  ? "Unknown"
                  : assessment.bloodPressureSystolic && assessment.bloodPressureDiastolic
                  ? `${assessment.bloodPressureSystolic}/${assessment.bloodPressureDiastolic} mmHg`
                  : "Not recorded"}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-muted-foreground">Conditions:</span>
              <span className="font-medium text-foreground text-right max-w-[200px] truncate">
                {assessment.medicalConditions?.length
                  ? assessment.medicalConditions.join(", ")
                  : "None reported"}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-muted-foreground">Medications:</span>
              <span className="font-medium text-foreground text-right max-w-[200px] truncate">
                {assessment.currentMedications?.length
                  ? assessment.currentMedications.map((m) => m.name).join(", ")
                  : "None reported"}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-muted-foreground">Lifestyle:</span>
              <span className="font-medium text-foreground">
                {assessment.smokingStatus} • {assessment.physicalActivity}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 5: Reported Symptoms & Wearable Baseline (Spans Full Width) */}
        <div className="md:col-span-2 rounded-2xl border border-border bg-card p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-primary" />
              <span>Reported Symptoms & Wearable Status</span>
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(4)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <Edit3 className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-muted-foreground block mb-1">Recent Symptoms:</span>
              {assessment.symptoms?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {assessment.symptoms.map((s) => (
                    <span
                      key={s}
                      className="px-2 py-0.5 rounded-md bg-secondary font-medium text-secondary-foreground text-[11px]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="font-medium text-foreground">
                  No current symptoms reported
                </span>
              )}
            </div>

            <div>
              <span className="text-muted-foreground block mb-1">Ear-Wearable Biosensor:</span>
              {assessment.wearableData?.connected ? (
                <div className="rounded-xl bg-status-ok-bg border border-status-ok-border p-2 text-[11px] space-y-1">
                  <span className="text-status-ok font-semibold block">
                    ✓ Baseline Telemetry Recorded
                  </span>
                  <span className="text-foreground">
                    BPM: {assessment.wearableData.heartRate ?? "--"} • SpO₂: {assessment.wearableData.spo2 ?? "--"}% • Temp: {assessment.wearableData.temperature ?? "--"}°C
                  </span>
                </div>
              ) : (
                <span className="font-medium text-muted-foreground">
                  Hardware disconnected (Can be synchronized anytime on the Live Dashboard)
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── PRIVACY NOTICE & EXPLICIT CONSENT ──────────────────────────────── */}
      <div className="rounded-2xl border border-border bg-surface-inset p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-foreground">
          <Lock className="h-4 w-4 text-status-ok" />
          <span>Patient Privacy & Healthcare Data Consent</span>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Your personal health assessment, emergency contacts, and cardiac telemetry history are stored locally in this browser (and synchronized with your configured clinical telemetry backend during active sessions) for access on your authorized profile.
        </p>

        <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
          <input
            type="checkbox"
            checked={privacyConsent}
            onChange={(e) => {
              setPrivacyConsent(e.target.checked);
              if (consentError) setConsentError(false);
            }}
            className="mt-0.5 h-4 w-4 rounded border-input-border text-primary accent-primary"
          />
          <span className="text-xs font-semibold text-foreground leading-relaxed">
            I confirm that the health information provided is accurate to the best of my knowledge, and I consent to its secure storage for AI cardiac risk monitoring in accordance with the Privacy Policy.
          </span>
        </label>
        {consentError && (
          <p className="text-[11px] font-semibold text-status-critical pl-6">
            Please acknowledge the clinical consent checkbox before completing your profile.
          </p>
        )}
      </div>

      {/* ── ACTION BUTTONS ─────────────────────────────────────────────────── */}
      <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
        {!hideBackButton ? (
          <button
            type="button"
            onClick={onBack}
            disabled={isSubmitting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-secondary hover:bg-secondary-hover px-5 py-2.5 text-sm font-semibold text-secondary-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Edit Information</span>
          </button>
        ) : (
          <div />
        )}

        <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center gap-2.5">
          <button
            type="button"
            onClick={handleFinishLater}
            disabled={isSubmitting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-secondary hover:bg-secondary-hover px-5 py-2.5 text-sm font-semibold text-secondary-foreground transition-colors"
          >
            <Save className="h-4 w-4" />
            <span>Save and Finish Later</span>
          </button>

          <button
            type="button"
            onClick={handleComplete}
            disabled={isSubmitting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary-hover px-7 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-all disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Saving Profile...</span>
              </>
            ) : (
              <>
                <Check className="h-4 w-4" />
                <span>Save and Complete</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
