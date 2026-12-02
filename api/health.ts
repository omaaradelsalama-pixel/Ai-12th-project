import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supabase } from "./_lib/config";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed" });
  const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "JWT_SECRET"].filter((key) => !process.env[key]);
  if (missing.length) return res.status(503).json({ ok: false, database: "not_configured", missing });
  if (!supabase) return res.status(503).json({ ok: false, database: "not_configured" });
  const { error } = await supabase.from("users").select("id").limit(1);
  if (error) {
    console.error("Health database check failed:", error.message);
    return res.status(503).json({ ok: false, database: "error", message: "Database query failed. Check credentials and users table." });
  }
  return res.status(200).json({ ok: true, database: "connected", auth: "configured" });
}
