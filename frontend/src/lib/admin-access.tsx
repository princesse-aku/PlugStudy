"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { AdminError, adminGet, type Params } from "@/lib/admin";

export type Access = "checking" | "ok" | "denied" | "error";

interface AccessValue {
  access: Access;
  /** Nom à afficher pour l'administrateur connecté. */
  name: string;
  /** « super » pour un administrateur principal. */
  role: "admin" | "super";
  /** Raison du refus ou de la panne. */
  message: string;
}

const AdminAccessContext = createContext<AccessValue>({ access: "checking", name: "", role: "admin", message: "" });

const LOGIN = "/admin/connexion";

/**
 * Vérifie une seule fois, auprès du serveur, que le compte connecté est administrateur (403 sinon).
 * Tant que ce n'est pas confirmé, aucun chiffre n'est demandé : voir `useAdminData`.
 */
export function AdminAccessProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const uid = user?.uid;
  const [state, setState] = useState<(AccessValue & { uid: string }) | null>(null);

  useEffect(() => {
    if (!uid || pathname === LOGIN) return; // la page de connexion fait sa propre vérification
    let cancelled = false;
    adminGet<{ name: string; email: string; role?: "admin" | "super" }>("/admin/me")
      .then((me) => !cancelled && setState({ uid, access: "ok", name: me.name || me.email, role: me.role === "super" ? "super" : "admin", message: "" }))
      .catch((error: unknown) => {
        if (cancelled) return;
        const denied = error instanceof AdminError && (error.status === 403 || error.status === 401);
        setState({ uid, access: denied ? "denied" : "error", name: "", role: "admin", message: error instanceof Error ? error.message : "Une erreur est survenue." });
      });
    return () => {
      cancelled = true;
    };
  }, [uid, pathname]);

  const current = state && state.uid === uid ? state : null;
  const value: AccessValue = current ?? { access: "checking", name: user?.displayName || user?.email || "", role: "admin", message: "" };
  return <AdminAccessContext.Provider value={value}>{children}</AdminAccessContext.Provider>;
}

export const useAdminAccess = (): AccessValue => useContext(AdminAccessContext);

/** Charge des données d'administration (une fois l'accès confirmé) et les recharge quand les paramètres changent. */
export function useAdminData<T>(path: string, params: Params = {}): { data: T | null; error: AdminError | null; loading: boolean } {
  const { access } = useAdminAccess();
  const key = JSON.stringify(params);
  const [state, setState] = useState<{ key: string; data: T | null; error: AdminError | null }>({ key: "", data: null, error: null });
  const load = useCallback(() => {
    if (access !== "ok") return;
    let cancelled = false;
    adminGet<T>(path, JSON.parse(key) as Params)
      .then((data) => !cancelled && setState({ key, data, error: null }))
      .catch((error: unknown) => !cancelled && setState({ key, data: null, error: error instanceof AdminError ? error : new AdminError(0, "Une erreur est survenue.") }));
    return () => {
      cancelled = true;
    };
  }, [access, path, key]);
  useEffect(load, [load]);
  const loading = access === "ok" && state.key !== key;
  return { data: loading ? null : state.data, error: loading ? null : state.error, loading };
}
