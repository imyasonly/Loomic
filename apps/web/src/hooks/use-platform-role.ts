"use client";

import { useCallback, useEffect, useState } from "react";
import {
  isAdminRole,
  type AdminPermission,
  type GlobalAnnouncement,
  type PlatformRole,
} from "@loomic/shared";

import { useAuth } from "@/lib/auth-context";
import { fetchViewer } from "@/lib/server-api";

export interface PlatformRoleState {
  platformRole: PlatformRole;
  permissions: AdminPermission[];
  isAdmin: boolean;
  announcement: GlobalAnnouncement | null;
  loading: boolean;
  hasPermission: (permission: AdminPermission) => boolean;
}

export function usePlatformRole(): PlatformRoleState {
  const { session, loading: authLoading } = useAuth();
  const [platformRole, setPlatformRole] = useState<PlatformRole>("user");
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);
  const [announcement, setAnnouncement] = useState<GlobalAnnouncement | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!session?.access_token) {
      setPlatformRole("user");
      setPermissions([]);
      setAnnouncement(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetchViewer(session.access_token)
      .then((viewer) => {
        if (cancelled) return;
        setPlatformRole(viewer.platformRole ?? "user");
        setPermissions(viewer.permissions ?? []);
        setAnnouncement(viewer.announcement ?? null);
      })
      .catch(() => {
        if (cancelled) return;
        setPlatformRole("user");
        setPermissions([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, session?.access_token]);

  const hasPermission = useCallback(
    (permission: AdminPermission) => permissions.includes(permission),
    [permissions],
  );

  return {
    platformRole,
    permissions,
    isAdmin: isAdminRole(platformRole),
    announcement,
    loading: authLoading || loading,
    hasPermission,
  };
}
