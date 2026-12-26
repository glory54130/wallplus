"use client";

import { getFirebaseAuth } from "@/lib/firebase";

export async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    const user = getFirebaseAuth()?.currentUser;
    if (!user) return {};
    const token = await user.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
