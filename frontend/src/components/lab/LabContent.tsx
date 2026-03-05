'use client';

import { useState } from 'react';
import { LabHeader } from './LabHeader';
import { TabNavigation } from './TabNavigation';
import { PaperCard } from './PaperCard';
import { PaperDetailPanel, PaperData } from './paper/PaperDetailPanel';

export default function LabContent({ labId }: { labId: string }) {
  const [activeTab, setActiveTab] = useState('papers');
  const [selectedPaper, setSelectedPaper] = useState<PaperData | null>(null);

  const papers: (PaperData & { collaborators: string[]; lastEdited: string })[] = [
    {
      title: 'Transformer Architectures for Natural Language Understanding',
      status: 'published',
      collaborators: ['Alex Chen', 'Sarah Lee', 'Michael Park'],
      lastEdited: '2 days ago',
      role: 'host',
      overleafUrl: 'https://www.overleaf.com',
      reviewers: [
        { name: 'Emma Wilson', avatar: 'EW' },
        { name: 'James Taylor', avatar: 'JT' },
      ],
    },
    {
      title: 'Ethical Considerations in AI Decision Making Systems',
      status: 'reviewing',
      collaborators: ['Emma Wilson', 'James Taylor'],
      lastEdited: '1 week ago',
      role: 'reviewer',
      overleafUrl: 'https://www.overleaf.com',
      reviewers: [
        { name: 'You', avatar: 'YO' },
        { name: 'Sarah Lee', avatar: 'SL' },
      ],
    },
    {
      title: 'Federated Learning for Privacy-Preserving Medical Diagnosis',
      status: 'draft',
      collaborators: ['Lara Moon', 'Michael Park', 'Alex Chen'],
      lastEdited: '3 days ago',
      role: 'author',
      overleafUrl: 'https://www.overleaf.com',
      reviewers: [
        { name: 'Emma Wilson', avatar: 'EW', reviewComplete: true },
        { name: 'James Taylor', avatar: 'JT', reviewComplete: false },
      ],
    },
  ];

  const members = [
    { name: 'Lara Moon', role: 'Lab Lead' },
    { name: 'Emma Wilson', role: 'Researcher' },
    { name: 'James Taylor', role: 'ML Engineer' },
    { name: 'Michael Park', role: 'PhD Student' },
  ];

  return (
    <>
      <div className="mb-10">
        <LabHeader labId={labId} />
      </div>

      <div className="bg-white dark:bg-neutral-950 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
        <TabNavigation activeTab={activeTab} setActiveTab={setActiveTab} />

        <div className="p-8">
          {activeTab === 'papers' && (
            <>
              {/* Search + Sort */}
              <div className="flex justify-between items-center mb-8">
                <div className="relative w-72">
                  <input
                    placeholder="Search papers..."
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white rounded-2xl pl-10 pr-4 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                  />
                  <span className="absolute left-3 top-2.5 text-neutral-400"></span>
                </div>

                <select className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white rounded-2xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 transition">
                  <option>Last Edited</option>
                  <option>Alphabetical</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
                {papers.map((paper, index) => (
                  <PaperCard
                    key={index}
                    title={paper.title}
                    status={paper.status}
                    collaborators={paper.collaborators}
                    lastEdited={paper.lastEdited}
                    onClick={() => setSelectedPaper(paper)}
                  />
                ))}
              </div>
            </>
          )}

          {activeTab === 'members' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
              {members.map((member, index) => (
                <div
                  key={index}
                  className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 flex items-center gap-4 shadow-sm hover:shadow-md transition"
                >
                  <div className="w-12 h-12 rounded-full bg-neutral-200 dark:bg-neutral-700 flex items-center justify-center text-sm font-semibold text-neutral-800 dark:text-white">
                    {member.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')}
                  </div>
                  <div>
                    <p className="font-medium text-neutral-900 dark:text-white">{member.name}</p>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">{member.role}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'activity' && (
            <div className="text-neutral-500 dark:text-neutral-400">
              Activity timeline coming soon...
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="text-neutral-500 dark:text-neutral-400">
              Lab settings panel coming soon...
            </div>
          )}
        </div>
      </div>

      <PaperDetailPanel paper={selectedPaper} onClose={() => setSelectedPaper(null)} />
    </>
  );
}
