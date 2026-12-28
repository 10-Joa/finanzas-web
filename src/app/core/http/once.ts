import { mayHaveArrived } from './api-error';

/**
 * Para crear algo que no admite `Idempotency-Key`. Si se corta la red no se sabe si llegó: antes de repetirlo se mira si ya
 * está. Una por formulario.
 */
export class Once<T extends { id: string }> {
  private unsure = false;
  private before: readonly T[] = [];

  /**
   * @param known los que había al abrir el formulario, o cómo saberlos al empezar
   * @param list los que hay ahora
   */
  constructor(
    private readonly known: readonly T[] | (() => readonly T[]),
    private readonly list: () => Promise<readonly T[]>,
  ) {}

  /** `same`: si uno de la lista es el que se está creando. */
  async create(send: () => Promise<T>, same: (one: T) => boolean): Promise<T> {
    if (!this.unsure) {
      this.before = typeof this.known === 'function' ? this.known() : this.known;
    } else {
      const arrived = (await this.list()).find(
        (one) => !this.before.some(({ id }) => id === one.id) && same(one),
      );
      if (arrived) {
        this.unsure = false;
        return arrived;
      }
    }
    try {
      const made = await send();
      this.unsure = false;
      return made;
    } catch (error) {
      this.unsure ||= mayHaveArrived(error);
      throw error;
    }
  }
}
