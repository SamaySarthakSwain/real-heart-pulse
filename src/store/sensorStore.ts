import { create } from "zustand";
import { RingBuffer } from "@/utils/buffers";
import type { ClinicalSynthesisResult } from "@/types/gemini";
import {
  DEFAULT_PARSER_OPTIONS,
  inferFingerPresence,
  parseLine,
  type ParserOptions,
} from "@/services/parser/packetParser";
import { validatePacket } from "@/services/validation/sensorValidator";
import { SerialTransport, isWebSerialSupported } from "@/services/serial/serialTransport";
import { WebSocketTransport } from "@/services/websocket/websocketTransport";
import type {
  ConnectionState,
  DataState,
  SensorPacket,
  TelemetryErrorCategory,
  TelemetryErrorEvent,
  Transport,
  TransportType,
} from "@/types/sensor";

export interface RawLogEntry {
  id: number;
  receivedAt: number;
  raw: string;
  format: string;
  packet?: SensorPacket | undefined;
  valid: boolean;
  errors: string[];
}

export interface SessionRow {
  t: number;
  ecg?: number | undefined;
  ppgIR?: number | undefined;
  ppgRed?: number | undefined;
  bpm?: number | undefined;
  spo2?: number | undefined;
  signalQuality?: number | undefined;
  temperature?: number | undefined;
  accelX?: number | undefined;
  accelY?: number | undefined;
  accelZ?: number | undefined;
  gyroX?: number | undefined;
  gyroY?: number | undefined;
  gyroZ?: number | undefined;
}

export interface Settings {
  transportType: TransportType;
  baudRate: number;
  websocketUrl: string;
  timeWindowSeconds: number;
  ecgBufferSize: number;
  ppgBufferSize: number;
  vitalsBufferSize: number;
  rawConsoleEnabled: boolean;
  parser: ParserOptions;
}

export const DEFAULT_SETTINGS: Settings = {
  transportType: "serial",
  baudRate: 115200,
  websocketUrl: "",
  timeWindowSeconds: 6,
  ecgBufferSize: 5000,
  ppgBufferSize: 2500,
  vitalsBufferSize: 300,
  rawConsoleEnabled: true,
  parser: { ...DEFAULT_PARSER_OPTIONS },
};

/** Waveform data lives outside React state — charts read it in requestAnimationFrame. */
export const buffers = {
  ecg: new RingBuffer(DEFAULT_SETTINGS.ecgBufferSize),
  ppgIR: new RingBuffer(DEFAULT_SETTINGS.ppgBufferSize),
  ppgRed: new RingBuffer(DEFAULT_SETTINGS.ppgBufferSize),
  ppgIRRaw: new RingBuffer(DEFAULT_SETTINGS.ppgBufferSize),
  ppgRedRaw: new RingBuffer(DEFAULT_SETTINGS.ppgBufferSize),
  ppgWave: new RingBuffer(DEFAULT_SETTINGS.ppgBufferSize),
  bpm: new RingBuffer(DEFAULT_SETTINGS.vitalsBufferSize),
  spo2: new RingBuffer(DEFAULT_SETTINGS.vitalsBufferSize),
  temperature: new RingBuffer(DEFAULT_SETTINGS.vitalsBufferSize),
  motion: new RingBuffer(DEFAULT_SETTINGS.vitalsBufferSize),
};

export const sessionRows: SessionRow[] = [];
const MAX_SESSION_ROWS = 100_000;
const MAX_RAW_LOG = 100;
const MAX_ERROR_LOG = 50;

interface Counters {
  packetsReceived: number;
  packetsProcessed: number;
  packetsRejected: number;
  malformedPacketCount: number;
  validationErrorCount: number;
  ecgSamples: number;
  ppgSamples: number;
  bpmUpdates: number;
  spo2Updates: number;
  temperatureUpdates: number;
  imuUpdates: number;
}

export interface SensorState extends Counters {
  settings: Settings;
  connectionState: ConnectionState;
  connectionDetail: string | null;
  transportType: TransportType;
  deviceName: string | null;
  lastError: string | null;
  lastErrorCategory: TelemetryErrorCategory | null;
  errorLog: TelemetryErrorEvent[];
  dataState: DataState;
  lastPacketTime: number | null;
  connectedAt: number | null;
  bytesReceived: number;
  lastValidPacket: SensorPacket | null;
  latencyMs: number | null;
  packetsPerSecond: number;
  ecgSampleRate: number;
  ppgSampleRate: number;
  bpm: number | null;
  spo2: number | null;
  ecgCurrent: number | null;
  ppgIRCurrent: number | null;
  ppgRedCurrent: number | null;
  ppgIRRaw: number | null;
  ppgRedRaw: number | null;
  fingerPresent: boolean;
  ecgLeadOff: boolean;
  signalQuality: number | null;
  temperature: number | null;
  accel: { x: number; y: number; z: number } | null;
  gyro: { x: number; y: number; z: number } | null;
  motionMagnitude: number | null;
  lastEcgTime: number | null;
  lastPpgTime: number | null;
  lastBpmTime: number | null;
  lastSpo2Time: number | null;
  lastTemperatureTime: number | null;
  lastImuTime: number | null;
  rawLog: RawLogEntry[];
  paused: boolean;
  recording: boolean;
  recordingStartedAt: number | null;
  recordedRows: number;

  // AI & SQI Diagnostics Telemetry
  gradcamAttribution: number[] | null;
  aiPrimaryDiagnosis: string | null;
  aiConfidence: number | null;
  aiDetailedAnalysis: any[] | null;
  sqiScore: number | null;
  sqiStatus: string | null;
  enableAiVision: boolean;
  toggleAiVision: () => void;
  setAiDiagnosisResult: (data: any) => void;
  geminiSynthesis: ClinicalSynthesisResult | null;
  setGeminiSynthesis: (synthesis: ClinicalSynthesisResult | null) => void;

  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  wakeSerial: () => Promise<void>;
  ingestLine: (line: string) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setPaused: (paused: boolean) => void;
  clearWaveforms: () => void;
  startSession: () => void;
  stopSession: () => void;
  clearSession: () => void;
  clearRawLog: () => void;
  clearErrorLog: () => void;
  recordError: (
    category: TelemetryErrorCategory,
    message: string,
    recoverable?: boolean,
  ) => void;
  resetStats: () => void;
}

const emptyCounters: Counters = {
  packetsReceived: 0,
  packetsProcessed: 0,
  packetsRejected: 0,
  malformedPacketCount: 0,
  validationErrorCount: 0,
  ecgSamples: 0,
  ppgSamples: 0,
  bpmUpdates: 0,
  spo2Updates: 0,
  temperatureUpdates: 0,
  imuUpdates: 0,
};

export const FINGER_OFF_DEBOUNCE_MS = 8000;

let transport: Transport | null = null;
let connectInFlight: Promise<void> | null = null;
let rawId = 0;
let errId = 0;
let sessionCapWarned = false;
let lastValidOpticalTime = 0;
const lastCategoryLogAt = new Map<TelemetryErrorCategory, number>();
const recentPacketTimes: number[] = [];
const recentEcgTimes: number[] = [];
const recentPpgTimes: number[] = [];

function buildErrorEvent(
  category: TelemetryErrorCategory,
  message: string,
  recoverable = true,
): TelemetryErrorEvent {
  return {
    id: ++errId,
    timestamp: Date.now(),
    category,
    message,
    recoverable,
  };
}

function rate(times: number[], now: number) {
  while (times.length > 0 && now - (times[0] as number) > 1000) times.shift();
  return times.length;
}

export const useSensorStore = create<SensorState>((set, get) => ({
  ...emptyCounters,
  settings: { ...DEFAULT_SETTINGS },
  connectionState: "DISCONNECTED",
  connectionDetail: null,
  transportType: "serial",
  deviceName: null,
  lastError: null,
  lastErrorCategory: null,
  errorLog: [],
  dataState: "NO_DATA",
  lastPacketTime: null,
  lastValidPacket: null,
  latencyMs: null,
  connectedAt: null,
  bytesReceived: 0,
  packetsPerSecond: 0,
  ecgSampleRate: 0,
  ppgSampleRate: 0,
  bpm: null,
  spo2: null,
  ecgCurrent: null,
  ppgIRCurrent: null,
  ppgRedCurrent: null,
  ppgIRRaw: null,
  ppgRedRaw: null,
  fingerPresent: false,
  ecgLeadOff: true,
  signalQuality: null,
  temperature: null,
  accel: null,
  gyro: null,
  motionMagnitude: null,
  lastEcgTime: null,
  lastPpgTime: null,
  lastBpmTime: null,
  lastSpo2Time: null,
  lastTemperatureTime: null,
  lastImuTime: null,
  rawLog: [],
  paused: false,
  recording: false,
  recordingStartedAt: null,
  recordedRows: 0,

  // AI & SQI Diagnostics Telemetry
  gradcamAttribution: null,
  aiPrimaryDiagnosis: null,
  aiConfidence: null,
  aiDetailedAnalysis: null,
  sqiScore: null,
  sqiStatus: null,
  enableAiVision: true,
  toggleAiVision: () => set((s) => ({ enableAiVision: !s.enableAiVision })),
  geminiSynthesis: null,
  setGeminiSynthesis: (synthesis: ClinicalSynthesisResult | null) =>
    set({ geminiSynthesis: synthesis }),
  setAiDiagnosisResult: (data: any) =>
    set({
      aiPrimaryDiagnosis: data?.primary_diagnosis ?? null,
      aiConfidence: data?.primary_confidence ?? data?.confidence ?? null,
      aiDetailedAnalysis: data?.detailed_analysis ?? null,
      gradcamAttribution: data?.gradcam_1d_attribution ?? null,
      sqiScore: data?.sqi_assessment?.overall_sqi ?? null,
      sqiStatus: data?.sqi_assessment?.decision ?? null,
    }),

  recordError: (category, message, recoverable = true) => {
    const now = Date.now();
    const lastAt = lastCategoryLogAt.get(category) ?? 0;
    // Throttle noisy categories (parse/validation) to avoid UI flooding
    if (
      (category === "SERIAL_PARSE_ERROR" || category === "INVALID_SENSOR_DATA") &&
      now - lastAt < 3000
    ) {
      return;
    }
    lastCategoryLogAt.set(category, now);
    const evt = buildErrorEvent(category, message, recoverable);
    set((s) => ({
      lastError: message,
      lastErrorCategory: category,
      errorLog: [evt, ...s.errorLog].slice(0, MAX_ERROR_LOG),
    }));
  },

  clearErrorLog: () => set({ errorLog: [], lastError: null, lastErrorCategory: null }),

  connect: async () => {
    if (connectInFlight) return connectInFlight;
    if (transport?.isConnected() || get().connectionState === "CONNECTING") return;

    const run = async () => {
      if (transport) {
        try {
          await transport.disconnect();
        } catch {
          /* ignore */
        }
        transport = null;
      }

      const { settings } = get();
      const events = {
        onData: (line: string) => get().ingestLine(line),
        onBytes: (count: number) =>
          set((s) => ({ bytesReceived: s.bytesReceived + count })),
        onError: (message: string, category: TelemetryErrorCategory = "SERIAL_CONNECTION_ERROR") =>
          get().recordError(category, message, category !== "SERIAL_CONNECTION_ERROR"),
        onConnectionChange: (state: ConnectionState, detail?: string) => {
          if (state === "DISCONNECTED" || state === "ERROR") {
            lastValidOpticalTime = 0;
            // Atomic hard stop: no stale values are carried forward after a drop.
            set({
              connectionState: state,
              connectionDetail: detail ?? null,
              deviceName: null,
              connectedAt: null,
              dataState: "NO_DATA",
              bpm: null,
              spo2: null,
              ecgCurrent: null,
              ppgIRCurrent: null,
              ppgRedCurrent: null,
              ppgIRRaw: null,
              ppgRedRaw: null,
              fingerPresent: false,
              ecgLeadOff: true,
              signalQuality: null,
              temperature: null,
              accel: null,
              gyro: null,
              motionMagnitude: null,
              packetsPerSecond: 0,
              ecgSampleRate: 0,
              ppgSampleRate: 0,
              latencyMs: null,
            });
          } else {
            set((s) => ({
              connectionState: state,
              connectionDetail: detail ?? null,
              deviceName: transport?.deviceName() ?? null,
              connectedAt: state === "CONNECTED" ? Date.now() : s.connectedAt,
              bytesReceived: state === "CONNECTING" ? 0 : s.bytesReceived,
              paused: state === "CONNECTED" ? false : s.paused,
            }));
          }
        },
      };

      if (settings.transportType === "serial") {
        if (!isWebSerialSupported()) {
          get().recordError(
            "SERIAL_CONNECTION_ERROR",
            "Web Serial is not supported by this browser. Please use a supported Chromium-based browser such as Google Chrome or Microsoft Edge on desktop.",
            false,
          );
          set({ connectionState: "ERROR" });
          return;
        }
        transport = new SerialTransport(events, { baudRate: settings.baudRate });
      } else {
        transport = new WebSocketTransport(events, settings.websocketUrl);
      }
      set({
        lastError: null,
        lastErrorCategory: null,
        transportType: settings.transportType,
        paused: false,
        bytesReceived: 0,
      });
      await transport.connect();
    };

    connectInFlight = run().finally(() => {
      connectInFlight = null;
    });
    return connectInFlight;
  },

  disconnect: async () => {
    const active = transport;
    transport = null;
    try {
      await active?.disconnect();
    } catch {
      /* ignore teardown errors */
    }
  },

  wakeSerial: async () => {
    try {
      await transport?.wake?.();
    } catch {
      /* ignore */
    }
  },

  ingestLine: (line: string) => {
    const state = get();
    if (state.paused) return;
    const now = Date.now();
    const result = parseLine(line, state.settings.parser);
    // Firmware emits 0 sentinels when finger is off or LM35/HR/SpO2 is warming up;
    // treat exact 0 for those fields as "unset" before validation so counters aren't flooded.
    const normalizedForValidation = result.packet ? { ...result.packet } : undefined;
    let strippedZeroSentinel = false;
    if (normalizedForValidation) {
      if (normalizedForValidation.bpm === 0) {
        delete normalizedForValidation.bpm;
        strippedZeroSentinel = true;
      }
      if (normalizedForValidation.spo2 === 0) {
        delete normalizedForValidation.spo2;
        strippedZeroSentinel = true;
      }
      if (normalizedForValidation.temperature === 0) {
        delete normalizedForValidation.temperature;
        strippedZeroSentinel = true;
      }
    }
    const remainingKeys = normalizedForValidation
      ? Object.keys(normalizedForValidation).filter((k) => k !== "timestamp")
      : [];
    // If a packet only contained valid 0-sentinels (sensor warming up / finger off),
    // count it as received heartbeat instead of spamming "Packet contained no usable measurements".
    if (strippedZeroSentinel && remainingKeys.length === 0) {
      set({
        packetsReceived: state.packetsReceived + 1,
        lastPacketTime: now,
        dataState: "RECEIVING",
        latencyMs: state.lastPacketTime ? now - state.lastPacketTime : null,
      });
      return;
    }

    const validation = normalizedForValidation
      ? validatePacket(normalizedForValidation)
      : { ok: false, errors: [result.error ?? "Unparseable line"], packet: undefined };

    const patch: Partial<SensorState> = {
      packetsReceived: state.packetsReceived + 1,
      lastPacketTime: now,
      dataState: "RECEIVING",
      latencyMs: state.lastPacketTime ? now - state.lastPacketTime : null,
    };

    if (state.settings.rawConsoleEnabled) {
      const entry: RawLogEntry = {
        id: rawId++,
        receivedAt: now,
        raw: result.raw,
        format: result.format,
        packet: validation.packet,
        valid: validation.ok,
        errors: validation.errors,
      };
      patch.rawLog = [entry, ...state.rawLog].slice(0, MAX_RAW_LOG);
    }

    if (!validation.ok || !validation.packet) {
      patch.packetsRejected = state.packetsRejected + 1;
      if (!result.packet) {
        patch.malformedPacketCount = state.malformedPacketCount + 1;
      } else {
        patch.validationErrorCount = state.validationErrorCount + 1;
        get().recordError(
          "INVALID_SENSOR_DATA",
          validation.errors[0] ?? "Rejected invalid sensor packet",
          true,
        );
      }
      set(patch);
      return;
    }

    const packet = validation.packet;
    patch.packetsProcessed = state.packetsProcessed + 1;
    patch.lastValidPacket = packet;
    // Clear stale transient parse/validation banners automatically once valid data flows
    if (
      state.lastError &&
      (state.lastErrorCategory === "INVALID_SENSOR_DATA" ||
        state.lastErrorCategory === "SERIAL_PARSE_ERROR")
    ) {
      patch.lastError = null;
      patch.lastErrorCategory = null;
    }
    if (validation.errors.length > 0) {
      patch.validationErrorCount = state.validationErrorCount + validation.errors.length;
    }

    recentPacketTimes.push(now);
    patch.packetsPerSecond = rate(recentPacketTimes, now);

    // -----------------------------------------------------------------
    // Physical contact verification: Finger detection & Leads-off gating
    // -----------------------------------------------------------------
    // Always store raw optical levels & diagnostic ring buffers (never marked LIVE unless gated)
    if (packet.ppgIR !== undefined) {
      patch.ppgIRRaw = packet.ppgIR;
      if (packet.ppgIR > 0) buffers.ppgIRRaw.push(packet.ppgIR, now);
    }
    if (packet.ppgRed !== undefined) {
      patch.ppgRedRaw = packet.ppgRed;
      if (packet.ppgRed > 0) buffers.ppgRedRaw.push(packet.ppgRed, now);
    }

    // Require BOTH IR and RED channels to exceed the contact threshold when
    // present, preventing false positives from ambient light/bleed (e.g. IR=7, RED=1587).
    // Once contact is established, apply a 2.5s debounce so brief finger shifts or
    // single-sample sensor glitches do NOT flash "NO FINGER" or blank the live graphs.
    const hasOpticalFields =
      packet.fingerPresent !== undefined ||
      packet.ppgIR !== undefined ||
      packet.ppgRed !== undefined;
    const hasOpticalSignal = packet.ppgIR !== undefined || packet.ppgRed !== undefined;
    const inferredFinger = inferFingerPresence(packet.ppgIR, packet.ppgRed);
    const opticalContactOk = inferredFinger !== false;
    // When optical channels (IR/RED) are present, real measured light reflection is the
    // source of truth so a stale/swapped firmware Finger:0 flag can never drop live readings
    // (e.g. raw IR 4141 · RED 179154).
    const rawHasFinger = hasOpticalFields
      ? hasOpticalSignal && inferredFinger !== undefined
        ? inferredFinger
        : (packet.fingerPresent ?? false)
      : state.fingerPresent;

    let hasFinger = rawHasFinger;
    if (rawHasFinger) {
      lastValidOpticalTime = now;
    } else if (state.fingerPresent && now - lastValidOpticalTime < FINGER_OFF_DEBOUNCE_MS) {
      // Hold contact state smoothly during brief glitch/repositioning window
      hasFinger = true;
    }

    patch.fingerPresent = hasFinger;

    // Only update ecgLeadOff when the packet actually carries ECG/LeadsOff fields
    const hasEcgFields = packet.ecgLeadOff !== undefined || packet.ecg !== undefined;
    const isLeadsOff = hasEcgFields
      ? packet.ecgLeadOff !== undefined
        ? packet.ecgLeadOff
        : (packet.ecg === undefined || packet.ecg === 0)
      : state.ecgLeadOff;

    patch.ecgLeadOff = isLeadsOff;

    // ECG: gatekeep against leads-off (only act on packets that carry ECG data)
    if (hasEcgFields) {
      if (!isLeadsOff && packet.ecg !== undefined && packet.ecg > 0) {
        buffers.ecg.push(packet.ecg, now);
        recentEcgTimes.push(now);
        patch.ecgCurrent = packet.ecg;
        patch.ecgSamples = state.ecgSamples + 1;
        patch.ecgSampleRate = rate(recentEcgTimes, now);
        patch.lastEcgTime = now;
      } else {
        patch.ecgCurrent = null;
        if (isLeadsOff) {
          patch.lastEcgTime = null;
        }
      }
    }

    // PPG (MAX30102): push only verified contact samples; hold display smoothly during debounce
    if (rawHasFinger && opticalContactOk) {
      if (packet.ppgIR !== undefined && packet.ppgIR > 0) {
        buffers.ppgIR.push(packet.ppgIR, now);
        recentPpgTimes.push(now);
        patch.ppgIRCurrent = packet.ppgIR;
        patch.ppgSamples = state.ppgSamples + 1;
        patch.ppgSampleRate = rate(recentPpgTimes, now);
        patch.lastPpgTime = now;
      }

      if (packet.ppgRed !== undefined && packet.ppgRed > 0) {
        buffers.ppgRed.push(packet.ppgRed, now);
        patch.ppgRedCurrent = packet.ppgRed;
        if (packet.ppgIR === undefined || packet.ppgIR === 0) {
          recentPpgTimes.push(now);
          patch.ppgSamples = state.ppgSamples + 1;
          patch.ppgSampleRate = rate(recentPpgTimes, now);
          patch.lastPpgTime = now;
        }
      }
      if (packet.ppgWave !== undefined) {
        buffers.ppgWave.push(packet.ppgWave, now);
      }
    } else if (!hasFinger) {
      patch.ppgIRCurrent = null;
      patch.ppgRedCurrent = null;
      patch.lastPpgTime = null;
    }

    // Vitals (BPM & SpO2): only valid when finger is placed
    if (hasFinger && packet.bpm !== undefined && packet.bpm >= 20) {
      buffers.bpm.push(packet.bpm, now);
      patch.bpm = packet.bpm;
      patch.bpmUpdates = state.bpmUpdates + 1;
      patch.lastBpmTime = now;
    } else if (!hasFinger) {
      patch.bpm = null;
      patch.lastBpmTime = null;
    }

    if (hasFinger && packet.spo2 !== undefined && packet.spo2 >= 50) {
      buffers.spo2.push(packet.spo2, now);
      patch.spo2 = packet.spo2;
      patch.spo2Updates = state.spo2Updates + 1;
      patch.lastSpo2Time = now;
    } else if (!hasFinger) {
      patch.spo2 = null;
      patch.lastSpo2Time = null;
    }
    if (packet.signalQuality !== undefined) patch.signalQuality = packet.signalQuality;

    if (packet.temperature !== undefined) {
      buffers.temperature.push(packet.temperature, now);
      patch.temperature = packet.temperature;
      patch.temperatureUpdates = state.temperatureUpdates + 1;
      patch.lastTemperatureTime = now;
    }

    if (packet.accelX !== undefined || packet.accelY !== undefined || packet.accelZ !== undefined) {
      const x = packet.accelX ?? state.accel?.x ?? 0;
      const y = packet.accelY ?? state.accel?.y ?? 0;
      const z = packet.accelZ ?? state.accel?.z ?? 0;
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      buffers.motion.push(magnitude, now);
      patch.accel = { x, y, z };
      patch.motionMagnitude = magnitude;
      patch.imuUpdates = state.imuUpdates + 1;
      patch.lastImuTime = now;
    }
    if (packet.gyroX !== undefined || packet.gyroY !== undefined || packet.gyroZ !== undefined) {
      patch.gyro = {
        x: packet.gyroX ?? state.gyro?.x ?? 0,
        y: packet.gyroY ?? state.gyro?.y ?? 0,
        z: packet.gyroZ ?? state.gyro?.z ?? 0,
      };
      if (patch.imuUpdates === undefined) patch.imuUpdates = state.imuUpdates + 1;
      patch.lastImuTime = now;
    }

    if (state.recording) {
      if (sessionRows.length < MAX_SESSION_ROWS) {
        sessionRows.push({
          t: packet.timestamp ?? now,
          ecg: packet.ecg,
          ppgIR: packet.ppgIR,
          ppgRed: packet.ppgRed,
          bpm: packet.bpm,
          spo2: packet.spo2,
          signalQuality: packet.signalQuality,
          temperature: packet.temperature,
          accelX: packet.accelX,
          accelY: packet.accelY,
          accelZ: packet.accelZ,
          gyroX: packet.gyroX,
          gyroY: packet.gyroY,
          gyroZ: packet.gyroZ,
        });
        patch.recordedRows = sessionRows.length;
      } else if (!sessionCapWarned) {
        sessionCapWarned = true;
        get().recordError(
          "MEMORY_OR_PERFORMANCE_WARNING",
          `Session recording reached the ${MAX_SESSION_ROWS.toLocaleString()}-row memory safety limit.`,
          true,
        );
      }
    }

    set(patch);
  },

  setSettings: (patch) => {
    const settings = {
      ...get().settings,
      ...patch,
      parser: { ...get().settings.parser, ...(patch.parser ?? {}) },
    };
    if (patch.ecgBufferSize) buffers.ecg.resize(patch.ecgBufferSize);
    if (patch.ppgBufferSize) {
      buffers.ppgIR.resize(patch.ppgBufferSize);
      buffers.ppgRed.resize(patch.ppgBufferSize);
      buffers.ppgIRRaw.resize(patch.ppgBufferSize);
      buffers.ppgRedRaw.resize(patch.ppgBufferSize);
      buffers.ppgWave.resize(patch.ppgBufferSize);
    }
    if (patch.vitalsBufferSize) {
      buffers.bpm.resize(patch.vitalsBufferSize);
      buffers.spo2.resize(patch.vitalsBufferSize);
      buffers.temperature.resize(patch.vitalsBufferSize);
      buffers.motion.resize(patch.vitalsBufferSize);
    }
    set({ settings });
  },

  setPaused: (paused) => set({ paused }),

  clearWaveforms: () => {
    lastValidOpticalTime = 0;
    Object.values(buffers).forEach((b) => b.clear());
    set({ ecgCurrent: null, ppgIRCurrent: null, ppgRedCurrent: null, ppgIRRaw: null, ppgRedRaw: null });
  },

  startSession: () => {
    sessionRows.length = 0;
    sessionCapWarned = false;
    set({ recording: true, recordingStartedAt: Date.now(), recordedRows: 0 });
  },

  stopSession: () => set({ recording: false }),

  clearSession: () => {
    sessionRows.length = 0;
    set({ recordedRows: 0, recordingStartedAt: null });
  },

  clearRawLog: () => set({ rawLog: [] }),

  resetStats: () => set({ ...emptyCounters }),
}));

/** Marks the stream stale when no packet has arrived recently. */
if (typeof window !== "undefined") {
  const staleCheckId = window.setInterval(() => {
    const s = useSensorStore.getState();
    if (s.connectionState !== "CONNECTED") return;
    if (!s.lastPacketTime) return;
    const age = Date.now() - s.lastPacketTime;
    if (age > 2000 && s.dataState !== "STALE") useSensorStore.setState({ dataState: "STALE" });
  }, 500);

  if (import.meta.hot) {
    import.meta.hot.dispose(() => window.clearInterval(staleCheckId));
  }
}
