/**
 * Shim de autenticación para el panel admin (lado navegador).
 *
 * Reemplaza a Supabase Auth (GoTrue). Mantiene la misma API que usa el panel
 * (`signInWithPassword`, `getSession`, `onAuthStateChange`, `signOut`) pero contra
 * nuestro endpoint `/api/admin/login`, guardando un JWT propio en localStorage.
 */

interface AdminSession {
  access_token: string;
  user: { id: string; email: string };
}

type Listener = (event: string, session: AdminSession | null) => void;

const STORAGE_KEY = "campus_admin_session";

// Estado a nivel de módulo (singleton) — createBrowserSupabase() puede llamarse
// muchas veces, pero la sesión y los listeners deben ser compartidos.
let currentSession: AdminSession | null = null;
let loaded = false;
const listeners = new Set<Listener>();

/** True si el JWT no tiene exp o ya caducó (o no se puede leer). */
function jwtExpired(token: string): boolean {
  try {
    const body = token.split(".")[1];
    const json = atob(body.replace(/-/g, "+").replace(/_/g, "/"));
    const payload = JSON.parse(json) as { exp?: number };
    return typeof payload.exp !== "number" || Math.floor(Date.now() / 1000) >= payload.exp;
  } catch {
    return true;
  }
}

function load(): void {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const session = JSON.parse(raw) as AdminSession;
      // Descartar sesiones con token caducado: así se muestra el login en vez
      // de arrastrar un token muerto que devuelve "Invalid token" en cada panel.
      if (session?.access_token && !jwtExpired(session.access_token)) {
        currentSession = session;
      } else {
        currentSession = null;
        window.localStorage.removeItem(STORAGE_KEY);
      }
    }
  } catch {
    currentSession = null;
  }
}

function persist(session: AdminSession | null): void {
  currentSession = session;
  if (typeof window === "undefined") return;
  try {
    if (session) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* almacenamiento no disponible */
  }
}

function notify(event: string): void {
  for (const l of listeners) l(event, currentSession);
}

const authClient = {
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { data: { user: null, session: null }, error: { message: json.error || "Credenciales incorrectas" } };
      }
      const session: AdminSession = { access_token: json.access_token, user: json.user };
      persist(session);
      notify("SIGNED_IN");
      return { data: { user: session.user, session }, error: null };
    } catch (e) {
      return { data: { user: null, session: null }, error: { message: e instanceof Error ? e.message : "Error de red" } };
    }
  },

  async getSession() {
    load();
    return { data: { session: currentSession }, error: null };
  },

  async getUser() {
    load();
    return { data: { user: currentSession?.user ?? null }, error: null };
  },

  onAuthStateChange(cb: Listener) {
    load();
    listeners.add(cb);
    return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
  },

  async signOut() {
    persist(null);
    notify("SIGNED_OUT");
    return { error: null };
  },
};

/**
 * Cliente con la misma forma que el de Supabase para el panel admin. Los payloads
 * de sesión/usuario se tipan como `any` para seguir siendo compatibles con los
 * tipos de `@supabase/supabase-js` que usa el panel, sin cambiar ese código.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
interface BrowserSupabaseClient {
  auth: {
    signInWithPassword(c: { email: string; password: string }): Promise<{
      data: { user: any; session: any };
      error: { message: string } | null;
    }>;
    getSession(): Promise<{ data: { session: any }; error: null }>;
    getUser(): Promise<{ data: { user: any }; error: null }>;
    onAuthStateChange(cb: (event: string, session: any) => void): {
      data: { subscription: { unsubscribe: () => void } };
    };
    signOut(): Promise<{ error: null }>;
  };
}

export function createBrowserSupabase(): BrowserSupabaseClient {
  return { auth: authClient };
}
