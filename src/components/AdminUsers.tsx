import { useEffect, useState } from 'react';
import { Users, Pencil } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { PageHeader } from './Layout';
import { Card, Button, Select, Modal, Badge, Spinner, EmptyState, Input } from './ui';
import type { Profile, Branch } from '../lib/types';

export function AdminUsers() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('operator');
  const [editBranch, setEditBranch] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editMarketplace, setEditMarketplace] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    const [{ data: p }, { data: b }] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('branches').select('*').order('name'),
    ]);
    setProfiles((p ?? []) as Profile[]);
    setBranches((b ?? []) as Branch[]);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const openEdit = (p: Profile) => {
    setEditing(p);
    setEditName(p.name);
    setEditRole(p.role);
    setEditBranch(p.branch_id ?? '');
    setEditActive(p.active);
    setEditMarketplace(!!p.is_marketing_operator);
  };

  const save = async () => {
    if (!editing) return;

    const trimmedName = editName.trim();
    if (!trimmedName) {
      alert('O nome do usuário é obrigatório.');
      return;
    }

    setSaving(true);
    const { error } = await supabase.from('profiles').update({
      name: trimmedName,
      role: editRole,
      branch_id: editRole === 'admin' ? null : (editBranch || null),
      active: editActive,
      is_marketing_operator: editMarketplace,
    }).eq('id', editing.id);
    setSaving(false);

    if (error) {
      alert('Erro ao salvar: ' + error.message);
      return;
    }

    setEditing(null);
    fetchData();
  };

  const branchName = (id: string | null) => {
    if (!id) return '—';
    return branches.find((b) => b.id === id)?.name ?? '—';
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Spinner className="text-brand-500" /></div>;
  }

  return (
    <div>
      <PageHeader title="Usuários" subtitle="Gestão de operadores e administradores" />

      {profiles.length === 0 ? (
        <Card>
          <EmptyState icon={<Users size={48} />} title="Nenhum usuário cadastrado" description="Novos usuários podem se cadastrar na tela de login." />
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-100">
                  <th className="px-5 py-3 font-medium">Nome</th>
                  <th className="px-5 py-3 font-medium">E-mail</th>
                  <th className="px-5 py-3 font-medium">Papel</th>
                  <th className="px-5 py-3 font-medium">Filial</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Ações</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => (
                  <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3 font-medium text-slate-900">{p.name}</td>
                    <td className="px-5 py-3 text-slate-600">{p.email}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1 flex-wrap">
                        <Badge color={p.role === 'admin' ? 'orange' : p.role === 'supervisor' ? 'amber' : 'blue'}>
                          {p.role === 'admin' ? 'Administrador' : p.role === 'supervisor' ? 'Supervisor' : 'Operador'}
                        </Badge>
                        {p.is_marketing_operator && <Badge color="orange">Marketplace</Badge>}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{branchName(p.branch_id)}</td>
                    <td className="px-5 py-3">
                      <Badge color={p.active ? 'green' : 'red'}>{p.active ? 'Ativo' : 'Inativo'}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <Button size="sm" variant="secondary" onClick={() => openEdit(p)}><Pencil size={14} /> Editar</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar Usuário">
        {editing && (
          <div className="space-y-4">
            <Input
              label="Nome"
              value={editName}
              onChange={setEditName}
              placeholder="Nome do usuário"
            />
            <div>
              <p className="text-sm text-slate-500 mb-1">E-mail</p>
              <p className="font-medium text-slate-900">{editing.email}</p>
              <p className="text-xs text-slate-400 mt-1">O e-mail não pode ser alterado por aqui.</p>
            </div>
            <Select
              label="Papel"
              value={editRole}
              onChange={setEditRole}
              options={[
                { value: 'operator', label: 'Operador' },
                { value: 'supervisor', label: 'Supervisor' },
                { value: 'admin', label: 'Administrador' },
              ]}
            />
            {(editRole === 'operator' || editRole === 'supervisor') && (
              <Select
                label="Filial"
                value={editBranch}
                onChange={setEditBranch}
                placeholder="Selecione uma filial"
                options={branches.map((b) => ({ value: b.id, label: `${b.name} (${b.code})` }))}
              />
            )}
            {editRole === 'admin' && (
              <p className="text-sm text-slate-400 bg-slate-50 rounded-lg p-3">
                Administradores têm acesso a todas as filiais e não precisam de alocação.
              </p>
            )}
            {editRole === 'supervisor' && !editBranch && (
              <p className="text-sm text-amber-600 bg-amber-50 rounded-lg p-3">
                Supervisores precisam de uma filial vinculada — só verão dados da própria filial.
              </p>
            )}
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500" />
              <span className="text-sm text-slate-700">Usuário ativo</span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editMarketplace}
                onChange={(e) => setEditMarketplace(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded text-orange-600 focus:ring-orange-500"
              />
              <span className="text-sm text-slate-700">
                Operador <strong>Marketplace</strong>
                <span className="block text-xs text-slate-400 mt-0.5">
                  Comissão apurada à parte — não entra na regra de faixa (10/20/30%) do fechamento de bolão.
                </span>
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancelar</Button>
              <Button onClick={save} disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
