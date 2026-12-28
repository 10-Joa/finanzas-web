import { bankHost } from './bank-link';

describe('enlace al banco', () => {
  it('dice a dónde lleva, y solo si es seguro', () => {
    expect(bankHost('https://www.bcp.com.pe/pagos?x=1')).toBe('bcp.com.pe');
    // Lo que parece el nombre va antes de la arroba: el sitio real es el otro
    expect(bankHost('https://bcp.com.pe@malo.example/')).toBe('malo.example');
    for (const wrong of ['http://bcp.com.pe', 'javascript:alert(1)', 'bcp.com.pe', '', undefined]) {
      expect(bankHost(wrong), wrong).toBeNull();
    }
  });
});
