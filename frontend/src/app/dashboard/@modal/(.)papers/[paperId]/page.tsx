'use client';

import { useParams } from 'next/navigation';
import { PaperModalShell } from '@/components/papers/PaperModalShell';

export default function InterceptedPaperModal() {
  const params = useParams();
  const paperId =
    typeof params?.paperId === 'string'
      ? params.paperId
      : Array.isArray(params?.paperId)
      ? params.paperId[0]
      : '';

  return <PaperModalShell paperId={paperId} />;
}
