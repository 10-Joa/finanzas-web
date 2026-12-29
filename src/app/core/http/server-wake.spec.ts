import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api-error';
import { API_URL } from './api-url';
import { provideApi } from './provide-api';
import { ServerWake, WAKE_URL } from './server-wake';

const API = 'https://api.example/api/v1';
const ALIVE = 'https://api.example/actuator/health/liveness';

describe('ServerWake', () => {
  let http: HttpTestingController;

  function start(wakeUrl: string | null): void {
    TestBed.configureTestingModule({
      providers: [
        provideApi(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: API },
        { provide: WAKE_URL, useValue: wakeUrl },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }
  function get(): { done: boolean; error: unknown } {
    const result = { done: false, error: undefined as unknown };
    TestBed.inject(HttpClient)
      .get(`${API}/features`)
      .subscribe({ next: () => (result.done = true), error: (e: unknown) => (result.error = e) });
    return result;
  }
  const asleep = () => {
    http.expectOne(ALIVE).error(new ProgressEvent('error'));
  };

  const site = vi.fn(() => Promise.resolve(new Response()));

  beforeEach(() => {
    vi.useFakeTimers();
    site.mockImplementation(() => Promise.resolve(new Response()));
    vi.stubGlobal('fetch', site);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('no pide nada hasta que despierta, avisa si tarda y luego envía cada petición una vez', async () => {
    start(ALIVE);
    const first = get();
    const second = get();
    http.expectNone(`${API}/features`);
    for (let i = 0; i < 30; i++) {
      asleep();
      await vi.advanceTimersByTimeAsync(3_000);
    }
    expect(TestBed.inject(ServerWake).slow()).toBe(true);
    http.expectNone(`${API}/features`);
    http.expectOne(ALIVE).flush('{"status":"UP"}');
    await vi.advanceTimersByTimeAsync(0);
    expect(TestBed.inject(ServerWake).slow()).toBe(false);
    const sent = http.match(`${API}/features`);
    expect(sent).toHaveLength(2);
    sent.forEach((request) => {
      request.flush({});
    });
    expect([first.done, second.done]).toEqual([true, true]);
  });

  it('con el servidor despierto no vuelve a preguntar hasta pasados 10 minutos', async () => {
    start(ALIVE);
    get();
    http.expectOne(ALIVE).flush('');
    await vi.advanceTimersByTimeAsync(0);
    http.expectOne(`${API}/features`).flush({});
    await vi.advanceTimersByTimeAsync(9 * 60_000);
    get();
    http.expectOne(`${API}/features`).flush({});
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    get();
    http.expectNone(`${API}/features`);
    http.expectOne(ALIVE);
  });

  it('sin red falla enseguida, y con red se rinde a los 5 minutos', async () => {
    start(ALIVE);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const offline = get();
    asleep();
    await vi.advanceTimersByTimeAsync(0);
    expect(offline.error).toBeInstanceOf(ApiError);

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const tired = get();
    for (let i = 0; i < 101 && !tired.error; i++) {
      asleep();
      await vi.advanceTimersByTimeAsync(3_000);
    }
    asleep();
    await vi.advanceTimersByTimeAsync(0);
    expect(tired.error).toBeInstanceOf(ApiError);
    http.expectNone(`${API}/features`);
  });

  it('si tampoco se llega a la web, es la conexión: falla enseguida y no culpa al servidor', async () => {
    start(ALIVE);
    site.mockRejectedValue(new TypeError('Failed to fetch'));
    const cut = get();
    asleep();
    await vi.advanceTimersByTimeAsync(0);
    expect(cut.error).toMatchObject({ code: 'NETWORK_ERROR' });
    expect(TestBed.inject(ServerWake).slow()).toBe(false);
  });

  it('donde el servidor no se duerme, no pregunta', () => {
    start(null);
    get();
    http.expectNone(ALIVE);
    http.expectOne(`${API}/features`).flush({});
  });
});
