# Project memory

## Product intent & audience

- Sistema de gestão financeira (pt-BR): seção de pagamentos com contas a pagar e receber.
- Módulo "Bolão": criação, edição e exclusão de bolões vinculados a produtos (dezenas, preço da cota, taxa de serviço, horário do sorteio); alocação de estoque de cotas por filial (RPC `pick_shares_from_branch` no Supabase).
- Devolução de cotas: no painel "Alocação de Bolões para Filiais", o administrador pode devolver cotas não vendidas de cada operador ao estoque disponível da filial.
- Cadastro de produtos distingue **loterias especiais** (datas especiais, esporádicas, ex.: Mega da Virada) via flag `special`, marcadas com selo dourado "Especial".
- Tela de fechamento de bolão usa OCR (tesseract.js) para ler comprovantes por foto.
- Autenticação via Supabase (sessão pode expirar).

## Brand personality & voice

- Comunicação direta e objetiva em português (pt-BR), focada em regras de negócio e impacto para o usuário.

## Visual design & UX direction

- Financeiro: contas a pagar usa cartões/KPIs ("Despesas pagas", "Despesas Geral", "Saídas Excepcionais"); filtros globais afetam todos os cartões simultaneamente.
- Botão "Relatório" ao lado de "Fontes"; modal com checkboxes de colunas/categorias; impressão PDF via diálogo do navegador em A4; linha de total quando coluna Valor marcada; aviso se o navegador bloquear a janela de impressão.
- Bolão: edição via modal com seletor de produto e preenchimento automático dos valores padrão; exclusão com confirmação em dois cliques ("Confirmar exclusão?" em vermelho) para ações destrutivas.
- Alocação por filial: card de filial lista operadores com cotas não vendidas; campo de quantidade + botão "Devolver". Operador com tudo vendido mostra apenas aviso, sem campo de devolução.
- Erros de RPC/regra de negócio: aviso vermelho grande no topo da página com a mensagem exata do servidor; nunca apenas na barra flutuante de operação.
- Linguagem visual do "especial": selo dourado em produtos, cotas e rankings; ranking especial em bloco dourado próprio, separado do normal.

## Decisions, constraints & rationale

- **Devolução de cotas**: validada no banco via RPC — ninguém devolve cotas vendidas, sem alocação ou além do disponível (aviso visível). Vendas/comissões históricas intactas; cotas voltam ao estoque da filial.
- **Loteria especial**: checkbox no cadastro de produtos, flag persistida; só para loterias esporádicas de datas especiais.
- **Ranking/comissão**: `commission.ts` mantém sucessividade 10/20/30% para loterias normais (só vendas normais); especiais têm comissão fixa de 40% sobre a taxa de serviço. "Ranking Especial" separado em "Minhas Vendas" e dashboard admin; comissão total soma os dois.
- "Despesas pagas" desconsidera "Saídas Excepcionais"; "Despesas Geral" mantém cálculo completo.
- Relatório: colunas Descrição, Tipo, Categoria, Valor, Vencimento, Status (mín. uma); filtro de categorias múltiplo; usa contas já filtradas na tela.
- Replicar para o próximo mês: despesas só se recorrentes; receitas sempre; vencimento mantém o dia e avança o mês (dia inexistente cai no último dia válido).
- Edição de bolão: trocar produto preenche padrões (editáveis); dezenas respeitam limites; produtos inativos aparecem no seletor marcados "inativo".
- Exclusão de bolão é definitiva; erro do banco exibido ao usuário.
- RPC `pick_shares_from_branch`: 400 é resposta padrão para falhas de regra de negócio — tratado como aviso visível, não crash. Bloqueio de "encalhe" removido; status `encalhado` eliminado do banco.
- **OCR (tesseract.js v7)**: é CommonJS-only; import nomeado (`createWorker`) quebra o dev server do Vite — usar import default. App depende de conexão realtime do Supabase para atualização automática de estoque/vendas; quedas de WebSocket geram warnings de reconexão inofensivos (dados carregam normalmente ao abrir).
- Estrutura: Vite + React; componentes em `src/components/` (`FinancialBills.tsx`, `AdminProducts.tsx`, `OperatorSales.tsx`, painel de alocação); `commission.ts`; tipos em `types.ts`; Supabase.
- Erros pré-existentes de tipagem em telas financeiras (campos tipo `encalhe` desatualizados) não relacionados a mudanças recentes; build do projeto passa.

## Open questions & assumptions

- Assume-se que "Saídas Excepcionais" é identificável por nome/flag e que despesas possuem flag de recorrência (receitas: não confirmado).
- Não confirmado se exclusão de "Saídas Excepcionais" vale para outros relatórios/módulos, nem subcategorias; se o PDF deve ter logo/cabeçalho/metadados de filtros.
- Assume-se que o ano avança quando o mês destino é janeiro.
- Não confirmado se edição de produto em bolão deve validar conflitos com cotas vendidas ou recalcular valores.
- Não confirmado se exclusão de bolão deve ter cascata de cotas/alocações ou alternativa (arquivar/cancelar).
- Não confirmado se o ranking especial usa janela mensal igual à normal nem se produtos especiais existentes devem ser retro-marcados.
- Banco sem bolões/alocações no último diagnóstico; recadastrar e alocar antes de retestar as RPCs (incluindo devolução).
- Quedas frequentes de WebSocket realtime ainda não investigadas (configuração do banco) — só se ocorrerem repetidamente.