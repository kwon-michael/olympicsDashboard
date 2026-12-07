import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// Back to the front door. The redirect is built from the request's own origin:
// anything else (the Supabase URL, a hard-coded host) sends people off-site.
async function signOut(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/", new URL(request.url).origin), {
    status: 302,
  });
}

export const POST = signOut;
export const GET = signOut;
