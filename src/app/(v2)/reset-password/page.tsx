"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AUTH_INPUT, AuthField, AuthScreen } from "@/components/v2/auth-screen";
import { Notice, PixelButton, PixelInput } from "@/components/v2/ui";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({
      password,
    });

    if (updateError) {
      setError(updateError.message);
      setLoading(false);
      return;
    }

    // Sign out so user re-authenticates with new password
    await supabase.auth.signOut();
    setSuccess(true);
  };

  return (
    <AuthScreen kicker="RESET PASSWORD" title={success ? "PASSWORD UPDATED" : "NEW PASSWORD"}>
      {success ? (
        <div className="space-y-6 text-center">
          <p className="text-base leading-relaxed text-dust">
            Your password has been reset. Sign in with your new password.
          </p>
          <PixelButton size="lg" onClick={() => router.push("/login")} className="w-full">
            GO TO SIGN IN &gt;
          </PixelButton>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <AuthField label="NEW PASSWORD" htmlFor="password">
            <PixelInput
              className={AUTH_INPUT}
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              required
            />
          </AuthField>
          <AuthField label="CONFIRM NEW PASSWORD" htmlFor="confirmPassword">
            <PixelInput
              className={AUTH_INPUT}
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </AuthField>

          {error && <Notice>{error}</Notice>}

          <PixelButton type="submit" size="lg" loading={loading} className="w-full">
            RESET PASSWORD &gt;
          </PixelButton>
        </form>
      )}
    </AuthScreen>
  );
}
