"use client";

export function ConfirmButton({
  message, className, children, formAction,
}: {
  message: string;
  className?: string;
  children: React.ReactNode;
  formAction?: (form: FormData) => void | Promise<void>;
}) {
  return (
    <button
      className={className}
      formAction={formAction}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
