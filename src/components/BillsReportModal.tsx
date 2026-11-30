import { useState } from 'react';
import { Printer } from 'lucide-react';
import { Modal, Button } from './ui';
import { formatBRL, formatDateBR } from '../lib/format';
import type { FinBill } from '../lib/types';

export type ReportField = 'description' | 'type' | 'category' | 'amount' | 'due_date' | 'status';

const FIELD_OPTIONS: { key: ReportField; label: string }[] = [
  { key: 'description', label: 'Descrição' },
  { key: 'type', label: 'Tipo' },
  { key: 'category', label: 'Categoria' },
  { key: 'amount', label: 'Valor' },
  { key: 'due_date', label: 'Vencimento' },
  { key: 'status', label: 'Status' },
];

interface BillsReportModalProps {
  open: boolean;
  onClose: () => void;
  bills: FinBill[];
  branchName: string;
}

export function BillsReportModal({ open, onClose, bills, branchName }: BillsReportModalProps) {
  const [fields, setFields] = useState<Record<ReportField, boolean>>({
    description: true,
    type: false,
    category: false,
    amount: true,
    due_date: false,
    status: false,
  });
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const categories = (() => {
    const map = new Map<string, string>();
    bills.forEach((b) => {
      const id = b.category_id ?? '';
      const name = b.category?.name ?? 'Sem categoria';
      if (!map.has(id)) map.set(id, name);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  })();

  const toggleField = (key: ReportField) => setFields((f) => ({ ...f, [key]: !f[key] }));

  const toggleCategory = (id: string) =>
    setSelectedCategories((list) => (list.includes(id) ? list.filter((c) => c !== id) : [...list, id]));

  const generate = () => {
    const activeFields = (Object.keys(fields) as ReportField[]).filter((k) => fields[k]);
    if (activeFields.length === 0) {
      setError('Selecione pelo menos uma opção para gerar o relatório.');
      return;
    }
    const categoryFiltered = selectedCategories.length > 0
      ? bills.filter((b) => selectedCategories.includes(b.category_id ?? ''))
      : bills;

    const headers = FIELD_OPTIONS.filter((h) => fields[h.key]);

    const rows = categoryFiltered.map((b) => {
      const cells: Record<ReportField, string> = {
        description: b.description,
        type: b.type === 'expense' ? 'Despesa' : 'Receita',
        category: b.category?.name ?? '—',
        amount: `R$ ${formatBRL(Number(b.amount))}`,
        due_date: b.due_date ? formatDateBR(b.due_date) : '—',
        status: b.status === 'paid' ? 'Paga' : 'Pendente',
      };
      return activeFields.map((f) => cells[f]);
    });

    const total = fields.amount
      ? categoryFiltered.reduce((s, b) => s + Number(b.amount), 0)
      : null;

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Relatório de Contas a Pagar e Receber</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; padding: 32px; color: #1e293b; }
  h1 { font-size: 18px; margin: 0 0 4px; color: #0f172a; }
  .meta { font-size: 12px; color: #64748b; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { background: #0f172a; color: #ffffff; text-align: left; padding: 8px 10px; }
  td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; }
  tr:nth-child(even) td { background: #f8fafc; }
  .num { text-align: right; white-space: nowrap; }
  tfoot td { font-weight: bold; background: #f1f5f9; border-top: 2px solid #0f172a; }
  @page { size: A4; margin: 14mm; }
</style>
</head>
<body>
  <h1>Relatório de Contas a Pagar e Receber</h1>
  <div class="meta">${branchName ? branchName + ' · ' : ''}Emitido em ${formatDateBR(new Date().toISOString().split('T')[0])} · ${rows.length} registro(s)</div>
  <table>
    <thead>
      <tr>${headers.map((h) => `<th class="${h.key === 'amount' ? 'num' : ''}">${h.label}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${rows.length === 0
        ? `<tr><td colspan="${headers.length}" style="text-align:center; color:#64748b;">Nenhuma conta encontrada</td></tr>`
        : rows.map((cells) => `<tr>${cells.map((c, i) => `<td class="${activeFields[i] === 'amount' ? 'num' : ''}">${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}
    </tbody>
    ${total !== null ? `<tfoot><tr><td colspan="${headers.length - 1}" class="num">Total</td><td class="num">R$ ${formatBRL(total)}</td></tr></tfoot>` : ''}
  </table>
  <script>window.onload = function () { window.focus(); window.print(); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      setError('O navegador bloqueou a janela de impressão. Permita pop-ups para gerar o PDF.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    setError(null);
  };

  return (
    <Modal open={open} onClose={onClose} title="Relatório para Impressão (PDF)" maxWidth="max-w-xl">
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium text-slate-700 mb-2">Colunas do relatório</p>
          <div className="grid grid-cols-2 gap-2">
            {FIELD_OPTIONS.map((f) => (
              <label key={f.key} className="flex items-center gap-2 cursor-pointer rounded-lg border border-slate-200 px-3 py-2 hover:border-brand-400 hover:bg-brand-50/40 transition-colors">
                <input
                  type="checkbox"
                  checked={fields[f.key]}
                  onChange={() => toggleField(f.key)}
                  className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500"
                />
                <span className="text-sm text-slate-700">{f.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-slate-700 mb-1">Categorias</p>
          <p className="text-xs text-slate-400 mb-2">Deixe todas desmarcadas para incluir contas de todas as categorias.</p>
          {categories.length === 0 ? (
            <p className="text-sm text-slate-400">Nenhuma categoria encontrada nas contas filtradas.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto rounded-lg border border-slate-200 p-3">
              {categories.map((c) => (
                <label key={c.id || 'none'} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCategories.includes(c.id)}
                    onChange={() => toggleCategory(c.id)}
                    className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500"
                  />
                  <span className="text-sm text-slate-700 truncate">{c.name}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={generate}><Printer size={16} /> Gerar Relatório</Button>
        </div>
      </div>
    </Modal>
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
