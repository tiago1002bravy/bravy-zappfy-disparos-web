'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import {
  Building2,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  Power,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { InstanceRolesDialog, ROLE_LABELS, type InstanceRole } from '@/components/instance-roles-dialog';

interface Tenant {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  failureWebhookUrl: string | null;
  defaultParticipants: string[];
  autoJoinPhones: string[];
}

interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

type Section =
  | 'geral'
  | 'minha-conexao'
  | 'usuarios'
  | 'participantes'
  | 'grupos-defaults'
  | 'api-keys'
  | 'workspace-requests';

const SECTIONS: { id: Section; label: string; icon: typeof Building2; description: string }[] = [
  {
    id: 'geral',
    label: 'Geral',
    icon: Building2,
    description: 'Conta, fuso horário e webhook de notificação.',
  },
  {
    id: 'minha-conexao',
    label: 'Instancias',
    icon: MessageCircle,
    description: 'Pool de instancias WhatsApp com failover automatico.',
  },
  {
    id: 'usuarios',
    label: 'Usuários',
    icon: UserCog,
    description: 'Equipe da conta. Cada usuário tem o próprio WhatsApp.',
  },
  {
    id: 'participantes',
    label: 'Participantes',
    icon: Users,
    description: 'Contatos adicionados automaticamente em novos grupos.',
  },
  {
    id: 'grupos-defaults',
    label: 'Defaults de grupos',
    icon: Users,
    description: 'Admins, descrição, foto e permissões aplicados em todo grupo criado.',
  },
  {
    id: 'api-keys',
    label: 'API Keys',
    icon: KeyRound,
    description: 'Chaves para integrações externas (n8n, scripts).',
  },
];

// Aba 'workspace-requests' aparece apenas pra super-admins (filtragem feita no render)
const SUPERADMIN_SECTION: { id: Section; label: string; icon: typeof Building2; description: string } = {
  id: 'workspace-requests',
  label: 'Solicitações',
  icon: ShieldCheck,
  description: 'Aprovar ou rejeitar pedidos de novos workspaces (super-admin).',
};

interface Instance {
  id: string;
  label: string;
  instanceName: string;
  provider: 'UAZAPI' | 'CLOUD_API';
  phoneNumberId: string | null;
  wabaId: string | null;
  displayPhoneNumber: string | null;
  dailyCap: number | null;
  priority: number;
  active: boolean;
  lastFailedAt: string | null;
  failureCount: number;
  createdAt: string;
  roles?: InstanceRole[];
  /** Mesmo número de uma linha com função: fica fora do pool geral. */
  sameChipAs?: string | null;
}

interface UserListItem {
  id: string;
  name: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'OPERATOR';
  instanceName: string | null;
  hasInstanceToken: boolean;
  createdAt: string;
  isMe: boolean;
}

interface Me {
  id: string;
  email: string;
  name: string;
  role: string;
  instanceName: string | null;
  hasInstanceToken: boolean;
  isSuperAdmin: boolean;
}

interface WorkspaceRequest {
  id: string;
  name: string;
  slug: string;
  requesterName: string;
  requesterEmail: string;
  reason: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedAt: string | null;
  reviewedByEmail: string | null;
  rejectionReason: string | null;
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const [section, setSection] = useState<Section>('geral');

  const { data: tenant } = useQuery<Tenant>({
    queryKey: ['tenant'],
    queryFn: async () => (await api.get('/tenant')).data,
  });

  const [tz, setTz] = useState('');
  const [webhook, setWebhook] = useState('');
  const [keyName, setKeyName] = useState('');
  const [newKeyPlain, setNewKeyPlain] = useState<string | null>(null);

  const [defaultParticipants, setDefaultParticipants] = useState('');
  const [autoJoinPhones, setAutoJoinPhones] = useState('');

  // Defaults de grupos
  const [defaultGroupAdmins, setDefaultGroupAdmins] = useState('');
  const [defaultGroupDescription, setDefaultGroupDescription] = useState('');
  const [defaultGroupLocked, setDefaultGroupLocked] = useState(true);
  const [defaultGroupAnnounce, setDefaultGroupAnnounce] = useState(true);

  const { data: me } = useQuery<Me>({
    queryKey: ['me'],
    queryFn: async () => (await api.get('/users/me')).data,
  });

  // ----- Instance pool -----
  const { data: instances = [] } = useQuery<Instance[]>({
    queryKey: ['instances'],
    queryFn: async () => (await api.get('/instances')).data,
  });

  const [newInstProvider, setNewInstProvider] = useState<'UAZAPI' | 'CLOUD_API'>('UAZAPI');
  const [newInstLabel, setNewInstLabel] = useState('');
  const [newInstName, setNewInstName] = useState('');
  const [newInstToken, setNewInstToken] = useState('');
  const [newInstPhoneNumberId, setNewInstPhoneNumberId] = useState('');
  const [newInstWabaId, setNewInstWabaId] = useState('');
  const [newInstDisplayPhone, setNewInstDisplayPhone] = useState('');
  const [newInstDailyCap, setNewInstDailyCap] = useState('');
  const [newInstPriority, setNewInstPriority] = useState(0);
  const [editingInst, setEditingInst] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editToken, setEditToken] = useState('');
  const [editPriority, setEditPriority] = useState(0);
  const [checkingInst, setCheckingInst] = useState<string | null>(null);
  const [rolesInst, setRolesInst] = useState<Instance | null>(null);

  const createInstance = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> =
        newInstProvider === 'CLOUD_API'
          ? {
              provider: 'CLOUD_API',
              label: newInstLabel,
              phoneNumberId: newInstPhoneNumberId,
              wabaId: newInstWabaId,
              accessToken: newInstToken,
              priority: newInstPriority,
            }
          : {
              label: newInstLabel,
              instanceName: newInstName,
              instanceToken: newInstToken,
              priority: newInstPriority,
            };
      if (newInstProvider === 'CLOUD_API' && newInstDisplayPhone) payload.displayPhoneNumber = newInstDisplayPhone;
      if (newInstProvider === 'CLOUD_API' && newInstDailyCap) payload.dailyCap = Number(newInstDailyCap);
      await api.post('/instances', payload);
    },
    onSuccess: () => {
      toast.success('Instancia adicionada');
      setNewInstLabel('');
      setNewInstName('');
      setNewInstToken('');
      setNewInstPhoneNumberId('');
      setNewInstWabaId('');
      setNewInstDisplayPhone('');
      setNewInstDailyCap('');
      setNewInstPriority(0);
      qc.invalidateQueries({ queryKey: ['instances'] });
    },
    onError: (err: unknown) => {
      const m = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof m === 'string' ? m : 'Falha ao criar instancia');
    },
  });

  const updateInstance = useMutation({
    mutationFn: async (inst: Instance) => {
      const payload: Record<string, unknown> = { label: editLabel, priority: editPriority };
      if (editToken) payload[inst.provider === 'CLOUD_API' ? 'accessToken' : 'instanceToken'] = editToken;
      await api.patch(`/instances/${inst.id}`, payload);
    },
    onSuccess: () => {
      toast.success('Instancia atualizada');
      setEditingInst(null);
      setEditToken('');
      qc.invalidateQueries({ queryKey: ['instances'] });
    },
  });

  const toggleInstance = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      await api.patch(`/instances/${id}`, { active });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['instances'] });
    },
  });

  const removeInstance = useMutation({
    mutationFn: async (id: string) => api.delete(`/instances/${id}`),
    onSuccess: () => {
      toast.success('Instancia removida');
      qc.invalidateQueries({ queryKey: ['instances'] });
    },
  });

  const checkInstance = async (id: string) => {
    setCheckingInst(id);
    try {
      const { data } = await api.post(`/instances/${id}/check`);
      if (data.connected && data.groupCount !== undefined) {
        toast.success(`Conectada (${data.groupCount} grupos)`);
      } else if (data.connected) {
        toast.success(
          `Conectada${data.displayPhoneNumber ? ` (${data.displayPhoneNumber})` : ''}${data.qualityRating ? ` · qualidade ${data.qualityRating}` : ''}`,
        );
        qc.invalidateQueries({ queryKey: ['instances'] });
      } else {
        toast.error(`Desconectada: ${data.error}`);
      }
    } catch {
      toast.error('Falha ao verificar');
    }
    setCheckingInst(null);
  };

  // ----- Multi-user (equipe da conta) -----
  const { data: users = [] } = useQuery<UserListItem[]>({
    queryKey: ['users'],
    queryFn: async () => (await api.get('/users')).data,
  });

  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'OWNER' | 'ADMIN' | 'OPERATOR'>('OPERATOR');

  const createUser = useMutation({
    mutationFn: async () => {
      await api.post('/users', {
        name: newUserName,
        email: newUserEmail.toLowerCase().trim(),
        password: newUserPassword,
        role: newUserRole,
      });
    },
    onSuccess: () => {
      toast.success('Usuário criado');
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserRole('OPERATOR');
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err: unknown) => {
      const m = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof m === 'string' ? m : 'Falha ao criar usuário');
    },
  });

  const removeUser = useMutation({
    mutationFn: async (id: string) => api.delete(`/users/${id}`),
    onSuccess: () => {
      toast.success('Usuário removido');
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err: unknown) => {
      const m = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof m === 'string' ? m : 'Falha ao remover');
    },
  });

  // ----- Workspace requests (super-admin) -----
  const isSuperAdmin = !!me?.isSuperAdmin;
  const { data: workspaceRequests = [] } = useQuery<WorkspaceRequest[]>({
    queryKey: ['workspace-requests'],
    queryFn: async () => (await api.get('/workspace-requests')).data,
    enabled: isSuperAdmin,
  });

  const approveRequest = useMutation({
    mutationFn: async (id: string) => api.post(`/workspace-requests/${id}/approve`),
    onSuccess: () => {
      toast.success('Workspace aprovado e criado');
      qc.invalidateQueries({ queryKey: ['workspace-requests'] });
    },
    onError: (err: unknown) => {
      const m = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof m === 'string' ? m : 'Falha ao aprovar');
    },
  });

  const rejectRequest = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      api.post(`/workspace-requests/${id}/reject`, { reason }),
    onSuccess: () => {
      toast.success('Solicitação rejeitada');
      qc.invalidateQueries({ queryKey: ['workspace-requests'] });
    },
  });

  const visibleSections = isSuperAdmin ? [...SECTIONS, SUPERADMIN_SECTION] : SECTIONS;

  useEffect(() => {
    if (tenant) {
      setTz(tenant.timezone);
      setWebhook(tenant.failureWebhookUrl ?? '');
      setDefaultParticipants((tenant.defaultParticipants ?? []).join('\n'));
      setAutoJoinPhones((tenant.autoJoinPhones ?? []).join('\n'));
    }
  }, [tenant]);

  const { data: groupDefaults } = useQuery<{
    defaultGroupAdmins: string[];
    defaultGroupDescription: string | null;
    defaultGroupPictureMediaId: string | null;
    defaultGroupLocked: boolean;
    defaultGroupAnnounce: boolean;
  }>({
    queryKey: ['tenant-defaults'],
    queryFn: async () => (await api.get('/tenant/defaults')).data,
  });

  useEffect(() => {
    if (groupDefaults) {
      setDefaultGroupAdmins((groupDefaults.defaultGroupAdmins ?? []).join('\n'));
      setDefaultGroupDescription(groupDefaults.defaultGroupDescription ?? '');
      setDefaultGroupLocked(groupDefaults.defaultGroupLocked);
      setDefaultGroupAnnounce(groupDefaults.defaultGroupAnnounce);
    }
  }, [groupDefaults]);

  const updateGroupDefaults = useMutation({
    mutationFn: async () => {
      const admins = defaultGroupAdmins
        .split(/[\s,;]+/)
        .map((p) => p.trim().replace(/\D/g, ''))
        .filter((p) => p.length >= 10 && p.length <= 15);
      await api.patch('/tenant/group-defaults', {
        defaultGroupAdmins: admins,
        defaultGroupDescription: defaultGroupDescription || null,
        defaultGroupLocked,
        defaultGroupAnnounce,
      });
    },
    onSuccess: () => {
      toast.success('Defaults de grupos salvos');
      qc.invalidateQueries({ queryKey: ['tenant-defaults'] });
    },
    onError: (err: unknown) => {
      const m = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof m === 'string' ? m : 'Falha ao salvar');
    },
  });

  const updateTenant = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        timezone: tz,
        failureWebhookUrl: webhook || null,
        defaultParticipants: defaultParticipants
          .split(/[\s,;]+/)
          .map((p) => p.trim().replace(/\D/g, ''))
          .filter((p) => p.length >= 10 && p.length <= 15),
        autoJoinPhones: autoJoinPhones
          .split(/[\s,;]+/)
          .map((p) => p.trim().replace(/\D/g, ''))
          .filter((p) => p.length >= 10 && p.length <= 15),
      };
      await api.patch('/tenant', payload);
    },
    onSuccess: () => {
      toast.success('Configurações salvas');
      qc.invalidateQueries({ queryKey: ['tenant'] });
    },
  });

  const { data: keys = [] } = useQuery<ApiKey[]>({
    queryKey: ['api-keys'],
    queryFn: async () => (await api.get('/api-keys')).data,
  });

  const createKey = useMutation({
    mutationFn: async () => (await api.post('/api-keys', { name: keyName, scopes: ['*'] })).data,
    onSuccess: (data: { plain: string }) => {
      setNewKeyPlain(data.plain);
      setKeyName('');
      qc.invalidateQueries({ queryKey: ['api-keys'] });
    },
  });

  const revokeKey = useMutation({
    mutationFn: async (id: string) => api.delete(`/api-keys/${id}`),
    onSuccess: () => {
      toast.success('Chave revogada');
      qc.invalidateQueries({ queryKey: ['api-keys'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1 pb-4 border-b">
        <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie sua conta, integrações e padrões usados em toda a plataforma.
        </p>
      </div>

      <div className="flex gap-8">
        <aside className="w-56 shrink-0">
          <nav className="flex flex-col gap-0.5 sticky top-4">
            {visibleSections.map((s) => {
              const Icon = s.icon;
              const active = section === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSection(s.id)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors text-left',
                    active
                      ? 'bg-muted font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )}
                >
                  <Icon className={cn('size-4 shrink-0', active && 'text-foreground')} />
                  {s.label}
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="flex-1 max-w-3xl space-y-8 min-w-0">
          {section === 'geral' && (
            <SectionPanel
              title="Geral"
              description="Informações da conta, fuso horário e notificação de falhas."
              footer={
                <Button onClick={() => updateTenant.mutate()} disabled={updateTenant.isPending}>
                  {updateTenant.isPending ? 'Salvando…' : 'Salvar'}
                </Button>
              }
            >
              <FormRow
                label="Conta"
                helper="Identificador da organização. Não pode ser alterado por aqui."
              >
                <div className="flex h-9 items-center gap-2 rounded-md border bg-muted/30 px-3 text-sm">
                  <span className="font-medium">{tenant?.name ?? '—'}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    ({tenant?.slug ?? '—'})
                  </span>
                </div>
              </FormRow>

              <FormRow
                label="Fuso horário"
                helper="Usado pra agendar disparos no horário local correto."
              >
                <Input value={tz} onChange={(e) => setTz(e.target.value)} placeholder="America/Sao_Paulo" />
              </FormRow>

              <FormRow
                label="Webhook de falhas"
                helper="URL chamada quando um disparo falha. Deixe em branco pra desativar."
              >
                <Input
                  type="url"
                  value={webhook}
                  onChange={(e) => setWebhook(e.target.value)}
                  placeholder="https://hooks.exemplo.com/zappfy"
                />
              </FormRow>

              <FormRow
                label="Auto-join em rotação"
                helper="Números adicionados automaticamente no próximo grupo quando QUALQUER shortlink rotaciona (ex: você quer ser admitido sozinho no novo grupo da fila). Um por linha, formato E.164 sem +, ex: 5521980941184. Deixe vazio pra desativar."
              >
                <Textarea
                  rows={3}
                  value={autoJoinPhones}
                  onChange={(e) => setAutoJoinPhones(e.target.value)}
                  placeholder="5521980941184"
                  className="font-mono text-xs"
                />
              </FormRow>
            </SectionPanel>
          )}

          {section === 'minha-conexao' && (
            <SectionPanel
              title="Instancias WhatsApp"
              description="Pool de instancias do workspace. Disparos usam a primeira instancia ativa. Se falhar, tenta a proxima automaticamente (failover). Ordene pela prioridade (menor = tenta primeiro)."
            >
              <FormRow
                label="Adicionar instancia"
                helper="Uazapi: nome (UUID da sessao) + token. Cloud API oficial (Meta): Phone Number ID, WABA ID e access token permanente."
              >
                <form
                  autoComplete="off"
                  onSubmit={(e) => { e.preventDefault(); createInstance.mutate(); }}
                  className="space-y-2"
                >
                  <Select
                    value={newInstProvider}
                    onValueChange={(v) => setNewInstProvider((v as 'UAZAPI' | 'CLOUD_API') ?? 'UAZAPI')}
                  >
                    <SelectTrigger className="w-full md:w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="UAZAPI">Uazapi (nao-oficial, grupos)</SelectItem>
                      <SelectItem value="CLOUD_API">Cloud API oficial (Meta, 1:1)</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <Input
                      placeholder="Label (ex: Chip Marketing)"
                      value={newInstLabel}
                      onChange={(e) => setNewInstLabel(e.target.value)}
                      autoComplete="off"
                    />
                    {newInstProvider === 'UAZAPI' ? (
                      <>
                        <Input
                          placeholder="Instance Name (UUID)"
                          value={newInstName}
                          onChange={(e) => setNewInstName(e.target.value)}
                          className="font-mono text-xs"
                          autoComplete="off"
                        />
                        <Input
                          type="password"
                          placeholder="Token Zappfy"
                          value={newInstToken}
                          onChange={(e) => setNewInstToken(e.target.value)}
                          className="font-mono"
                          autoComplete="new-password"
                        />
                      </>
                    ) : (
                      <>
                        <Input
                          placeholder="Phone Number ID"
                          value={newInstPhoneNumberId}
                          onChange={(e) => setNewInstPhoneNumberId(e.target.value)}
                          className="font-mono text-xs"
                          autoComplete="off"
                        />
                        <Input
                          placeholder="WABA ID"
                          value={newInstWabaId}
                          onChange={(e) => setNewInstWabaId(e.target.value)}
                          className="font-mono text-xs"
                          autoComplete="off"
                        />
                        <Input
                          type="password"
                          placeholder="Access token (System User)"
                          value={newInstToken}
                          onChange={(e) => setNewInstToken(e.target.value)}
                          className="font-mono"
                          autoComplete="new-password"
                        />
                        <Input
                          placeholder="Numero exibido (opcional, ex: +55 11 9...)"
                          value={newInstDisplayPhone}
                          onChange={(e) => setNewInstDisplayPhone(e.target.value)}
                          autoComplete="off"
                        />
                        <Input
                          type="number"
                          placeholder="Limite de envios/24h (opcional)"
                          value={newInstDailyCap}
                          onChange={(e) => setNewInstDailyCap(e.target.value)}
                          min={1}
                        />
                      </>
                    )}
                    <Input
                      type="number"
                      placeholder="Prioridade (0 = primeira)"
                      value={newInstPriority}
                      onChange={(e) => setNewInstPriority(Number(e.target.value))}
                      min={0}
                    />
                  </div>
                  <div className="pt-2">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        !newInstLabel ||
                        !newInstToken ||
                        (newInstProvider === 'UAZAPI' ? !newInstName : !newInstPhoneNumberId || !newInstWabaId) ||
                        createInstance.isPending
                      }
                    >
                      <Plus className="size-4 mr-1.5" />
                      Adicionar
                    </Button>
                  </div>
                </form>
              </FormRow>

              <div className="space-y-2 pt-2">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Instancias ({instances.length})
                </Label>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead>Label</TableHead>
                        <TableHead>Provider</TableHead>
                        <TableHead>Conexao</TableHead>
                        <TableHead>Webinários</TableHead>
                        <TableHead className="text-center">Prioridade</TableHead>
                        <TableHead className="text-center">Status</TableHead>
                        <TableHead className="text-center">Falhas</TableHead>
                        <TableHead className="w-32" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {instances.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                            Nenhuma instancia cadastrada. Adicione acima.
                          </TableCell>
                        </TableRow>
                      )}
                      {instances.map((inst) => (
                        <TableRow key={inst.id}>
                          <TableCell className="font-medium">
                            {editingInst === inst.id ? (
                              <Input
                                value={editLabel}
                                onChange={(e) => setEditLabel(e.target.value)}
                                className="h-7 text-sm"
                              />
                            ) : (
                              inst.label
                            )}
                          </TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium',
                                inst.provider === 'CLOUD_API'
                                  ? 'border-sky-300 text-sky-700 dark:border-sky-800 dark:text-sky-400'
                                  : 'border-border text-muted-foreground',
                              )}
                            >
                              {inst.provider === 'CLOUD_API' ? 'Cloud API' : 'Uazapi'}
                            </span>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {inst.displayPhoneNumber
                              ? inst.displayPhoneNumber
                              : `${inst.instanceName.slice(0, 8)}...`}
                          </TableCell>
                          <TableCell>
                            {inst.provider === 'CLOUD_API' ? (
                              <span className="text-xs text-muted-foreground">—</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setRolesInst(inst)}
                                className="flex flex-wrap gap-1 text-left"
                                title="Editar webinários do número"
                              >
                                {(inst.roles ?? []).length === 0 && inst.sameChipAs ? (
                                  <span
                                    className="inline-flex items-center rounded-md border border-amber-300 px-1.5 py-0.5 text-[11px] text-amber-700 dark:border-amber-800 dark:text-amber-400"
                                    title="Fora do pool geral: é o mesmo número de uma linha com função. Pra usar esta linha, passe a função pra ela."
                                  >
                                    Mesmo número de {inst.sameChipAs}
                                  </span>
                                ) : (inst.roles ?? []).length === 0 ? (
                                  <span className="inline-flex items-center rounded-md border border-dashed px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                    Pool geral
                                  </span>
                                ) : (
                                  (inst.roles ?? []).map((r) => (
                                    <span
                                      key={r.shortlinkId}
                                      className={cn(
                                        'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium',
                                        r.role === 'CREATOR'
                                          ? 'border-violet-300 text-violet-700 dark:border-violet-800 dark:text-violet-400'
                                          : 'border-brand/40 text-brand',
                                      )}
                                    >
                                      {r.slug} · {ROLE_LABELS[r.role]}
                                    </span>
                                  ))
                                )}
                              </button>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            {editingInst === inst.id ? (
                              <Input
                                type="number"
                                value={editPriority}
                                onChange={(e) => setEditPriority(Number(e.target.value))}
                                className="h-7 text-sm w-16 mx-auto text-center"
                                min={0}
                              />
                            ) : (
                              <span className="text-sm">{inst.priority}</span>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            {inst.active ? (
                              <span className="inline-flex items-center gap-1 text-xs text-brand">
                                <Wifi className="size-3" /> Ativa
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
                                <WifiOff className="size-3" /> Inativa
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            <span className={cn('text-xs', inst.failureCount > 0 && 'text-orange-600 font-medium')}>
                              {inst.failureCount}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1 justify-end">
                              {editingInst === inst.id ? (
                                <>
                                  <Input
                                    type="password"
                                    placeholder="Novo token (opcional)"
                                    value={editToken}
                                    onChange={(e) => setEditToken(e.target.value)}
                                    className="h-7 text-xs font-mono w-36"
                                  />
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    onClick={() => updateInstance.mutate(inst)}
                                    title="Salvar"
                                  >
                                    <CheckCircle2 className="size-4 text-brand" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    onClick={() => setEditingInst(null)}
                                    title="Cancelar"
                                  >
                                    <XCircle className="size-4" />
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    onClick={() => checkInstance(inst.id)}
                                    disabled={checkingInst === inst.id}
                                    title="Testar conexao"
                                  >
                                    {checkingInst === inst.id ? (
                                      <Loader2 className="size-4 animate-spin" />
                                    ) : (
                                      <Wifi className="size-4" />
                                    )}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    onClick={() => {
                                      setEditingInst(inst.id);
                                      setEditLabel(inst.label);
                                      setEditPriority(inst.priority);
                                      setEditToken('');
                                    }}
                                    title="Editar"
                                  >
                                    <Pencil className="size-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    onClick={() => toggleInstance.mutate({ id: inst.id, active: !inst.active })}
                                    title={inst.active ? 'Desativar' : 'Reativar'}
                                  >
                                    <Power className={cn('size-4', inst.active ? 'text-brand' : 'text-red-500')} />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7 text-muted-foreground hover:text-destructive"
                                    onClick={() => {
                                      if (confirm(`Remover instancia "${inst.label}"?`)) {
                                        removeInstance.mutate(inst.id);
                                      }
                                    }}
                                    title="Remover"
                                  >
                                    <Trash2 className="size-4" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {instances.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Failover automatico: ao disparar, tenta a instancia de menor prioridade. Se falhar, tenta a proxima. Numero com webinario (clique em Webinarios) so atua nos grupos daquele link: Criador cria os grupos novos, Disparo reveza os envios. Numero sem webinario fica no pool geral.
                  </p>
                )}
                <InstanceRolesDialog instance={rolesInst} onOpenChange={(o) => !o && setRolesInst(null)} />
              </div>
            </SectionPanel>
          )}

          {section === 'usuarios' && (
            <SectionPanel
              title="Equipe da conta"
              description="Cada pessoa do time tem o próprio login e configura a própria conexão WhatsApp em 'Minha conexão'. Apenas owner/admin podem criar e remover usuários."
            >
              <FormRow
                label="Adicionar pessoa"
                helper="Defina nome, e-mail, senha (mínimo 8 caracteres) e o nível de acesso."
              >
                {/* form wrapping + autoComplete="off" + unusual name attrs evitam o browser autopreencher com o login do user atual */}
                <form
                  autoComplete="off"
                  onSubmit={(e) => {
                    e.preventDefault();
                    createUser.mutate();
                  }}
                  className="space-y-2"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <Input
                      name="new-user-name"
                      placeholder="Nome"
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      autoComplete="off"
                    />
                    <Input
                      type="email"
                      name="new-user-email"
                      placeholder="E-mail"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      autoComplete="off"
                    />
                    <Input
                      type="password"
                      name="new-user-password"
                      placeholder="Senha (min. 8)"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                    <select
                      value={newUserRole}
                      onChange={(e) =>
                        setNewUserRole(e.target.value as 'OWNER' | 'ADMIN' | 'OPERATOR')
                      }
                      className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="OPERATOR">Operador (só dispara)</option>
                      <option value="ADMIN">Admin (gerencia equipe)</option>
                    </select>
                  </div>
                  <div className="pt-2">
                    <Button
                      type="submit"
                      disabled={
                        !newUserName ||
                        !newUserEmail ||
                        newUserPassword.length < 8 ||
                        createUser.isPending
                      }
                      size="sm"
                    >
                      <Plus className="size-4 mr-1.5" />
                      Adicionar usuário
                    </Button>
                  </div>
                </form>
              </FormRow>

              <div className="space-y-2 pt-2">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Equipe ({users.length})
                </Label>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead>Nome</TableHead>
                        <TableHead>E-mail</TableHead>
                        <TableHead>Acesso</TableHead>
                        <TableHead>WhatsApp</TableHead>
                        <TableHead className="w-12" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {users.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                            Carregando…
                          </TableCell>
                        </TableRow>
                      )}
                      {users.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell className="font-medium">
                            {u.name}
                            {u.isMe && (
                              <span className="ml-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                                (você)
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">{u.email}</TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide',
                                u.role === 'OWNER' &&
                                  'border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300',
                                u.role === 'ADMIN' &&
                                  'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300',
                                u.role === 'OPERATOR' &&
                                  'border-border bg-muted text-muted-foreground',
                              )}
                            >
                              {u.role}
                            </span>
                          </TableCell>
                          <TableCell>
                            {u.hasInstanceToken ? (
                              <span className="inline-flex items-center gap-1 text-xs text-brand">
                                <CheckCircle2 className="size-3" />
                                Configurado
                              </span>
                            ) : (
                              <span className="text-xs text-orange-700 dark:text-orange-400">
                                Pendente
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            {!u.isMe && u.role !== 'OWNER' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8 text-muted-foreground hover:text-destructive"
                                onClick={() => {
                                  if (
                                    confirm(`Remover ${u.name} (${u.email}) permanentemente?`)
                                  ) {
                                    removeUser.mutate(u.id);
                                  }
                                }}
                                title="Remover"
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </SectionPanel>
          )}

          {section === 'participantes' && (
            <SectionPanel
              title="Participantes padrão"
              description="Contatos adicionados automaticamente em todo grupo criado pela ferramenta. Útil pra incluir admins/operadores fixos sem precisar adicionar manualmente."
              footer={
                <Button onClick={() => updateTenant.mutate()} disabled={updateTenant.isPending}>
                  {updateTenant.isPending ? 'Salvando…' : 'Salvar participantes'}
                </Button>
              }
            >
              <FormRow
                label="Números de telefone"
                helper="Com DDI, um por linha ou separados por vírgula. Apenas dígitos. Duplicados são removidos automaticamente."
              >
                <Textarea
                  rows={5}
                  value={defaultParticipants}
                  onChange={(e) => setDefaultParticipants(e.target.value)}
                  placeholder="5521999999999&#10;5511988887777"
                  className="font-mono text-sm"
                />
              </FormRow>
            </SectionPanel>
          )}

          {section === 'grupos-defaults' && (
            <SectionPanel
              title="Defaults de grupos"
              description="Aplicados em TODO grupo criado via front, API ou MCP. Pode ser sobrescrito por chamada."
              footer={
                <Button
                  onClick={() => updateGroupDefaults.mutate()}
                  disabled={updateGroupDefaults.isPending}
                >
                  {updateGroupDefaults.isPending ? 'Salvando…' : 'Salvar defaults'}
                </Button>
              }
            >
              <FormRow
                label="Admins padrão"
                helper="Números (com DDI) que serão adicionados e promovidos a admin em todo grupo criado. Um por linha ou separados por vírgula."
              >
                <Textarea
                  rows={4}
                  value={defaultGroupAdmins}
                  onChange={(e) => setDefaultGroupAdmins(e.target.value)}
                  placeholder="5521986333317&#10;5524974022570"
                  className="font-mono text-sm"
                />
              </FormRow>

              <FormRow
                label="Descrição padrão"
                helper="Texto aplicado como descrição (Topic) do grupo logo após a criação."
              >
                <Textarea
                  rows={6}
                  value={defaultGroupDescription}
                  onChange={(e) => setDefaultGroupDescription(e.target.value)}
                  placeholder="🚀 Bem-vindo ao grupo! Aqui você encontra..."
                />
              </FormRow>

              <FormRow
                label="Só admins editam o grupo (Locked)"
                helper="Quando ativado, apenas administradores podem alterar nome, foto e descrição."
              >
                <div className="flex items-center gap-3">
                  <Switch checked={defaultGroupLocked} onCheckedChange={setDefaultGroupLocked} />
                  <span className="text-sm text-muted-foreground">
                    {defaultGroupLocked ? 'Sim' : 'Não'}
                  </span>
                </div>
              </FormRow>

              <FormRow
                label="Só admins enviam mensagens (Announce)"
                helper="Quando ativado, mensagens só de administradores. Ideal pra grupos broadcast."
              >
                <div className="flex items-center gap-3">
                  <Switch checked={defaultGroupAnnounce} onCheckedChange={setDefaultGroupAnnounce} />
                  <span className="text-sm text-muted-foreground">
                    {defaultGroupAnnounce ? 'Sim' : 'Não'}
                  </span>
                </div>
              </FormRow>

              <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
                Foto padrão: ainda não disponível pelo front (use a API <code>PATCH /tenant/group-defaults</code> com{' '}
                <code>defaultGroupPictureMediaId</code> apontando pra um asset em /midias).
              </div>
            </SectionPanel>
          )}

          {section === 'api-keys' && (
            <SectionPanel
              title="API Keys"
              description="Chaves usadas por integrações externas (n8n, scripts, MCP) pra autenticar na API. A chave aparece apenas uma vez na criação — guarde com cuidado."
            >
              <FormRow
                label="Criar nova chave"
                helper="Dê um nome que ajude a identificar onde essa chave é usada."
              >
                <div className="flex gap-2">
                  <Input
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                    placeholder="ex: integração n8n"
                  />
                  <Button onClick={() => createKey.mutate()} disabled={!keyName || createKey.isPending}>
                    <Plus className="size-4 mr-1.5" />
                    Criar
                  </Button>
                </div>
              </FormRow>

              <div className="space-y-2 pt-2">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Chaves existentes ({keys.filter((k) => !k.revokedAt).length})
                </Label>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead>Nome</TableHead>
                        <TableHead>Prefixo</TableHead>
                        <TableHead>Último uso</TableHead>
                        <TableHead>Criada</TableHead>
                        <TableHead className="w-12" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {keys.filter((k) => !k.revokedAt).length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                            Nenhuma chave ativa.
                          </TableCell>
                        </TableRow>
                      )}
                      {keys.filter((k) => !k.revokedAt).map((k) => (
                        <TableRow key={k.id}>
                          <TableCell className="font-medium">{k.name}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {k.prefix}…
                          </TableCell>
                          <TableCell className="text-sm">
                            {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString('pt-BR') : '—'}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {new Date(k.createdAt).toLocaleString('pt-BR')}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-destructive"
                              onClick={() => {
                                if (confirm(`Revogar chave "${k.name}"?`)) {
                                  revokeKey.mutate(k.id);
                                }
                              }}
                              title="Revogar"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </SectionPanel>
          )}

          {section === 'workspace-requests' && isSuperAdmin && (
            <SectionPanel
              title="Solicitações de novos workspaces"
              description="Pedidos de criação de novos workspaces aguardando revisão. Ao aprovar, a conta é criada automaticamente e o usuário pode fazer login."
            >
              <div className="space-y-3">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  {workspaceRequests.filter((r) => r.status === 'PENDING').length} pendente(s) · {workspaceRequests.length} total
                </Label>
                {workspaceRequests.length === 0 && (
                  <div className="rounded-md border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
                    Nenhuma solicitação ainda.
                  </div>
                )}
                {workspaceRequests.map((r) => (
                  <div
                    key={r.id}
                    className={cn(
                      'rounded-lg border p-4 space-y-3',
                      r.status === 'PENDING' && 'border-orange-500/40 bg-orange-500/5',
                      r.status === 'APPROVED' && 'border-brand/30 bg-brand/5 opacity-70',
                      r.status === 'REJECTED' && 'border-red-500/30 bg-red-500/5 opacity-70',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{r.name}</span>
                          <code className="text-xs bg-muted px-1.5 py-0.5 rounded">/{r.slug}</code>
                          <span
                            className={cn(
                              'text-[10px] uppercase font-medium px-2 py-0.5 rounded-full border',
                              r.status === 'PENDING' &&
                                'border-orange-500/40 text-orange-700 dark:text-orange-300 bg-orange-500/10',
                              r.status === 'APPROVED' &&
                                'border-brand/40 text-brand bg-brand/10',
                              r.status === 'REJECTED' &&
                                'border-red-500/40 text-red-700 dark:text-red-300 bg-red-500/10',
                            )}
                          >
                            {r.status}
                          </span>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {r.requesterName} · {r.requesterEmail}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Solicitado em {new Date(r.createdAt).toLocaleString('pt-BR')}
                        </div>
                        {r.reason && (
                          <div className="text-sm pt-2 italic text-muted-foreground border-l-2 border-muted pl-3">
                            "{r.reason}"
                          </div>
                        )}
                        {r.reviewedAt && (
                          <div className="text-xs text-muted-foreground pt-1">
                            Revisado em {new Date(r.reviewedAt).toLocaleString('pt-BR')} por{' '}
                            {r.reviewedByEmail}
                            {r.rejectionReason && ` — motivo: ${r.rejectionReason}`}
                          </div>
                        )}
                      </div>
                      {r.status === 'PENDING' && (
                        <div className="flex flex-col gap-2 shrink-0">
                          <Button
                            size="sm"
                            onClick={() => {
                              if (confirm(`Aprovar workspace "${r.name}"? Vai criar a conta.`)) {
                                approveRequest.mutate(r.id);
                              }
                            }}
                            disabled={approveRequest.isPending}
                          >
                            <CheckCircle2 className="size-4 mr-1.5" />
                            Aprovar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const reason = prompt('Motivo da rejeição (opcional):');
                              if (reason !== null) {
                                rejectRequest.mutate({ id: r.id, reason: reason || '' });
                              }
                            }}
                            disabled={rejectRequest.isPending}
                          >
                            <XCircle className="size-4 mr-1.5" />
                            Rejeitar
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </SectionPanel>
          )}
        </div>
      </div>

      <Dialog open={!!newKeyPlain} onOpenChange={(o) => !o && setNewKeyPlain(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sua nova chave</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Copie agora — não exibimos novamente depois de fechar essa janela.
            </p>
            <pre className="bg-muted p-3 rounded-md text-xs break-all font-mono">{newKeyPlain}</pre>
            <Button
              onClick={() => {
                navigator.clipboard.writeText(newKeyPlain!);
                toast.success('Copiada');
              }}
              className="w-full"
            >
              <Copy className="size-4 mr-2" />
              Copiar chave
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SectionPanel({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div>
      <div className="space-y-1 mb-4">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="rounded-lg border bg-card overflow-hidden">
        <div className="p-6 space-y-6">{children}</div>
        {footer && (
          <div className="border-t bg-muted/30 px-6 py-3 flex justify-end">{footer}</div>
        )}
      </div>
    </div>
  );
}

function FormRow({
  label,
  helper,
  children,
}: {
  label: string;
  helper?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 md:gap-6">
      <div className="space-y-1">
        <Label className="font-medium">{label}</Label>
        {helper && <p className="text-xs text-muted-foreground leading-relaxed">{helper}</p>}
      </div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}
