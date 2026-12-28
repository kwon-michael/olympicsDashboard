import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Creates a player account. Open to anyone: a player can only play Torch Run.
// The role is never read from the request. Captains and admins are made by an
// admin, on the control panel's USERS tab.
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

  const supabase = createAdminClient();

  const { data, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createError || !data.user) {
    const message = createError?.message ?? "Could not create account.";
    // Supabase returns a 422 for an already-registered email.
    const status = createError?.status === 422 ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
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

  return NextResponse.json({ ok: true });
}
