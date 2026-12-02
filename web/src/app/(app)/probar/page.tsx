import type { JSX } from 'react';
import { ReviewAssistant } from '@/components/review-assistant';

export default function ProbarPage(): JSX.Element {
  return <ReviewAssistant clientsHref="/clientes" />;
}
