import Link from "next/link";
import { Narrow } from "@/components/ui";
import { EntrarForm } from "./entrar-form";

export default function EntrarPage() {
  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">Entrar</h1>
      <EntrarForm />
      <p className="text-center text-sm text-neutral-600">
        ¿No tienes cuenta?{" "}
        <Link href="/registro" className="font-medium text-neutral-900 underline">
          Crear cuenta
        </Link>
      </p>
    </Narrow>
  );
}
