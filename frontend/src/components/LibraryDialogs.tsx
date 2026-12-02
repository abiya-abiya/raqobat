/* Dialogs for legal sources (lex.uz link, file, pasted text) and collections. */
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { FilePlus2, FileUp, Globe, Plus, Search, Type, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { toast } from "sonner";
import { api } from "../lib/api";
import type { Collection, LegalSource } from "../lib/types";
import { KIND_LABEL } from "./board/nodes";
import { Button, ErrorNote, Field, Input, Textarea } from "./ui";

function Shell({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-night/55 backdrop-blur-[3px] data-[state=open]:animate-[fade_150ms_ease-out]" />
        <Dialog.Content
          className={clsx(
            "fixed inset-x-0 top-[5vh] z-50 mx-auto max-h-[90vh] overflow-y-auto rounded-[16px] bg-sheet shadow-[var(--shadow-overlay)] data-[state=open]:animate-[pop_180ms_ease-out]",
            wide ? "w-[min(820px,calc(100vw-32px))]" : "w-[min(620px,calc(100vw-32px))]",
          )}
        >
          <div className="tile-stripe h-1 rounded-t-[16px]" aria-hidden />
          <div className="p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Dialog.Title className="text-[20px] font-semibold">{title}</Dialog.Title>
                <Dialog.Description className="mt-1 text-[14px] text-ink-soft">{description}</Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button type="button" className="rounded-md p-1.5 text-ink-faint hover:bg-ink/5 hover:text-ink" aria-label="Yopiş">
                  <X className="size-5" />
                </button>
              </Dialog.Close>
            </div>
            <div className="mt-5">{children}</div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ------------------------------------------------------------------ source */

export function SourceDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated?: (s: LegalSource) => void;
}) {
  const [mode, setMode] = useState<"url" | "file" | "text">("url");
  const [file, setFile] = useState<File | null>(null);
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (fd: FormData) => api.createSource(fd),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ["sources"] });
      qc.invalidateQueries({ queryKey: ["collections"] });
      toast.success(`«${s.title}» qöşildi: ${s.n_articles} modda`);
      onCreated?.(s);
      onOpenChange(false);
      setFile(null);
    },
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    for (const k of ["url", "text", "file"]) if (k !== mode) fd.delete(k);
    if (mode === "file" && file) fd.set("file", file);
    if (!fd.get("code")) fd.delete("code");
    create.mutate(fd);
  }
  const tabs = [
    ["url", "lex.uz havola", Globe],
    ["file", "Fayl", FileUp],
    ["text", "Matn", Type],
  ] as const;
  return (
    <Shell
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) create.reset();
      }}
      title="Huquqiy manba qöşiş"
      description="Qonun, qaror yoki içki qoidalar. Matn avtomatik moddalarga ajratiladi."
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <Field label="Nomi" htmlFor="src-title">
            <Input id="src-title" name="title" required placeholder="Masalan, Tabiiy monopoliyalar töğrisida" autoComplete="off" />
          </Field>
          <Field label="Qisqa kod" htmlFor="src-code" hint="Ixtiyoriy">
            <Input id="src-code" name="code" placeholder="monopoliya" autoComplete="off" />
          </Field>
        </div>
        <div role="tablist" className="inline-flex w-fit rounded-[var(--radius-ctl)] bg-porcelain p-1">
          {tabs.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              onClick={() => setMode(key)}
              className={clsx(
                "inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3 text-[13.5px] font-medium transition-colors",
                mode === key ? "bg-sheet text-ink shadow-sm" : "text-ink-soft hover:text-ink",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
        {mode === "url" && (
          <Field label="Havola" htmlFor="src-url" hint="lex.uz dagi hujjat sahifasi. Boşqa saytdagi matn ham bölişi mumkin.">
            <Input id="src-url" name="url" type="url" required placeholder="https://lex.uz/docs/-6518381" />
          </Field>
        )}
        {mode === "file" && (
          <label className="flex cursor-pointer flex-col items-center gap-1.5 rounded-[var(--radius-panel)] border-2 border-dashed border-rule-strong px-6 py-8 text-center hover:border-ink-faint">
            <FileUp className="size-6 text-cobalt" aria-hidden />
            <span className="text-[14.5px] font-medium">{file ? file.name : "PDF, DOCX yoki TXT faylni tanlang"}</span>
            <span className="text-[12.5px] text-ink-faint">"N-modda" yoki "Статья N" sarlavhalari böyiça bölinadi</span>
            <input type="file" accept=".pdf,.docx,.txt,.html,.htm,.md" className="sr-only" required={!file} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        )}
        {mode === "text" && (
          <Field label="Matn" htmlFor="src-text" hint="Har bir modda yangi qatordan boşlansin: 1-modda. Nomi …">
            <Textarea id="src-text" name="text" required className="min-h-48 font-serif text-[14px]" />
          </Field>
        )}
        <ErrorNote error={create.error} />
        <div className="flex justify-end gap-2 border-t border-rule pt-5">
          <Dialog.Close asChild>
            <Button type="button" variant="ghost">
              Bekor qiliş
            </Button>
          </Dialog.Close>
          <Button type="submit" variant="primary" loading={create.isPending}>
            {create.isPending ? "Moddalarga ajratilmoqda" : "Qöşiş"}
          </Button>
        </div>
      </form>
    </Shell>
  );
}

/* ------------------------------------------------------------------ collection */

export function CollectionDialog({
  open,
  onOpenChange,
  collection,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  collection?: Collection | null;
  onSaved?: (c: Collection) => void;
}) {
  const qc = useQueryClient();
  const sources = useQuery({ queryKey: ["sources"], queryFn: api.sources, enabled: open });
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  const [sourceOpen, setSourceOpen] = useState(false);
  useEffect(() => {
    if (open) setPicked(new Set(collection?.sources.map((s) => s.id) ?? []));
  }, [open, collection]);
  const save = useMutation({
    mutationFn: (body: { name: string; description: string; source_ids: number[] }) =>
      collection ? api.updateCollection(collection.id, body) : api.createCollection(body),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ["collections"] });
      qc.invalidateQueries({ queryKey: ["collection", c.id] });
      qc.invalidateQueries({ queryKey: ["sources"] });
      toast.success(collection ? "Kolleksiya saqlandi" : "Kolleksiya yaratildi");
      onSaved?.(c);
      onOpenChange(false);
    },
  });
  const q = query.trim().toLowerCase();
  const list = useMemo(
    () => (sources.data ?? []).filter((s) => !q || s.title.toLowerCase().includes(q) || s.code.includes(q)),
    [sources.data, q],
  );
  const articles = (sources.data ?? []).filter((s) => picked.has(s.id)).reduce((n, s) => n + s.n_articles, 0);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    save.mutate({ name: String(fd.get("name")), description: String(fd.get("description") ?? ""), source_ids: [...picked] });
  }
  return (
    <>
      <Shell
        open={open}
        onOpenChange={(v) => {
          onOpenChange(v);
          if (!v) save.reset();
        }}
        wide
        title={collection ? "Kolleksiyani tahrirlaş" : "Yangi kolleksiya"}
        description="Hujjat faqat şu kolleksiyadagi manbalar bilan tekşiriladi. Kolleksiya saqlanadi va keyingi hujjatlarda qayta tanlanadi."
      >
        <form onSubmit={submit} className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nomi" htmlFor="col-name">
              <Input id="col-name" name="name" required defaultValue={collection?.name} placeholder="Masalan, Telekom tekşiruvi 2026" autoComplete="off" />
            </Field>
            <Field label="Izoh" htmlFor="col-desc">
              <Input id="col-desc" name="description" defaultValue={collection?.description} placeholder="Qaysi hujjatlar uçun" autoComplete="off" />
            </Field>
          </div>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13.5px] font-medium">
                Manbalar <span className="font-normal text-ink-faint">tanlandi: {picked.size}, {articles} modda</span>
              </p>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Qidiriş" className="h-9 w-48 pl-8" aria-label="Manbani qidiriş" />
                </div>
                <Button type="button" size="sm" icon={<Plus className="size-4" aria-hidden />} onClick={() => setSourceOpen(true)}>
                  Yangi manba
                </Button>
              </div>
            </div>
            <ul className="scroll-thin mt-3 grid max-h-[320px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {list.map((s) => {
                const on = picked.has(s.id);
                return (
                  <li key={s.id}>
                    <label
                      className={clsx(
                        "flex cursor-pointer items-start gap-3 rounded-[10px] border p-3 transition-colors",
                        on ? "border-cobalt bg-cobalt-50" : "border-rule hover:border-ink-faint",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => {
                          const next = new Set(picked);
                          if (on) next.delete(s.id);
                          else next.add(s.id);
                          setPicked(next);
                        }}
                        className="mt-1 size-4 accent-cobalt"
                      />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-medium leading-snug">{s.title}</span>
                        <span className="text-[12.5px] text-ink-faint">
                          {KIND_LABEL[s.kind]}, {s.n_articles} modda
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
          <ErrorNote error={save.error} />
          <div className="flex justify-end gap-2 border-t border-rule pt-5">
            <Dialog.Close asChild>
              <Button type="button" variant="ghost">
                Bekor qiliş
              </Button>
            </Dialog.Close>
            <Button type="submit" variant="primary" loading={save.isPending} icon={<FilePlus2 className="size-4" aria-hidden />}>
              {collection ? "Saqlaş" : "Kolleksiya yaratiş"}
            </Button>
          </div>
        </form>
      </Shell>
      <SourceDialog
        open={sourceOpen}
        onOpenChange={setSourceOpen}
        onCreated={(s) => setPicked((prev) => new Set(prev).add(s.id))}
      />
    </>
  );
}

/** The library dialogs' frame (stripe, title, close button), for other pages' dialogs. */
export { Shell as DialogShell };
