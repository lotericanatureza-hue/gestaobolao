# Project memory

## Product intent & audience

- Sistema de gestão financeira (módulo financeiro) com seção de pagamentos > contas a pagar e receber.
- Público-alvo: usuários responsáveis por gestão de contas e despesas (provável contexto brasileiro/pt-BR).

## Brand personality & voice

- Comunicação direta e objetiva em português (pt-BR).
- Foco em clareza sobre regras de negócio e impacto das alterações para o usuário.

## Visual design & UX direction

- Tela de contas a pagar utiliza cartões/KPIs para resumir valores: "Despesas pagas", "Despesas Geral", "Saídas Excepcionais".
- Filtros globais aplicados na tela afetam todos os cartões e KPIs simultaneamente.
- Estrutura baseada em Vite + React.
- Botão "Relatório" posicionado ao lado do botão "Fontes" na tela de contas a pagar.
- Modal de relatório com checkboxes para seleção de colunas e categorias.
- Impressão em PDF via diálogo do navegador em formato A4 (sem biblioteca externa).
- Tabela do relatório inclui linha de total ao final quando a coluna Valor está marcada.
- Aviso de pop-up exibido se o navegador bloquear a janela de impressão.
- Botão "Replicar para o próximo mês" em contas a pagar; mensagem de confirmação avisa regras de replicação; aviso exibido se não houver contas elegíveis.

## Decisions, constraints & rationale

- "Despesas pagas" deve desconsiderar a categoria "Saídas Excepcionais"; soma apenas contas pagas das demais categorias.
- "Despesas Geral" mantém o cálculo completo, incluindo "Saídas Excepcionais".
- KPI de "Saídas Excepcionais" permanece funcionando independentemente.
- Todos os valores respeitam os filtros aplicados na tela.
- Colunas do relatório: Descrição, Tipo, Categoria, Valor, Vencimento, Status — todas opcionais (mínimo uma).
- Filtro de categorias no relatório: múltipla seleção via checkboxes; nenhuma marcada = todas incluídas.
- Relatório usa contas já filtradas na tela (busca, mês, ano, fonte, tipo, filial).
- Replicar para o próximo mês: despesas só são replicadas se marcadas como recorrentes; receitas sempre replicadas; despesas não recorrentes (incluindo Saídas Excepcionais pontuais) não são levadas.
- Replicação do vencimento: mantém o dia original e avança apenas o mês (ex.: 11/11/2026 → 11/12/2026). Se o dia não existe no mês destino (ex.: 31 em abril), o vencimento cai no último dia válido do mês destino.
- Componente principal: `src/components/FinancialBills.tsx`.

## Open questions & assumptions

- Assume-se que "Saídas Excepcionais" é uma categoria identificável por nome/flag no modelo de dados.
- Assume-se que despesas possuem um campo/flag de recorrência no modelo de dados.
- Não confirmado se a mesma exclusão deve se aplicar a outros relatórios ou módulos além de contas a pagar.
- Não detalhado se há subcategorias dentro de "Saídas Excepcionais" que também devem ser excluídas.
- Não confirmado se o relatório deve ter logo/cabeçalho institucional ou apenas a tabela.
- Não validado se o PDF deve incluir filtros aplicados como metadados no cabeçalho.
- Não confirmado se receitas também possuem flag de recorrência ou se todas são replicadas independentemente de marcação.
- Não confirmado se o ano deve avançar quando o mês destino é janeiro (ex.: 12/2026 → 01/2027) — assumido sim.