import React, { useState } from "react";
import { Mail, CheckCircle2, AlertCircle, Loader2, ArrowLeft, Send } from "lucide-react";
import { validateEmail } from "@/services/auth/authService";
import { usePatientStore } from "@/store/patientStore";

interface ForgotPasswordFormProps {
  onNavigateToLogin: () => void;
}

export function ForgotPasswordForm({ onNavigateToLogin }: ForgotPasswordFormProps) {
  const requestPasswordReset = usePatientStore((s) => s.requestPasswordReset);

  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);

    const err = validateEmail(email);
    if (err) {
      setEmailError(err);
      return;
    }

    setIsLoading(true);
    try {
      const res = await requestPasswordReset(email.trim());
      setIsSuccess(true);
      setSuccessMessage(
        res.message ||
          "If an account exists with this email address, password reset instructions have been sent. Please check your inbox and spam folder."
      );
    } catch {
      setEmailError("Unable to process password reset at this moment. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {isSuccess ? (
        <div className="space-y-5 text-center animate-in fade-in zoom-in-95 duration-200">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-status-ok-bg text-status-ok border border-status-ok-border">
            <CheckCircle2 className="h-7 w-7" />
          </div>

          <div className="space-y-2">
            <h3 className="text-base font-bold text-foreground">
              Reset Request Dispatched
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed px-2">
              {successMessage}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface-inset p-3 text-left text-[11px] text-muted-foreground space-y-1">
            <span className="font-semibold text-foreground block">
              Security Notice:
            </span>
            <span>
              For your health data protection, reset tokens expire after 30 minutes. If you do not see the email, check your spam or junk folder.
            </span>
          </div>

          <button
            type="button"
            onClick={onNavigateToLogin}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-secondary hover:bg-secondary-hover py-2.5 text-xs font-semibold text-secondary-foreground transition-all shadow-xs"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return to Sign In</span>
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="forgot-email"
              className="block text-xs font-semibold text-foreground"
            >
              Email Address
            </label>
            <div className="relative flex items-center">
              <div className="absolute left-3.5 flex items-center pointer-events-none text-muted-foreground">
                <Mail className="h-4 w-4" />
              </div>
              <input
                id="forgot-email"
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                placeholder="Enter your registered email address"
                disabled={isLoading}
                className={`w-full rounded-xl border ${
                  emailError
                    ? "border-destructive focus:border-destructive focus:ring-destructive/20"
                    : "border-input-border focus:border-input-focus focus:ring-ring/20"
                } bg-input-bg py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-input-placeholder focus:outline-none focus:ring-2 transition-all disabled:opacity-60`}
              />
            </div>
            {emailError && (
              <p className="text-[11px] font-medium text-status-critical mt-1">
                {emailError}
              </p>
            )}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="group relative w-full flex items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary-hover py-3 px-4 text-sm font-semibold text-primary-foreground shadow-sm active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Processing Request...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Send Reset Link</span>
                </>
              )}
            </button>
          </div>

          <div className="pt-2 text-center text-xs text-muted-foreground border-t border-border">
            <button
              type="button"
              onClick={onNavigateToLogin}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-primary transition-colors focus:outline-none focus:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Sign In</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
