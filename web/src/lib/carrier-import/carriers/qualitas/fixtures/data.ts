// Invented rows for the fixtures (names, policies and amounts are made up).
export const PENDING_ROWS: readonly (readonly string[])[] = [
  // ramo, policy, endorsement, receipt, serie, due, grace end, pago, client code, name, phone, moneda, amount
  ['04', '1000000001', '000000', '0300000001', '01/04', '2026-12-05', '2026-12-19', 'T', '0000000001', 'JUAN PEREZ LOPEZ', '', '00', '2,902.64'],
  ['04', '1000000002', '000000', '0300000002', '03/12', '2026-12-20', '2027-01-03', 'M', '0000000002', 'MAR�A GARCIA RUIZ', '', '00', '850.00'],
  ['04', '1000000002', '000000', '0300000003', '04/12', '2027-01-20', '2027-02-03', 'M', '0000000002', 'MAR�A GARCIA RUIZ', '', '00', '850.00'],
  ['04', '1000000003', '000001', '0300000004', '01/01', '2026-12-10', '2026-12-24', 'C', '0000000003', 'ANA TORRES DIAZ', '', '00', '12,345.67'],
];

export const PAID_ROWS: readonly (readonly string[])[] = [
  // ramo, policy, endorsement, receipt, moneda, paid on, serie, net premium, total premium, name
  ['04', '1000000001', '000000', '0400000001', 'MXN', '2026-11-03', '01/04', '2,500.00', '2,900.00', 'JUAN PEREZ LOPEZ'],
  ['04', '1000000002', '000000', '0400000002', 'MXN', '2026-11-15', '02/12', '700.00', '812.00', 'MAR�A GARCIA RUIZ'],
  ['04', '1000000003', '000000', '0400000003', 'MXN', '2026-12-01', '01/01', '10,000.00', '11,600.00', 'ANA TORRES DIAZ'],
];

export const CANCELLED_ROWS: readonly (readonly string[])[] = [
  // day, ramo, policy, cancelling endorsement, modif. endorsement, moneda, cancelled on, forma pago, net, total, name, cause, text
  ['04', '04', '1000000001', '000010', '000000', '$', '2026-11-04', 'M', '-1,000.00', '-1,160.00', 'JUAN PEREZ LOPEZ', 'CANC.AFP', 'CANCELACION AUTOMATICA POR FALTA DE PAGO.'],
  ['09', '04', '1000000002', '000011', '000000', '$', '2026-11-09', 'C', '-9,999.99', '-11,599.99', 'MAR�A GARCIA RUIZ', 'CSA', 'CANCELACION A SOLICITUD DEL ASEGURA'],
  ['21', '04', '1000000003', '000012', '000000', '$', '2026-11-21', 'T', '-300.50', '-348.58', 'ANA TORRES DIAZ', 'C.TXSUST', 'CANCELACION TOTAL POR SUSTITUCION D'],
];

export const UPCOMING_RECORDS: readonly { readonly a: readonly string[]; readonly b: readonly string[] }[] = [
  // a: ends on, 18-digit key, pago, client code, name, vehicle key, vehicle, claims; b: address, coverage, year
  {
    a: ['2026-12-20', '041000000001000000', 'M', '0000000001', 'JUAN PEREZ LOPEZ', '12345', 'NISSAN VERSA SENSE', '0'],
    b: ['CALLE FICTICIA 1 CENTRO', '01', '2021'],
  },
  {
    a: ['2026-12-28', '041000000002000000', 'C', '0000000002', 'MAR�A GARCIA RUIZ', '23456', 'TOYOTA YARIS CORE', '1'],
    b: ['AVENIDA DE PRUEBA 2', '04', '2019'],
  },
];

export const RENEWED_ROWS: readonly (readonly string[])[] = [
  // old policy, ends on, vehicle, name, plan, pago, new policy
  ['1000000001', '2026-10-15', 'NISSAN VERSA SENSE', 'JUAN PEREZ LOPEZ', 'AMPLIA', 'CONTADO', '2000000001'],
  ['1000000002', '2026-11-01', 'TOYOTA YARIS CORE', 'ANA TORRES DIAZ', 'AMPLIA', 'MENSUAL', '2000000002'],
];

export const NOT_RENEWED_ROWS: readonly (readonly string[])[] = [
  // 18-digit key, premium, name, VIN, ends on, reason, competitor
  ['041000000001000000', '9.99', 'JUAN PEREZ LOPEZ', 'VIN00000000000001', '2026-11-30', 'PRECIO', 'OTRA ASEGURADORA'],
  ['041000000002000000', '9.99', 'ANA TORRES DIAZ', '', '2026-12-02', '', ''],
];

export const ISSUED_ROWS: readonly (readonly string[])[] = [
  // moneda, name, ramo, policy, endorsement, issued on, starts on, total premium, operation, user
  ['00', 'JUAN PEREZ LOPEZ', '04', '1000000001', '000000', '2026-12-01', '2026-12-01', '12,453.71', 'Poliza', 'MAESTRA'],
  ['00', 'MAR�A GARCIA RUIZ', '04', '1000000002', '000000', '2026-12-05', '2026-12-06', '9,800.00', 'Poliza', 'OTRO MEDIO'],
  ['00', 'JUAN PEREZ LOPEZ', '04', '1000000001', '000007', '2026-12-08', '2026-12-08', '0.00', 'Sin Prima', 'MAESTRA'],
  ['00', 'ANA TORRES DIAZ', '04', '1000000004', '000000', '2026-12-09', '2026-12-09', '8,100.50', 'Poliza', 'MAESTRA'],
];
