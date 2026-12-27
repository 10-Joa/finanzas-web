import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { listGoals, listMembers } from '../../shared/api/functions';
import { loadNames } from '../transactions/catalog';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Names } from './history';

/** Todo lo que hace falta para contar un cambio con palabras. */
export async function historyNames(
  api: Api,
  active: ActiveWorkspace,
  workspaceId: string,
): Promise<Names> {
  const [{ accounts, names, categories, projects, types }, members, goals] = await Promise.all([
    loadNames(api, active),
    firstValueFrom(api.invoke(listMembers, { workspaceId })),
    active.hasModule('SAVINGS') ? firstValueFrom(api.invoke(listGoals)) : [],
  ]);
  return {
    base: active.workspace()?.baseCurrency ?? '',
    people: new Map(members.map(({ userId, name }) => [userId, name])),
    things: new Map([
      ...names,
      ...[...categories, ...projects, ...types, ...goals].map(({ id, name }): [string, string] => [
        id,
        name,
      ]),
    ]),
    currencies: new Map(accounts.map(({ id, currency }) => [id, currency])),
  };
}
