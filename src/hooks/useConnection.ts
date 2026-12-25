import { useShallow } from "zustand/react/shallow";
import { useSensorStore } from "@/store/sensorStore";

export function useConnection() {
  return useSensorStore(
    useShallow((s) => ({
      connectionState: s.connectionState,
      dataState: s.dataState,
      deviceName: s.deviceName,
      transportType: s.transportType,
      lastError: s.lastError,
    })),
  );
}
