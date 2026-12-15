# Project memory

## Product intent & audience

- Sistema de gestão financeira (módulo financeiro) com seção de pagamentos > contas a pagar e receber.
- Módulo adicional "Bolão": criação, edição e exclusão de bolões vinculados a produtos (com dezenas, preço da cota, taxa de serviço, horário do sorteio).
- Público-alvo: usuários responsáveis por gestão de contas e despesas (provável contexto brasileiro/pt-BR).

## Brand personality & voice

- Comunicação direta e objetiva em português (pt-BR).
- Foco em clareza sobre regras de negócio e impacto das alterações para o usuário.

## Visual design & UX direction

- Financeiro: tela de contas a pagar usa cartões/KPIs ("Despesas pagas", "Despesas Geral", "Saídas Excepcionais"); filtros globais afetam todos os cartões simultaneamente.
- Botão "Relatório" ao lado do botão "Fontes"; modal de relatório com checkboxes para colunas e categorias; impressão PDF via diálogo do navegador em A4 (sem biblioteca externa); tabela com linha de total quando a coluna Valor está marcada; aviso se o navegador bloquear a janela de impressão.
- Bolão: edição via modal ao clicar em "Editar" na tela Criar Bolão; modal inclui seletor de produto (não apenas bloco fixo), com preenchimento automático dos valores padrão ao trocar de produto.
- Exclusão de bolão: botão "Excluir" no canto inferior esquerdo do modal de edição, com confirmação em dois cliques ("Confirmar exclusão?" em vermelho) para ações destrutivas.
- Estrutura baseada em Vite + React.

## Decisions, constraints & rationale

- "Despesas pagas" desconsidera a categoria "Saídas Excepcionais"; "Despesas Geral" mantém cálculo completo; KPI de "Saídas Excepcionais" segue funcionando.
- Colunas do relatório: Descrição, Tipo, Categoria, Valor, Vencimento, Status — mín. uma; filtro de categorias múltiplo (nenhuma marcada = todas).
- Relatório usa contas já filtradas na tela (busca, mês, ano, fonte, tipo, filial).
- Replicar para o próximo mês: despesas só se recorrentes; receitas sempre; vencimento mantém o dia e avança o mês (ex.: 11/11/2026 → 11/12/2026); se o dia não existe no mês destino, cai no último dia válido.
- Edição de bolão: ao trocar o produto, dezenas/preço/taxa/horário do sorteio são preenchidos com os padrões do novo produto, editáveis antes de salvar; dezenas respeitam limites (mín/máx) do produto.
- Produtos inativos aparecem no seletor da edição de bolão (marcados como "inativo") para não quebrar edição de bolões antigos.
- Exclusão de bolão é definitiva e exige confirmação explícita; se houver dados vinculados (cotas vendidas, alocações etc.) e o banco recusar, a mensagem de erro do banco é exibida ao usuário em vez de falhar em silêncio.
- Componentes relevantes: `src/components/FinancialBills.tsx`; componentes de criação/edição de bolão (produto editável e exclusão no modal de edição).
- Há erros pré-existentes de tipagem em outros arquivos financeiros, não relacionados às mudanças recentes e sem afetar o app.

## Open questions & assumptions

- Assume-se que "Saídas Excepcionais" é identificável por nome/flag, e que despesas possuem flag de recorrência.
- Não confirmado se a exclusão de "Saídas Excepcionais" vale para outros relatórios/módulos, nem se há subcategorias a excluir.
- Não confirmado se o relatório deve ter logo/cabeçalho ou metadados de filtros no PDF.
- Não confirmado se receitas possuem flag de recorrência própria.
- Assume-se que o ano avança quando o mês destino é janeiro (ex.: 12/2026 → 01/2027).
- Não confirmado se a edição de produto em bolão deve validar conflitos (ex.: cotas já vendidas com preço antigo) ou recalcular valores existentes.
- Não confirmado se a exclusão de bolão deve exigir exclusão/cascata de cotas vendidas e alocações, nem se deve oferecer alternativa (ex.: arquivar/cancelar em vez de excluir).