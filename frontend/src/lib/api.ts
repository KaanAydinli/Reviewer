import { PaperData, PaperStatusType } from '../components/lab/paper/PaperDetailPanel';

const API_BASE_URL = 'http://127.0.0.1:8000';

type BackendPaperResponse = {
  id: string;
  title: string;
  status: PaperStatusType;
  overleafUrl: string;
  abstract?: string;
  reviewers: {
    name: string;
    avatar: string;
    reviewComplete: boolean;
  }[];
};

export async function fetchPapers(): Promise<BackendPaperResponse[]> {
  try {
    const response = await fetch(`${API_BASE_URL}/papers`);
    if (!response.ok) {
      throw new Error(`Failed to fetch papers: ${response.statusText}`);
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error fetching papers:', error);
    return [];
  }
}

export async function updatePaperStatus(
  paperId: string,
  newStatus: PaperStatusType,
  userRole: 'host' | 'reviewer' | 'author'
): Promise<BackendPaperResponse | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/papers/${paperId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        new_status: newStatus,
        user_role: userRole,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.detail || 'Failed to update status');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error updating paper status:', error);
    throw error;
  }
}
