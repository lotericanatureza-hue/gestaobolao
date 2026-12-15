export type UserRole = 'admin' | 'supervisor' | 'operator';
export interface Profile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  branch_id: string | null;
  active: boolean;
  created_at: string;
}
export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  active: boolean;
  created_at: string;
}
export interface Product {
  id: string;
  name: string;
  slug: string;
  min_dezenas: number;
  max_dezenas: number;
  base_price: number;
  service_fee: number;
  draw_frequency: string | null;
  default_draw_time: string;
  active: boolean;
  special: boolean;
  created_at: string;
}
export interface BranchProduct {
  id: string;
  branch_id: string;
  product_id: string;
  custom_price: number | null;
  custom_service_fee: number | null;
  active: boolean;
  created_at: string;
  product?: Product;
  branch?: Branch;
}
export type BolaoStatus = 'pending' | 'partial' | 'sold';
export interface Bolao {
  id: string;
  branch_id: string | null;
  product_id: string;
  operator_id: string | null;
  contest_number: string;
  dezenas: number;
  jogos: number;
  price: number;
  service_fee: number;
  draw_date: string;
  draw_time: string;
  draw_datetime: string;
  total_shares: number;
  sold_shares: number;
  status: BolaoStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  product?: Product;
  branch?: Branch;
  operator?: Profile;
}

export interface BolaoBranchAllocation {
  id: string;
  bolao_id: string;
  branch_id: string;
  shares_allocated: number;
  shares_picked: number;
  created_at: string;
  updated_at: string;
  bolao?: Bolao;
  branch?: Branch;
}

export interface BolaoOperatorAllocation {
  id: string;
  bolao_id: string;
  operator_id: string;
  shares_allocated: number;
  shares_sold: number;
  created_at: string;
  updated_at: string;
  bolao?: Bolao;
  operator?: Profile;
}
export interface CashClosing {
  id: string;
  branch_id: string;
  closing_date: string;
  total_sales: number;
  total_income: number;
  surplus: number;
  shortage: number;
  safe_amount: number;
  cash_drawer: number;
  status: 'open' | 'closed';
  notes: string | null;
  resolved_amount: number;
  resolved_notes: string | null;
  pending_amount: number;
  created_at: string;
}
export interface BolaoShareTransfer {
  id: string;
  bolao_id: string;
  from_operator_id: string;
  to_operator_id: string;
  shares: number;
  transferred_by: string | null;
  created_at: string;
  bolao?: Bolao;
  from_operator?: Profile;
  to_operator?: Profile;
}

export interface MonthlyGoal {
  month_key: string;
  goal_amount: number;
  updated_by: string | null;
  updated_at: string;
}

// ===== Financial Module Types =====

export interface FinCategory {
  id: string;
  branch_id: string;
  name: string;
  type: 'expense' | 'income';
  active: boolean;
  created_at: string;
}

export interface FinSubcategory {
  id: string;
  category_id: string;
  branch_id: string;
  name: string;
  active: boolean;
  created_at: string;
}

export interface FinPaymentSource {
  id: string;
  branch_id: string;
  name: string;
  active: boolean;
  created_at: string;
}

export interface FinBill {
  id: string;
  branch_id: string;
  description: string;
  type: 'expense' | 'income';
  category_id: string | null;
  subcategory_id: string | null;
  amount: number;
  origin: string | null;
  payment_source_id: string | null;
  due_date: string | null;
  payment_date: string | null;
  status: 'pending' | 'paid';
  month_ref: number;
  year_ref: number;
  recurring: boolean;
  notes: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  category?: FinCategory;
  subcategory?: FinSubcategory;
  payment_source?: FinPaymentSource;
  branch?: Branch;
}

export interface FinDailyControl {
  id: string;
  branch_id: string;
  control_date: string;
  worked_amount: number;
  valor_003: number;
  valor_043: number;
  safe_amount: number;
  current_safe_amount: number;
  balance_difference: number;
  withdrawals: DailyWithdrawal[];
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface FinFinancialControl {
  id: string;
  branch_id: string;
  entry_date: string;
  start_043: number;
  end_043: number;
  armored_car: number;
  safe_difference: number;
  games_collection: number;
  cover_003: number;
  cover_003_type: 'deposit' | 'bank_balance' | null;
  bank_balance: number | null;
  deposits: DailyDeposit[];
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailyWithdrawal {
  id: string;
  description: string;
  amount: number;
}

export interface DailyDeposit {
  id: string;
  origin: string;
  amount: number;
}

export interface PixExternal {
  id: string;
  description: string;
  amount: number;
  checked?: boolean;
}

export interface FinCashClosing {
  id: string;
  branch_id: string;
  employee_id: string | null;
  closing_date: string;
  total_sales: number;
  total_income: number;
  pix_externals: PixExternal[];
  total_pix_externals: number;
  surplus: number;
  shortage: number;
  safe_amount: number;
  cash_drawer: number;
  deposit_amount: number;
  withdrawals: DailyWithdrawal[];
  total_withdrawals: number;
  pdf_path: string | null;
  notes: string | null;
  status: 'open' | 'closed';
  created_by: string | null;
  created_at: string;
  updated_at: string;
  branch?: Branch;
  employee?: FinEmployee;
}

export interface FinEmployee {
  id: string;
  branch_id: string;
  name: string;
  tfl: string;
  position: string | null;
  active: boolean;
  user_id: string | null;
  created_at: string;
  branch?: Branch;
  profile?: Profile;
}

export interface FinLoanReturn {
  id: string;
  loan_id: string;
  return_date: string;
  amount: number;
  created_by: string | null;
  created_at: string;
}

export interface BolaoClosingItem {
  id: string;
  product_id?: string;
  product_name: string;
  slug: string;
  shares: number;
  price_per_share: number;
  fee_per_share: number;
  total: number;
  modality?: string;
  contest?: string;
  quantity?: string;
  quota_value?: number;
  fee_value?: number;
  draw_date?: string;
  fee_percentage?: number;
  validated?: boolean;
  report_section?: string;
  report_kind?: 'cotas' | 'bolao';
  source_line?: string;
}

export interface BolaoClosingPixExternal {
  id: string;
  description: string;
  amount: number;
}

export interface BolaoClosingOwed {
  id: string;
  description: string;
  amount: number;
}

export interface FinBolaoClosing {
  id: string;
  operator_id: string;
  branch_id: string;
  closing_date: string;
  items: BolaoClosingItem[];
  total_cotas: number;
  total_value: number;
  total_fee: number;
  pix_externals: BolaoClosingPixExternal[];
  total_pix_externals: number;
  owed_amounts: BolaoClosingOwed[];
  total_owed: number;
  notes: string | null;
  status: 'open' | 'closed';
  created_by: string | null;
  created_at: string;
  updated_at: string;
  source_report_name?: string | null;
  ocr_text?: string | null;
  bolao_date?: string | null;
  bolao_game?: string | null;
  bolao_contest?: string | null;
  bolao_value?: number | null;
  bolao_tarifa?: number | null;
  house_percentage?: number | null;
  operator_percentage?: number | null;
  house_amount?: number;
  operator_amount?: number;
  operator?: Profile;
  branch?: Branch;
}

export interface FinBolaoClosingConfig {
  id: string;
  house_percentage: number;
  operator_percentage: number;
  updated_by: string | null;
  updated_at: string;
}

export interface FinBolaoGeral {
  id: string;
  branch_id: string;
  bolao_date: string;
  modality: string;
  contest: string;
  bolao_value: number;
  fee_percentage: number;
  fee_value: number;
  prejuizo: number;
  comissao: number;
  premiacao: number;
  venda_marketing: number;
  venda_dinheiro: number;
  fiado: number;
  fiado_obs: string | null;
  valor_pix: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  branch?: Branch;
}

export interface FinCaixaBolao {
  id: string;
  branch_id: string;
  operator_id: string;
  entry_date: string;
  total_done: number;
  commission: number;
  encalhe: number;
  fee: number;
  sangria: number;
  marketplace: number;
  premiacao: number;
  separate_commission: number;
  pix: number;
  receivable: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  operator?: Profile;
  branch?: Branch;
}

export interface FinBolaoGeralAddInfo {
  id: string;
  branch_id: string;
  period: 'daily' | 'monthly';
  ref_date: string;
  prejuizo: number;
  comissao: number;
  premiacao: number;
  taxa: number;
  venda_marketing: number;
  venda_dinheiro: number;
  fiado: number;
  fiado_obs: string | null;
  valor_pix: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  branch?: Branch;
}

export interface FinLoan {
  id: string;
  from_branch_id: string;
  to_branch_id: string;
  loan_date: string;
  amount: number;
  returned_amount: number;
  status: 'active' | 'returned';
  description: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  from_branch?: Branch;
  to_branch?: Branch;
  returns?: FinLoanReturn[];
}
