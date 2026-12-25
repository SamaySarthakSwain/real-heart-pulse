import { createFileRoute } from "@tanstack/react-router";
import { PatientProfilePage } from "@/pages/PatientProfilePage";

export type PatientTabSearch = "overview" | "records" | "advanced";

export const Route = createFileRoute("/patient")({
  validateSearch: (search: Record<string, unknown>): { tab?: PatientTabSearch } => {
    const raw = search["tab"];
    if (raw === "overview" || raw === "records" || raw === "advanced") {
      return { tab: raw };
    }
    return {};
  },
  head: () => ({
    meta: [
      { title: "HEART — Patient Records & Clinical History" },
      { property: "og:title", content: "HEART — Patient Records" },
      {
        name: "description",
        content: "HEART: Patient telemetry records, personal medical profile, and historical testing logs.",
      },
    ],
  }),
  component: PatientProfilePage,
});
