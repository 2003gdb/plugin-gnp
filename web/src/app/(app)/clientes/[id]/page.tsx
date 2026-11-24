import { redirect } from 'next/navigation';

// The client now opens as a panel over the list; old links land there.
export default async function ClientePage({ params }: PageProps<'/clientes/[id]'>): Promise<never> {
  const { id } = await params;
  redirect(`/clientes?cliente=${encodeURIComponent(id)}`);
}
