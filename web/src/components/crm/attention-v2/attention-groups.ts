export const ATTENTION_GROUPS = [
  {
    key: 'urgent',
    title: 'Urgentes',
    description: 'Casos que requieren revisión o seguimiento prioritario.',
  },
  {
    key: 'next',
    title: 'Próximos 45 días',
    description: 'Pagos o renovaciones próximos que puedes preparar con anticipación.',
  },
  {
    key: 'cancelled',
    title: 'Canceladas',
    description:
      'Pólizas con cancelación reportada por la aseguradora o con el plazo de pago vencido sin cobertura.',
  },
  {
    key: 'contacted',
    title: 'Contactados',
    description:
      'Clientes que ya contactaste mientras el pendiente sigue abierto. Márcalos como atendidos desde la ficha o espera la confirmación del reporte.',
  },
  {
    key: 'done',
    title: 'Atendidos',
    description:
      'Casos que marcaste como atendidos desde la ficha. Pueden volver si requieren seguimiento.',
  },
] as const;

export type AttentionGroupKey = (typeof ATTENTION_GROUPS)[number]['key'];
