const API_BASE = "/api";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...options.headers }
    });
  } catch {
    throw new Error("Cannot reach the Vercel API. Check that the latest deployment is Ready.");
  }

  const raw = await response.text();
  let body: any = {};
  try { body = raw ? JSON.parse(raw) : {}; }
  catch { body = { error: raw.slice(0, 180) || "The server returned an unreadable response." }; }

  if (!response.ok) {
    const message = body.error || body.message || `API request failed (HTTP ${response.status}).`;
    const code = body.code ? ` [${body.code}]` : "";
    throw new Error(`${message}${code}`);
  }
  return body as T;
}

export const authApi = {
  register: (email: string, password: string) =>
    request("/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string) =>
    request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  me: () => request("/auth/me"),
  logout: () => request("/auth/logout", { method: "POST" })
};
