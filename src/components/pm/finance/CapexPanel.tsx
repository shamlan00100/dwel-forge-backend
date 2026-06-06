import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatBHD } from "@/lib/currency";
import { uploadToVault, getSignedUrl } from "@/lib/storage";
import { toast } from "sonner";
import { Plus, ChevronDown, FileText, Building2, Paperclip, Upload, Trash2, Trash } from "lucide-react";

type Building = { id: string; name: string };
type Project = {
  id: string;
  building_id: string;
  title: string;
  description: string | null;
  estimated_cost: number;
  actual_cost: number | null;
  status: string;
  contractor_name: string | null;
  start_date: string | null;
  end_date: string | null;
  document_path: string | null;
};
type Payment = {
  id: string;
  capex_project_id: string;
  amount: number;
  paid_on: string;
  vendor_name: string;
  invoice_no: string | null;
  invoice_path: string | null;
  notes: string | null;
  funded_from: string;
};
type Attachment = {
  id: string;
  capex_project_id: string;
  path: string;
  label: string | null;
  kind: string;
  created_at: string;
};

export function CapexPanel() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [newProjOpen, setNewProjOpen] = useState(false);
  const [payFor, setPayFor] = useState<Project | null>(null);
  const [attachFor, setAttachFor] = useState<Project | null>(null);
  const [deleteFor, setDeleteFor] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);


  const { data: buildings = [] } = useQuery<Building[]>({
    queryKey: ["pm-buildings-list"],
    queryFn: async () => {
      const { data, error } = await supabase.from("buildings").select("id, name").order("name");
      if (error) throw error;
      return (data ?? []) as Building[];
    },
  });

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["pm-capex"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("capex_projects")
        .select("id, building_id, title, description, estimated_cost, actual_cost, status, contractor_name, start_date, end_date, document_path")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        ...r,
        estimated_cost: Number(r.estimated_cost),
        actual_cost: r.actual_cost == null ? null : Number(r.actual_cost),
      })) as Project[];
    },
  });

  const { data: payments = [] } = useQuery<Payment[]>({
    queryKey: ["pm-capex-payments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("capex_payments")
        .select("id, capex_project_id, amount, paid_on, vendor_name, invoice_no, invoice_path, notes, funded_from")
        .order("paid_on", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as Payment[];
    },
  });

  const { data: attachments = [] } = useQuery<Attachment[]>({
    queryKey: ["pm-capex-attachments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("capex_attachments")
        .select("id, capex_project_id, path, label, kind, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Attachment[];
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel("pm-capex-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "capex_projects" }, () => {
        qc.invalidateQueries({ queryKey: ["pm-capex"] });
        qc.invalidateQueries({ queryKey: ["pm-pl-capex-projects"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "capex_payments" }, () => {
        qc.invalidateQueries({ queryKey: ["pm-capex-payments"] });
        qc.invalidateQueries({ queryKey: ["pm-pl-capex-pay"] });
        qc.invalidateQueries({ queryKey: ["pm-buildings-finance"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "capex_attachments" }, () => {
        qc.invalidateQueries({ queryKey: ["pm-capex-attachments"] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc]);

  const buildingName = (id: string) => buildings.find((b) => b.id === id)?.name ?? "—";
  const projectPayments = (id: string) => payments.filter((p) => p.capex_project_id === id);
  const projectAttachments = (id: string) => attachments.filter((a) => a.capex_project_id === id);
  const projectSpent = (id: string) => projectPayments(id).reduce((s, p) => s + p.amount, 0);

  async function deleteAttachment(id: string) {
    const { error } = await supabase.from("capex_attachments").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Removed");
    qc.invalidateQueries({ queryKey: ["pm-capex-attachments"] });
  }


  async function viewInvoice(path: string | null) {
    if (!path) return;
    try {
      const url = await getSignedUrl(path, 600);
      window.open(url, "_blank");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Cannot open"); }
  }

  async function deleteProject(p: Project) {
    setDeleting(true);
    try {
      // Manually cascade since there are no FK constraints
      await supabase.from("capex_payments").delete().eq("capex_project_id", p.id);
      await supabase.from("capex_attachments").delete().eq("capex_project_id", p.id);
      await supabase.from("capex_scanned_documents").delete().eq("capex_project_id", p.id);
      await supabase.from("capex_documents").delete().eq("capex_project_id", p.id);
      // Detach assets so the audit trail is preserved but the project can be removed
      await supabase.from("assets").update({ capex_project_id: null }).eq("capex_project_id", p.id);
      const { error } = await supabase.from("capex_projects").delete().eq("id", p.id);
      if (error) throw error;
      toast.success("Project deleted");
      setDeleteFor(null);
      qc.invalidateQueries({ queryKey: ["pm-capex"] });
      qc.invalidateQueries({ queryKey: ["pm-capex-payments"] });
      qc.invalidateQueries({ queryKey: ["pm-capex-attachments"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={newProjOpen} onOpenChange={setNewProjOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-1.5 h-4 w-4" />{t("finance.newCapexProject")}</Button>
          </DialogTrigger>
          <NewProjectDialog
            buildings={buildings}
            userId={user?.id ?? ""}
            onClose={() => setNewProjOpen(false)}
            onSaved={() => { qc.invalidateQueries({ queryKey: ["pm-capex"] }); setNewProjOpen(false); }}
          />
        </Dialog>
      </div>

      {projects.length === 0 ? (
        <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{t("finance.noCapex")}</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {projects.map((p) => {
            const spent = projectSpent(p.id);
            const pct = p.estimated_cost > 0 ? Math.min(100, Math.round((spent / p.estimated_cost) * 100)) : 0;
            return (
              <Card key={p.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Building2 className="h-4 w-4" />{p.title}
                      </CardTitle>
                      <p className="mt-1 text-xs text-muted-foreground">{buildingName(p.building_id)} {p.contractor_name && `· ${p.contractor_name}`}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.document_path && (
                        <Button size="icon" variant="ghost" onClick={() => void viewInvoice(p.document_path)} aria-label="quote"><FileText className="h-4 w-4" /></Button>
                      )}
                      <Badge variant={p.status === "completed" ? "secondary" : p.status === "in_progress" ? "default" : "outline"}>{p.status}</Badge>
                      <Button size="icon" variant="ghost" onClick={() => setDeleteFor(p)} aria-label="delete project"><Trash className="h-4 w-4 text-destructive" /></Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-3 gap-3 text-sm">
                    <div><p className="text-xs text-muted-foreground">{t("finance.estimated")}</p><p className="font-medium">{formatBHD(p.estimated_cost)}</p></div>
                    <div><p className="text-xs text-muted-foreground">{t("finance.spent")}</p><p className="font-medium">{formatBHD(spent)}</p></div>
                    <div><p className="text-xs text-muted-foreground">{t("finance.remaining")}</p><p className="font-medium">{formatBHD(Math.max(0, p.estimated_cost - spent))}</p></div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div className={`h-full ${pct > 100 ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} />
                  </div>
                  <Collapsible>
                    <div className="flex items-center justify-between">
                      <CollapsibleTrigger asChild>
                        <Button variant="ghost" size="sm"><ChevronDown className="mr-1.5 h-3.5 w-3.5" />{t("finance.payments")} ({projectPayments(p.id).length})</Button>
                      </CollapsibleTrigger>
                      <Button size="sm" variant="outline" onClick={() => setPayFor(p)}>
                        <Plus className="mr-1 h-3 w-3" />{t("finance.recordPayment")}
                      </Button>
                    </div>
                    <CollapsibleContent>
                      {projectPayments(p.id).length === 0 ? (
                        <p className="py-2 text-center text-xs text-muted-foreground">{t("finance.noPayments")}</p>
                      ) : (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>{t("finance.date")}</TableHead>
                              <TableHead>{t("finance.vendor")}</TableHead>
                              <TableHead>{t("finance.fundedFrom")}</TableHead>
                              <TableHead className="text-right">{t("finance.amount")}</TableHead>
                              <TableHead></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {projectPayments(p.id).map((pmt) => (
                              <TableRow key={pmt.id}>
                                <TableCell className="text-xs">{pmt.paid_on}</TableCell>
                                <TableCell>{pmt.vendor_name}</TableCell>
                                <TableCell className="text-xs capitalize">{pmt.funded_from}</TableCell>
                                <TableCell className="text-right">{formatBHD(pmt.amount)}</TableCell>
                                <TableCell>
                                  {pmt.invoice_path && (
                                    <Button size="icon" variant="ghost" onClick={() => void viewInvoice(pmt.invoice_path)} aria-label="invoice"><FileText className="h-4 w-4" /></Button>
                                  )}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      )}
                    </CollapsibleContent>
                  </Collapsible>

                  <Collapsible>
                    <div className="flex items-center justify-between">
                      <CollapsibleTrigger asChild>
                        <Button variant="ghost" size="sm">
                          <Paperclip className="mr-1.5 h-3.5 w-3.5" />Attachments ({projectAttachments(p.id).length})
                        </Button>
                      </CollapsibleTrigger>
                      <Button size="sm" variant="outline" onClick={() => setAttachFor(p)}>
                        <Upload className="mr-1 h-3 w-3" />Attach document
                      </Button>
                    </div>
                    <CollapsibleContent>
                      {projectAttachments(p.id).length === 0 ? (
                        <p className="py-2 text-center text-xs text-muted-foreground">No documents attached yet. Anything you upload here is readable by the Asset Register scanner.</p>
                      ) : (
                        <ul className="mt-1 space-y-1">
                          {projectAttachments(p.id).map((a) => (
                            <li key={a.id} className="flex items-center justify-between gap-2 rounded border px-2 py-1.5 text-xs">
                              <div className="min-w-0 flex-1 truncate">
                                <span className="font-medium">{a.label || a.path.split("/").pop()}</span>
                                <span className="ml-2 text-muted-foreground">{new Date(a.created_at).toLocaleDateString()}</span>
                              </div>
                              <Button size="icon" variant="ghost" onClick={() => void viewInvoice(a.path)} aria-label="view"><FileText className="h-4 w-4" /></Button>
                              <Button size="icon" variant="ghost" onClick={() => void deleteAttachment(a.id)} aria-label="delete"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </CollapsibleContent>
                  </Collapsible>
                </CardContent>
              </Card>

            );
          })}
        </div>
      )}

      {payFor && (
        <RecordPaymentDialog
          project={payFor}
          userId={user?.id ?? ""}
          onClose={() => setPayFor(null)}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["pm-capex-payments"] });
            qc.invalidateQueries({ queryKey: ["pm-buildings-finance"] });
            setPayFor(null);
          }}
        />
      )}

      {attachFor && (
        <AttachDocumentDialog
          project={attachFor}
          userId={user?.id ?? ""}
          onClose={() => setAttachFor(null)}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["pm-capex-attachments"] });
            qc.invalidateQueries({ queryKey: ["pm-capex-payments"] });
            setAttachFor(null);
          }}
        />
      )}

      <AlertDialog open={!!deleteFor} onOpenChange={(o) => !o && !deleting && setDeleteFor(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this CAPEX project?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteFor ? `"${deleteFor.title}" and all of its payments, attachments, and scan history will be permanently removed. Any assets created from this project will remain in the Asset Register but will no longer be linked to a CAPEX project.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => { e.preventDefault(); if (deleteFor) void deleteProject(deleteFor); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}


function NewProjectDialog({ buildings, userId, onClose, onSaved }: {
  buildings: Building[]; userId: string; onClose: () => void; onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [buildingId, setBuildingId] = useState(buildings[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [estimated, setEstimated] = useState("");
  const [contractor, setContractor] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!buildingId || !title || !estimated) {
      toast.error(t("finance.missingFields"));
      return;
    }
    setSaving(true);
    try {
      let documentPath: string | null = null;
      if (file) documentPath = await uploadToVault("documents", file);
      const { error } = await supabase.from("capex_projects").insert({
        building_id: buildingId,
        title,
        description: description || null,
        contractor_name: contractor || null,
        estimated_cost: Number(estimated),
        status: "approved",
        document_path: documentPath,
        created_by: userId,
      });
      if (error) throw error;
      toast.success(t("common.saved"));
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader><DialogTitle>{t("finance.newCapexProject")}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label>{t("finance.building")}</Label>
          <Select value={buildingId} onValueChange={setBuildingId}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>{t("finance.title")}</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Elevator modernization" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>{t("finance.estimated")} (BHD)</Label>
            <Input type="number" step="0.001" min="0" value={estimated} onChange={(e) => setEstimated(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.contractor")}</Label>
            <Input value={contractor} onChange={(e) => setContractor(e.target.value)} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>{t("finance.description")}</Label>
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>{t("finance.quoteOrSupportingDoc", "Quote / supporting document")}</Label>
          <Input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
        <Button onClick={() => void save()} disabled={saving}>{saving ? t("common.saving") : t("common.save")}</Button>
      </DialogFooter>
    </DialogContent>
  );
}

function RecordPaymentDialog({ project, userId, onClose, onSaved }: {
  project: Project; userId: string; onClose: () => void; onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState("");
  const [vendor, setVendor] = useState(project.contractor_name ?? "");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [invoiceNo, setInvoiceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fundedFrom, setFundedFrom] = useState<"reserve" | "operating" | "special_assessment">("reserve");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!amount || !vendor) {
      toast.error(t("finance.missingFields"));
      return;
    }
    setSaving(true);
    try {
      let invoicePath: string | null = null;
      if (file) invoicePath = await uploadToVault("documents", file);
      const { error } = await supabase.from("capex_payments").insert({
        capex_project_id: project.id,
        amount: Number(amount),
        paid_on: date,
        vendor_name: vendor,
        invoice_no: invoiceNo || null,
        invoice_path: invoicePath,
        notes: notes || null,
        funded_from: fundedFrom,
        created_by: userId,
      });
      if (error) throw error;
      toast.success(t("common.saved"));
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{t("finance.recordPayment")} — {project.title}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>{t("finance.amount")} (BHD)</Label><Input type="number" step="0.001" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>{t("finance.date")}</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          </div>
          <div className="space-y-1.5"><Label>{t("finance.vendor")}</Label><Input value={vendor} onChange={(e) => setVendor(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>{t("finance.invoiceNo")}</Label><Input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label>{t("finance.fundedFrom")}</Label>
              <Select value={fundedFrom} onValueChange={(v) => setFundedFrom(v as typeof fundedFrom)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="reserve">{t("finance.reserveFund")}</SelectItem>
                  <SelectItem value="operating">{t("finance.operating")}</SelectItem>
                  <SelectItem value="special_assessment">{t("finance.specialAssessment")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5"><Label>{t("finance.invoiceFile")}</Label><Input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
          <div className="space-y-1.5"><Label>{t("finance.notes")}</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          {fundedFrom === "reserve" && <p className="text-xs text-muted-foreground">{t("finance.reserveDebitHint")}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
          <Button onClick={() => void save()} disabled={saving}>{saving ? t("common.saving") : t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AttachDocumentDialog({ project, userId, onClose, onSaved }: {
  project: Project; userId: string; onClose: () => void; onSaved: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<"quote" | "invoice" | "photo" | "document">("invoice");
  const [saving, setSaving] = useState(false);
  // Payment fields surface when the document is an invoice marked as paid
  const [isPaid, setIsPaid] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payVendor, setPayVendor] = useState(project.contractor_name ?? "");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payInvoiceNo, setPayInvoiceNo] = useState("");
  const [payFundedFrom, setPayFundedFrom] = useState<"reserve" | "operating" | "special_assessment">("reserve");

  const showPaymentBlock = kind === "invoice" && isPaid;

  async function save() {
    if (!file) { toast.error("Pick a file"); return; }
    if (showPaymentBlock) {
      if (!payAmount || !payVendor) { toast.error("Enter the amount and vendor for the payment"); return; }
    }
    setSaving(true);
    try {
      const path = await uploadToVault("documents", file);
      const { error } = await supabase.from("capex_attachments").insert({
        capex_project_id: project.id,
        path,
        label: label || null,
        kind,
        uploaded_by: userId,
      });
      if (error) throw error;

      if (showPaymentBlock) {
        const { error: payErr } = await supabase.from("capex_payments").insert({
          capex_project_id: project.id,
          amount: Number(payAmount),
          paid_on: payDate,
          vendor_name: payVendor,
          invoice_no: payInvoiceNo || null,
          invoice_path: path,
          funded_from: payFundedFrom,
          created_by: userId,
        });
        if (payErr) throw payErr;
        toast.success("Invoice attached and payment recorded");
      } else {
        toast.success("Attached — readable by Asset Register scan");
      }
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Attach document — {project.title}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Add quotes, invoices, delivery notes, or photos. Multiple files are supported — the Asset Register scanner reads every attachment on this project.
          </p>
          <div className="space-y-1.5">
            <Label>File</Label>
            <Input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Kind</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="quote">Quote</SelectItem>
                  <SelectItem value="invoice">Invoice</SelectItem>
                  <SelectItem value="photo">Photo</SelectItem>
                  <SelectItem value="document">Document</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Label (optional)</Label>
              <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Phase 2 invoice" />
            </div>
          </div>

          {kind === "invoice" && (
            <div className="rounded-md border bg-muted/30 p-3 space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox checked={isPaid} onCheckedChange={(v) => setIsPaid(!!v)} />
                Has this invoice been paid?
              </label>
              {showPaymentBlock && (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">We&apos;ll log this as a payment against the project so your spend totals stay in sync.</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Amount (BHD)</Label><Input type="number" step="0.001" min="0" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label>Paid on</Label><Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} /></div>
                  </div>
                  <div className="space-y-1.5"><Label>Vendor</Label><Input value={payVendor} onChange={(e) => setPayVendor(e.target.value)} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Invoice #</Label><Input value={payInvoiceNo} onChange={(e) => setPayInvoiceNo(e.target.value)} /></div>
                    <div className="space-y-1.5">
                      <Label>Funded from</Label>
                      <Select value={payFundedFrom} onValueChange={(v) => setPayFundedFrom(v as typeof payFundedFrom)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="reserve">Reserve fund</SelectItem>
                          <SelectItem value="operating">Operating</SelectItem>
                          <SelectItem value="special_assessment">Special assessment</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={() => void save()} disabled={saving || !file}>{saving ? "Uploading…" : showPaymentBlock ? "Attach & record payment" : "Attach"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
