import React, { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import {
  Heart,
  User,
  Phone,
  HeartPulse,
  Activity,
  CheckCircle2,
  Save,
  ArrowRight,
  Shield,
  Layers,
  LayoutGrid,
  Check,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { usePatientStore } from "@/store/patientStore";
import { useIsHydrated } from "@/lib/useIsHydrated";
import { Step1Personal } from "@/components/assessment/Step1Personal";
import { Step2Contact } from "@/components/assessment/Step2Contact";
import { Step3Medical } from "@/components/assessment/Step3Medical";
import { Step4SymptomsWearable } from "@/components/assessment/Step4SymptomsWearable";
import { Step5Review } from "@/components/assessment/Step5Review";
import type {
  Patient,
  PatientProfileData,
  PatientContactData,
  EmergencyContactData,
  CardiacAssessmentData,
} from "@/types/patient";

function buildInitialState(patient: Patient | null) {
  const profile: PatientProfileData = {
    fullName: patient?.profileData?.fullName || patient?.name || "",
    dateOfBirth: patient?.profileData?.dateOfBirth || "",
    age: patient?.profileData?.age || patient?.age || 35,
    gender: patient?.profileData?.gender || patient?.gender || "Male",
    bloodGroup: patient?.profileData?.bloodGroup || patient?.bloodType || "O+",
    heightCm: patient?.profileData?.heightCm || 172,
    weightKg: patient?.profileData?.weightKg || 68,
    profilePhoto: patient?.profileData?.profilePhoto || patient?.avatarUrl,
  };
  const contact: PatientContactData = {
    email: patient?.contactData?.email || patient?.email || "",
    emailVerified: patient?.contactData?.emailVerified ?? true,
    mobileNumber: patient?.contactData?.mobileNumber || "",
    countryCode: patient?.contactData?.countryCode || "+91",
    alternateNumber: patient?.contactData?.alternateNumber || "",
    alternateCountryCode: patient?.contactData?.alternateCountryCode || "+91",
    city: patient?.contactData?.city || "",
    state: patient?.contactData?.state || "",
    country: patient?.contactData?.country || "India",
    address: patient?.contactData?.address || "",
    preferredCommunication: patient?.contactData?.preferredCommunication || "Email",
    preferredLanguage: patient?.contactData?.preferredLanguage || "English",
  };
  const emergency: EmergencyContactData = {
    contactName: patient?.emergencyData?.contactName || "",
    relationship: patient?.emergencyData?.relationship || "Spouse",
    countryCode: patient?.emergencyData?.countryCode || "+91",
    contactNumber: patient?.emergencyData?.contactNumber || "",
    alternateNumber: patient?.emergencyData?.alternateNumber || "",
    consentGranted: patient?.emergencyData?.consentGranted ?? false,
  };
  const assessment: CardiacAssessmentData = {
    bloodPressureSystolic: patient?.assessmentData?.bloodPressureSystolic,
    bloodPressureDiastolic: patient?.assessmentData?.bloodPressureDiastolic,
    bloodPressureUnknown: patient?.assessmentData?.bloodPressureUnknown ?? true,
    cholesterolTotal: patient?.assessmentData?.cholesterolTotal,
    cholesterolLdl: patient?.assessmentData?.cholesterolLdl,
    cholesterolHdl: patient?.assessmentData?.cholesterolHdl,
    cholesterolTriglycerides: patient?.assessmentData?.cholesterolTriglycerides,
    cholesterolUnit: patient?.assessmentData?.cholesterolUnit || "mg/dL",
    cholesterolUnknown: patient?.assessmentData?.cholesterolUnknown ?? true,
    medicalConditions: patient?.assessmentData?.medicalConditions || [],
    currentMedications: patient?.assessmentData?.currentMedications || [],
    familyHistory: patient?.assessmentData?.familyHistory || [],
    allergies: patient?.assessmentData?.allergies || [],
    smokingStatus: patient?.assessmentData?.smokingStatus || "Never smoked",
    physicalActivity: patient?.assessmentData?.physicalActivity || "Moderately active",
    sleepDurationHours: patient?.assessmentData?.sleepDurationHours,
    symptoms: patient?.assessmentData?.symptoms || ["No current symptoms"],
    wearableData: patient?.assessmentData?.wearableData,
    privacyConsentGranted: patient?.assessmentData?.privacyConsentGranted ?? false,
  };
  return { profile, contact, emergency, assessment };
}

export function HealthAssessmentPage() {
  const hydrated = useIsHydrated();
  const navigate = useNavigate();
  const currentPatient = usePatientStore((s) => s.getCurrentPatient());
  const saveHealthAssessment = usePatientStore((s) => s.saveHealthAssessment);

  // Wait until persisted store hydrates before checking authentication
  useEffect(() => {
    if (hydrated && !currentPatient) {
      toast.error("Authentication required to access Patient Health Assessment.");
      void navigate({ to: "/login" });
    }
  }, [hydrated, currentPatient, navigate]);

  // Current wizard step (1 to 5)
  const [currentStep, setCurrentStep] = useState(1);

  // Unified layout toggle (like reference screenshot vs step wizard)
  const [viewMode, setViewMode] = useState<"stepped" | "comprehensive">("stepped");

  const initial = buildInitialState(currentPatient);
  const [profile, setProfile] = useState<PatientProfileData>(initial.profile);
  const [contact, setContact] = useState<PatientContactData>(initial.contact);
  const [emergency, setEmergency] = useState<EmergencyContactData>(initial.emergency);
  const [assessment, setAssessment] = useState<CardiacAssessmentData>(initial.assessment);

  // Re-sync local wizard state if persisted patient store finishes hydrating with a different patient ID
  const syncedPatientIdRef = useRef<string | null>(currentPatient?.id ?? null);
  useEffect(() => {
    if (!hydrated || !currentPatient) return;
    if (syncedPatientIdRef.current !== currentPatient.id) {
      syncedPatientIdRef.current = currentPatient.id;
      const next = buildInitialState(currentPatient);
      setProfile(next.profile);
      setContact(next.contact);
      setEmergency(next.emergency);
      setAssessment(next.assessment);
      setCurrentStep(1);
    }
  }, [hydrated, currentPatient]);

  if (!hydrated || !currentPatient) {
    return null;
  }

  const validateRequiredBeforeStep = (targetStep: number): string | null => {
    if (targetStep <= currentStep) return null;
    if (currentStep <= 1 && targetStep >= 2) {
      if (!profile.fullName?.trim()) return "Please complete Full Name on Step 1 before continuing.";
      if (!profile.dateOfBirth) return "Please enter your Date of Birth on Step 1 before continuing.";
      if (!profile.gender) return "Please select Gender on Step 1 before continuing.";
      if (!profile.bloodGroup) return "Please select Blood Group on Step 1 before continuing.";
      if (!profile.heightCm || profile.heightCm < 40 || profile.heightCm > 250) {
        return "Please enter a valid height (40–250 cm) on Step 1.";
      }
      if (!profile.weightKg || profile.weightKg < 20 || profile.weightKg > 350) {
        return "Please enter a valid weight (20–350 kg) on Step 1.";
      }
    }
    if (currentStep <= 2 && targetStep >= 3) {
      if (!contact.mobileNumber?.trim() || contact.mobileNumber.replace(/\D/g, "").length < 7) {
        return "Please enter a valid mobile number on Step 2 before advancing.";
      }
      if (!emergency.contactName?.trim() || !emergency.contactNumber?.trim() || !emergency.consentGranted) {
        return "Please complete emergency contact details and consent on Step 2 before advancing.";
      }
    }
    return null;
  };

  const handleStepNavigation = (targetStep: number) => {
    const err = validateRequiredBeforeStep(targetStep);
    if (err) {
      toast.error(err);
      return;
    }
    setCurrentStep(targetStep);
  };

  const handleSaveAndSubmit = async (markComplete: boolean) => {
    if (markComplete) {
      if (!profile.fullName?.trim() || !profile.dateOfBirth) {
        toast.error("Please complete Personal Info (Full Name & Date of Birth) before submitting.");
        setViewMode("stepped");
        setCurrentStep(1);
        return;
      }
      if (!contact.mobileNumber?.trim() || !emergency.contactName?.trim() || !emergency.consentGranted) {
        toast.error("Please complete Contact & Emergency Contact details before submitting.");
        setViewMode("stepped");
        setCurrentStep(2);
        return;
      }
    }
    saveHealthAssessment(
      currentPatient.id,
      {
        profile,
        contact,
        emergency,
        assessment: {
          ...assessment,
          completedAt: markComplete ? new Date().toISOString() : undefined,
          privacyConsentGranted: markComplete,
        },
      },
      markComplete
    );

    if (markComplete) {
      toast.success("Health Assessment & Profile Completed!", {
        description: "Your cardiac baseline has been updated. Opening real-time dashboard...",
      });
      navigate({ to: "/dashboard" });
    } else {
      toast.info("Progress saved successfully.", {
        description: "You may resume your health assessment anytime from settings.",
      });
      navigate({ to: "/dashboard" });
    }
  };

  const stepsMeta = [
    { number: 1, title: "Personal Info", icon: User },
    { number: 2, title: "Contact Details", icon: Phone },
    { number: 3, title: "Medical History", icon: HeartPulse },
    { number: 4, title: "Symptoms & Wearable", icon: Activity },
    { number: 5, title: "Review & Submit", icon: CheckCircle2 },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground py-6 pb-24 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* ── TOP HEADER ─────────────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-3xl border border-border bg-card p-5 sm:p-6 shadow-sm">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/12 border border-primary/25 px-3 py-1 text-xs font-semibold text-primary">
              <Heart className="h-3.5 w-3.5 fill-current" />
              <span>HEART Health Hub</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Patient Profile & Health Assessment
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Patient: <span className="font-semibold text-foreground">{currentPatient.name}</span>{" "}
              (<span className="font-mono text-primary font-semibold">{currentPatient.id}</span>) • Complete your profile to unlock continuous AI cardiac risk telemetry.
            </p>
          </div>

          {/* Quick Actions Header */}
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-secondary rounded-xl p-1 text-xs font-medium border border-border">
              <button
                type="button"
                onClick={() => setViewMode("stepped")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  viewMode === "stepped"
                    ? "bg-card text-primary font-semibold shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Guided Step-by-Step Wizard"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Wizard</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("comprehensive")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  viewMode === "comprehensive"
                    ? "bg-card text-primary font-semibold shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Unified Overview (Like Intake Form)"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>All Fields</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSaveAndSubmit(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary hover:bg-secondary-hover px-3.5 py-2 text-xs font-semibold text-secondary-foreground transition-colors shadow-xs"
              title="Save current inputs to finish later"
            >
              <Save className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">Save Progress</span>
            </button>
          </div>
        </div>

        {/* ── STEPPED WIZARD PROGRESS BAR ──────────────────────────────────── */}
        {viewMode === "stepped" && (
          <div className="rounded-2xl border border-border bg-card p-3 sm:p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {stepsMeta.map((s, idx) => {
                const isCompleted = currentStep > s.number;
                const isCurrent = currentStep === s.number;

                return (
                  <React.Fragment key={s.number}>
                    <button
                      type="button"
                      onClick={() => handleStepNavigation(s.number)}
                      aria-current={isCurrent ? "step" : undefined}
                      className={`flex items-center gap-2 rounded-xl px-2.5 sm:px-3 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                        isCurrent
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : isCompleted
                          ? "bg-nav-active-bg text-nav-active-text hover:bg-primary/15"
                          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                      }`}
                    >
                      <div
                        className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs ${
                          isCurrent
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : isCompleted
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {isCompleted ? <Check className="h-3.5 w-3.5" /> : s.number}
                      </div>
                      <span>{s.title}</span>
                    </button>

                    {idx < stepsMeta.length - 1 && (
                      <ChevronRight className="h-4 w-4 text-muted-foreground/50 shrink-0 hidden md:block" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        )}

        {/* ── MAIN CONTENT CONTAINER ───────────────────────────────────────── */}
        <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-lg">
          {viewMode === "stepped" ? (
            /* Wizard Steps */
            <div>
              {currentStep === 1 && (
                <Step1Personal
                  data={profile}
                  onChange={(patch) => setProfile((prev) => ({ ...prev, ...patch }))}
                  onNext={() => setCurrentStep(2)}
                />
              )}

              {currentStep === 2 && (
                <Step2Contact
                  contactData={contact}
                  emergencyData={emergency}
                  onContactChange={(patch) => setContact((prev) => ({ ...prev, ...patch }))}
                  onEmergencyChange={(patch) => setEmergency((prev) => ({ ...prev, ...patch }))}
                  onNext={() => setCurrentStep(3)}
                  onBack={() => setCurrentStep(1)}
                />
              )}

              {currentStep === 3 && (
                <Step3Medical
                  data={assessment}
                  onChange={(patch) => setAssessment((prev) => ({ ...prev, ...patch }))}
                  onNext={() => setCurrentStep(4)}
                  onBack={() => setCurrentStep(2)}
                />
              )}

              {currentStep === 4 && (
                <Step4SymptomsWearable
                  data={assessment}
                  onChange={(patch) => setAssessment((prev) => ({ ...prev, ...patch }))}
                  onNext={() => setCurrentStep(5)}
                  onBack={() => setCurrentStep(3)}
                />
              )}

              {currentStep === 5 && (
                <Step5Review
                  profile={profile}
                  contact={contact}
                  emergency={emergency}
                  assessment={assessment}
                  onJumpToStep={(step) => setCurrentStep(step)}
                  onSubmit={handleSaveAndSubmit}
                  onBack={() => setCurrentStep(4)}
                />
              )}
            </div>
          ) : (
            /* Comprehensive Unified Layout */
            <div className="space-y-8">
              <div>
                <h2 className="text-xl font-bold text-foreground mb-1">
                  Comprehensive Patient Health Record
                </h2>
                <p className="text-xs text-muted-foreground">
                  All clinical fields visible in one intake view. You can save at any time.
                </p>
              </div>

              {/* Step 1 Section */}
              <div className="rounded-2xl border border-border bg-surface-inset p-5 space-y-4">
                <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                  <User className="h-4 w-4" />
                  <span>1. Personal Information</span>
                </h3>
                <Step1Personal
                  data={profile}
                  onChange={(patch) => setProfile((prev) => ({ ...prev, ...patch }))}
                  onNext={() => {}}
                  hideNavButtons
                />
              </div>

              {/* Step 2 Section */}
              <div className="rounded-2xl border border-border bg-surface-inset p-5 space-y-4">
                <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  <span>2. Contact & Emergency Proxy Details</span>
                </h3>
                <Step2Contact
                  contactData={contact}
                  emergencyData={emergency}
                  onContactChange={(patch) => setContact((prev) => ({ ...prev, ...patch }))}
                  onEmergencyChange={(patch) => setEmergency((prev) => ({ ...prev, ...patch }))}
                  onNext={() => {}}
                  onBack={() => {}}
                  hideNavButtons
                />
              </div>

              {/* Step 3 Section */}
              <div className="rounded-2xl border border-border bg-surface-inset p-5 space-y-4">
                <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                  <HeartPulse className="h-4 w-4" />
                  <span>3. Vitals & Medical History</span>
                </h3>
                <Step3Medical
                  data={assessment}
                  onChange={(patch) => setAssessment((prev) => ({ ...prev, ...patch }))}
                  onNext={() => {}}
                  onBack={() => {}}
                  hideNavButtons
                />
              </div>

              {/* Step 4 Section */}
              <div className="rounded-2xl border border-border bg-surface-inset p-5 space-y-4">
                <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  <span>4. Reported Symptoms & Wearable Baseline</span>
                </h3>
                <Step4SymptomsWearable
                  data={assessment}
                  onChange={(patch) => setAssessment((prev) => ({ ...prev, ...patch }))}
                  onNext={() => {}}
                  onBack={() => {}}
                  hideNavButtons
                />
              </div>

              {/* Step 5 Review Section */}
              <div className="rounded-2xl border border-border bg-surface-inset p-5 space-y-4">
                <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>5. Review & Final Confirmation</span>
                </h3>
                <Step5Review
                  profile={profile}
                  contact={contact}
                  emergency={emergency}
                  assessment={assessment}
                  onJumpToStep={(step) => {
                    setViewMode("stepped");
                    setCurrentStep(step);
                  }}
                  onSubmit={handleSaveAndSubmit}
                  onBack={() => {}}
                  hideBackButton
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
