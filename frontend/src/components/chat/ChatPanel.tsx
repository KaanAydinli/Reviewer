'use client';

import { useState } from 'react';
import { X, Send } from 'lucide-react';
import { formatIstanbulTime } from '../../lib/time';

type Message = {
  id: number;
  sender: string;
  recipients: string[];
  text: string;
  timestamp: string;
};

export default function ChatPanel({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [selectedRecipients, setSelectedRecipients] = useState<string[]>(['Everyone']);

  const members = ['Everyone', 'Emma', 'James', 'Michael', 'Alex'];

  const sendMessage = () => {
    if (!input.trim()) return;
    setMessages([
      ...messages,
      {
        id: Date.now(),
        sender: 'Azra',
        recipients: selectedRecipients,
        text: input,
          timestamp: formatIstanbulTime(new Date().toISOString()),
      },
    ]);
    setInput('');
  };

  return (
    <>
      <div onClick={onClose} className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40" />

      <div className="fixed right-0 top-0 h-full w-[420px] bg-white dark:bg-neutral-950 shadow-2xl border-l border-neutral-200 dark:border-neutral-800 z-50 flex flex-col">
        {/* Header */}
        <div className="h-16 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between px-6">
          <h3 className="font-semibold text-neutral-900 dark:text-white">Lab Chat</h3>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Recipient Selector */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <label className="text-xs text-neutral-500 dark:text-neutral-400">To:</label>
          <select
            multiple
            value={selectedRecipients}
            onChange={(e) =>
              setSelectedRecipients(Array.from(e.target.selectedOptions, (o) => o.value))
            }
            className="mt-2 w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white rounded-xl p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {members.map((member) => (
              <option key={member} value={member}>
                {member}
              </option>
            ))}
          </select>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map((msg) => (
            <div key={msg.id} className="text-sm">
              <div className="text-xs text-neutral-400 dark:text-neutral-500 mb-1">
                {msg.sender} → {msg.recipients.join(', ')} • {msg.timestamp}
              </div>
              <div className="bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white p-3 rounded-xl">
                {msg.text}
              </div>
            </div>
          ))}
        </div>

        {/* Input */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
            placeholder="Type a message..."
            className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white placeholder-neutral-400 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={sendMessage}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 rounded-xl transition flex items-center gap-1.5"
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </>
  );
}
