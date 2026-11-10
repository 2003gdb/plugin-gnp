/** "Paso X de N" with a small segmented bar. */
export function StepIndicator({ step, total }: { step: number; total: number }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-neutral-500">
        Paso {step} de {total}
      </p>
      <div className="flex gap-2" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-neutral-900" : "bg-neutral-200"}`} />
        ))}
      </div>
    </div>
  );
}
