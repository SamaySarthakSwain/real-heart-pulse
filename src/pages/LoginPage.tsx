import React, { useState, useEffect } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { usePatientStore } from "@/store/patientStore";

export type AuthMode = "login" | "register" | "forgot";

export function LoginPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/login" });
  const mode: AuthMode = search.mode ?? "login";

  const handleModeChange = (newMode: AuthMode) => {
    void navigate({
      to: "/login",
      search: newMode === "login" ? {} : { mode: newMode },
      replace: true,
    });
  };

  const handleLoginSuccess = () => {
    const patient = usePatientStore.getState().getCurrentPatient();
    if (patient && !patient.hasCompletedAssessment) {
      toast.info(`Welcome, ${patient.name}!`, {
        description: "Please complete your initial Patient Profile & Health Assessment before entering the dashboard.",
      });
      void navigate({ to: "/assessment" });
    } else {
      toast.success(`Welcome back, ${patient?.name || "Patient"}!`, {
        description: "Secure session verified. Opening your real-time cardiac dashboard...",
      });
      void navigate({ to: "/dashboard" });
    }
  };

  const handleRegisterSuccess = () => {
    toast.success("Account created successfully!", {
      description: `Welcome to HEART Health Hub. Let's complete your Patient Profile & Health Assessment.`,
    });
    void navigate({ to: "/assessment" });
  };

  // Dynamic titles and subtitles per mode
  const modeMetadata = {
    login: {
      title: "Welcome Back",
      subtitle: "Sign in to access your heart health dashboard.",
    },
    register: {
      title: "Create Patient Account",
      subtitle: "Register to begin continuous cardiac monitoring and telemetry.",
    },
    forgot: {
      title: "Reset Your Password",
      subtitle: "Enter the email address associated with your account.",
    },
  }[mode];

  return (
    <AuthLayout
      mode={mode}
      title={modeMetadata.title}
      subtitle={modeMetadata.subtitle}
    >
      {mode === "login" && (
        <LoginForm
          onNavigateToRegister={() => handleModeChange("register")}
          onNavigateToForgot={() => handleModeChange("forgot")}
          onSuccess={handleLoginSuccess}
        />
      )}

      {mode === "register" && (
        <RegisterForm
          onNavigateToLogin={() => handleModeChange("login")}
          onSuccess={handleRegisterSuccess}
        />
      )}

      {mode === "forgot" && (
        <ForgotPasswordForm
          onNavigateToLogin={() => handleModeChange("login")}
        />
      )}
    </AuthLayout>
  );
}
