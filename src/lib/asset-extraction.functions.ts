import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ExtractedAsset = {
  name: string;
  category: string;
  estimated_cost?: number;
  useful_life_years?: number;
  warranty_months?: number;
};

export type ExtractionResult = {
  staged: number;
  skipped_expenses: number;
  skipped_low_value: number;
  skipped_already_scanned: number;
  files_processed: number;
  threshold_bhd: number;
};

const MIN_ASSET_VALUE_BHD = 100;

const SYSTEM = `You analyze a quote or invoice attached to a building CAPEX project.
List every distinct physical asset that would be installed or delivered: pumps, chillers, panels, flooring batches, lighting fixtures, generators, HVAC units, lifts, security cameras, etc.

For each asset, include:
- name (short, specific)
- category (Plumbing | HVAC | Electrical | Flooring | Lifts | Security | Lighting | Structural | Other)
- estimated_cost in the document's currency (numeric, no symbols)
- useful_life_years (industry norm guess if not stated)
- warranty_months (only if explicitly stated)

Exclude line items that are NOT physical assets: labor, installation fees, mobilization, transport, delivery, supervision, consumables, disposal, taxes/VAT, permits, professional fees.

Return ONLY a JSON object, no markdown:
{ "assets": [{ "name": string, "category": string, "estimated_cost": number, "useful_life_years": number, "warranty_months": number }] }`;

const EXPENSE_HINTS = [
  "install", "installation", "labor", "labour", "mobiliz", "transport", "delivery",
  "supervision", "consum", "disposal", "tax", "vat", "permit", "fee", "rental",
  "freight", "shipping", "commission", "service charge",
];

function looksLikeExpense(name: string, category: string) {
  const n = `${name} ${category}`.toLowerCase();
  return EXPENSE_HINTS.some((h) => n.includes(h));
}

export const extractAssetsFromCapex = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { capexProjectId: string }) => {
    if (!data?.capexProjectId || typeof data.capexProjectId !== "string") {
      throw new Error("capexProjectId is required");
    }
    return { capexProjectId: data.capexProjectId };
  })
  .handler(async ({ data, context }): Promise<ExtractionResult> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");
    const { supabase, userId } = context as { supabase: any; userId: string };

    // Load project + payments (RLS-scoped to current PM)
    const { data: project, error: projErr } = await supabase
      .from("capex_projects")
      .select("id, building_id, title, document_path")
      .eq("id", data.capexProjectId)
      .single();
    if (projErr || !project) throw new Error("CAPEX project not found or access denied");

    const { data: payments } = await supabase
      .from("capex_payments")
      .select("invoice_path")
      .eq("capex_project_id", project.id);

    const { data: extras } = await supabase
      .from("capex_attachments")
      .select("path")
      .eq("capex_project_id", project.id);

    const allPaths: string[] = [];
    if (project.document_path) allPaths.push(project.document_path);
    for (const p of payments ?? []) {
      if (p.invoice_path) allPaths.push(p.invoice_path);
    }
    for (const a of extras ?? []) {
      if (a.path) allPaths.push(a.path);
    }
    if (allPaths.length === 0) {
      throw new Error("No documents attached to this CAPEX project. Upload a quote or invoice first.");
    }

    // Skip documents that were already scanned for this project
    const { data: alreadyRows } = await supabase
      .from("capex_scanned_documents")
      .select("path")
      .eq("capex_project_id", project.id);
    const alreadySet = new Set<string>((alreadyRows ?? []).map((r: any) => r.path));
    const paths = Array.from(new Set(allPaths)).filter((p) => !alreadySet.has(p));
    const skipped_already_scanned = allPaths.length - paths.length - (allPaths.length - new Set(allPaths).size);
    if (paths.length === 0) {
      return {
        staged: 0,
        skipped_expenses: 0,
        skipped_low_value: 0,
        skipped_already_scanned: alreadySet.size,
        files_processed: 0,
        threshold_bhd: MIN_ASSET_VALUE_BHD,
      };
    }


    // Download each file via signed URL and convert to base64
    const parts: Array<{ type: "image_url"; image_url: { url: string } }> = [];
    const scannedPaths: string[] = [];
    let filesProcessed = 0;
    for (const path of paths) {
      const { data: signed, error: signErr } = await supabase.storage
        .from("dwel-vault")
        .createSignedUrl(path, 600);
      if (signErr || !signed) continue;
      const res = await fetch(signed.signedUrl);
      if (!res.ok) continue;
      const buf = new Uint8Array(await res.arrayBuffer());
      const mime = res.headers.get("content-type") ?? "application/octet-stream";
      // Skip very large files (> 8MB) to stay within model limits
      if (buf.byteLength > 8 * 1024 * 1024) continue;
      let binary = "";
      for (let i = 0; i < buf.byteLength; i++) binary += String.fromCharCode(buf[i]);
      const b64 = btoa(binary);
      parts.push({ type: "image_url", image_url: { url: `data:${mime};base64,${b64}` } });
      scannedPaths.push(path);
      filesProcessed++;
    }

    if (filesProcessed === 0) throw new Error("Could not read any attached documents.");

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": key,
        "X-Lovable-AIG-SDK": "raw",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: [
              { type: "text", text: `Project: ${project.title}. Extract assets from the attached document(s).` },
              ...parts,
            ],
          },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (aiRes.status === 429) throw new Error("AI rate limit reached. Please retry shortly.");
    if (aiRes.status === 402) throw new Error("AI credits exhausted. Top up in workspace billing.");
    if (!aiRes.ok) {
      const text = await aiRes.text();
      throw new Error(`AI gateway error ${aiRes.status}: ${text.slice(0, 200)}`);
    }

    const json = (await aiRes.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = json.choices?.[0]?.message?.content ?? "{}";

    let parsed: { assets?: ExtractedAsset[] };
    try {
      const cleaned = content.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error("AI response was not valid JSON");
    }

    const rawAssets = Array.isArray(parsed.assets) ? parsed.assets.slice(0, 50) : [];

    let skipped_expenses = 0;
    let skipped_low_value = 0;
    const toInsert: Array<Record<string, unknown>> = [];

    for (const a of rawAssets) {
      const name = (a.name ?? "").trim();
      const category = (a.category ?? "").trim();
      if (!name) continue;
      if (looksLikeExpense(name, category)) { skipped_expenses++; continue; }
      const cost = typeof a.estimated_cost === "number" ? a.estimated_cost : null;
      if (cost != null && cost < MIN_ASSET_VALUE_BHD) { skipped_low_value++; continue; }

      const warrantyMonths = typeof a.warranty_months === "number" ? a.warranty_months : null;
      const warranty_until = warrantyMonths
        ? new Date(Date.now() + warrantyMonths * 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
        : null;

      toInsert.push({
        building_id: project.building_id,
        capex_project_id: project.id,
        name,
        category: category || null,
        status: "pending",
        useful_life_years: typeof a.useful_life_years === "number" ? a.useful_life_years : null,
        warranty_until,
        cost,
        created_by: userId,
      });
    }

    if (toInsert.length > 0) {
      const { error: insErr } = await supabase.from("assets").insert(toInsert);
      if (insErr) throw new Error(insErr.message);
    }

    // Record which paths have now been scanned so re-runs skip them
    if (scannedPaths.length > 0) {
      await supabase.from("capex_scanned_documents").upsert(
        scannedPaths.map((p) => ({ capex_project_id: project.id, path: p, scanned_by: userId })),
        { onConflict: "capex_project_id,path", ignoreDuplicates: true },
      );
    }

    return {
      staged: toInsert.length,
      skipped_expenses,
      skipped_low_value,
      skipped_already_scanned: alreadySet.size,
      files_processed: filesProcessed,
      threshold_bhd: MIN_ASSET_VALUE_BHD,
    };
  });
