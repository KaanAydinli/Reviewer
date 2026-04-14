'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { fetchMyLabs, type MyLabsResponse, type UserRole } from '@/hooks/useLabApi';

interface LabContextType {
  labData: MyLabsResponse | null;
  loading: boolean;
  refreshLabData: () => Promise<void>;
  role: UserRole | null;
  selectedLabId: string | null;
}

const LabContext = createContext<LabContextType | undefined>(undefined);

export function LabProvider({ children }: { children: React.ReactNode }) {
  const [labData, setLabData] = useState<MyLabsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshLabData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchMyLabs();
      setLabData(data);
    } catch (err) {
      console.error('Failed to fetch lab data in context:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshLabData();
  }, [refreshLabData]);

  return (
    <LabContext.Provider
      value={{
        labData,
        loading,
        refreshLabData,
        role: labData?.role || null,
        selectedLabId: labData?.selected_lab_id || null,
      }}
    >
      {children}
    </LabContext.Provider>
  );
}

export function useLab() {
  const context = useContext(LabContext);
  if (context === undefined) {
    throw new Error('useLab must be used within a LabProvider');
  }
  return context;
}
