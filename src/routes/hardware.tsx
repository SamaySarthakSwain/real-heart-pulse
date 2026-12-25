import { createFileRoute } from "@tanstack/react-router";
import { HardwareSetup } from "@/pages/HardwareSetup";

export type HardwareTabSearch = "hardware" | "firmware" | "diagnostics";

export const Route = createFileRoute("/hardware")({
  validateSearch: (search: Record<string, unknown>): { tab?: HardwareTabSearch } => {
    const tab = search["tab"];
    if (tab === "hardware" || tab === "firmware" || tab === "diagnostics") {
      return { tab };
    }
    return {};
  },
  head: () => ({
    meta: [
      { title: "HEART — Device Hub" },
      {
        name: "description",
        content:
          "HEART: Complete ESP32 Device Hub: hardware wiring diagrams, pin mappings, C++ Arduino firmware sketch, connection wizard, and live sensor stream diagnostics.",
      },
      { property: "og:title", content: "HEART — Device Hub" },
      {
        property: "og:description",
        content: "Unified ESP32 Device Hub for sensor wiring, firmware sketch flashing, and live telemetry diagnostics.",
      },
    ],
  }),
  component: HardwareSetup,
});
