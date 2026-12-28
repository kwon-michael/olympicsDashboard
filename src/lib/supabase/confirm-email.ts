import { createClient } from "@supabase/supabase-js";

/**
 * Send the sign-up confirmation email again. Implicit flow, like sign-up
 * itself (api/signup), so the link works on any device and lands on the
 * login page.
 */
export async function resendConfirmation(email: string): Promise<string | null> {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" },
  });
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: `${window.location.origin}/login?confirmed=1` },
  });
  if (!error) return null;
  return error.status === 429 ? "Hang on a minute before sending another." : error.message;
}
