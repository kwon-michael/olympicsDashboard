"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { resendConfirmation } from "@/lib/supabase/confirm-email";
import { AUTH_INPUT, AuthField, AuthScreen } from "@/components/v2/auth-screen";
import { LoadingBlock, Notice, PixelButton, PixelInput } from "@/components/v2/ui";

function SignupForm() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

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

    const res = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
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

    // The account waits for the link in the confirmation email.
    setSentTo(email.trim().toLowerCase());
    setLoading(false);
  };

  if (sentTo) return <CheckEmail email={sentTo} />;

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
        <div className="grid grid-cols-2 gap-3">
          <AuthField label="FIRST NAME" htmlFor="firstName">
            <PixelInput
              className={AUTH_INPUT}
              id="firstName"
              autoComplete="given-name"
              maxLength={40}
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
              maxLength={40}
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

/** After sign-up: the account waits for the link in the email. */
function CheckEmail({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const resend = async () => {
    setState("sending");
    setError("");
    const problem = await resendConfirmation(email);
    if (problem) setError(problem);
    setState(problem ? "idle" : "sent");
  };
  return (
    <AuthScreen
      kicker="ALMOST THERE"
      title="CHECK YOUR EMAIL"
      footer={
        <>
          Confirmed?{" "}
          <Link href="/login" className="font-pixel text-[11px] text-signal hover:text-signal-bright">
            SIGN IN &gt;
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        <p className="text-sm leading-relaxed text-bone">
          We sent a link to <span className="text-signal">{email}</span>. Click it to confirm your email, then sign in.
          Can&apos;t find it? Check your spam.
        </p>
        {error && <Notice>{error}</Notice>}
        {state === "sent" && <Notice tone="info">Sent again.</Notice>}
        <PixelButton variant="ghost" loading={state === "sending"} className="w-full" onClick={resend}>
          SEND IT AGAIN
        </PixelButton>
      </div>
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
