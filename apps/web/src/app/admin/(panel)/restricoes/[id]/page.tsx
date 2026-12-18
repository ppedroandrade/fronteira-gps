import { RestrictionEditor } from "@/components/admin/RestrictionEditor";

export default async function EditRestrictionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RestrictionEditor id={id} />;
}
