import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ExtractedAsset = {
  name: string;
  category: string;
  estimated_cost?: number;
  useful_life_years?: number;
  warranty_months?: number;
};

export type ExtractedExpense = {
  description: string;
  amount?: number;
};

export type ExtractionResult = {
  assets: ExtractedAsset[];
  expenses: ExtractedExpense[];
};

const SYSTEM = `You analyze quotes or invoices for building CAPEX projects.
Classify every line item as either:
- "asset": a physical item with a lifecycle (pumps, chillers, flooring, lighting fixtures, generators, elevators, HVAC units, panels, etc.)
- "expense": labor, delivery, transport, consumables, fees, taxes, disposal, supervision, etc.

For each asset, infer a short category (e.g. "Plumbing", "HVAC", "Electrical", "Flooring", "Lifts", "Security"),
the estimated cost in the document's currency if visible, a reasonable useful life in years (industry norm),
and warranty in months if mentioned.

Return ONLY a JSON object matching this exact shape, with no markdown fences or commentary:
{
  "assets": [{ "name": string, "category": string, "estimated_cost": number, "useful_life_years": number, "warranty_months": number }],
  "expenses": [{ "description": string, "amount": number }]
}`;

export const extractAssetsFromDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { documentText: string }) => {
    if (!data || typeof data.documentText !== "string" || data.documentText.trim().length < 5) {
      throw new Error("documentText is required");
    }
    if (data.documentText.length > 20000) {
      throw new Error("documentText too long (max 20000 chars)");
    }
    return { documentText: data.documentText };
  })
  .handler(async ({ data }): Promise<ExtractionResult> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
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
          { role: "user", content: data.documentText },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (res.status === 429) throw new Error("AI rate limit reached. Please retry shortly.");
    if (res.status === 402) throw new Error("AI credits exhausted. Top up in workspace billing.");
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`AI gateway error ${res.status}: ${text.slice(0, 200)}`);
    }

    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = json.choices?.[0]?.message?.content ?? "{}";

    let parsed: ExtractionResult;
    try {
      const cleaned = content.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
      parsed = JSON.parse(cleaned) as ExtractionResult;
    } catch {
      throw new Error("AI response was not valid JSON");
    }

    return {
      assets: Array.isArray(parsed.assets) ? parsed.assets.slice(0, 50) : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses.slice(0, 50) : [],
    };
  });
