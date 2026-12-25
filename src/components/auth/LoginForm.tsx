import React, { useState } from "react";
import { User, AlertCircle, Loader2, ArrowRight, ShieldCheck, KeyRound } from "lucide-react";
import { PasswordInput } from "./PasswordInput";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { usePatientStore } from "@/store/patientStore";

interface LoginFormProps {
  onNavigateToRegister: () => void;
  onNavigateToForgot: () => void;
  onSuccess: () => void;
}

export function LoginForm({
  onNavigateToRegister,
  onNavigateToForgot,
  onSuccess,
}: LoginFormProps) {
  const authenticatePatient = usePatientStore((s) => s.authenticatePatient);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string | undefined;
    password?: string | undefined;
  }>({});

  const validate = (): boolean => {
    const errors: { identifier?: string; password?: string } = {};
    if (!identifier.trim()) {
      errors.identifier = "Please enter your email, username, or patient ID.";
    }
    if (!password) {
      errors.password = "Please enter your password.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!validate()) return;

    setIsLoading(true);
    try {
      const res = await authenticatePatient({
        identifier: identifier.trim(),
        password,
        rememberMe,
      });

      if (res.success) {
        onSuccess();
      } else {
        setErrorMessage(
          res.error || "Invalid credentials. Please verify your identifier and password."
        );
      }
    } catch (err) {
      setErrorMessage("Authentication failed due to a network or server error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {/* Top Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-alert-error-border bg-alert-error-bg p-3.5 text-xs text-alert-error animate-in fade-in duration-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">
            <span className="font-semibold block">Authentication Issue</span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {/* ── Official Google Auth Authentication (Fast 1-Click Access) ── */}
      <div className="space-y-3 pt-1">
        <GoogleSignInButton
          onSuccess={onSuccess}
          mode="signin"
          disabled={isLoading}
        />

        <div className="relative my-3.5 flex items-center justify-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-border" />
          </div>
          <div className="relative bg-card px-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Or sign in with email & password
          </div>
        </div>
      </div>

      {/* Field 1: Identifier */}
      <div className="space-y-1.5">
        <label
          htmlFor="auth-identifier"
          className="block text-xs font-semibold text-foreground"
        >
          Email, Username, or Patient ID
        </label>
        <div className="relative flex items-center">
          <div className="absolute left-3.5 flex items-center pointer-events-none text-muted-foreground">
            <User className="h-4 w-4" />
          </div>
          <input
            id="auth-identifier"
            type="text"
            name="username"
            autoComplete="username"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (fieldErrors.identifier) {
                setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
              }
            }}
            placeholder="Enter your email, username, or patient ID"
            disabled={isLoading}
            className={`w-full rounded-xl border ${
              fieldErrors.identifier
                ? "border-destructive focus:border-destructive focus:ring-destructive/20"
                : "border-input-border focus:border-input-focus focus:ring-ring/20"
            } bg-input-bg py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-input-placeholder focus:outline-none focus:ring-2 transition-all disabled:opacity-60`}
          />
        </div>
        {fieldErrors.identifier && (
          <p className="text-[11px] font-medium text-status-critical mt-1">
            {fieldErrors.identifier}
          </p>
        )}
      </div>

      {/* Field 2: Password */}
      <div className="space-y-1.5">
        <PasswordInput
          id="auth-password"
          name="password"
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }
          }}
          placeholder="Enter your password"
          error={fieldErrors.password}
          disabled={isLoading}
        />
      </div>

      {/* Remember Me & Forgot Password */}
      <div className="flex items-center justify-between text-xs pt-0.5">
        <label className="flex items-center gap-2 cursor-pointer select-none text-foreground">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            disabled={isLoading}
            className="h-4 w-4 rounded border-input-border text-primary focus:ring-ring focus:ring-offset-0 transition-colors accent-primary"
          />
          <span className="font-medium text-muted-foreground">Remember me</span>
        </label>

        <button
          type="button"
          onClick={onNavigateToForgot}
          disabled={isLoading}
          className="font-semibold text-primary hover:underline transition-colors focus:outline-none focus:underline"
        >
          Forgot Password?
        </button>
      </div>

      {/* Primary Sign In Button */}
      <div className="pt-2">
        <button
          type="submit"
          disabled={isLoading}
          className="group relative w-full flex items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary-hover py-3 px-4 text-sm font-semibold text-primary-foreground shadow-sm active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Verifying Credentials...</span>
            </>
          ) : (
            <>
              <span>Sign In</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </div>

      {/* Discreet Demo Account Helper for testing convenience */}
      <div className="rounded-xl border border-border bg-surface-inset p-2.5 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-1.5 font-medium text-foreground mb-0.5">
          <KeyRound className="h-3 w-3 text-primary" />
          <span>Quick Clinic Demo Credentials:</span>
        </div>
        <p className="leading-relaxed">
          Identifier: <code className="font-mono text-foreground bg-card px-1 py-0.5 rounded border border-border">PT-10492</code> or <code className="font-mono text-foreground bg-card px-1 py-0.5 rounded border border-border">robert.chen</code> • Password: <code className="font-mono text-foreground bg-card px-1 py-0.5 rounded border border-border">Heart@2026</code>
        </p>
      </div>

      {/* Registration Option */}
      <div className="pt-2 text-center text-xs text-muted-foreground border-t border-border">
        <span>Don't have an account? </span>
        <button
          type="button"
          onClick={onNavigateToRegister}
          disabled={isLoading}
          className="font-semibold text-primary hover:underline transition-colors focus:outline-none focus:underline"
        >
          Create an Account
        </button>
      </div>
    </form>
  );
}
