import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

// Creates a player account. Open to anyone: a player can only play Torch Run.
// The role is never read from the request. Captains and admins are made by an
// admin, on the control panel's USERS tab.
//
// The account goes through Supabase's normal sign-up, so it stays unconfirmed
// until the link in the confirmation email is clicked; signing in is refused
// until then. That needs "Confirm email" on in Supabase (Auth > Providers >
// Email): if it's off, sign-up refuses rather than letting anyone in unconfirmed.
const MAX_NAME = 40;

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown; firstName?: unknown; lastName?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const email = text(body.email).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  const firstName = text(body.firstName);
  const lastName = text(body.lastName);

  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }
  if (!firstName || !lastName) {
    return NextResponse.json({ error: "First and last name are required." }, { status: 400 });
  }
  if (firstName.length > MAX_NAME || lastName.length > MAX_NAME) {
    return NextResponse.json({ error: "That name is too long." }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return NextResponse.json({ error: "Sign-up isn't set up yet." }, { status: 500 });
  }
  // Implicit flow, so the email's link works on any device: it confirms the
  // address, then lands on the login page.
  const anon = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" },
  });
  const origin = new URL(request.url).origin;

  const { data, error: createError } = await anon.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}/login?confirmed=1` },
  });

  if (createError || !data.user) {
    const status = createError?.status === 429 ? 429 : createError?.status === 422 ? 409 : 400;
    const message =
      status === 429
        ? "Too many sign-ups right now. Try again in a few minutes."
        : (createError?.message ?? "Could not create account.");
    return NextResponse.json({ error: message }, { status });
  }

  // An email that already has an account comes back with no identities (and
  // no email is sent). Never touch that account's profile.
  if (!data.user.identities || data.user.identities.length === 0) {
    return NextResponse.json({ error: "That email already has an account. Sign in instead." }, { status: 409 });
  }

  const supabase = createAdminClient();

  // A session straight away means Supabase didn't ask for confirmation.
  if (data.session) {
    await supabase.auth.admin.deleteUser(data.user.id);
    console.error("signup: 'Confirm email' is off in Supabase, so sign-up is refused.");
    return NextResponse.json(
      { error: "Sign-up is paused while email confirmation is set up. Try again later." },
      { status: 503 }
    );
  }

  // The handle_new_user() trigger made the profile, as a participant. Add the
  // name, and mark it complete so there's no profile-setup step.
  const { error: profileError } = await supabase
    .from("users")
    .update({
      first_name: firstName,
      last_name: lastName,
      display_name: `${firstName} ${lastName}`,
      profile_completed: true,
    })
    .eq("id", data.user.id);

  if (profileError) {
    // Roll back the half-created account so signing up can be retried.
    await supabase.auth.admin.deleteUser(data.user.id);
    return NextResponse.json(
      { error: "Could not finish creating your account. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, confirm: true });
}
