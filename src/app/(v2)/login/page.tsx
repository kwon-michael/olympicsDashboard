"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { canSignIn, landingPath, safeRedirect } from "@/lib/auth";
import { resendConfirmation } from "@/lib/supabase/confirm-email";
import { useAppStore } from "@/lib/store";
import { AUTH_INPUT, AuthField, AuthScreen } from "@/components/v2/auth-screen";
import { LoadingBlock, Notice, PixelButton, PixelInput } from "@/components/v2/ui";
import { logActivity } from "@/lib/audit";

function LoginForm() {
  const searchParams = useSearchParams();
  const redirectParam = safeRedirect(searchParams.get("redirect"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(
    searchParams.get("error") === "not_admin"
      ? "This account isn't authorized to sign in."
      : ""
  );
  const { setUser } = useAppStore();
  const confirmed = searchParams.get("confirmed") === "1";
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resent, setResent] = useState(false);

  // The confirmation link lands here with tokens (or an error) after the #.
  // Signing in is by password, so drop them from the address bar. An expired
  // link shows up at sign-in instead, with the button to send a new one.
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  const resend = async () => {
    setResent(false);
    const problem = await resendConfirmation(email);
    if (problem) setError(problem);
    else setResent(true);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      const notConfirmed = signInError.code === "email_not_confirmed" || /not confirmed/i.test(signInError.message);
      setUnconfirmed(notConfirmed);
      setError(notConfirmed ? "Confirm your email first. The link's in your inbox (or spam)." : signInError.message);
      setLoading(false);
      return;
    }

    // Default landing depends on role; an explicit ?redirect= always wins.
    let destination = redirectParam || "/play";

    if (data.user) {
      const { data: profile } = await supabase
        .from("users")
        .select("*")
        .eq("id", data.user.id)
        .single();

      if (!canSignIn(profile?.role)) {
        await supabase.auth.signOut();
        setUser(null);
        setError("This account isn't authorized to sign in.");
        setLoading(false);
        return;
      }

      if (profile) setUser(profile);
      logActivity(supabase, "sign_in", { method: "password" });

      // Each role lands on its own page: see landingPath.
      if (!redirectParam) destination = landingPath(profile?.role);
    }

    // Use a full navigation rather than router.push so the browser re-requests
    // the destination with the freshly-set Supabase auth cookies. A soft
    // navigation can race the cookie write, leaving middleware to see no
    // session and bounce the user back to /login. The button stays in its
    // loading state until the page unloads.
    window.location.assign(destination);
  };

  return (
    <AuthScreen
      kicker="PLAYER LOGIN"
      title="WELCOME BACK"
      footer={
        <>
          No account yet?{" "}
          <Link href="/signup" className="font-pixel text-[11px] text-signal hover:text-signal-bright">
            SIGN UP &gt;
          </Link>
        </>
      }
    >
      <form onSubmit={handleLogin} className="space-y-6">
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
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <div className="mt-2 flex justify-end">
            <Link href="/forgot-password" className="text-sm text-dust hover:text-signal">
              Forgot password?
            </Link>
          </div>
        </AuthField>

        {confirmed && !error && <Notice tone="info">Email confirmed. Sign in to play.</Notice>}
        {error && <Notice>{error}</Notice>}
        {unconfirmed && (
          <PixelButton type="button" variant="ghost" className="w-full" onClick={resend}>
            {resent ? "SENT. CHECK YOUR EMAIL" : "SEND THE LINK AGAIN"}
          </PixelButton>
        )}

        <PixelButton type="submit" size="lg" loading={loading} className="w-full">
          PRESS START &gt;
        </PixelButton>
      </form>
    </AuthScreen>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <LoginForm />
    </Suspense>
  );
}
