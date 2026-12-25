import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/pages/LoginPage";

export type LoginModeSearch = "login" | "register" | "forgot";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { mode?: LoginModeSearch } => {
    const mode = search["mode"];
    if (mode === "login" || mode === "register" || mode === "forgot") {
      return { mode };
    }
    return {};
  },
  head: () => ({
    meta: [
      { title: "HEART — Patient Login" },
      { property: "og:title", content: "HEART — Patient Login" },
      {
        name: "description",
        content: "HEART: Patient login and clinical history access.",
      },
    ],
  }),
  component: LoginPage,
});
