/*
# Corrigir status antigo de encalhe e remover bloqueio residual

1. Objetivo
- Corrige bolões que ainda ficaram com status `encalhado` depois da remoção das regras automáticas.
- Garante que editar a data do sorteio não deixe o bolão preso em um status que não é mais utilizado.
- Permite pegar cotas normalmente, independentemente da data do sorteio.

2. Dados corrigidos
- Registros em `public.boloes` com status `encalhado` passam para `sold` quando todas as cotas foram vendidas, `partial` quando há vendas parciais e `pending` quando ainda não há vendas.
- `encalhe_settled` é mantido sem uso operacional e não há exclusão de registros.

3. Função alterada
- `public.pick_shares_from_branch(uuid, integer)` deixa de rejeitar bolões com status `encalhado`.
- A função continua exigindo usuário autenticado, quantidade positiva, bolão existente, filial vinculada e estoque suficiente.

4. Integridade
- O valor legado `encalhado` deixa de ser aceito pela restrição de status, evitando que novos registros fiquem presos nesse estado.
- Nenhuma cota, alocação, venda ou registro financeiro é excluído.

5. Segurança
- A função continua `SECURITY DEFINER` com `search_path` fixo.
- A execução é permitida somente para usuários autenticados; acesso anônimo é revogado.
*/

UPDATE public.boloes
SET status = CASE
  WHEN sold_shares >= total_shares THEN 'sold'
  WHEN sold_shares > 0 THEN 'partial'
  ELSE 'pending'
END,
encalhe_settled = false
WHERE status = 'encalhado';

ALTER TABLE public.boloes DROP CONSTRAINT IF EXISTS boloes_status_check;
ALTER TABLE public.boloes ADD CONSTRAINT boloes_status_check
  CHECK (status IN ('pending', 'partial', 'sold'));

CREATE OR REPLACE FUNCTION public.pick_shares_from_branch(
  p_bolao_id uuid,
  p_shares int
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_operator_id uuid;
  v_branch_id uuid;
  v_branch_alloc_id uuid;
  v_available int;
  v_bolao_status text;
BEGIN
  v_operator_id := auth.uid();
  IF v_operator_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  IF p_shares <= 0 THEN
    RAISE EXCEPTION 'Quantidade de cotas deve ser maior que zero.';
  END IF;

  SELECT status INTO v_bolao_status
  FROM public.boloes
  WHERE id = p_bolao_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bolão não encontrado.';
  END IF;

  IF v_bolao_status = 'sold' THEN
    RAISE EXCEPTION 'Não é possível pegar cotas de um bolão já totalmente vendido.';
  END IF;

  SELECT branch_id INTO v_branch_id
  FROM public.profiles
  WHERE id = v_operator_id;

  IF v_branch_id IS NULL THEN
    RAISE EXCEPTION 'Operador não está vinculado a nenhuma filial.';
  END IF;

  SELECT id, shares_allocated - shares_picked
  INTO v_branch_alloc_id, v_available
  FROM public.bolao_branch_allocations
  WHERE bolao_id = p_bolao_id AND branch_id = v_branch_id
  FOR UPDATE;

  IF NOT FOUND OR v_branch_alloc_id IS NULL THEN
    RAISE EXCEPTION 'Sua filial não tem estoque deste bolão.';
  END IF;

  IF v_available < p_shares THEN
    RAISE EXCEPTION 'Estoque insuficiente. Disponível: % cotas.', v_available;
  END IF;

  UPDATE public.bolao_branch_allocations
  SET shares_picked = shares_picked + p_shares, updated_at = now()
  WHERE id = v_branch_alloc_id;

  INSERT INTO public.bolao_operator_allocations (bolao_id, operator_id, shares_allocated, shares_sold)
  VALUES (p_bolao_id, v_operator_id, p_shares, 0)
  ON CONFLICT (bolao_id, operator_id) DO UPDATE
    SET shares_allocated = bolao_operator_allocations.shares_allocated + EXCLUDED.shares_allocated,
        updated_at = now();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.pick_shares_from_branch(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pick_shares_from_branch(uuid, int) TO authenticated;