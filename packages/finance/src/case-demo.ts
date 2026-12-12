import type { CaseMonth } from './case';

/**
 * 舊版模型的示範收支：逐字取自 `reference/ALL-Case-Import/case_demo.csv`（Excel《ALL-家庭首年現金流.xlsx》的示範表）。
 * 這是一個虛構家庭的示範設定，不是小盧的實際收支；全部標為 `demo`。
 * 搭配期初現金 `CASE_DEMO_INITIAL_CASH`（`ALL-R-First-Year/.../inputs/baseline_settings.csv` 的 initial_cash）。
 */
export const CASE_DEMO_INITIAL_CASH = 10000;

// net_income, living, medical, copay, transport, paid_care, insurance_received
const ROWS: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [54000, 60000, 18000, 0, 2000, 4000, 0],
  [56000, 60000, 12000, 0, 2000, 2000, 60000],
  [57000, 60000, 5000, 0, 1000, 1000, 0],
  [59000, 60000, 1000, 0, 1000, 0, 0],
  [59000, 60000, 1000, 0, 1000, 0, 0],
  [59000, 60000, 1000, 0, 1000, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
];

export const CASE_DEMO_MONTHS: readonly CaseMonth[] = ROWS.map(
  ([netIncome, living, medical, copay, transport, paidCare, insuranceReceived], i) => ({
    month: i + 1,
    netIncome,
    living,
    medical,
    copay,
    transport,
    paidCare,
    insuranceReceived,
    status: 'demo',
  }),
);
