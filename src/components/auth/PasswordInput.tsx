import React, { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";

interface PasswordInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string | undefined;
  error?: string | undefined;
  hint?: string | undefined;
  id: string;
}

export function PasswordInput({
  label,
  error,
  hint,
  id,
  className = "",
  ...props
}: PasswordInputProps) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <div className="flex items-center justify-between">
          <label htmlFor={id} className="text-xs font-semibold text-foreground">
            {label}
          </label>
          {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
        </div>
      )}

      <div className="relative flex items-center">
        <div className="absolute left-3.5 flex items-center pointer-events-none text-muted-foreground">
          <Lock className="h-4 w-4" />
        </div>

        <input
          id={id}
          type={showPassword ? "text" : "password"}
          className={`w-full rounded-xl border ${
            error
              ? "border-destructive focus:border-destructive focus:ring-destructive/20"
              : "border-input-border focus:border-input-focus focus:ring-ring/20"
          } bg-input-bg py-2.5 pl-10 pr-11 text-sm text-foreground placeholder:text-input-placeholder focus:outline-none focus:ring-2 transition-all ${className}`}
          {...props}
        />

        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          className="absolute right-3 p-1 rounded-lg text-muted-foreground hover:text-foreground transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={showPassword ? "Hide password" : "Show password"}
          tabIndex={0}
        >
          {showPassword ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {error && (
        <p className="text-[11px] font-medium text-status-critical mt-1 animate-in fade-in duration-200">
          {error}
        </p>
      )}
    </div>
  );
}
