import { createFileRoute } from "@tanstack/react-router";
import { HealthAssessmentPage } from "@/pages/HealthAssessmentPage";

export const Route = createFileRoute("/assessment")({
  head: () => ({
    meta: [
      { title: "HEART — Clinical Health Assessment" },
      { property: "og:title", content: "HEART — Clinical Health Assessment" },
      {
        name: "description",
        content:
          "HEART: Comprehensive patient intake wizard and clinical health risk assessment.",
      },
    ],
  }),
  component: HealthAssessmentPage,
});
