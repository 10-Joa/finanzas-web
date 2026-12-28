import { expect, test } from '@playwright/test';
import { expectEnglish, inEnglish } from './english';
import { Answer, WORKSPACE, ok, signedIn } from './support';

// Las pantallas de cada día, en inglés y con datos. Los nombres van sin palabras en español: lo que aparezca es un texto
// sin traducir. Las categorías «Proyectos» y «Pago de tarjetas» las pone el servidor en español, así que aquí no están.
const ACCOUNT = { type: 'SAVINGS', currency: 'PEN', openingBalance: 0, archived: false };
const MOVE = {
  ...{ id: 't-1', type: 'EXPENSE', amount: 35.5, currency: 'PEN', accountId: 'bank' },
  ...{ categoryId: 'food', date: '2026-12-22', note: 'Market', status: 'POSTED' },
  ...{ createdAt: '2026-12-22T10:00:00Z', createdBy: 'p-1', version: 0 },
};
const WATER = { ...MOVE, id: 't-2', note: 'Water', status: 'PLANNED', date: '2026-12-26' };
const SALARY = {
  ...{ ...MOVE, id: 't-3', type: 'INCOME', amount: 4200, note: 'Payroll', categoryId: 'pay' },
  date: '2026-12-21',
};
const PAY_CARD = {
  ...{ ...MOVE, id: 't-4', type: 'TRANSFER', toAccountId: 'visa', date: '2026-12-23' },
  ...{ note: undefined, categoryId: undefined },
};
const MOVES = [PAY_CARD, MOVE, SALARY];

const TRIP = {
  ...{ id: 'trip', name: 'Trip', status: 'ACTIVE', currency: 'PEN', priority: 0 },
  ...{ targetAmount: 3000, targetFromItems: false, targetDate: '2027-07-01' },
  ...{ datePrecision: 'MONTH', linkedAccountId: 'save', saved: 900, remaining: 2100 },
  ...{ progressPct: 30, destination: 'Cusco', durationLabel: '6 days' },
};
const CAR = { id: 'car', name: 'Car', status: 'IDEA', currency: 'PEN', priority: 0, saved: 0 };

const HOUSE = {
  ...{ id: 'house', name: 'House', status: 'IN_PROGRESS', budgetTotal: 9000 },
  ...{ startDate: '2026-11-16', endDate: '2026-12-27', responsible: 'Rosa' },
};
const FLOOR = { id: 'floor', name: 'Floor', budgetAmount: 2000, areaId: 'kitchen', sortOrder: 0 };
const PAID = {
  ...{ ...MOVE, id: 'p-1', date: '2026-11-30', amount: 500, note: 'Tiles' },
  ...{ projectId: 'house', projectItemId: 'floor' },
};

const PHONE = {
  ...{ id: 'phone', description: 'Phone', cardAccountId: 'visa', principalAmount: 900 },
  ...{ pendingPrincipal: 600, installmentsCount: 3, interestType: 'NONE', status: 'ACTIVE' },
  firstDueDate: '2026-11-15',
  installments: ['2026-11-15', '2026-12-15', '2027-01-15'].map((dueDate, i) => ({
    ...{ number: i + 1, dueDate, estimatedAmount: 300, status: i === 0 ? 'PAID' : 'PENDING' },
    ...(i === 0 ? { actualAmount: 310, paymentTransactionId: 'x', paidSeparately: true } : {}),
  })),
};
const NET = {
  ...{ id: 'net', name: 'Internet', type: 'EXPENSE', amount: 89.9, accountId: 'bank' },
  ...{ categoryId: 'food', dayOfMonth: 15, startDate: '2026-12-01', endDate: '2027-06-30' },
  ...{ isEstimated: false, active: true, nextRun: '2027-01-15' },
};
const change = (id: number, entity: string, action: string, changes = {}, day = 24) => ({
  ...{ id, at: `2026-12-${day}T14:00:00Z`, entity, action, changes, userId: 'p-1' },
});
const HISTORY = [
  change(9, 'account', 'UPDATE', {
    name: { before: 'BCP', after: 'Main' },
    closingDay: { before: 5 },
  }),
  change(8, 'transaction', 'CREATE', {
    ...{ type: { after: 'EXPENSE' }, amount: { after: 35.5 }, note: { after: 'Market' } },
  }),
  change(7, 'transaction', 'DELETE', { type: { before: 'INCOME' }, note: { before: 'Extra' } }),
  change(6, 'budget', 'CREATE', { categoryId: { after: 'food' }, limitAmount: { after: 400 } }),
  change(5, 'exchange_rate', 'CREATE', { from: { after: 'USD' }, to: { after: 'PEN' } }, 23),
  change(4, 'import', 'UNDO', { fileName: { after: 'bank.csv' } }, 23),
  change(3, 'installment_plan', 'PAY', { installment: { after: 2 } }, 23),
  change(2, 'member', 'CREATE', { role: { after: 'EDITOR' } }, 22),
];

const query = (route: Parameters<Answer>[0]) => new URL(route.request().url()).searchParams;
const DAYS = Array.from({ length: 35 }, (_, i) => {
  const date = new Date(Date.UTC(2026, 10, 30 + i)).toISOString().slice(0, 10);
  return { date, transactions: [...MOVES, WATER].filter((move) => move.date === date) };
});
const DATA: Record<string, Answer> = {
  'GET /workspaces': ok([{ ...WORKSPACE, name: 'Alfa' }]),
  'GET /workspaces/w-1/members': ok([
    { userId: 'p-1', name: 'Ana', email: 'ana@mail.com', role: 'OWNER' },
  ]),
  'GET /accounts': ok([
    { ...ACCOUNT, id: 'bank', name: 'Interbank' },
    { ...ACCOUNT, id: 'save', name: 'Reserve' },
    { ...ACCOUNT, id: 'usd', name: 'Dollars', currency: 'USD' },
    {
      ...{ ...ACCOUNT, id: 'visa', name: 'Visa', type: 'CREDIT_CARD', creditLimit: 3000 },
      ...{ closingDay: 20, dueDay: 15, paymentUrl: 'https://bank.example/pay' },
    },
    { ...ACCOUNT, id: 'old', name: 'Old', archived: true },
  ]),
  'GET /accounts/balances': ok([
    {
      ...{ accountId: 'bank', name: 'Interbank', type: 'SAVINGS' },
      balance: 5000,
      balanceBase: 5000,
    },
    { ...{ accountId: 'save', name: 'Reserve', type: 'SAVINGS' }, balance: 900, balanceBase: 900 },
    { accountId: 'usd', name: 'Dollars', type: 'SAVINGS', currency: 'USD', balance: 50 },
    { ...{ accountId: 'visa', name: 'Visa', type: 'CREDIT_CARD' }, balance: -850, debt: 850 },
  ]),
  'GET /accounts/visa/statements': ok([]),
  'GET /categories': ok([
    { id: 'food', name: 'Food', kind: 'EXPENSE', archived: false },
    { id: 'out', name: 'Restaurants', kind: 'EXPENSE', parentId: 'food', archived: false },
    { id: 'taxi', name: 'Taxi', kind: 'EXPENSE', archived: false },
    { id: 'gone', name: 'Gone', kind: 'EXPENSE', archived: true },
    { id: 'pay', name: 'Salary', kind: 'INCOME', archived: false },
  ]),
  'GET /transactions': (route) =>
    ok({
      items: query(route).has('projectId')
        ? [PAID]
        : query(route).get('status') === 'PLANNED'
          ? [WATER]
          : MOVES,
    })(route),
  'GET /budgets': (route) => {
    const month = query(route).get('month');
    return ok([
      { id: `f-${month}`, categoryId: 'food', month, limitAmount: 250 },
      ...(month === '2026-12' ? [] : [{ id: 'x', categoryId: 'taxi', month, limitAmount: 90 }]),
    ])(route);
  },
  'GET /reports/monthly': (route) => {
    const from = query(route).get('from')?.slice(0, 7) ?? '';
    const months = ['2026-10', '2026-11', '2026-12'].filter((month) => month >= from);
    return ok({
      ...{ averageIncome: 4000, averageExpense: 3000 },
      months: months.map((month) => ({
        ...{ month, income: 4200, expense: 3490, net: 710, savingsRate: 0.169 },
      })),
    })(route);
  },
  'GET /reports/by-category': ok({
    rows: [
      { name: 'Food', amount: 230, categoryId: 'food', average: 200, changePct: 15 },
      { name: 'Taxi', amount: 120, categoryId: 'taxi', average: 150, changePct: -20 },
    ],
  }),
  'GET /reports/weekly': ok({
    days: DAYS,
    weeks: [0, 7, 14, 21, 28].map((i) => ({
      weekStart: DAYS[i].date,
      ...{ income: 380, expense: 429.7, net: -49.7 },
    })),
  }),
  'GET /reports/commitments': ok({
    months: [
      { month: '2027-01', installments: 300, plannedPayments: 500, recurring: 90, total: 890 },
      { month: '2027-02', installments: 0, plannedPayments: 0, recurring: 90, total: 90 },
    ],
  }),
  'GET /installment-plans': ok([PHONE]),
  'GET /recurring-rules': ok([
    NET,
    { ...NET, id: 'rent', name: 'Rent', dayOfMonth: 31, isEstimated: true },
    { ...NET, id: 'gym', name: 'Gym', active: false, nextRun: undefined },
    { ...NET, id: 'pay', name: 'Payroll', type: 'INCOME', amount: 4000, categoryId: 'pay' },
  ]),
  'GET /savings/summary': ok({ totalSaved: 900, activeGoals: 1, goals: [CAR, TRIP] }),
  'GET /savings/goals': ok([CAR, TRIP]),
  'GET /savings/goals/trip/progress': ok({
    ...{ averageMonthly: 150, requiredMonthly: 300, onTrack: false, monthsToGoal: 14 },
    ...{ estimatedDate: '2028-02-01', progressPct: 30, remaining: 2100, saved: 900 },
  }),
  'GET /savings/goals/car/progress': ok({ averageMonthly: 0, saved: 0 }),
  'GET /savings/goals/trip/contributions': ok([
    { id: 'c-2', date: '2026-12-10', amount: 500, note: 'Bonus', transactionId: 't-9' },
    { id: 'c-1', date: '2026-12-02', amount: -50 },
    { id: 'c-0', date: '2026-11-05', amount: 450 },
  ]),
  'GET /savings/goals/car/contributions': ok([]),
  'GET /savings/goals/trip/items': ok([{ id: 'i', name: 'Tickets', amount: 800, sortOrder: 0 }]),
  'GET /savings/goals/car/items': ok([]),
  'GET /savings/goals/trip/places': ok([
    { id: 'peak', name: 'Machu Picchu', estimatedCost: 450, visited: false, sortOrder: 0 },
  ]),
  'GET /savings/goals/car/places': ok([]),
  'GET /savings/goals/trip/projection': (route) => {
    const monthly = Number(query(route).get('monthly'));
    return ok({ monthly, months: 14, estimatedDate: '2028-02-01' })(route);
  },
  'GET /savings/goals/trip/term-options': ok({
    ...{ remaining: 2100, averageMonthly: 150 },
    options: [
      { years: 1, requiredMonthly: 175, reachable: false },
      { years: 2, requiredMonthly: 87.5, reachable: true },
    ],
  }),
  'GET /projects': ok([HOUSE, { id: 'door', name: 'Door', status: 'IDEA' }]),
  'GET /projects/house/summary': ok({
    ...{ project: HOUSE, budget: 9000, paid: 500, remaining: 8500, durationWeeks: 6 },
    areas: [
      {
        ...{ area: { id: 'kitchen', name: 'Kitchen', sortOrder: 0 }, budget: 2000, paid: 500 },
        items: [{ item: FLOOR, paid: 500, remaining: 1500, status: 'PARTIAL' }],
      },
    ],
    unassignedItems: [
      { item: { id: 'van', name: 'Van', sortOrder: 0 }, paid: 0, status: 'PENDING' },
    ],
    plannedPayments: [{ ...PAID, id: 'p-2', date: '2026-12-26', status: 'PLANNED' }],
  }),
  'GET /projects/door/summary': ok({
    ...{ project: { id: 'door', name: 'Door', status: 'IDEA' }, paid: 0 },
    ...{ areas: [], unassignedItems: [], plannedPayments: [] },
  }),
  'GET /audit-log': ok({ items: HISTORY }),
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z'));
  await inEnglish(page);
});

/** Cada página con un texto suyo y los botones que abren sus cuadros. */
const PAGES: [path: string, says: string | RegExp, dialogs: (string | RegExp)[]][] = [
  ['/summary', 'Net for the month', []],
  ['/week', 'Dec 21 – 27', [/^Edit Market/, /Water.*Tap to confirm/]],
  ['/week?view=month', 'December 2026', []],
  [
    '/accounts',
    'Credit cards',
    ['+ New account', 'Edit Interbank', 'Move money', 'Pay Visa', 'Statement for Visa'],
  ],
  ['/accounts/bank', 'Interbank', [/^Edit Market/]],
  ['/accounts/nope', 'It may have been deleted, or it may belong to another space.', []],
  ['/installments', 'Phone', ['+ New installment plan', /^Mark .*2/]],
  ['/recurring', 'Internet', ['+ New recurring transaction', 'Edit Internet', 'Delete Internet']],
  ['/goals?goal=trip', 'Contributions by month', ['Withdraw', /^Delete bonus/, /^Edit withdrawal/]],
  [
    '/projects?project=house',
    'Kitchen',
    [
      '+ Record payment',
      'Schedule payments',
      'Edit project',
      'Edit area Kitchen',
      'Pay Floor',
      /^View calendar/,
    ],
  ],
  ['/goals', 'Car', ['+ New goal']],
  ['/projects', 'Door', ['+ New project', 'Edit project House']],
  ['/reports', 'Savings rate', []],
  ['/reports?period=month', 'Savings rate', []],
  ['/budgets', 'Food', ['+ New limit', /^Change .*limit.* Food/]],
  ['/settings/categories', 'Restaurants', ['+ New category', 'Edit Food', 'Move Taxi']],
  ['/settings/import', 'Import', []],
  ['/settings/history', 'History', []],
  ['/transactions/new', 'New transaction', []],
];

for (const [path, says, dialogs] of PAGES) {
  test(`en inglés, con datos: ${path}`, async ({ page }) => {
    await signedIn(page, DATA);
    await page.goto(path);
    await expect(page.getByRole('main').getByText(says).first()).toBeVisible();
    await expectEnglish(page);
    for (const name of dialogs) {
      await page.getByRole('main').getByRole('button', { name }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectEnglish(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    }
  });
}

for (const [path, views] of [
  ['/goals?goal=trip', ['Simulator', 'Details and expenses']],
  ['/projects?project=house', ['To pay', 'Paid']],
] as const) {
  test(`en inglés, las vistas de ${path}`, async ({ page }) => {
    await signedIn(page, DATA);
    await page.goto(path);
    for (const name of views) {
      await page.getByRole('radio', { name }).check({ force: true });
      await expectEnglish(page);
    }
  });
}

/** Un espacio recién creado: las páginas explican para qué sirven. */
for (const path of PAGES.map(([one]) => one)) {
  test(`en inglés, sin datos: ${path}`, async ({ page }) => {
    await signedIn(page, { 'GET /workspaces': DATA['GET /workspaces'] });
    await page.goto(path);
    await expectEnglish(page);
  });
}

test('en inglés, el historial cuenta cada cambio en una frase', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/settings/history');
  const items = page.getByRole('main').getByRole('listitem');
  for (const says of [
    'added an expense: “Market”',
    'deleted income: “Extra”',
    'set the limit for “Food”',
    'from USD to PEN',
    'undid the import of “bank.csv”',
  ]) {
    await expect(items.filter({ hasText: says })).toHaveCount(1);
  }
});

test('en inglés, el ejemplo para importar tiene su nombre', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/settings/import');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /example/i }).click();
  expect((await download).suggestedFilename()).toBe('transactions-example.csv');
});
