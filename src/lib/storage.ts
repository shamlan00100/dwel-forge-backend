import { supabase } from "@/integrations/supabase/client";

export const VAULT = "dwel-vault";
export type VaultFolder = "receipts" | "documents";

/** Uploads a file under <folder>/<userId>/<timestamp>-<name>. Returns the storage path. */
export async function uploadToVault(folder: VaultFolder, file: File): Promise<string> {
  const { data: userRes, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userRes.user) throw new Error("Not authenticated");
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${folder}/${userRes.user.id}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from(VAULT).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || undefined,
  });
  if (error) throw error;
  return path;
}

/** Generates a short-lived signed URL for viewing a file in the vault. */
export async function getSignedUrl(path: string, expiresInSeconds = 3600): Promise<string> {
  const { data, error } = await supabase.storage.from(VAULT).createSignedUrl(path, expiresInSeconds);
  if (error || !data) throw error ?? new Error("Could not sign URL");
  return data.signedUrl;
}
