/**
 * Normalized sensor packet. Every field is optional on purpose:
 * a packet only carries what the firmware actually printed.
 * Missing field === no data. Never fill in a substitute value.
 */
export interface SensorPacket {
  timestamp?: number;
  ecg?: number;
  ecgLeadOff?: boolean;
  fingerPresent?: boolean;
  ppgIR?: number;
  ppgRed?: number;
  ppgWave?: number;
  bpm?: number;
  spo2?: number;
  signalQuality?: number;
  beat?: boolean;
  threshold?: number;
  /** LM35 body/skin temperature in degrees Celsius. */
  temperature?: number;
  /** On-die sensor chip temperature (BMI323 / MAX30102), kept separate from LM35 body temperature. */
  chipTemperature?: number;
  /** BMI323 accelerometer, g. */
  accelX?: number;
  accelY?: number;
  accelZ?: number;
  /** BMI323 gyroscope, degrees per second. */
  gyroX?: number;
  gyroY?: number;
  gyroZ?: number;
}

export type PacketFormat = "json" | "csv" | "labeled" | "keyvalue" | "unknown";

export interface ParseResult {
  raw: string;
  format: PacketFormat;
  packet?: SensorPacket;
  error?: string;
}

export interface ValidationResult {
  ok: boolean;
  packet?: SensorPacket;
  errors: string[];
}

export type ConnectionState = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR";

export type DataState = "NO_DATA" | "RECEIVING" | "STALE";

export type TransportType = "serial" | "websocket";

export type TelemetryErrorCategory =
  | "SERIAL_CONNECTION_ERROR"
  | "SERIAL_DISCONNECTED"
  | "SERIAL_PARSE_ERROR"
  | "SENSOR_INITIALIZATION_ERROR"
  | "PPG_SENSOR_ERROR"
  | "ECG_SENSOR_ERROR"
  | "INVALID_SENSOR_DATA"
  | "SIGNAL_QUALITY_ERROR"
  | "GRAPH_RENDER_ERROR"
  | "DATA_PROCESSING_ERROR"
  | "MONITORING_TIMEOUT"
  | "MEMORY_OR_PERFORMANCE_WARNING";

export interface TelemetryErrorEvent {
  id: number;
  timestamp: number;
  category: TelemetryErrorCategory;
  message: string;
  recoverable: boolean;
}

export interface TransportEvents {
  onData: (line: string) => void;
  onBytes?: (byteCount: number) => void;
  onError: (message: string, category?: TelemetryErrorCategory) => void;
  onConnectionChange: (state: ConnectionState, detail?: string) => void;
}

export interface Transport {
  readonly type: TransportType;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  wake?(): Promise<void>;
  isConnected(): boolean;
  deviceName(): string | null;
}
