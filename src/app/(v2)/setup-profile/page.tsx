"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAppStore } from "@/lib/store";
import { landingPath } from "@/lib/auth";
import { AUTH_INPUT, AuthField, AuthScreen } from "@/components/v2/auth-screen";
import { Notice, PixelButton, PixelInput } from "@/components/v2/ui";

export default function SetupProfilePage() {
  const router = useRouter();
  const { setUser } = useAppStore();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();

    if (!trimmedFirst || !trimmedLast) {
      setError("Both fields are required.");
      return;
    }

    setLoading(true);

    const supabase = createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      setError("Session expired. Please sign in again.");
      setLoading(false);
      return;
    }

    const displayName = `${trimmedFirst} ${trimmedLast}`;

    const { error: updateError } = await supabase
      .from("users")
      .update({
        first_name: trimmedFirst,
        last_name: trimmedLast,
        display_name: displayName,
        profile_completed: true,
      })
      .eq("id", authUser.id);

    if (updateError) {
      setError("Something went wrong. Please try again.");
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("users")
      .select("*")
      .eq("id", authUser.id)
      .single();

    if (profile) setUser(profile);

    router.push(landingPath(profile?.role));
  };

  return (
    <AuthScreen kicker="ALMOST THERE" title="YOUR NAME">
      <form onSubmit={handleSubmit} className="space-y-6">
        <p className="text-sm leading-relaxed text-dust">
          This is the name admins and other captains will see.
        </p>
        <AuthField label="FIRST NAME" htmlFor="firstName">
          <PixelInput
            className={AUTH_INPUT}
            id="firstName"
            autoComplete="given-name"
            placeholder="First"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            autoFocus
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

        {error && <Notice>{error}</Notice>}

        <PixelButton type="submit" size="lg" loading={loading} className="w-full">
          LET&apos;S GO &gt;
        </PixelButton>
      </form>
    </AuthScreen>
  );
}
