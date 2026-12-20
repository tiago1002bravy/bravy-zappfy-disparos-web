'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export interface WebinarNumber {
  id: string;
  label: string;
  instanceName: string;
  displayPhoneNumber: string | null;
  active: boolean;
  priority: number;
}

const names = (l: WebinarNumber[]) =>
  l.map((n) => `${n.label}${n.displayPhoneNumber ? ` (${n.displayPhoneNumber})` : ''}${n.active ? '' : ' [inativo]'}`).join(', ');

/** Números do webinário (definidos em Configurações → Instâncias) + admins reserva do link. */
export function WebinarNumbersPanel({
  shortlink,
}: {
  shortlink: { id: string; reserveAdmins?: string[]; creators?: WebinarNumber[]; senders?: WebinarNumber[] };
}) {
  const creators = shortlink.creators ?? [];
  const senders = shortlink.senders ?? [];

  const configured = creators.length + senders.length > 0;
  const alerts: string[] = [];
  if (configured && creators.length === 0) alerts.push('Tem números de Disparo e nenhum Criador: grupo novo não vai ser criado.');
  if (configured && creators.length > 0 && creators.every((c) => !c.active)) alerts.push('Criador inativo: grupo novo não vai ser criado até ele voltar.');
  if (configured && senders.length === 0) alerts.push('Nenhum número de Disparo: disparos deste link usam o pool geral.');
  const noPhone = senders.filter((s) => !s.displayPhoneNumber);
  if (noPhone.length) alerts.push(`Disparo sem telefone (não entra como admin nos grupos novos): ${names(noPhone)}.`);

  return (
    <div className="rounded-md border p-3 space-y-2">
      <h3 className="text-sm font-medium">Números do webinário</h3>
      {configured ? (
        <div className="text-sm space-y-0.5">
          <p>
            <span className="text-muted-foreground">Criador:</span> {creators.length ? names(creators) : '—'}
          </p>
          <p>
            <span className="text-muted-foreground">Disparo:</span> {senders.length ? names(senders) : '—'}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Pool geral (nenhum número com função neste link). Defina em Configurações → Instâncias → Webinários.
        </p>
      )}
      {alerts.map((a) => (
        <p key={a} className="text-xs text-amber-700 dark:text-amber-400 flex gap-1.5">
          <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
          {a}
        </p>
      ))}
      <ReserveAdminsEditor
        key={`${shortlink.id}:${(shortlink.reserveAdmins ?? []).join(',')}`}
        shortlinkId={shortlink.id}
        initial={shortlink.reserveAdmins ?? []}
      />
      <p className="text-xs text-muted-foreground">
        Admins reserva entram como admin nos grupos novos criados pelo Criador, junto com os números de Disparo. Não disparam.
      </p>
    </div>
  );
}

function ReserveAdminsEditor({ shortlinkId, initial }: { shortlinkId: string; initial: string[] }) {
  const qc = useQueryClient();
  const [reserve, setReserve] = useState(() => initial.join(', '));
  const saveReserve = useMutation({
    mutationFn: async () =>
      api.patch(`/shortlinks/${shortlinkId}`, {
        reserveAdmins: reserve.split(/[,;\n]+/).map((p) => p.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      toast.success('Admins reserva salvos');
      qc.invalidateQueries({ queryKey: ['shortlinks'] });
    },
    onError: () => toast.error('Falha ao salvar admins reserva'),
  });
  return (
    <div className="flex items-center gap-2 pt-1">
      <Input
        value={reserve}
        onChange={(e) => setReserve(e.target.value)}
        placeholder="Admins reserva (ex.: 5521999990000, separados por vírgula)"
        className="h-8 text-sm"
      />
      <Button size="sm" variant="outline" onClick={() => saveReserve.mutate()} disabled={saveReserve.isPending}>
        Salvar
      </Button>
    </div>
  );
}
