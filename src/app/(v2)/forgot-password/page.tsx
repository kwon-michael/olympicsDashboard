"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AUTH_INPUT, AuthField, AuthScreen } from "@/components/v2/auth-screen";
import { Notice, PixelButton, PixelInput } from "@/components/v2/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?redirect=/reset-password`,
    });

    if (error) {
      setError(error.message);
    } else {
      setSent(true);
    }
    setLoading(false);
  };

  return (
    <AuthScreen
      kicker="FORGOT PASSWORD"
      title={sent ? "CHECK YOUR EMAIL" : "RESET IT"}
      footer={
        <Link href="/login" className="font-pixel text-[11px] text-signal hover:text-signal-bright">
          &lt; BACK TO SIGN IN
        </Link>
      }
    >
      {sent ? (
        <div className="space-y-6 text-center">
          <p className="text-base leading-relaxed text-dust">
            We sent a reset link to <span className="text-bone">{email}</span>.
            Open it to choose a new password.
          </p>
          <PixelButton variant="outline" onClick={() => setSent(false)}>
            USE A DIFFERENT EMAIL
          </PixelButton>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <p className="text-sm leading-relaxed text-dust">
            Enter your email and we&apos;ll send you a link to reset your password.
          </p>
          <AuthField label="EMAIL" htmlFor="email">
            <PixelInput
              className={AUTH_INPUT}
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </AuthField>

          {error && <Notice>{error}</Notice>}

          <PixelButton type="submit" size="lg" loading={loading} className="w-full">
            SEND LINK &gt;
          </PixelButton>
        </form>
      )}
    </AuthScreen>
  );
}
