'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, Loader2, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export type WebinarRole = 'CREATOR' | 'SENDER';

export interface InstanceRole {
  shortlinkId: string;
  slug: string;
  role: WebinarRole;
}

export const ROLE_LABELS: Record<WebinarRole, string> = {
  CREATOR: 'Criador',
  SENDER: 'Disparo',
};

interface ShortlinkOption {
  id: string;
  slug: string;
  active: boolean;
}

interface Row {
  shortlinkId: string;
  role: WebinarRole;
}

/**
 * Funções do número por webinário (link). Criador cria os grupos novos e coloca
 * os números de Disparo como admins; Disparo reveza os envios nos grupos do link.
 * Número sem função fica no pool geral.
 */
export function InstanceRolesDialog({
  instance,
  onOpenChange,
}: {
  instance: { id: string; label: string; roles?: InstanceRole[] } | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={!!instance} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl w-[95vw]">
        {instance && <RolesEditor key={instance.id} instance={instance} onOpenChange={onOpenChange} />}
      </DialogContent>
    </Dialog>
  );
}

function RolesEditor({
  instance,
  onOpenChange,
}: {
  instance: { id: string; label: string; roles?: InstanceRole[] };
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<Row[]>(() =>
    (instance.roles ?? []).map((r) => ({ shortlinkId: r.shortlinkId, role: r.role })),
  );
  const [warnings, setWarnings] = useState<string[]>([]);

  const { data: shortlinks = [] } = useQuery<ShortlinkOption[]>({
    queryKey: ['shortlinks'],
    queryFn: async () => (await api.get('/shortlinks')).data,
  });

  const save = useMutation({
    mutationFn: async () =>
      (await api.put(`/instances/${instance.id}/roles`, { roles: rows.filter((r) => r.shortlinkId) })).data as {
        warnings: string[];
        displayPhoneNumber: string | null;
      },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['instances'] });
      qc.invalidateQueries({ queryKey: ['shortlinks'] });
      if (data.warnings.length) {
        setWarnings(data.warnings);
        toast.warning('Salvo, com avisos. Confira antes de fechar.');
      } else {
        toast.success('Webinários do número salvos');
        onOpenChange(false);
      }
    },
    onError: (err: unknown) => {
      const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
      toast.error(Array.isArray(m) ? m.join(', ') : typeof m === 'string' ? m : 'Falha ao salvar');
    },
  });

  const used = new Set(rows.map((r) => r.shortlinkId));
  const options = shortlinks.filter((s) => s.active).sort((a, b) => a.slug.localeCompare(b.slug));
  const linkLabels = Object.fromEntries(shortlinks.map((s) => [s.id, s.slug]));

  return (
    <>
        <DialogHeader>
          <DialogTitle>Webinários de {instance.label}</DialogTitle>
          <DialogDescription>
            Criador cria os grupos novos e já coloca os números de Disparo como admins (não manda mensagem). Disparo
            reveza os envios só nos grupos do link. Sem nenhuma linha, o número fica no pool geral.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {rows.length === 0 && <p className="text-sm text-muted-foreground">Pool geral (nenhum webinário).</p>}
          {rows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <Select
                value={row.shortlinkId}
                items={linkLabels}
                onValueChange={(v) => setRows(rows.map((r, i) => (i === idx ? { ...r, shortlinkId: v ?? "" } : r)))}
              >
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Escolha o link do webinário" />
                </SelectTrigger>
                <SelectContent>
                  {options
                    .filter((s) => s.id === row.shortlinkId || !used.has(s.id))
                    .map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.slug}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Select
                value={row.role}
                items={ROLE_LABELS}
                onValueChange={(v) => setRows(rows.map((r, i) => (i === idx && v ? { ...r, role: v as WebinarRole } : r)))}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CREATOR">{ROLE_LABELS.CREATOR}</SelectItem>
                  <SelectItem value="SENDER">{ROLE_LABELS.SENDER}</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-destructive"
                onClick={() => setRows(rows.filter((_, i) => i !== idx))}
                title="Remover"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRows([...rows, { shortlinkId: '', role: 'SENDER' }])}
            disabled={rows.length >= options.length}
          >
            <Plus className="size-3.5 mr-1.5" />
            Adicionar webinário
          </Button>
        </div>

        {warnings.length > 0 && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 space-y-1">
            {warnings.map((w, i) => (
              <p key={i} className="text-xs text-amber-700 dark:text-amber-400 flex gap-1.5">
                <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
                {w}
              </p>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {warnings.length ? 'Fechar' : 'Cancelar'}
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || rows.some((r) => !r.shortlinkId)}>
            {save.isPending && <Loader2 className="size-4 mr-1.5 animate-spin" />}
            Salvar
          </Button>
        </div>
    </>
  );
}
