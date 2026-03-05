import LabContent from '@/components/lab/LabContent';
import MemberLabContent from '@/components/lab/MemberLabContent';

export default async function LabPage({ params }: { params: Promise<{ labId: string }> }) {
  const { labId } = await params;

  if (labId.startsWith('r')) {
    return <MemberLabContent labId={labId} />;
  }

  return <LabContent labId={labId} />;
}
