import { Narrow, Spinner } from "@/components/ui";

export default function Loading() {
  return (
    <Narrow fill={false}>
      <Spinner />
    </Narrow>
  );
}
