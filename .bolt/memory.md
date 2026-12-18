# Project memory

## Product intent & audience

- Sistema de gestão financeira (pt-BR): seção de pagamentos com contas a pagar e receber.
- Módulo "Bolão": criação, edição e exclusão de bolões vinculados a produtos (dezenas, preço da cota, taxa de serviço, horário do sorteio); alocação de estoque de cotas por filial ("Estoque da Filial", RPC `pick_shares_from_branch` no Supabase).
- Devolução de cotas: no painel "Alocação de Bolões para Filiais", o administrador pode devolver cotas não vendidas de cada operador ao estoque disponível da filial, por operador.
- Cadastro de produtos distingue **loterias especiais** (datas especiais, esporádicas, ex.: Mega da Virada) via flag `special` no banco, marcadas com selo dourado "Especial".
- Autenticação de usuários via Supabase (sessão pode expirar).

## Brand personality & voice

- Comunicação direta e objetiva em português (pt-BR), focada em regras de negócio e impacto para o usuário.

## Visual design & UX direction

- Financeiro: contas a pagar usa cartões/KPIs ("Despesas pagas", "Despesas Geral", "Saídas Excepcionais"); filtros globais afetam todos os cartões simultaneamente.
- Botão "Relatório" ao lado de "Fontes"; modal com checkboxes de colunas/categorias; impressão PDF via diálogo do navegador em A4 (sem biblioteca externa); linha de total quando coluna Valor marcada; aviso se o navegador bloquear a janela de impressão.
- Bolão: edição via modal ("Editar" na tela Criar Bolão) com seletor de produto e preenchimento automático dos valores padrão ao trocar de produto. Exclusão: botão no canto inferior esquerdo do modal, com confirmação em dois cliques ("Confirmar exclusão?" em vermelho) para ações destrutivas.
- Alocação por filial: dentro de cada card de filial, lista de operadores que pegaram cotas, com quantidade não vendida; campo de quantidade + botão "Devolver" para devolver ao estoque da filial. Operador com todas as cotas vendidas mostra apenas aviso "todas as cotas já vendidas", sem campo de devolução.
- Erros de RPC/regra de negócio: aviso vermelho grande e visível no topo da página, com a mensagem exata do servidor; sessão expirada comunicada em linguagem clara. Erros não devem aparecer apenas na barra flutuante de operação.
- Linguagem visual do "especial": selo dourado "Especial" em produtos, cotas e rankings; ranking especial em bloco dourado próprio, separado do ranking normal (operador e administrador).

## Decisions, constraints & rationale

- **Devolução de cotas**: validada no banco via função de servidor (RPC) — nem admin nem supervisor podem devolver cotas já vendidas ou de operadores sem alocação; devolver mais que o disponível bloqueia com aviso visível. Vendas históricas e comissões do operador permanecem intactas; cotas devolvidas voltam ao estoque disponível da filial.
- **Loteria especial**: checkbox "Loteria Especial" no cadastro de produtos; flag persistida no banco. Só se aplica a loterias esporádicas de datas especiais.
- **Ranking/comissão**: `commission.ts` mantém sucessividade 10/20/30% para loterias normais (só vendas normais); loterias especiais têm comissão **fixa de 40%** sobre a taxa de serviço, sem degraus. Vendas especiais alimentam "Ranking Especial" separado em "Minhas Vendas" (operador) e dashboard do administrador. Comissão total soma os dois rankings.
- "Despesas pagas" desconsidera "Saídas Excepcionais"; "Despesas Geral" mantém cálculo completo.
- Colunas do relatório: Descrição, Tipo, Categoria, Valor, Vencimento, Status — mín. uma; filtro de categorias múltiplo (nenhuma marcada = todas); relatório usa contas já filtradas na tela.
- Replicar para o próximo mês: despesas só se recorrentes; receitas sempre; vencimento mantém o dia e avança o mês (dia inexistente cai no último dia válido).
- Edição de bolão: trocar produto preenche dezenas/preço/taxa/horário com padrões do novo produto (editáveis); dezenas respeitam limites mín/máx. Produtos inativos aparecem no seletor (marcados "inativo").
- Exclusão de bolão é definitiva; erro do banco é exibido ao usuário.
- RPC `pick_shares_from_branch`: 400 é a resposta padrão para falhas de regra de negócio (estoque insuficiente, bolão vendido, sessão expirada, dados inexistentes) — tratado como aviso visível, não crash. Bloqueio de "encalhe" removido da RPC; status `encalhado` eliminado do banco (registros antigos corrigidos para `pending`/`partial`/`sold`).
- Estrutura: Vite + React; componentes em `src/components/` (ex.: `FinancialBills.tsx`, `AdminProducts.tsx`, `OperatorSales.tsx`, painel de alocação por filial); lógica de comissão em `commission.ts`; tipos em `types.ts`; banco Supabase (migrações para flag `special` e função de devolução aplicadas).
- Há erros pré-existentes de tipagem em outros arquivos financeiros, não relacionados a mudanças recentes.

## Open questions & assumptions

- Assume-se que "Saídas Excepcionais" é identificável por nome/flag e que despesas possuem flag de recorrência (receitas: não confirmado).
- Não confirmado se a exclusão de "Saídas Excepcionais" vale para outros relatórios/módulos, nem se há subcategorias.
- Não confirmado se o relatório deve ter logo/cabeçalho ou metadados de filtros no PDF.
- Assume-se que o ano avança quando o mês destino é janeiro.
- Não confirmado se edição de produto em bolão deve validar conflitos (cotas vendidas com preço antigo) ou recalcular valores existentes.
- Não confirmado se exclusão de bolão deve ter cascata de cotas/alocações ou alternativa (arquivar/cancelar).
- Não confirmado se o ranking especial usa janela mensal igual à normal nem se produtos especiais existentes devem ser retro-marcados no banco.
- Banco sem bolões/alocações cadastrados no último diagnóstico; recadastrar bolões e alocar estoque antes de retestar as RPCs (incluindo devolução de cotas).