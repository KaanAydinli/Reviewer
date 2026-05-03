'use client';

import { useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  getPaper,
  getQualityChecklist,
  listEmpiricalStandards,
  selectQualityStandards,
  triggerQualityAiFill,
  updateChecklist,
  updateQualityAnswers,
  type ChecklistAnswer,
  type ChecklistQuestion,
  type EmpiricalStandard,
  type Paper,
  type QualityChecklist,
} from '@/lib/papers';

type Props = {
  paper: Paper;
  onUpdated: (paper: Paper) => void;
};

const CATEGORY_ORDER: Record<string, number> = {
  Essential: 0,
  Desirable: 1,
  Extraordinary: 2,
};

export function ChecklistPanel({ paper, onUpdated }: Props) {
  const [standards, setStandards] = useState<EmpiricalStandard[]>([]);
  const [checklist, setChecklist] = useState<QualityChecklist | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [answers, setAnswers] = useState<Map<string, boolean>>(new Map());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, cl] = await Promise.all([
          listEmpiricalStandards(),
          getQualityChecklist(paper.id),
        ]);
        if (cancelled) return;
        setStandards(s);
        setChecklist(cl);
        setSelected(new Set(cl.standard_ids));
        setAnswers(new Map(cl.answers.map((a) => [a.question_id, a.answer])));
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load checklist');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [paper.id]);

  // Poll while AI auto-fill is in progress.
  const standardsSelected = checklist?.standard_ids?.length ?? 0;
  const aiPending =
    standardsSelected > 0 &&
    !checklist?.ai_filled_at &&
    !checklist?.ai_error;
  useEffect(() => {
    if (!aiPending) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const fresh = await getQualityChecklist(paper.id);
        if (cancelled) return;
        setChecklist(fresh);
        setAnswers(new Map(fresh.answers.map((a) => [a.question_id, a.answer])));
      } catch {
        /* ignore polling errors */
      }
    };
    const id = setInterval(tick, 4000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [aiPending, paper.id]);

  const grouped = useMemo(() => {
    if (!checklist) return [] as Array<{ standard: EmpiricalStandard; items: ChecklistQuestion[] }>;
    const byStd = new Map<string, ChecklistQuestion[]>();
    for (const q of checklist.questions) {
      const arr = byStd.get(q.standard_id) ?? [];
      arr.push(q);
      byStd.set(q.standard_id, arr);
    }
    const stdById = new Map(standards.map((s) => [s.id, s]));
    return Array.from(byStd.entries())
      .map(([sid, items]) => {
        items.sort((a, b) => {
          const c =
            (CATEGORY_ORDER[a.category] ?? 99) -
            (CATEGORY_ORDER[b.category] ?? 99);
          return c !== 0 ? c : a.order_index - b.order_index;
        });
        return {
          standard:
            stdById.get(sid) ??
            ({
              id: sid,
              slug: items[0]?.standard_slug ?? '',
              name: items[0]?.standard_name ?? 'Standard',
              description: '',
              source_url: null,
              question_count: items.length,
            } as EmpiricalStandard),
          items,
        };
      })
      .sort((a, b) => a.standard.name.localeCompare(b.standard.name));
  }, [checklist, standards]);

  const totalQuestions = checklist?.questions.length ?? 0;
  const yesCount = useMemo(() => {
    if (!checklist) return 0;
    return checklist.questions.filter((q) => Boolean(answers.get(q.id))).length;
  }, [checklist, answers]);
  // Empirical standards split items into Essential/Desirable/Extraordinary.
  // Only Essential items are required to mark a paper ready to submit —
  // Desirable/Extraordinary attributes are aspirational.
  const essentialQuestions = useMemo(
    () => checklist?.questions.filter((q) => q.category === 'Essential') ?? [],
    [checklist],
  );
  const allEssentialYes =
    essentialQuestions.length > 0 &&
    essentialQuestions.every((q) => Boolean(answers.get(q.id)));

  const toggleStandard = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applySelection = async () => {
    setError(null);
    setBusy(true);
    try {
      const cl = await selectQualityStandards(paper.id, Array.from(selected));
      setChecklist(cl);
      setAnswers(new Map(cl.answers.map((a) => [a.question_id, a.answer])));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save standards');
    } finally {
      setBusy(false);
    }
  };

  const toggleAnswer = (questionId: string) => {
    setAnswers((prev) => {
      const next = new Map(prev);
      next.set(questionId, !next.get(questionId));
      return next;
    });
  };

  const saveAnswers = async () => {
    if (!checklist) return;
    setError(null);
    setBusy(true);
    try {
      const payload: ChecklistAnswer[] = checklist.questions.map((q) => ({
        question_id: q.id,
        answer: Boolean(answers.get(q.id)),
        edited_by_author: true,
      }));
      const updated = await updateQualityAnswers(paper.id, payload);
      setChecklist(updated);
      setAnswers(new Map(updated.answers.map((a) => [a.question_id, a.answer])));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save answers');
    } finally {
      setBusy(false);
    }
  };

  const rerunAi = async () => {
    setError(null);
    setBusy(true);
    try {
      const cl = await triggerQualityAiFill(paper.id);
      setChecklist(cl);
      setAnswers(new Map(cl.answers.map((a) => [a.question_id, a.answer])));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start AI fill');
    } finally {
      setBusy(false);
    }
  };

  const markComplete = async () => {
    setError(null);
    setBusy(true);
    try {
      // First save current answers, then flip the paper status.
      if (checklist) {
        const payload: ChecklistAnswer[] = checklist.questions.map((q) => ({
          question_id: q.id,
          answer: Boolean(answers.get(q.id)),
          edited_by_author: true,
        }));
        await updateQualityAnswers(paper.id, payload);
      }
      const updatedPaper = await updateChecklist(paper.id, { quality: 'complete' }, true);
      onUpdated(updatedPaper);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to mark complete');
      // Refetch the paper so the UI doesn't desync on error.
      try {
        const fresh = await getPaper(paper.id);
        onUpdated(fresh);
      } catch {
        /* ignore */
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <p className="text-sm text-neutral-500">Loading quality checklist…</p>
    );
  }

  // Phase 1 — author has not selected any standards yet.
  const hasSelection = (checklist?.standard_ids.length ?? 0) > 0;

  return (
    <div className="space-y-3">
      {!hasSelection ? (
        <div className="space-y-3">
          <div>
            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              Pick the empirical standards that apply
            </p>
            <p className="text-xs text-neutral-500">
              We pull each standard&apos;s checklist from the ACM SIGSOFT
              Empirical Standards. The AI will pre-fill the items it can
              confirm — you can correct anything afterwards.
            </p>
          </div>
          <ul className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 p-2">
            {standards.map((s) => (
              <li key={s.id}>
                <label className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-neutral-100 dark:hover:bg-neutral-800/60">
                  <input
                    type="checkbox"
                    checked={selected.has(s.id)}
                    onChange={() => toggleStandard(s.id)}
                    className="mt-1 h-4 w-4 accent-primary"
                  />
                  <span className="flex-1">
                    <span className="block text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      {s.name}
                      <span className="ml-2 text-[10px] uppercase tracking-wider text-neutral-500">
                        {s.question_count} items
                      </span>
                    </span>
                    {s.description && (
                      <span className="block text-xs text-neutral-500">
                        {s.description}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              {error}
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy || selected.size === 0}
              onClick={applySelection}
              className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Generate checklist with AI'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-neutral-500">
              {yesCount} / {totalQuestions} items confirmed
              {aiPending && (
                <span className="ml-2 inline-flex items-center gap-1 text-primary">
                  <Sparkles className="h-3 w-3 animate-pulse" /> AI filling…
                </span>
              )}
              {checklist?.ai_error && (
                <span className="ml-2 text-red-600 dark:text-red-300">
                  AI fill failed: {checklist.ai_error}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={rerunAi}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-200 dark:border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" /> Re-run AI fill
              </button>
            </div>
          </div>

          <div className="max-h-[420px] space-y-4 overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
            {grouped.map(({ standard, items }) => (
              <section key={standard.id} className="space-y-2">
                <header className="flex items-baseline justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-1">
                  <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    {standard.name}
                  </h4>
                  {standard.source_url && (
                    <a
                      href={standard.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-neutral-500 underline hover:text-primary"
                    >
                      source
                    </a>
                  )}
                </header>
                <ul className="space-y-1.5">
                  {items.map((q) => {
                    const value = Boolean(answers.get(q.id));
                    return (
                      <li
                        key={q.id}
                        className="flex items-start gap-3 rounded-lg bg-neutral-50/60 dark:bg-neutral-900/40 p-2"
                      >
                        <input
                          id={q.id}
                          type="checkbox"
                          checked={value}
                          onChange={() => toggleAnswer(q.id)}
                          className="mt-1 h-4 w-4 accent-primary"
                        />
                        <label htmlFor={q.id} className="flex-1 cursor-pointer">
                          <span className="text-[10px] uppercase tracking-wider text-neutral-500">
                            {q.category}
                          </span>
                          <p className="text-sm leading-snug text-neutral-800 dark:text-neutral-200">
                            {q.prompt}
                          </p>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={saveAnswers}
              className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
            >
              Save progress
            </button>
            <button
              type="button"
              disabled={!allEssentialYes || busy}
              onClick={markComplete}
              className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Mark ready to submit'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
