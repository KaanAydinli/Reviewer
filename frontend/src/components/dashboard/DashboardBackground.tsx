'use client';

import * as React from 'react';
import { useTheme } from 'next-themes';
import { Leaf } from 'lucide-react';

export function DashboardBackground() {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div 
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none bg-[#fafbfc] dark:bg-[#0e1116] transition-colors duration-500"
    >
      <div
        className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full blur-[120px] bg-[rgba(71,161,65,0.06)] dark:bg-[rgba(71,161,65,0.08)]"
      />
      <div
        className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full blur-[150px] bg-[rgba(71,161,65,0.04)] dark:bg-[rgba(71,161,65,0.05)]"
      />
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.03] dark:opacity-[0.015]"
      >
        <Leaf style={{ width: 750, height: 750 }} className="text-black dark:text-white" strokeWidth={0.5} />
      </div>
    </div>
  );
}
