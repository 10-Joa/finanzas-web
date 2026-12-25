import { ApiError } from './api-error';

/**
 * Para crear algo que no admite `Idempotency-Key`. Si se corta la red no se sabe si llegó: antes de repetirlo se mira si ya
 * está. Una por formulario.
 */
export class Once<T extends { id: string }> {
  private unsure = false;

  /**
   * @param known los que había al abrir el formulario
   * @param list los que hay ahora
   */
  constructor(
    private readonly known: readonly T[],
    private readonly list: () => Promise<readonly T[]>,
  ) {}

  /** `same`: si uno de la lista es el que se está creando. */
  async create(send: () => Promise<T>, same: (one: T) => boolean): Promise<T> {
    if (this.unsure) {
      const arrived = (await this.list()).find(
        (one) => !this.known.some(({ id }) => id === one.id) && same(one),
      );
      if (arrived) {
        return arrived;
      }
    }
    try {
      return await send();
    } catch (error) {
      this.unsure ||= error instanceof ApiError && (error.status === 0 || error.status >= 502);
      throw error;
    }
  }
}
