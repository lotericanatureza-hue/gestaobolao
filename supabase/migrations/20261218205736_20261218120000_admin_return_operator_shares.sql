/*
# Devolução de cotas de operador para o estoque da filial (admin)

1. Objetivo
- Permitir que o administrador (ou supervisor) devolva cotas NÃO VENDIDAS
  de um operador de volta ao estoque da filial, por bolão.

2. Nova função (RPC)
- `admin_return_operator_shares(p_operator_id uuid, p_bolao_id uuid, p_shares int)`
  - Segurança: SECURITY DEFINER; exige `is_admin_or_supervisor()`.
  - Valida que o operador tem alocação para o bolão e que as cotas a devolver
    não excedem as disponíveis (alocadas - vendidas).
  - Decrementa `shares_allocated` em `bolao_operator_allocations` (cotas do operador)
    e `shares_picked` em `bolao_branch_allocations` (estoque da filial do operador),
    devolvendo as cotas ao estoque disponível da filial.
  - Cotas já vendidas NÃO são afetadas (comissão/histórico preservados).

3. Segurança
- REVOKE EXECUTE de PUBLIC/anon; GRANT EXECUTE para `authenticated`.
  A própria função bloqueia quem não for admin/supervisor.

4. Notas
- Sem destructive operations; sem transação explícita.
*/
CREATE OR REPLACE FUNCTION public.admin_return_operator_shares(
  p_operator_id uuid,
  p_bolao_id uuid,
  p_shares int
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_branch_id uuid;
  v_op_allocated int;
  v_op_sold int;
  v_available int;
BEGIN
  IF NOT public.is_admin_or_supervisor() THEN
    RAISE EXCEPTION 'Apenas administradores ou supervisores podem devolver cotas de operadores.';
  END IF;

  IF p_shares <= 0 THEN
    RAISE EXCEPTION 'Quantidade deve ser maior que zero.';
  END IF;

  SELECT branch_id INTO v_branch_id FROM public.profiles WHERE id = p_operator_id;
  IF v_branch_id IS NULL THEN
    RAISE EXCEPTION 'Operador não está vinculado a nenhuma filial.';
  END IF;

  SELECT shares_allocated, shares_sold INTO v_op_allocated, v_op_sold
  FROM public.bolao_operator_allocations
  WHERE bolao_id = p_bolao_id AND operator_id = p_operator_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Operador não tem cotas alocadas para este bolão.';
  END IF;

  v_available := v_op_allocated - v_op_sold;
  IF p_shares > v_available THEN
    RAISE EXCEPTION 'Cotas a devolver (%) excedem as disponíveis (%).', p_shares, v_available;
  END IF;

  UPDATE public.bolao_operator_allocations
  SET shares_allocated = shares_allocated - p_shares, updated_at = now()
  WHERE bolao_id = p_bolao_id AND operator_id = p_operator_id;

  UPDATE public.bolao_branch_allocations
  SET shares_picked = shares_picked - p_shares, updated_at = now()
  WHERE bolao_id = p_bolao_id AND branch_id = v_branch_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_return_operator_shares(uuid, uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_return_operator_shares(uuid, uuid, int) TO authenticated;
