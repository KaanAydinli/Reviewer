import LabContent from '@/components/lab/LabContent';

export default async function LabPage({ params }: { params: Promise<{ labId: string }> }) {
  const { labId } = await params;
  return <LabContent labId={labId} />;
}
