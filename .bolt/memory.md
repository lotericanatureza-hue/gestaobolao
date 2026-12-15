# Project memory

## Product intent & audience

- Sistema de gestão financeira (pt-BR): seção de pagamentos com contas a pagar e receber.
- Módulo "Bolão": criação, edição e exclusão de bolões vinculados a produtos (dezenas, preço da cota, taxa de serviço, horário do sorteio); alocação de estoque de cotas por filial ("Estoque da Filial", operação de "pegar cotas" via RPC `pick_shares_from_branch` no Supabase).
- Autenticação de usuários via Supabase (sessão pode expirar).

## Brand personality & voice

- Comunicação direta e objetiva em português (pt-BR), focada em regras de negócio e impacto para o usuário.

## Visual design & UX direction

- Financeiro: contas a pagar usa cartões/KPIs ("Despesas pagas", "Despesas Geral", "Saídas Excepcionais"); filtros globais afetam todos os cartões simultaneamente.
- Botão "Relatório" ao lado de "Fontes"; modal com checkboxes de colunas/categorias; impressão PDF via diálogo do navegador em A4 (sem biblioteca externa); linha de total quando coluna Valor marcada; aviso se o navegador bloquear a janela de impressão.
- Bolão: edição via modal ("Editar" na tela Criar Bolão) com seletor de produto e preenchimento automático dos valores padrão ao trocar de produto. Exclusão: botão no canto inferior esquerdo do modal de edição, com confirmação em dois cliques ("Confirmar exclusão?" em vermelho) para ações destrutivas.
- Erros de RPC/regra de negócio: exibir aviso vermelho grande e visível no topo da página (não texto pequeno no rodapé), com a mensagem exata do servidor; sessão expirada comunicada em linguagem clara ("Saia e entre novamente na sua conta").
- Barra flutuante de operação existe; erros não devem ser exibidos apenas nela.

## Decisions, constraints & rationale

- "Despesas pagas" desconsidera "Saídas Excepcionais"; "Despesas Geral" mantém cálculo completo.
- Colunas do relatório: Descrição, Tipo, Categoria, Valor, Vencimento, Status — mín. uma; filtro de categorias múltiplo (nenhuma marcada = todas); relatório usa contas já filtradas na tela.
- Replicar para o próximo mês: despesas só se recorrentes; receitas sempre; vencimento mantém o dia e avança o mês; se o dia não existe no mês destino, cai no último dia válido.
- Edição de bolão: trocar produto preenche dezenas/preço/taxa/horário com padrões do novo produto (editáveis); dezenas respeitam limites mín/máx do produto.
- Produtos inativos aparecem no seletor de edição de bolão (marcados "inativo") para não quebrar bolões antigos.
- Exclusão de bolão é definitiva; se o banco recusar (dados vinculados), a mensagem de erro do banco é exibida ao usuário.
- RPC `pick_shares_from_branch` funciona no banco; 400 é a resposta padrão para falhas de regra de negócio (estoque insuficiente, bolão vendido, sessão expirada, dados inexistentes) — tratado no app como aviso visível, não como crash.
- Regra de "encalhe" (status `encalhado`) foi removida do banco: gatilho/status automático eliminado, registros antigos corrigidos para `pending`/`partial`/`sold` conforme cotas, e o bloqueio de encalhe na RPC `pick_shares_from_branch` foi removido. Editar a data do sorteio não deixa mais o bolão preso nesse status. Status `encalhado` não pode mais ser criado.
- Estrutura: Vite + React; componentes em `src/components/` (ex.: `FinancialBills.tsx`); banco Supabase.
- Há erros pré-existentes de tipagem em outros arquivos financeiros, não relacionados a mudanças recentes.

## Open questions & assumptions

- Assume-se que "Saídas Excepcionais" é identificável por nome/flag e que despesas possuem flag de recorrência (receitas: não confirmado).
- Não confirmado se a exclusão de "Saídas Excepcionais" vale para outros relatórios/módulos, nem se há subcategorias.
- Não confirmado se o relatório deve ter logo/cabeçalho ou metadados de filtros no PDF.
- Assume-se que o ano avança quando o mês destino é janeiro.
- Não confirmado se edição de produto em bolão deve validar conflitos (cotas vendidas com preço antigo) ou recalcular valores existentes.
- Não confirmado se exclusão de bolão deve ter cascata de cotas/alocações ou alternativa (arquivar/cancelar).
- Banco sem bolões/alocações cadastrados no último diagnóstico; 400 pode ocorrer por dados de teste apagados — recadastrar bolões e alocar estoque antes de retestar.