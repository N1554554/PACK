import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const allowedOrigins = new Set(["https://n1554554.github.io", "capacitor://localhost"]);
const acknowledgement = "DELETE MY PACK ACCOUNT";

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const headers = new Headers({
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
    "Vary": "Origin",
  });
  if (origin && allowedOrigins.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
  const reply = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), { status, headers });
  if (origin && !allowedOrigins.has(origin)) return reply(403, { code: "forbidden_origin" });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, { code: "method_not_allowed" });
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" ||
      Number(req.headers.get("content-length") ?? "0") > 8192) {
    return reply(400, { code: "invalid_request" });
  }
  const token = req.headers.get("Authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) return reply(401, { code: "sign_in_required" });

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return reply(503, { code: "unavailable" });
    const authOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
    const verifier = createClient(url, anon, authOptions);
    const { data: caller, error: callerError } = await verifier.auth.getUser(token);
    if (callerError || !caller.user?.email) return reply(401, { code: "sign_in_required" });

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return reply(400, { code: "invalid_request" });
    }
    if (!body || Object.keys(body).length !== 2 || body.confirmation !== acknowledgement ||
        typeof body.password !== "string" || !body.password || body.password.length > 1024) {
      return reply(400, { code: "invalid_confirmation" });
    }
    const { data: checked, error: authError } = await verifier.auth.signInWithPassword({
      email: caller.user.email,
      password: body.password,
    });
    delete body.password;
    if (authError || !checked.session || checked.user?.id !== caller.user.id) {
      if (checked.session) await verifier.auth.signOut({ scope: "local" });
      return reply(authError?.status === 429 ? 429 : 403, {
        code: authError?.status === 429 ? "try_later" : "wrong_password",
      });
    }
    const admin = createClient(url, service, authOptions);
    const { error: deleteError } = await admin.auth.admin.deleteUser(caller.user.id, false);
    if (deleteError) {
      await verifier.auth.signOut({ scope: "local" });
      console.error("PACK account deletion failed in Auth", deleteError.status, deleteError.code);
      return reply(503, { code: "unavailable" });
    }
    return reply(200, { deleted: true });
  } catch {
    return reply(503, { code: "unavailable" });
  }
});
