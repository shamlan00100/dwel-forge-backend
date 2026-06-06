import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Paperclip, FileText, Trash2, Download } from "lucide-react";

type Doc = { id: string; doc_type: string; file_name: string; file_path: string };

type Props = {
  docs: Doc[];
  types: readonly string[];
  onUpload: (docType: string, file: File) => void;
  onOpen: (path: string) => void;
  onDelete?: (doc: Doc) => void;
  readOnly?: boolean;
};

export function DocAttachments({ docs, types, onUpload, onOpen, onDelete, readOnly }: Props) {
  const [docType, setDocType] = useState(types[0] ?? "other");
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-2 rounded-md border border-dashed bg-muted/30 p-2">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Paperclip className="h-3.5 w-3.5" /> Documents
      </div>
      {docs.length === 0 ? (
        <p className="text-xs text-muted-foreground">No documents uploaded.</p>
      ) : (
        <ul className="space-y-1">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 rounded bg-background px-2 py-1 text-xs">
              <button type="button" onClick={() => onOpen(d.file_path)} className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{d.file_name}</span>
                <span className="shrink-0 text-muted-foreground capitalize">· {d.doc_type.replace(/_/g, " ")}</span>
              </button>
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => onOpen(d.file_path)}><Download className="h-3.5 w-3.5" /></Button>
              {!readOnly && onDelete && (
                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => onDelete(d)}><Trash2 className="h-3.5 w-3.5" /></Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <select className="rounded-md border bg-background p-1 text-xs" value={docType} onChange={(e) => setDocType(e.target.value)}>
            {types.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
          </select>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(docType, f);
              if (fileRef.current) fileRef.current.value = "";
            }}
          />
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            <Paperclip className="mr-1 h-3 w-3" /> Attach
          </Button>
        </div>
      )}
    </div>
  );
}
