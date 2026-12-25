import React, { useState } from "react";
import { GoogleIcon } from "./GoogleIcon";
import { GoogleAccountChooserModal } from "./GoogleAccountChooserModal";
import { soundFx } from "@/services/audio/soundFx";

interface GoogleSignInButtonProps {
  onSuccess: () => void;
  mode?: "signin" | "signup";
  className?: string;
  disabled?: boolean;
}

export function GoogleSignInButton({
  onSuccess,
  mode = "signin",
  className = "",
  disabled = false,
}: GoogleSignInButtonProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const label = mode === "signup" ? "Sign up with Google" : "Sign in with Google";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          soundFx.playSatisfyingPop();
          setIsModalOpen(true);
        }}
        disabled={disabled}
        aria-label={label}
        className={`group relative w-full flex items-center justify-center gap-3 rounded-xl border border-input-border bg-card-elevated py-2.5 px-4 text-sm font-medium text-foreground shadow-xs hover:bg-secondary hover:border-border-strong active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
      >
        <GoogleIcon className="h-4 w-4 shrink-0" />
        <span className="font-semibold text-xs sm:text-sm tracking-tight">{label}</span>
      </button>

      {/* Account Chooser Modal Dialog */}
      <GoogleAccountChooserModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={onSuccess}
        mode={mode}
      />
    </>
  );
}
