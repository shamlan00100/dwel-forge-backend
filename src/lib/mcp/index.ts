import { auth, defineMcp } from "@lovable.dev/mcp-js";
import whoamiTool from "./tools/whoami";

// The OAuth issuer MUST be the direct Supabase host. SUPABASE_URL is
// rewritten to a proxy on publish, which mcp-js rejects (RFC 8414 issuer
// mismatch). VITE_SUPABASE_PROJECT_ID is inlined by Vite at build time.
const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "dwelbh-mcp",
  title: "dwelbh",
  version: "0.1.0",
  instructions:
    "Tools for dwelbh — Bahrain property, HOA, and rent operations. Call `whoami` to verify the signed-in user and their role.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [whoamiTool],
});
