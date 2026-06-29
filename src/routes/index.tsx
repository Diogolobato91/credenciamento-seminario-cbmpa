import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Search, CheckCircle2, Circle, Users, UserCheck, Download, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type Attendee = {
  id: string;
  name: string;
  cpf: string | null;
  checked_in: boolean;
  checked_in_at: string | null;
};

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Credenciamento DGSCI" },
      { name: "description", content: "Sistema de credenciamento e check-in do seminário DGSCI." },
    ],
  }),
  component: Index,
});

function normalize(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function formatCpf(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function Index() {
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [pendingUncheck, setPendingUncheck] = useState<Attendee | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCpf, setNewCpf] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let mounted = true;
    supabase
      .from("attendees")
      .select("*")
      .order("name", { ascending: true })
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) toast.error("Erro ao carregar lista");
        else setAttendees(data as Attendee[]);
        setLoading(false);
      });

    const channel = supabase
      .channel("attendees-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendees" },
        (payload) => {
          setAttendees((prev) => {
            if (payload.eventType === "UPDATE") {
              return prev.map((a) =>
                a.id === (payload.new as Attendee).id ? (payload.new as Attendee) : a,
              );
            }
            if (payload.eventType === "INSERT") {
              const n = payload.new as Attendee;
              if (prev.some((a) => a.id === n.id)) return prev;
              return [...prev, n].sort((a, b) => a.name.localeCompare(b.name, "pt"));
            }
            if (payload.eventType === "DELETE") {
              return prev.filter((a) => a.id !== (payload.old as Attendee).id);
            }
            return prev;
          });
        },
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = normalize(search.trim());
    if (!q) return attendees;
    const qDigits = q.replace(/\D/g, "");
    return attendees.filter((a) => {
      if (normalize(a.name).includes(q)) return true;
      if (qDigits && a.cpf && a.cpf.replace(/\D/g, "").includes(qDigits)) return true;
      return false;
    });
  }, [attendees, search]);

  const checkedCount = attendees.filter((a) => a.checked_in).length;
  const total = attendees.length;

  async function setCheckin(att: Attendee, checked: boolean) {
    setAttendees((prev) =>
      prev.map((a) =>
        a.id === att.id
          ? { ...a, checked_in: checked, checked_in_at: checked ? new Date().toISOString() : null }
          : a,
      ),
    );
    const { error } = await supabase
      .from("attendees")
      .update({
        checked_in: checked,
        checked_in_at: checked ? new Date().toISOString() : null,
      })
      .eq("id", att.id);
    if (error) {
      toast.error("Falha ao atualizar. Tente novamente.");
      setAttendees((prev) => prev.map((a) => (a.id === att.id ? att : a)));
    } else {
      toast.success(checked ? `Check-in: ${att.name}` : `Check-in desfeito: ${att.name}`);
    }
  }

  function handleToggle(att: Attendee) {
    if (att.checked_in) {
      setPendingUncheck(att);
    } else {
      setCheckin(att, true);
    }
  }

  async function handleAddPerson() {
    const name = newName.trim();
    const cpfDigits = newCpf.replace(/\D/g, "");
    if (!name) {
      toast.error("Informe o nome.");
      return;
    }
    if (cpfDigits && cpfDigits.length !== 11) {
      toast.error("CPF deve ter 11 dígitos.");
      return;
    }
    setAdding(true);
    const { data, error } = await supabase
      .from("attendees")
      .insert({ name, cpf: cpfDigits ? formatCpf(cpfDigits) : null })
      .select()
      .single();
    setAdding(false);
    if (error) {
      toast.error("Falha ao cadastrar.");
      return;
    }
    if (data) {
      setAttendees((prev) =>
        prev.some((a) => a.id === (data as Attendee).id)
          ? prev
          : [...prev, data as Attendee].sort((a, b) => a.name.localeCompare(b.name, "pt")),
      );
    }
    toast.success(`Cadastrado: ${name}`);
    setNewName("");
    setNewCpf("");
    setAddOpen(false);
  }

  function handleDownloadPdf() {
    const sorted = [...attendees].sort((a, b) => a.name.localeCompare(b.name, "pt"));
    const presentes = sorted.filter((a) => a.checked_in);
    const ausentes = sorted.filter((a) => !a.checked_in);

    const doc = new jsPDF();
    const now = new Date();
    const dateStr = now.toLocaleString("pt-BR");

    doc.setFontSize(16);
    doc.text("Credenciamento DGSCI - Relatório", 14, 16);
    doc.setFontSize(10);
    doc.text(`Gerado em: ${dateStr}`, 14, 23);
    doc.text(
      `Total: ${attendees.length}  |  Presentes: ${presentes.length}  |  Ausentes: ${ausentes.length}`,
      14,
      29,
    );

    autoTable(doc, {
      startY: 35,
      head: [[`Presentes (${presentes.length})`, "CPF", "Horário do Check-in"]],
      body: presentes.map((a) => [
        a.name,
        a.cpf ?? "—",
        a.checked_in_at
          ? new Date(a.checked_in_at).toLocaleString("pt-BR", {
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "—",
      ]),
      headStyles: { fillColor: [22, 163, 74] },
      styles: { fontSize: 9 },
    });

    autoTable(doc, {
      head: [[`Ausentes (${ausentes.length})`, "CPF"]],
      body: ausentes.map((a) => [a.name, a.cpf ?? "—"]),
      headStyles: { fillColor: [120, 120, 120] },
      styles: { fontSize: 9 },
    });

    const stamp = now.toISOString().slice(0, 16).replace(/[:T]/g, "-");
    doc.save(`credenciamento-dgsci-${stamp}.pdf`);
  }

  return (
    <div className="min-h-screen bg-background">
      <Toaster position="top-center" richColors />
      <header className="sticky top-0 z-10 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/75">
        <div className="mx-auto max-w-3xl px-4 py-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight">Credenciamento DGSCI</h1>
              <p className="text-xs text-muted-foreground">Seminário — entrada do evento</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="gap-1.5">
                <Users className="h-3.5 w-3.5" /> {total}
              </Badge>
              <Badge className="gap-1.5 bg-emerald-600 hover:bg-emerald-600">
                <UserCheck className="h-3.5 w-3.5" /> {checkedCount}
              </Badge>
              <Button
                variant="default"
                size="sm"
                onClick={() => setAddOpen(true)}
                className="gap-1.5"
                title="Cadastrar pessoa"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Cadastrar</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadPdf}
                className="gap-1.5"
                title="Baixar relatório em PDF"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">PDF</span>
              </Button>
            </div>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar nome ou CPF..."
              className="h-12 pl-9 text-base"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-4">
        {loading ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Carregando...</p>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Nenhum participante encontrado.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {filtered.map((a) => (
              <li key={a.id}>
                <button
                  onClick={() => handleToggle(a)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent ${
                    a.checked_in ? "bg-emerald-50 dark:bg-emerald-950/30" : ""
                  }`}
                >
                  {a.checked_in ? (
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="h-6 w-6 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate font-medium ${
                        a.checked_in ? "text-emerald-900 dark:text-emerald-200" : ""
                      }`}
                    >
                      {a.name}
                    </p>
                    {a.cpf && (
                      <p className="text-xs text-muted-foreground">CPF: {a.cpf}</p>
                    )}
                    {a.checked_in && a.checked_in_at && (
                      <p className="text-xs text-emerald-700/80 dark:text-emerald-300/70">
                        Check-in às{" "}
                        {new Date(a.checked_in_at).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    )}
                  </div>
                  <Badge
                    variant={a.checked_in ? "default" : "outline"}
                    className={a.checked_in ? "bg-emerald-600 hover:bg-emerald-600" : ""}
                  >
                    {a.checked_in ? "Presente" : "Pendente"}
                  </Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cadastrar pessoa</DialogTitle>
            <DialogDescription>
              Adicione um novo participante à lista de credenciamento.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="new-name">Nome completo</Label>
              <Input
                id="new-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nome do participante"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-cpf">CPF</Label>
              <Input
                id="new-cpf"
                value={newCpf}
                onChange={(e) => setNewCpf(formatCpf(e.target.value))}
                placeholder="000.000.000-00"
                inputMode="numeric"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)} disabled={adding}>
              Cancelar
            </Button>
            <Button onClick={handleAddPerson} disabled={adding}>
              {adding ? "Cadastrando..." : "Cadastrar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!pendingUncheck}
        onOpenChange={(o) => !o && setPendingUncheck(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desfazer check-in?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover o check-in de{" "}
              <strong>{pendingUncheck?.name}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingUncheck) setCheckin(pendingUncheck, false);
                setPendingUncheck(null);
              }}
            >
              Sim, desfazer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
