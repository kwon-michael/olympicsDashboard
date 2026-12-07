"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AUTH_INPUT, AuthField, AuthScreen } from "@/components/v2/auth-screen";
import { Notice, PixelButton, PixelInput } from "@/components/v2/ui";

export default function SetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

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

    router.push("/setup-profile");
  };

  return (
    <AuthScreen
      kicker="STEP 1 OF 2"
      title="CREATE A PASSWORD"
      footer="You'll add your name next."
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <AuthField label="PASSWORD" htmlFor="password">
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
        <AuthField label="CONFIRM PASSWORD" htmlFor="confirmPassword">
          <PixelInput
            className={AUTH_INPUT}
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </AuthField>

        {error && <Notice>{error}</Notice>}

        <PixelButton type="submit" size="lg" loading={loading} className="w-full">
          SET PASSWORD &gt;
        </PixelButton>
      </form>
    </AuthScreen>
  );
}
