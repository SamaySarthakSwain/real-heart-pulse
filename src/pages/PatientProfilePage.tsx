import { useState, useEffect } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useIsHydrated } from "@/lib/useIsHydrated";
import {
  User,
  Heart,
  Activity,
  Plus,
  Calendar,
  Clock,
  Shield,
  Edit3,
  Trash2,
  Save,
  X,
  FileText,
  AlertTriangle,
  CheckCircle,
  Thermometer,
  Droplets,
  Zap,
  ArrowUpRight,
  LogOut,
  Sparkles,
  Stethoscope,
  Pill,
  Moon,
  HeartPulse,
  CheckCircle2,
  SlidersHorizontal,
  ChevronRight,
  Phone,
} from "lucide-react";
import { toast } from "sonner";
import { usePatientStore } from "@/store/patientStore";
import { useSensorStore } from "@/store/sensorStore";
import { LongitudinalTrajectoryPanel } from "@/components/dashboard/reports/LongitudinalTrajectoryPanel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  PatientGender,
  RiskLevel,
  TestRecord,
  CardiacAssessmentData,
  PatientProfileData,
  PatientContactData,
  EmergencyContactData,
  MedicationItem,
} from "@/types/patient";

export function PatientProfilePage() {
  const hydrated = useIsHydrated();
  const navigate = useNavigate();
  const { tab: searchTab } = useSearch({ from: "/patient" });
  const currentPatient = usePatientStore((s) => s.getCurrentPatient());
  const patients = usePatientStore((s) => s.patients);
  const allRecords = usePatientStore((s) => s.records);
  const switchPatient = usePatientStore((s) => s.switchPatient);
  const updatePatientProfile = usePatientStore((s) => s.updatePatientProfile);
  const saveHealthAssessment = usePatientStore((s) => s.saveHealthAssessment);
  const addTestRecord = usePatientStore((s) => s.addTestRecord);
  const deleteTestRecord = usePatientStore((s) => s.deleteTestRecord);
  const logout = usePatientStore((s) => s.logout);
  const getPatientRecords = (pid: string) => allRecords[pid] || [];

  // Live telemetry from sensorStore
  const liveBpm = useSensorStore((s) => s.bpm);
  const liveSpo2 = useSensorStore((s) => s.spo2);
  const liveTemperature = useSensorStore((s) => s.temperature);
  const liveQuality = useSensorStore((s) => s.signalQuality);
  const connectionState = useSensorStore((s) => s.connectionState);

  // Subgroup selection synced with URL search param (?tab=records | ?tab=advanced)
  const activeSubgroup: "records" | "advanced" =
    searchTab === "advanced" ? "advanced" : "records";

  const handleSubgroupChange = (nextTab: "records" | "advanced") => {
    if (nextTab === "records") setIsEditingAdvanced(false);
    void navigate({
      to: "/patient",
      search: nextTab === "records" ? {} : { tab: "advanced" },
      replace: true,
    });
  };

  // Modal / Form States
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isEditingAdvanced, setIsEditingAdvanced] = useState(false);
  const [isAddingRecord, setIsAddingRecord] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState<TestRecord | null>(null);
  const [filterRisk, setFilterRisk] = useState<string>("ALL");

  // Dismiss open custom modals on Escape
  useEffect(() => {
    if (!isEditingProfile && !isAddingRecord && !recordToDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (recordToDelete) setRecordToDelete(null);
        else if (isAddingRecord) setIsAddingRecord(false);
        else if (isEditingProfile) setIsEditingProfile(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isEditingProfile, isAddingRecord, recordToDelete]);

  // Profile Edit State (Name, Age, Gender, Blood)
  const [editName, setEditName] = useState(currentPatient?.name || "");
  const [editAge, setEditAge] = useState<number | "">(currentPatient?.age || "");
  const [editGender, setEditGender] = useState<PatientGender>(currentPatient?.gender || "Male");
  const [editBloodType, setEditBloodType] = useState(currentPatient?.bloodType || "O+");
  const [editCondition, setEditCondition] = useState(currentPatient?.condition || "");
  const [editAllergies, setEditAllergies] = useState(currentPatient?.allergies || "");
  const [editEmergencyContact, setEditEmergencyContact] = useState(currentPatient?.emergencyContact || "");

  // Advanced Monitoring Edit State
  const [advBPSystolic, setAdvBPSystolic] = useState<number | "">("");
  const [advBPDiastolic, setAdvBPDiastolic] = useState<number | "">("");
  const [advCholesterolTotal, setAdvCholesterolTotal] = useState<number | "">("");
  const [advCholesterolLdl, setAdvCholesterolLdl] = useState<number | "">("");
  const [advCholesterolHdl, setAdvCholesterolHdl] = useState<number | "">("");
  const [advCholesterolTriglycerides, setAdvCholesterolTriglycerides] = useState<number | "">("");
  const [advCholesterolUnit, setAdvCholesterolUnit] = useState<"mg/dL" | "mmol/L">("mg/dL");
  const [advConditions, setAdvConditions] = useState("");
  const [advMedications, setAdvMedications] = useState("");
  const [advAllergies, setAdvAllergies] = useState("");
  const [advFamilyHistory, setAdvFamilyHistory] = useState("");
  const [advSmoking, setAdvSmoking] = useState<CardiacAssessmentData["smokingStatus"]>("Never smoked");
  const [advActivity, setAdvActivity] = useState<CardiacAssessmentData["physicalActivity"]>("Moderately active");
  const [advSleep, setAdvSleep] = useState<number>(7);
  const [advSymptoms, setAdvSymptoms] = useState("");
  const [advEmergencyName, setAdvEmergencyName] = useState("");
  const [advEmergencyRel, setAdvEmergencyRel] = useState("Spouse");
  const [advEmergencyPhone, setAdvEmergencyPhone] = useState("");
  const [advEmergencyConsent, setAdvEmergencyConsent] = useState(true);

  // New Record Form State
  const [recordTestType, setRecordTestType] = useState<TestRecord["testType"]>("ECG Monitoring");
  const [recordBpm, setRecordBpm] = useState<string>("75");
  const [recordSpo2, setRecordSpo2] = useState<string>("98");
  const [recordTemp, setRecordTemp] = useState<string>("36.6");
  const [recordBP, setRecordBP] = useState<string>("120/80 mmHg");
  const [recordEcgStatus, setRecordEcgStatus] = useState<string>("Normal Sinus Rhythm");
  const [recordRiskLevel, setRecordRiskLevel] = useState<RiskLevel>("Low");
  const [recordAiDiagnosis, setRecordAiDiagnosis] = useState<string>(
    "1D-CNN DL Model: Normal Sinus Rhythm (Confidence: 96.5%)"
  );
  const [recordNotes, setRecordNotes] = useState<string>("");

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-44 rounded-3xl border border-border/60 bg-card/50 animate-pulse" />
      </div>
    );
  }

  if (!currentPatient) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
        <div className="h-16 w-16 rounded-full bg-primary/12 border border-primary/25 flex items-center justify-center text-primary mb-4">
          <User className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-bold text-foreground">No Patient Signed In</h2>
        <p className="mt-2 text-sm text-muted-foreground max-w-md">
          Please log in to view patient personal profile information, advanced monitoring data, and historical records.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-primary-hover px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-all"
        >
          Go to Patient Login
        </Link>
      </div>
    );
  }

  const records = getPatientRecords(currentPatient.id);
  const filteredRecords = records.filter((r) => {
    if (filterRisk === "ALL") return true;
    return r.aiRiskLevel === filterRisk;
  });

  const handleOpenEdit = () => {
    setEditName(currentPatient.name);
    setEditAge(currentPatient.age);
    setEditGender(currentPatient.gender);
    setEditBloodType(currentPatient.bloodType || "O+");
    setEditCondition(currentPatient.condition || "");
    setEditAllergies(currentPatient.allergies || "");
    setEditEmergencyContact(currentPatient.emergencyContact || "");
    setIsEditingProfile(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (editName.trim().length < 2) {
      toast.error("Please enter a valid patient full name (at least 2 characters).");
      return;
    }
    const ageNum = Number(editAge);
    if (editAge === "" || !Number.isFinite(ageNum) || ageNum < 1 || ageNum > 125) {
      toast.error("Please enter a valid patient age between 1 and 125 years.");
      return;
    }

    updatePatientProfile(currentPatient.id, {
      name: editName.trim(),
      age: Math.round(ageNum),
      gender: editGender,
      bloodType: editBloodType,
      condition: editCondition.trim(),
      allergies: editAllergies.trim(),
      emergencyContact: editEmergencyContact.trim(),
    });

    toast.success("Patient profile details updated.");
    setIsEditingProfile(false);
  };

  const handleOpenEditAdvanced = () => {
    const a = currentPatient.assessmentData;
    const e = currentPatient.emergencyData;

    setAdvBPSystolic(a?.bloodPressureSystolic ?? "");
    setAdvBPDiastolic(a?.bloodPressureDiastolic ?? "");
    setAdvCholesterolTotal(a?.cholesterolTotal ?? "");
    setAdvCholesterolLdl(a?.cholesterolLdl ?? "");
    setAdvCholesterolHdl(a?.cholesterolHdl ?? "");
    setAdvCholesterolTriglycerides(a?.cholesterolTriglycerides ?? "");
    setAdvCholesterolUnit(a?.cholesterolUnit ?? "mg/dL");
    setAdvConditions((a?.medicalConditions || (currentPatient.condition ? [currentPatient.condition] : [])).join(", "));
    setAdvMedications(
      (a?.currentMedications?.map((m) => m.name) || currentPatient.medications || []).join(", ")
    );
    setAdvAllergies((a?.allergies || (currentPatient.allergies ? [currentPatient.allergies] : [])).join(", "));
    setAdvFamilyHistory((a?.familyHistory || []).join(", "));
    setAdvSmoking(a?.smokingStatus || "Never smoked");
    setAdvActivity(a?.physicalActivity || "Moderately active");
    setAdvSleep(a?.sleepDurationHours || 7);
    setAdvSymptoms((a?.symptoms || ["No current symptoms"]).join(", "));

    setAdvEmergencyName(e?.contactName || currentPatient.emergencyContact?.split(" - ")[0] || "");
    setAdvEmergencyRel(e?.relationship || "Family");
    setAdvEmergencyPhone(e?.contactNumber || currentPatient.emergencyContact?.split(" - ")[1] || "");
    setAdvEmergencyConsent(e?.consentGranted ?? true);

    setIsEditingAdvanced(true);
  };

  const handleSaveAdvanced = (e: React.FormEvent) => {
    e.preventDefault();

    const parsedMeds: MedicationItem[] = advMedications
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean)
      .map((name) => ({ name }));

    const parsedConditions = advConditions
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    const parsedFamily = advFamilyHistory
      .split(",")
      .map((f) => f.trim())
      .filter(Boolean);

    const parsedAllergies = advAllergies
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);

    const parsedSymptoms = advSymptoms
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const updatedAssessment: CardiacAssessmentData = {
      bloodPressureSystolic: advBPSystolic !== "" ? Number(advBPSystolic) : undefined,
      bloodPressureDiastolic: advBPDiastolic !== "" ? Number(advBPDiastolic) : undefined,
      bloodPressureUnknown: advBPSystolic === "" && advBPDiastolic === "",
      cholesterolTotal: advCholesterolTotal !== "" ? Number(advCholesterolTotal) : undefined,
      cholesterolLdl: advCholesterolLdl !== "" ? Number(advCholesterolLdl) : undefined,
      cholesterolHdl: advCholesterolHdl !== "" ? Number(advCholesterolHdl) : undefined,
      cholesterolTriglycerides: advCholesterolTriglycerides !== "" ? Number(advCholesterolTriglycerides) : undefined,
      cholesterolUnit: advCholesterolUnit,
      cholesterolUnknown: advCholesterolTotal === "",
      medicalConditions: parsedConditions.length > 0 ? parsedConditions : ["None reported"],
      currentMedications: parsedMeds,
      familyHistory: parsedFamily,
      allergies: parsedAllergies,
      smokingStatus: advSmoking,
      physicalActivity: advActivity,
      sleepDurationHours: advSleep,
      symptoms: parsedSymptoms.length > 0 ? parsedSymptoms : ["No acute symptoms"],
      privacyConsentGranted: advEmergencyConsent,
      completedAt: new Date().toISOString(),
    };

    const updatedEmergency: EmergencyContactData = {
      contactName: advEmergencyName.trim(),
      relationship: advEmergencyRel.trim() || "Spouse",
      countryCode: "+91",
      contactNumber: advEmergencyPhone.trim(),
      consentGranted: advEmergencyConsent,
    };

    saveHealthAssessment(
      currentPatient.id,
      {
        assessment: updatedAssessment,
        emergency: updatedEmergency,
      },
      true
    );

    updatePatientProfile(currentPatient.id, {
      condition: parsedConditions.join(", ") || currentPatient.condition,
      allergies: parsedAllergies.join(", ") || currentPatient.allergies,
      medications: parsedMeds.map((m) => m.name),
      emergencyContact: advEmergencyName.trim()
        ? `${advEmergencyName.trim()} (${advEmergencyRel.trim()}) - ${advEmergencyPhone.trim()}`
        : currentPatient.emergencyContact,
      hasCompletedAssessment: true,
    });

    toast.success("Advanced Monitoring details updated successfully!");
    setIsEditingAdvanced(false);
  };

  const handleAutoFillFromLiveSensors = () => {
    const hasBpm = Boolean(liveBpm && liveBpm > 30);
    const hasSpo2 = Boolean(liveSpo2 && liveSpo2 > 50);
    const hasTemp = Boolean(liveTemperature && liveTemperature > 30);

    if (!hasBpm && !hasSpo2 && !hasTemp) {
      toast.error("No live ESP32 sensor readings available. Connect hardware first or enter values manually.");
      return;
    }

    if (hasBpm && liveBpm) setRecordBpm(String(Math.round(liveBpm)));
    if (hasSpo2 && liveSpo2) setRecordSpo2(String(Math.round(liveSpo2)));
    if (hasTemp && liveTemperature) setRecordTemp(liveTemperature.toFixed(1));
    setRecordNotes((prev) =>
      prev.includes("Auto-synced from live ESP32")
        ? prev
        : prev
          ? `${prev} (Auto-synced from live ESP32 hardware session)`
          : "Auto-synced from live ESP32 hardware session"
    );
    toast.success("Synced live sensor readings from ESP32 telemetry.");
  };

  const handleCreateRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const bpmNum = Number(recordBpm);
    const spo2Num = Number(recordSpo2);
    const tempNum = Number(recordTemp);

    if (!recordBpm.trim() || !Number.isFinite(bpmNum) || bpmNum < 25 || bpmNum > 250) {
      toast.error("Please enter a physiologically valid Heart Rate between 25 and 250 BPM.");
      return;
    }
    if (!recordSpo2.trim() || !Number.isFinite(spo2Num) || spo2Num < 50 || spo2Num > 100) {
      toast.error("Please enter a valid SpO2 level between 50% and 100%.");
      return;
    }
    if (recordTemp.trim() && (!Number.isFinite(tempNum) || tempNum < 30 || tempNum > 45)) {
      toast.error("Please enter a valid Body Temperature between 30.0°C and 45.0°C.");
      return;
    }

    addTestRecord(currentPatient.id, {
      testType: recordTestType,
      bpm: Math.round(bpmNum),
      spo2: Math.round(spo2Num),
      temperature: recordTemp.trim() ? Number(tempNum.toFixed(1)) : undefined,
      bloodPressure: recordBP.trim() || undefined,
      ecgStatus: recordEcgStatus.trim() || "Unspecified Rhythm",
      aiRiskLevel: recordRiskLevel,
      aiDiagnosis: recordAiDiagnosis.trim() || undefined,
      notes: recordNotes.trim() || undefined,
      device: "ESP32 HEART Biosensor v2.0",
    });

    toast.success("New test record logged.");
    setIsAddingRecord(false);
    setRecordNotes("");
  };

  const assessment = currentPatient.assessmentData;
  const emergency = currentPatient.emergencyData;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 pb-24 sm:px-6 lg:px-8 space-y-8 animate-fade-in">
      {/* ── TOP PATIENT HERO BAR ─────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-sm">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          {/* Avatar and Info */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-primary text-3xl font-black text-primary-foreground shadow-sm">
              {currentPatient.name.charAt(0).toUpperCase()}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
                  {currentPatient.name}
                </h1>
                <span className="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary font-mono">
                  {currentPatient.id}
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                  {currentPatient.gender}
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                  Age: <strong className="text-foreground">{currentPatient.age}</strong>
                </span>
                {currentPatient.bloodType && (
                  <span className="rounded-full bg-status-critical-bg border border-status-critical-border text-status-critical px-2.5 py-0.5 text-xs font-semibold">
                    Blood: {currentPatient.bloodType}
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                Condition: <span className="text-foreground font-medium">{currentPatient.condition || "Routine Telemetry"}</span>
                {currentPatient.email && <> • {currentPatient.email}</>}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => handleSubgroupChange("advanced")}
              className={`h-10 inline-flex items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all shadow-xs ${
                activeSubgroup === "advanced"
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-secondary hover:bg-secondary-hover text-secondary-foreground"
              }`}
            >
              <Heart className="h-4 w-4" />
              <span>Advanced Monitoring</span>
            </button>

            <button
              type="button"
              onClick={handleOpenEdit}
              className="min-h-10 inline-flex items-center gap-2 rounded-xl border border-border bg-secondary hover:bg-secondary-hover px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-secondary-foreground shadow-xs transition-all"
            >
              <Edit3 className="h-4 w-4 text-primary shrink-0" />
              <span>Edit Details</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddingRecord(true)}
              className="h-10 inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-primary-hover px-4 text-sm font-semibold text-primary-foreground shadow-xs active:scale-95 transition-all"
            >
              <Plus className="h-4 w-4" />
              <span>Record New Test</span>
            </button>

            {/* Switch patient dropdown */}
            <Select
              value={currentPatient.id}
              onValueChange={(id) => switchPatient(id)}
            >
              <SelectTrigger
                aria-label="Switch Patient"
                className="h-10 w-[240px] rounded-xl border-input-border bg-input-bg text-xs font-medium text-foreground shadow-none hover:border-ring focus:ring-2 focus:ring-ring/20"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {patients.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    Switch: {p.name} ({p.id})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <button
              type="button"
              onClick={() => {
                logout();
                void navigate({ to: "/login" });
              }}
              className="h-10 inline-flex items-center gap-1.5 rounded-xl border border-status-critical-border bg-status-critical-bg px-3.5 text-xs font-semibold text-status-critical hover:bg-destructive hover:text-destructive-foreground transition-all"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Quick Vitals Summary Cards */}
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-border pt-6">
          <div className="rounded-2xl border border-border bg-surface-inset p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-mono">Total Tests</p>
            <p className="mt-1 text-2xl font-bold text-foreground">{records.length}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Stored in patient record</p>
          </div>

          <div className="rounded-2xl border border-border bg-surface-inset p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-mono">Mean Heart Rate</p>
            {(() => {
              const validBpm = records.filter((r) => typeof r.bpm === "number" && r.bpm > 0);
              return (
                <p className="mt-1 text-2xl font-bold text-signal-red">
                  {validBpm.length > 0
                    ? Math.round(validBpm.reduce((acc, r) => acc + r.bpm, 0) / validBpm.length)
                    : "--"}{" "}
                  <span className="text-xs font-normal text-muted-foreground">BPM</span>
                </p>
              );
            })()}
            <p className="text-[11px] text-muted-foreground mt-0.5">Across clinical sessions</p>
          </div>

          <div className="rounded-2xl border border-border bg-surface-inset p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-mono">Mean SpO₂</p>
            {(() => {
              const validSpo2 = records.filter((r) => typeof r.spo2 === "number" && r.spo2 >= 50);
              return (
                <p className="mt-1 text-2xl font-bold text-signal-ir">
                  {validSpo2.length > 0
                    ? (validSpo2.reduce((acc, r) => acc + r.spo2, 0) / validSpo2.length).toFixed(1)
                    : "--"}
                  %
                </p>
              );
            })()}
            <p className="text-[11px] text-muted-foreground mt-0.5">Blood oxygen saturation</p>
          </div>

          <div className="rounded-2xl border border-border bg-surface-inset p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-mono">Live Hardware</p>
            <div className="mt-1 flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${connectionState === "CONNECTED" ? "bg-status-ok animate-ping" : "bg-status-idle"}`} />
              <p className="text-base font-semibold text-foreground">
                {liveBpm ? `${Math.round(liveBpm)} BPM` : connectionState === "CONNECTED" ? "Receiving" : "Standby"}
              </p>
            </div>
            <Link
              to="/dashboard"
              className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5 mt-0.5 font-medium"
            >
              Open Live Dashboard <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>

      {/* ── SUBGROUP NAVIGATION BAR ────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 p-1 rounded-2xl bg-secondary border border-border w-full sm:w-auto">
          <button
            type="button"
            onClick={() => handleSubgroupChange("records")}
            className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-semibold transition-all ${
              activeSubgroup === "records"
                ? "bg-card text-foreground shadow-xs border border-border"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileText className="h-4 w-4 text-primary shrink-0" />
            <span>Past Records</span>
            <span className="rounded-full bg-primary/12 text-primary text-xs px-2 py-0.5 font-bold">
              {records.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSubgroupChange("advanced")}
            className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-semibold transition-all ${
              activeSubgroup === "advanced"
                ? "bg-card text-foreground shadow-xs border border-border"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Heart className="h-4 w-4 text-primary shrink-0" />
            <span>Advanced Monitoring</span>
            <span className="rounded-full bg-primary/12 text-primary text-xs px-2 py-0.5 font-bold">
              {currentPatient.hasCompletedAssessment ? "Active" : "Profile"}
            </span>
          </button>
        </div>

        {activeSubgroup === "records" ? (
          /* Filter Pills for Records */
          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 rounded-xl border border-border bg-card p-1">
            {["ALL", "Low", "Moderate", "High"].map((level) => (
              <button
                type="button"
                key={level}
                onClick={() => setFilterRisk(level)}
                className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-all ${
                  filterRisk === level
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {level === "ALL" ? "All Records" : `${level} Risk`}
              </button>
            ))}
          </div>
        ) : (
          /* Header action for Advanced Monitoring */
          <div className="flex items-center gap-3">
            {!isEditingAdvanced ? (
              <button
                onClick={handleOpenEditAdvanced}
                className="inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-primary-hover px-4 py-2.5 text-xs sm:text-sm font-semibold text-primary-foreground shadow-xs active:scale-95 transition-all"
              >
                <Edit3 className="h-4 w-4" />
                <span>Edit Advanced Details</span>
              </button>
            ) : (
              <button
                onClick={() => setIsEditingAdvanced(false)}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-secondary px-4 py-2.5 text-xs sm:text-sm font-semibold text-secondary-foreground hover:bg-secondary-hover transition-all"
              >
                <X className="h-4 w-4" />
                <span>Cancel Editing</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── SUBGROUP 1: PAST TESTING RECORDS ───────────────────────────── */}
      {activeSubgroup === "records" && (
        <div className="space-y-6 animate-fade-in">
          <LongitudinalTrajectoryPanel
            patientId={currentPatient.id}
            patientName={currentPatient.name}
          />
          {filteredRecords.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-card p-12 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-full bg-secondary flex items-center justify-center text-muted-foreground">
                <Calendar className="h-6 w-6" />
              </div>
              <h3 className="text-base font-semibold text-foreground">No Test Records Found</h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                There are no testing records matching your filter for this patient. Click "Record New Test" to log a clinical test.
              </p>
              <button
                onClick={() => setIsAddingRecord(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-primary-hover px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-all"
              >
                <Plus className="h-3.5 w-3.5" />
                Record First Test
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredRecords.map((record) => {
                const isHigh = record.aiRiskLevel === "High" || record.aiRiskLevel === "Critical";
                const isMod = record.aiRiskLevel === "Moderate";

                return (
                  <div
                    key={record.id}
                    className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm hover:shadow-md transition-all duration-200 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`h-10 w-10 rounded-xl flex items-center justify-center font-bold text-sm border ${
                            isHigh
                              ? "bg-status-critical-bg text-status-critical border-status-critical-border"
                              : isMod
                              ? "bg-status-warn-bg text-status-warn border-status-warn-border"
                              : "bg-status-ok-bg text-status-ok border-status-ok-border"
                          }`}
                        >
                          <Heart className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-foreground">{record.testType}</h3>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border shrink-0 ${
                                isHigh
                                  ? "bg-status-critical-bg text-status-critical border-status-critical-border"
                                  : isMod
                                  ? "bg-status-warn-bg text-status-warn border-status-warn-border"
                                  : "bg-status-ok-bg text-status-ok border-status-ok-border"
                              }`}
                            >
                              {record.aiRiskLevel || "Normal"} Risk
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                            <Clock className="h-3 w-3" />
                            <span>{new Date(record.timestamp).toLocaleString()}</span>
                            <span>•</span>
                            <span className="font-mono">{record.id}</span>
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setRecordToDelete(record)}
                        className="self-end sm:self-center p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                        title="Delete Record"
                        aria-label={`Delete ${record.testType} record ${record.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Vitals Pills in Record */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="rounded-xl border border-border bg-surface-inset p-3 flex items-center gap-3">
                        <Heart className="h-4 w-4 text-signal-red shrink-0" />
                        <div>
                          <span className="text-[10px] font-mono text-muted-foreground uppercase">Heart Rate</span>
                          <p className="text-sm font-bold text-foreground">{record.bpm} BPM</p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-border bg-surface-inset p-3 flex items-center gap-3">
                        <Droplets className="h-4 w-4 text-signal-ir shrink-0" />
                        <div>
                          <span className="text-[10px] font-mono text-muted-foreground uppercase">SpO₂ Level</span>
                          <p className="text-sm font-bold text-foreground">{record.spo2}%</p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-border bg-surface-inset p-3 flex items-center gap-3">
                        <Thermometer className="h-4 w-4 text-status-warn shrink-0" />
                        <div>
                          <span className="text-[10px] font-mono text-muted-foreground uppercase">Temperature</span>
                          <p className="text-sm font-bold text-foreground">
                            {record.temperature ? `${record.temperature}°C` : "36.6°C"}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-border bg-surface-inset p-3 flex items-center gap-3">
                        <Activity className="h-4 w-4 text-primary shrink-0" />
                        <div>
                          <span className="text-[10px] font-mono text-muted-foreground uppercase">Blood Pressure</span>
                          <p className="text-sm font-bold text-foreground">{record.bloodPressure || "120/80"}</p>
                        </div>
                      </div>
                    </div>

                    {/* AI Diagnosis and Details */}
                    <div className="rounded-xl border border-border bg-surface-inset p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-center gap-2 text-foreground font-semibold">
                        <Zap className="h-3.5 w-3.5 text-primary" />
                        <span>Rhythm & AI Analysis: {record.ecgStatus}</span>
                      </div>
                      {record.aiDiagnosis && (
                        <p className="text-muted-foreground leading-relaxed pl-5.5">
                          {record.aiDiagnosis}
                        </p>
                      )}
                      {record.notes && (
                        <p className="text-foreground/90 text-[11px] pt-1 pl-5.5 border-t border-border/40 mt-1">
                          <strong className="text-muted-foreground">Clinical Note:</strong> {record.notes}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── SUBGROUP 2: ADVANCED MONITORING ─────────────────────────────── */}
      {activeSubgroup === "advanced" && (
        <div className="space-y-6 animate-fade-in">
          {/* Header Overview Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Stethoscope className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">Advanced Monitoring & Clinical Baseline</h3>
                <p className="text-xs text-muted-foreground">
                  Stored cardiovascular baselines, lipid panels, prescription details, and live telemetry for {currentPatient.name}.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-status-ok-bg border border-status-ok-border px-3 py-1 text-xs font-semibold text-status-ok">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Baseline Stored</span>
              </span>
            </div>
          </div>

          {/* EDIT FORM (when isEditingAdvanced === true) */}
          {isEditingAdvanced ? (
            <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-md space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between pb-4 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-primary/12 text-primary flex items-center justify-center font-bold">
                    <Edit3 className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">Edit Advanced Monitoring Details</h3>
                    <p className="text-xs text-muted-foreground">
                      Update physiological baselines, active medications, risk factors and emergency contact.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingAdvanced(false)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveAdvanced} className="space-y-6">
                {/* 1. Blood Pressure & Lipids */}
                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-foreground flex items-center gap-2 border-b border-border pb-2">
                    <HeartPulse className="h-4 w-4 text-signal-red" />
                    <span>Clinical Baselines & Lipid Biomarkers</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Systolic BP (mmHg)</label>
                      <input
                        type="number"
                        placeholder="120"
                        value={advBPSystolic}
                        onChange={(e) => setAdvBPSystolic(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Diastolic BP (mmHg)</label>
                      <input
                        type="number"
                        placeholder="80"
                        value={advBPDiastolic}
                        onChange={(e) => setAdvBPDiastolic(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Total Cholesterol ({advCholesterolUnit})</label>
                      <input
                        type="number"
                        placeholder="180"
                        value={advCholesterolTotal}
                        onChange={(e) => setAdvCholesterolTotal(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">LDL Cholesterol ({advCholesterolUnit})</label>
                      <input
                        type="number"
                        placeholder="100"
                        value={advCholesterolLdl}
                        onChange={(e) => setAdvCholesterolLdl(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">HDL Cholesterol ({advCholesterolUnit})</label>
                      <input
                        type="number"
                        placeholder="50"
                        value={advCholesterolHdl}
                        onChange={(e) => setAdvCholesterolHdl(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Triglycerides ({advCholesterolUnit})</label>
                      <input
                        type="number"
                        placeholder="140"
                        value={advCholesterolTriglycerides}
                        onChange={(e) => setAdvCholesterolTriglycerides(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Lipid Unit</label>
                      <select
                        value={advCholesterolUnit}
                        onChange={(e) => setAdvCholesterolUnit(e.target.value as any)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      >
                        <option value="mg/dL">mg/dL</option>
                        <option value="mmol/L">mmol/L</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 2. Medical Conditions & Medications */}
                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-foreground flex items-center gap-2 border-b border-border pb-2">
                    <Pill className="h-4 w-4 text-status-warn" />
                    <span>Conditions, Medications & Allergies</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Diagnosed Conditions (comma-separated)</label>
                      <input
                        type="text"
                        placeholder="e.g. Hypertension, Post-Myocardial Infarction"
                        value={advConditions}
                        onChange={(e) => setAdvConditions(e.target.value)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Active Medications (comma-separated)</label>
                      <input
                        type="text"
                        placeholder="e.g. Metoprolol 50mg, Aspirin 81mg, Atorvastatin 20mg"
                        value={advMedications}
                        onChange={(e) => setAdvMedications(e.target.value)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Known Allergies (comma-separated)</label>
                      <input
                        type="text"
                        placeholder="e.g. Penicillin, Sulfa drugs"
                        value={advAllergies}
                        onChange={(e) => setAdvAllergies(e.target.value)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Family Cardiac History (comma-separated)</label>
                      <input
                        type="text"
                        placeholder="e.g. Father: Myocardial Infarction age 55"
                        value={advFamilyHistory}
                        onChange={(e) => setAdvFamilyHistory(e.target.value)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Lifestyle & Symptoms */}
                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-foreground flex items-center gap-2 border-b border-border pb-2">
                    <Activity className="h-4 w-4 text-status-ok" />
                    <span>Lifestyle & Monitored Symptoms</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Smoking Status</label>
                      <select
                        value={advSmoking}
                        onChange={(e) => setAdvSmoking(e.target.value as any)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      >
                        <option value="Never smoked">Never smoked</option>
                        <option value="Former smoker">Former smoker</option>
                        <option value="Current smoker">Current smoker</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Physical Activity Level</label>
                      <select
                        value={advActivity}
                        onChange={(e) => setAdvActivity(e.target.value as any)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      >
                        <option value="Sedentary">Sedentary</option>
                        <option value="Lightly active">Lightly active</option>
                        <option value="Moderately active">Moderately active</option>
                        <option value="Very active">Very active</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Sleep Duration (Hours/Night)</label>
                      <input
                        type="number"
                        min={1}
                        max={16}
                        step={0.5}
                        value={advSleep}
                        onChange={(e) => setAdvSleep(Number(e.target.value))}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Symptoms (comma-separated)</label>
                      <input
                        type="text"
                        placeholder="e.g. Mild palpitations, Dyspnea on exertion"
                        value={advSymptoms}
                        onChange={(e) => setAdvSymptoms(e.target.value)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Emergency Contact */}
                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-foreground flex items-center gap-2 border-b border-border pb-2">
                    <Phone className="h-4 w-4 text-status-info" />
                    <span>Emergency Contact & Consent</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Contact Person Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Linda Chen"
                        value={advEmergencyName}
                        onChange={(e) => setAdvEmergencyName(e.target.value)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Relationship</label>
                      <input
                        type="text"
                        placeholder="e.g. Spouse / Brother / Daughter"
                        value={advEmergencyRel}
                        onChange={(e) => setAdvEmergencyRel(e.target.value)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Contact Phone Number</label>
                      <input
                        type="text"
                        placeholder="e.g. +91 9876543211"
                        value={advEmergencyPhone}
                        onChange={(e) => setAdvEmergencyPhone(e.target.value)}
                        className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs text-muted-foreground cursor-pointer pt-2">
                    <input
                      type="checkbox"
                      checked={advEmergencyConsent}
                      onChange={(e) => setAdvEmergencyConsent(e.target.checked)}
                      className="rounded border-input-border text-primary focus:ring-ring accent-primary"
                    />
                    <span>I grant authorization for emergency notification and clinical telemetry review.</span>
                  </label>
                </div>

                {/* Form Buttons */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setIsEditingAdvanced(false)}
                    className="rounded-xl border border-border bg-secondary px-4 py-2.5 text-xs sm:text-sm font-semibold text-secondary-foreground hover:bg-secondary-hover"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-primary-hover px-6 py-2.5 text-xs sm:text-sm font-semibold text-primary-foreground shadow-xs active:scale-95 transition-all"
                  >
                    <Save className="h-4 w-4" />
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* VIEW MODE: 4 Comprehensive Structured Cards */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Card 1: Clinical Biomarkers & Vitals */}
              <div className="rounded-3xl border border-border bg-card p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-status-critical-bg text-status-critical">
                      <HeartPulse className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground">Blood Pressure & Lipid Profile</h4>
                      <p className="text-[11px] text-muted-foreground">Cardiovascular baseline metrics</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground">
                    Clinical Lab Standard
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-border bg-surface-inset p-3.5 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Blood Pressure</span>
                    <p className="text-xl font-bold text-foreground">
                      {assessment?.bloodPressureSystolic && assessment?.bloodPressureDiastolic ? (
                        <>
                          {assessment.bloodPressureSystolic}/{assessment.bloodPressureDiastolic}{" "}
                          <span className="text-xs font-normal text-muted-foreground">mmHg</span>
                        </>
                      ) : (
                        <span className="text-sm font-semibold text-muted-foreground">Not recorded</span>
                      )}
                    </p>
                    <span
                      className={`inline-block text-[10px] font-semibold rounded px-1.5 py-0.5 ${
                        assessment?.bloodPressureSystolic
                          ? "text-status-ok bg-status-ok-bg"
                          : "text-status-idle bg-status-idle-bg"
                      }`}
                    >
                      {assessment?.bloodPressureSystolic ? "Recorded" : "Not measured"}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-border bg-surface-inset p-3.5 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Total Cholesterol</span>
                    <p className="text-xl font-bold text-foreground">
                      {assessment?.cholesterolTotal ? (
                        <>
                          {assessment.cholesterolTotal}{" "}
                          <span className="text-xs font-normal text-muted-foreground">{assessment.cholesterolUnit || "mg/dL"}</span>
                        </>
                      ) : (
                        <span className="text-sm font-semibold text-muted-foreground">Not recorded</span>
                      )}
                    </p>
                    <span
                      className={`inline-block text-[10px] font-semibold rounded px-1.5 py-0.5 ${
                        assessment?.cholesterolTotal
                          ? "text-status-info bg-status-info-bg"
                          : "text-status-idle bg-status-idle-bg"
                      }`}
                    >
                      {assessment?.cholesterolTotal ? "Recorded Lab Value" : "Not measured"}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-border bg-surface-inset p-3.5 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">LDL / HDL Ratio</span>
                    <p className="text-base font-bold text-foreground">
                      {assessment?.cholesterolLdl || assessment?.cholesterolHdl ? (
                        <>
                          LDL: {assessment?.cholesterolLdl ?? "--"} • HDL: {assessment?.cholesterolHdl ?? "--"}
                        </>
                      ) : (
                        <span className="text-sm font-semibold text-muted-foreground">Not recorded</span>
                      )}
                    </p>
                    <span className="text-[10px] text-muted-foreground">Target LDL &lt; 100 mg/dL</span>
                  </div>

                  <div className="rounded-2xl border border-border bg-surface-inset p-3.5 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Triglycerides</span>
                    <p className="text-base font-bold text-foreground">
                      {assessment?.cholesterolTriglycerides ? (
                        <>
                          {assessment.cholesterolTriglycerides}{" "}
                          <span className="text-xs font-normal text-muted-foreground">{assessment.cholesterolUnit || "mg/dL"}</span>
                        </>
                      ) : (
                        <span className="text-sm font-semibold text-muted-foreground">Not recorded</span>
                      )}
                    </p>
                    <span
                      className={`inline-block text-[10px] font-semibold rounded px-1.5 py-0.5 ${
                        assessment?.cholesterolTriglycerides
                          ? "text-status-ok bg-status-ok-bg"
                          : "text-status-idle bg-status-idle-bg"
                      }`}
                    >
                      {assessment?.cholesterolTriglycerides ? "Recorded" : "Not measured"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 2: Diagnoses, Medications & Allergies */}
              <div className="rounded-3xl border border-border bg-card p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-status-warn-bg text-status-warn">
                      <Pill className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground">Conditions, Medications & Allergies</h4>
                      <p className="text-[11px] text-muted-foreground">Active pharmacotherapy & diagnoses</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground">
                    Active Chart
                  </span>
                </div>

                <div className="space-y-3.5 text-xs">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Diagnosed Conditions</span>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {(assessment?.medicalConditions && assessment.medicalConditions.length > 0
                        ? assessment.medicalConditions
                        : [currentPatient.condition || "Routine Telemetry"]
                      ).map((c) => (
                        <span
                          key={c}
                          className="rounded-lg bg-status-warn-bg border border-status-warn-border px-2.5 py-1 text-xs font-medium text-status-warn"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Active Prescriptions</span>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {(assessment?.currentMedications && assessment.currentMedications.length > 0
                        ? assessment.currentMedications.map((m) => m.name)
                        : currentPatient.medications || ["None recorded"]
                      ).map((med) => (
                        <span
                          key={med}
                          className="rounded-lg bg-primary/10 border border-primary/25 px-2.5 py-1 text-xs font-medium text-primary"
                        >
                          {med}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-border/40">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Known Allergies</span>
                      <p className="text-xs font-semibold text-foreground mt-0.5">
                        {currentPatient.allergies || assessment?.allergies?.join(", ") || "No known allergies"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Family Cardiac History</span>
                      <p className="text-xs font-semibold text-foreground mt-0.5">
                        {assessment?.familyHistory?.join(", ") || "None reported"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 3: Lifestyle & Preventive Factors */}
              <div className="rounded-3xl border border-border/80 bg-card/90 p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-border/50 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-status-ok-bg text-status-ok">
                      <Activity className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground">Lifestyle & Risk Factors</h4>
                      <p className="text-[11px] text-muted-foreground">Habits and physiological resilience</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                    Preventive Health
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl border border-border/50 bg-background/60 p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Smoking Status</span>
                    <p className="text-xs font-bold text-foreground">
                      {assessment?.smokingStatus || "Not recorded"}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border/50 bg-background/60 p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Physical Activity</span>
                    <p className="text-xs font-bold text-foreground">
                      {assessment?.physicalActivity || "Not recorded"}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border/50 bg-background/60 p-3 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Sleep Duration</span>
                    <p className="text-xs font-bold text-foreground">
                      {assessment?.sleepDurationHours ? `${assessment.sleepDurationHours} hrs / night` : "Not recorded"}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-border/50 bg-background/60 p-3.5 space-y-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Reported Clinical Symptoms</span>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {(assessment?.symptoms || ["No current symptoms"]).map((s) => (
                      <span key={s} className="rounded-md bg-muted px-2 py-0.5 text-xs text-foreground font-medium">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Card 4: Emergency Network & Hardware Telemetry Link */}
              <div className="rounded-3xl border border-border/80 bg-card/90 p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-border/50 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-status-info-bg text-status-info">
                      <Phone className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground">Emergency Contact & Wearable Link</h4>
                      <p className="text-[11px] text-muted-foreground">Caregiver network & live telemetry link</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-status-ok-bg border border-status-ok-border text-status-ok font-semibold">
                    HIPAA Protected
                  </span>
                </div>

                <div className="rounded-2xl border border-border/50 bg-background/60 p-3.5 space-y-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Primary Contact</span>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        {emergency?.contactName || currentPatient.emergencyContact?.split(" - ")[0] || "Not provided"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Relationship: {emergency?.relationship || "Not specified"}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-primary">
                      {emergency?.contactNumber || currentPatient.emergencyContact?.split(" - ")[1] || "--"}
                    </span>
                  </div>
                </div>

                {/* Direct Live Dashboard Gateway */}
                <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Zap className="h-4 w-4 text-primary" />
                      <h5 className="text-xs font-bold text-foreground">Live Telemetry Gateway</h5>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Stream live ECG, PPG waveforms, and arrhythmia reports directly.
                    </p>
                  </div>

                  <Link
                    to="/dashboard"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow hover:bg-primary/90 transition-all shrink-0"
                  >
                    <span>Open Dashboard</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── MODAL: EDIT PATIENT DETAILS (NAME, AGE, GENDER) ──────────── */}
      {isEditingProfile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Patient Profile"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-border bg-modal text-modal-foreground p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-primary/12 text-primary flex items-center justify-center font-bold">
                  <Edit3 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">Edit Patient Profile</h3>
                  <p className="text-xs text-muted-foreground">Update Name, Age, Gender and stored medical data</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Edit Patient Profile dialog"
                onClick={() => setIsEditingProfile(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              {/* Full Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Patient Full Name <span className="text-status-critical">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </div>

              {/* Age and Gender */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Age (Years) <span className="text-status-critical">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={125}
                    value={editAge}
                    onChange={(e) => setEditAge(e.target.value === "" ? "" : Number(e.target.value))}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Gender <span className="text-status-critical">*</span>
                  </label>
                  <select
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value as PatientGender)}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Intersex">Intersex</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              {/* Blood Type & Emergency Contact */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Blood Type</label>
                  <select
                    value={editBloodType}
                    onChange={(e) => setEditBloodType(e.target.value)}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  >
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="Unknown">Unknown</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Emergency Contact</label>
                  <input
                    type="text"
                    placeholder="e.g. Spouse / Phone"
                    value={editEmergencyContact}
                    onChange={(e) => setEditEmergencyContact(e.target.value)}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  />
                </div>
              </div>

              {/* Condition */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Cardiovascular Condition / Clinical Notes
                </label>
                <textarea
                  rows={2}
                  value={editCondition}
                  onChange={(e) => setEditCondition(e.target.value)}
                  className="w-full rounded-xl border border-input-border bg-input-bg p-3 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  className="rounded-xl border border-border bg-secondary px-4 py-2 text-xs font-semibold text-secondary-foreground hover:bg-secondary-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover px-5 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-all"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: RECORD NEW TEST ───────────────────────────────────── */}
      {isAddingRecord && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Log New Cardiac Test"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-border bg-modal text-modal-foreground p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-primary/12 text-primary flex items-center justify-center font-bold">
                  <Plus className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">Log New Cardiac Test</h3>
                  <p className="text-xs text-muted-foreground">Add to {currentPatient.name}'s test history</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Log New Cardiac Test dialog"
                onClick={() => setIsAddingRecord(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Auto-Fill from ESP32 */}
            <div className="mt-4 rounded-xl border border-primary/30 bg-primary/10 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-primary shrink-0" />
                <span className="text-xs text-foreground font-medium">
                  ESP32 Live Feed: {liveBpm ? `${Math.round(liveBpm)} BPM` : "-- BPM"} • {liveSpo2 ? `${Math.round(liveSpo2)}% SpO₂` : "--%"}
                </span>
              </div>
              <button
                type="button"
                onClick={handleAutoFillFromLiveSensors}
                className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow hover:bg-primary/90 transition-all shrink-0"
              >
                Auto-Fill Sensors
              </button>
            </div>

            <form onSubmit={handleCreateRecord} className="mt-5 space-y-4">
              {/* Test Type */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Test Type</label>
                <select
                  value={recordTestType}
                  onChange={(e) => setRecordTestType(e.target.value as any)}
                  className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                >
                  <option value="ECG Monitoring">ECG Monitoring (Lead-I / 12-Lead)</option>
                  <option value="PPG & Vitals">PPG & Vitals (Heart Rate + SpO₂)</option>
                  <option value="AI Arrhythmia Screening">AI Arrhythmia Screening</option>
                  <option value="Comprehensive Cardiac Panel">Comprehensive Cardiac Panel</option>
                </select>
              </div>

              {/* Vitals row */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="record-bpm-input" className="text-xs font-semibold text-foreground">
                    Heart Rate (BPM) <span className="text-status-critical">*</span>
                  </label>
                  <input
                    id="record-bpm-input"
                    type="number"
                    required
                    min={25}
                    max={250}
                    value={recordBpm}
                    onChange={(e) => setRecordBpm(e.target.value)}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="record-spo2-input" className="text-xs font-semibold text-foreground">
                    SpO₂ Oxygen (%) <span className="text-status-critical">*</span>
                  </label>
                  <input
                    id="record-spo2-input"
                    type="number"
                    required
                    min={50}
                    max={100}
                    value={recordSpo2}
                    onChange={(e) => setRecordSpo2(e.target.value)}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="record-temp-input" className="text-xs font-semibold text-foreground">
                    Temperature (°C)
                  </label>
                  <input
                    id="record-temp-input"
                    type="number"
                    min={30}
                    max={45}
                    step="0.1"
                    value={recordTemp}
                    onChange={(e) => setRecordTemp(e.target.value)}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Blood Pressure</label>
                  <input
                    type="text"
                    placeholder="120/80 mmHg"
                    value={recordBP}
                    onChange={(e) => setRecordBP(e.target.value)}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  />
                </div>
              </div>

              {/* Rhythm & Risk */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">ECG Rhythm</label>
                  <input
                    type="text"
                    value={recordEcgStatus}
                    onChange={(e) => setRecordEcgStatus(e.target.value)}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Risk Rating</label>
                  <select
                    value={recordRiskLevel}
                    onChange={(e) => setRecordRiskLevel(e.target.value as RiskLevel)}
                    className="w-full rounded-xl border border-input-border bg-input-bg px-3.5 py-2 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                  >
                    <option value="Low">Low Risk</option>
                    <option value="Moderate">Moderate Risk</option>
                    <option value="High">High Risk</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Session Notes</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Patient rested 5 mins beforehand. Clean waveform signal."
                  value={recordNotes}
                  onChange={(e) => setRecordNotes(e.target.value)}
                  className="w-full rounded-xl border border-input-border bg-input-bg p-3 text-sm text-foreground focus:border-input-focus focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsAddingRecord(false)}
                  className="rounded-xl border border-border bg-secondary px-4 py-2 text-xs font-semibold text-secondary-foreground hover:bg-secondary-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover px-5 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-all"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Test Record</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ── MODAL: CONFIRM RECORD DELETION ───────────────────────────── */}
      {recordToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-record-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-border bg-modal text-modal-foreground p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-status-critical-bg border border-status-critical-border text-status-critical">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 id="delete-record-title" className="text-base font-bold text-foreground">
                  Delete Cardiac Test Record?
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Are you sure you want to permanently remove{" "}
                  <strong className="text-foreground">{recordToDelete.testType}</strong> ({recordToDelete.id}) from{" "}
                  {currentPatient.name}&apos;s record history? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setRecordToDelete(null)}
                className="rounded-xl border border-border bg-secondary px-4 py-2 text-xs font-semibold text-secondary-foreground hover:bg-secondary-hover"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTestRecord(currentPatient.id, recordToDelete.id);
                  toast.success(`Deleted record ${recordToDelete.id}`);
                  setRecordToDelete(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-destructive px-4 py-2 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Record</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
