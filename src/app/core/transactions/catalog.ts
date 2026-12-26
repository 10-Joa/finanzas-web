import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import {
  accountBalances,
  listAccountTypes,
  listAccounts,
  listCategories,
  listProjects,
  listRates,
} from '../../shared/api/functions';
import {
  Account,
  Category,
  CustomAccountType,
  ExchangeRate,
  Project,
} from '../../shared/api/models';
import { accountLabels } from '../../shared/format/account-names';
import { ActiveWorkspace } from '../workspace/active-workspace';

/** Lo que el formulario deja elegir. */
export interface Catalog {
  /** También las archivadas: un movimiento antiguo puede tener una. */
  accounts: readonly Account[];
  /** Cómo nombrar cada cuenta: con su moneda si no es la del espacio. */
  names: ReadonlyMap<string, string>;
  categories: readonly Category[];
  /** Cuánto hay en cada cuenta activa, en su moneda. */
  balances: ReadonlyMap<string, number>;
  projects: readonly Project[];
  /** Del más reciente al más antiguo. */
  rates: readonly ExchangeRate[];
}

/** Las cuentas, categorías y proyectos, para nombrar movimientos en una lista. */
export async function loadNames(
  api: Api,
  active: ActiveWorkspace,
): Promise<
  Pick<Catalog, 'accounts' | 'names' | 'categories' | 'projects'> & { types: CustomAccountType[] }
> {
  const base = active.workspace()?.baseCurrency;
  const [accounts, types, categories, projects] = await Promise.all([
    firstValueFrom(api.invoke(listAccounts, { includeArchived: true })),
    firstValueFrom(api.invoke(listAccountTypes)),
    firstValueFrom(api.invoke(listCategories)),
    active.hasModule('PROJECTS') ? firstValueFrom(api.invoke(listProjects)) : [],
  ]);
  const labels = accountLabels(accounts, types);
  const names = new Map(
    accounts.map(({ id, name, currency }) => {
      const label = labels.get(id) ?? name;
      const clear = currency === base || label.endsWith(`${currency})`);
      return [id, clear ? label : `${label} (${currency})`];
    }),
  );
  return { accounts, names, categories, projects, types };
}

export async function loadCatalog(api: Api, active: ActiveWorkspace): Promise<Catalog> {
  const [names, balances, rates] = await Promise.all([
    loadNames(api, active),
    firstValueFrom(api.invoke(accountBalances)),
    firstValueFrom(api.invoke(listRates)),
  ]);
  return {
    ...names,
    balances: new Map(balances.map(({ accountId, balance }) => [accountId, balance])),
    rates,
  };
}
