import { ApiError } from './api-error';
import { Once } from './once';

interface Thing {
  id: string;
  name: string;
}
const offline = new ApiError('sin red', 0, 'NETWORK');
const isGym = ({ name }: Thing) => name === 'Gym';

describe('crear una sola vez', () => {
  it('compara con los que había al primer intento, aunque la lista se ponga al día entre medias', async () => {
    let shown: Thing[] = [{ id: '1', name: 'Otro' }];
    const arrived = { id: '2', name: 'Gym' };
    const once = new Once<Thing>(
      () => shown,
      () => Promise.resolve([...shown]),
    );
    const send = vi.fn<() => Promise<Thing>>().mockRejectedValueOnce(offline);
    await expect(once.create(send, isGym)).rejects.toBe(offline);
    shown = [...shown, arrived];
    await expect(once.create(send, isGym)).resolves.toBe(arrived);
    // Ya se sabe: el siguiente es otro distinto
    send.mockResolvedValue({ id: '3', name: 'Gym' });
    await expect(once.create(send, isGym)).resolves.toMatchObject({ id: '3' });
  });

  const old = { id: '1', name: 'Gym' };
  const saved = { id: '2', name: 'Gym' };

  it('si la red falló pero había llegado, no lo crea otra vez', async () => {
    const send = vi.fn().mockRejectedValueOnce(offline).mockResolvedValue({ id: '3', name: 'Gym' });
    const once = new Once<Thing>([old], () => Promise.resolve([old, saved]));
    await expect(once.create(send, isGym)).rejects.toBe(offline);
    await expect(once.create(send, isGym)).resolves.toBe(saved);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('si no había llegado lo crea, aunque ya tuviera otro igual de antes', async () => {
    const send = vi.fn().mockRejectedValueOnce(offline).mockResolvedValue(saved);
    const once = new Once<Thing>([old], () => Promise.resolve([old]));
    await expect(once.create(send, isGym)).rejects.toBe(offline);
    await expect(once.create(send, isGym)).resolves.toBe(saved);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('un error de validación no hace buscar nada', async () => {
    const list = vi.fn().mockResolvedValue([saved]);
    const invalid = new ApiError('mal', 400, 'VALIDATION_ERROR');
    const send = vi.fn().mockRejectedValueOnce(invalid).mockResolvedValue(saved);
    const once = new Once<Thing>([], list);
    await expect(once.create(send, isGym)).rejects.toBe(invalid);
    await once.create(send, isGym);
    expect(list).not.toHaveBeenCalled();
  });
});
