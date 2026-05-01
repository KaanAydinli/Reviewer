'use client';

import * as React from 'react';

export function DashboardBackground() {
  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none bg-[#fafbfc] dark:bg-[#0e1116] transition-colors duration-500"
    >
      <div
        className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full blur-[120px] bg-[rgba(65,120,192,0.06)] dark:bg-[rgba(65,120,192,0.08)]"
      />
      <div
        className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full blur-[150px] bg-[rgba(65,120,192,0.04)] dark:bg-[rgba(65,120,192,0.05)]"
      />
    </div>
  );
}
