"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useAppStore } from "@/lib/store";
import { landingPath } from "@/lib/auth";
import { AUTH_INPUT, AuthField, AuthScreen } from "@/components/v2/auth-screen";
import { LoadingBlock, Notice, PixelButton, PixelInput } from "@/components/v2/ui";
import { logActivity } from "@/lib/audit";

function SignupForm() {
  const { setUser } = useAppStore();
  const [code, setCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();

    if (!trimmedFirst || !trimmedLast) {
      setError("First and last name are required.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    // Create the account server-side (the access code decides admin vs captain).
    const res = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        code,
        firstName: trimmedFirst,
        lastName: trimmedLast,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Could not create your account.");
      setLoading(false);
      return;
    }

    // Account exists and is confirmed — sign in immediately.
    const supabase = createClient();
    const { data: signInData, error: signInError } =
      await supabase.auth.signInWithPassword({ email, password });

    if (signInError || !signInData.user) {
      // Account was created; fall back to the login page.
      window.location.assign("/login");
      return;
    }

    const { data: profile } = await supabase
      .from("users")
      .select("*")
      .eq("id", signInData.user.id)
      .single();

    if (profile) setUser(profile);
    logActivity(supabase, "sign_up", { method: "access_code" });

    // Land straight on the right page — the account is created complete, so no
    // profile-setup step. Full navigation so middleware sees the freshly-set
    // auth cookies (see the note in login/page.tsx).
    window.location.assign(landingPath(profile?.role));
  };

  return (
    <AuthScreen
      kicker="NEW PLAYER"
      title="CREATE ACCOUNT"
      wide
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-pixel text-[11px] text-signal hover:text-signal-bright">
            SIGN IN &gt;
          </Link>
        </>
      }
    >
      <form onSubmit={handleSignup} className="space-y-6">
        <p className="text-sm leading-relaxed text-dust">
          For admins and team captains. Enter the access code you were given.
        </p>
        <AuthField label="ACCESS CODE" htmlFor="code">
          <PixelInput
            className={AUTH_INPUT}
            id="code"
            type="password"
            autoComplete="off"
            placeholder="Access code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </AuthField>
        <div className="grid grid-cols-2 gap-3">
          <AuthField label="FIRST NAME" htmlFor="firstName">
            <PixelInput
              className={AUTH_INPUT}
              id="firstName"
              autoComplete="given-name"
              placeholder="First"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
            />
          </AuthField>
          <AuthField label="LAST NAME" htmlFor="lastName">
            <PixelInput
              className={AUTH_INPUT}
              id="lastName"
              autoComplete="family-name"
              placeholder="Last"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
            />
          </AuthField>
        </div>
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
        <AuthField label="PASSWORD" htmlFor="password">
          <PixelInput
            className={AUTH_INPUT}
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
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
          INSERT COIN &gt;
        </PixelButton>
      </form>
    </AuthScreen>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <SignupForm />
    </Suspense>
  );
}
