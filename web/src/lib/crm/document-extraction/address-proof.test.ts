import { describe, expect, it } from 'vitest';
import { readAddressProof } from './address-proof';

describe('proof of address', () => {
  it('reads the service address rather than the supplier or payment office', () => {
    const address = readAddressProof(
      'Domicilio fiscal del emisor: Calle Norte 123\nC.P. 06700\nDomicilio de suministro\nCalle Jacaranda 22 Int 3\nColonia Centro CP 68000\nOaxaca, OAX.\nTotal a pagar: 124\nCalle Pino 44',
    );
    expect(address).toEqual({
      street: { value: 'Jacaranda', status: 'leido' },
      ext_number: { value: '22', status: 'leido' },
      int_number: { value: '3', status: 'leido' },
      colony: { value: 'Centro', status: 'leido' },
      postal_code: { value: '68000', status: 'leido' },
      municipality: { value: 'Oaxaca', status: 'leido' },
      state: { value: 'Oaxaca', status: 'leido' },
      country: { value: 'México', status: 'leido' },
    });
  });
  it('handles labelled fields printed side by side', () => {
    expect(
      readAddressProof(
        'Dirección del cliente\nCalle: De los Pinos, No. exterior: 20B, Número interior: 7\nColonia: Centro, Código postal: 85000\nMunicipio: Cajeme, Estado: Sonora',
      ),
    ).toMatchObject({
      street: { value: 'De los Pinos' },
      ext_number: { value: '20B' },
      int_number: { value: '7' },
      colony: { value: 'Centro' },
      postal_code: { value: '85000' },
      municipality: { value: 'Cajeme' },
      state: { value: 'Sonora' },
    });
  });
  it('does not read a bank statement heading as the state', () => {
    expect(readAddressProof('ESTADO DE CUENTA\nNúmero de cuenta: 123456789\n')).toEqual({});
  });
  it('reads the service address on a utility bill without copying the company letterhead', () => {
    expect(
      readAddressProof(
        'Comisión Federal de Electricidad\nAv. Norte 1, C.P. 06000\nCLIENTE DE PRUEBA\nROBLE 202\nCENTRO C.P. 76000\nQUERETARO, QRO.\nNO. DE SERVICIO: 777777',
      ),
    ).toMatchObject({
      street: { value: 'Roble' },
      ext_number: { value: '202' },
      colony: { value: 'Centro' },
      postal_code: { value: '76000' },
      state: { value: 'Querétaro' },
    });
  });
  it('leaves the address blank when only the fiscal address appears', () => {
    expect(
      readAddressProof('RFC del emisor: XAX\nDomicilio fiscal: Calle Mayor 34\nC.P. 01100'),
    ).toEqual({});
  });
  it('does not turn an arbitrary 5-digit bill number into a postal code', () => {
    expect(readAddressProof('Número de servicio 23456\nImporte 12.00')).toEqual({});
  });
});
