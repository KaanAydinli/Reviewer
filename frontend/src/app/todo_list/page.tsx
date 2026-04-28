/* eslint-disable react/jsx-key */
/* eslint-disable react/no-array-index-key */
"use client";

import { useState, ChangeEvent } from "react";
import Navigation from "@/components/navigation/Navigation";
import AuthGuard from "@/components/AuthGuard";
import { LabProvider } from "@/context/LabContext";

type TaskRole = "Reviewer" | "Author" | "Pipeline";

type TaskStage = "Planning" | "In progress" | "Review" | "Ready to submit";

type SortMode = "created" | "due" | "end";

type Task = {
  id: number;
  label: string;
  paper: string;
  lab: string;
  role: TaskRole;
  stage: TaskStage;
  done: boolean;
  dueDate?: string;
  endDate?: string;
  subtasks?: string[];
};

const initialTasks: Task[] = [
  {
    id: 1,
    label: "First-pass method check",
    paper: "Paper A · Sensor fusion for on-body devices",
    lab: "Human Sensing Lab",
    role: "Reviewer",
    stage: "Review",
    done: true,
    dueDate: "2026-03-10",
    endDate: "2026-03-15",
    subtasks: [
      "Verify alignment with lab-wide protocol template",
      "Leave 2–3 blocking comments in the draft"
    ]
  },
  {
    id: 2,
    label: "Draft related work section",
    paper: "Paper B · Calibrating low-cost spectrometers",
    lab: "Optics & Signals Lab",
    role: "Author",
    stage: "In progress",
    done: false,
    dueDate: "2026-03-18",
    endDate: "2026-03-25",
    subtasks: [
      "Pull 3–5 key references from shared Zotero",
      "Outline subsection headings in the doc"
    ]
  },
  {
    id: 3,
    label: "Set up CI pipeline for plots",
    paper: "Paper B · Calibrating low-cost spectrometers",
    lab: "Optics & Signals Lab",
    role: "Pipeline",
    stage: "Planning",
    done: false,
    dueDate: "2026-03-20",
    endDate: "2026-03-30",
    subtasks: [
      "Create repo folder for analysis scripts",
      "Define input/output format for raw measurements"
    ]
  }
];

export default function ChecklistPage() {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [sortMode, setSortMode] = useState<SortMode>("created");
  const [labFilter, setLabFilter] = useState<string>("all");
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredTasks = tasks.filter((task) => {
    if (labFilter !== "all" && task.lab !== labFilter) {
      return false;
    }
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    return (
      task.label.toLowerCase().includes(query) ||
      task.paper.toLowerCase().includes(query) ||
      task.lab.toLowerCase().includes(query)
    );
  });
  const completed = filteredTasks.filter((t) => t.done).length;
  const total = filteredTasks.length || 1;
  const percent = Math.round((completed / total) * 100);

  const reviewerCount = tasks.filter((t) => t.role === "Reviewer").length;
  const authorCount = tasks.filter((t) => t.role === "Author").length;
  const pipelineCount = tasks.filter((t) => t.role === "Pipeline").length;

  const planningCount = tasks.filter((t) => t.stage === "Planning").length;
  const inProgressCount = tasks.filter(
    (t) => t.stage === "In progress"
  ).length;
  const reviewCount = tasks.filter((t) => t.stage === "Review").length;
  const readyCount = tasks.filter(
    (t) => t.stage === "Ready to submit"
  ).length;

  const labs = Array.from(new Set(tasks.map((task) => task.lab)));

  const asTime = (value?: string) =>
    value ? new Date(value).getTime() : Number.POSITIVE_INFINITY;

  const sortedAndFilteredTasks = filteredTasks
    .slice()
    .sort((a, b) => {
      if (sortMode === "due") {
        return asTime(a.dueDate) - asTime(b.dueDate);
      }
      if (sortMode === "end") {
        return asTime(a.endDate) - asTime(b.endDate);
      }
      return 0;
    });

  const formatDate = (value?: string) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric"
    });
  };

  const handleToggle = (id: number) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id ? { ...task, done: !task.done } : task
      )
    );
  };

  const handleSortClick = (mode: SortMode) => {
    setSortMode((current) => {
      if (current === mode && mode !== "created") {
        return "created";
      }
      return mode;
    });
  };

  const handleLabSelectChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setLabFilter(event.target.value);
  };

  const handleTaskClick = (id: number) => {
    setActiveTaskId(id);
  };

  const handleCloseModal = () => {
    setActiveTaskId(null);
  };

  const handleSubtaskChange = (id: number, index: number, value: string) => {
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== id) return task;
        const subtasks = task.subtasks ? [...task.subtasks] : [];
        subtasks[index] = value;
        return { ...task, subtasks };
      })
    );
  };

  const handleAddSubtask = (id: number) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id
          ? {
              ...task,
              subtasks: [...(task.subtasks ?? []), ""]
            }
          : task
      )
    );
  };

  const handleRemoveSubtask = (id: number, index: number) => {
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== id) return task;
        const subtasks = (task.subtasks ?? []).slice();
        subtasks.splice(index, 1);
        return { ...task, subtasks };
      })
    );
  };

  const activeTask =
    activeTaskId != null
      ? tasks.find((task) => task.id === activeTaskId) ?? null
      : null;

  return (
    <AuthGuard>
      <LabProvider>
        <Navigation />
        <div className="page-shell">
      <div className="page-shell__inner">
        <section
          className="section-grid section-grid--single"
          aria-label="Lab checklist overview"
        >
          <article className="card card--muted" aria-label="Tasks and progress">
            <header className="card__header">
              <div>
                <h2 className="card__title">Active tasks</h2>
                <div className="chip-row">
                  <div className="chip chip--primary">
                    <span className="chip__dot" />
                    <span>Reviewer</span>
                  </div>
                  <div className="chip chip--leaf">
                    <span className="chip__dot" />
                    <span>Author</span>
                  </div>
                  <div className="chip chip--teal">
                    <span className="chip__dot" />
                    <span>Pipeline</span>
                  </div>
                </div>
              </div>
              <div className="card__meta">
                {completed} of {total} checklist items complete
              </div>
            </header>

            <div className="card__body">
              <div className="tasks-layout">
                <div>
                  <div className="tasks-toolbar">
                    <div className="tasks-toolbar__group">
                      <span className="tasks-toolbar__label">Sort by</span>
                      <div className="tasks-toolbar__segmented">
                        <button
                          type="button"
                          className={`tasks-toolbar__option ${
                            sortMode === "created"
                              ? "tasks-toolbar__option--active"
                              : ""
                          }`}
                          onClick={() => handleSortClick("created")}
                        >
                          Created order
                        </button>
                        <button
                          type="button"
                          className={`tasks-toolbar__option ${
                            sortMode === "due"
                              ? "tasks-toolbar__option--active"
                              : ""
                          }`}
                          onClick={() => handleSortClick("due")}
                        >
                          Due date
                        </button>
                        <button
                          type="button"
                          className={`tasks-toolbar__option ${
                            sortMode === "end"
                              ? "tasks-toolbar__option--active"
                              : ""
                          }`}
                          onClick={() => handleSortClick("end")}
                        >
                          End date
                        </button>
                      </div>
                    </div>
                    <div className="tasks-toolbar__group">
                      <span className="tasks-toolbar__label">Lab</span>
                      <div className="tasks-toolbar__select-wrap">
                        <select
                          className="tasks-toolbar__select"
                          value={labFilter}
                          onChange={handleLabSelectChange}
                        >
                          <option value="all">All labs</option>
                          {labs.map((lab) => (
                            <option key={lab} value={lab}>
                              {lab}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="tasks-toolbar__group tasks-toolbar__group--search">
                      <span className="tasks-toolbar__label">Search</span>
                      <div className="tasks-toolbar__search">
                        <input
                          type="text"
                          placeholder="Tasks, papers, labs…"
                          value={searchQuery}
                          onChange={(event) =>
                            setSearchQuery(event.target.value)
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div className="progress-row">
                    <div className="progress-row__label">
                      Completion across assigned papers
                    </div>
                    <div className="progress-row__value">{percent}%</div>
                  </div>
                  <div className="progress-track" aria-hidden="true">
                    <div
                      className="progress-fill"
                      style={{ transform: `scaleX(${percent / 100})` }}
                    />
                  </div>

                  <div className="task-list" aria-label="Checklist items">
                    {sortedAndFilteredTasks.map((task) => {
                      const isDone = task.done;
                      return (
                        <div
                          key={task.id}
                          className={`task ${isDone ? "task--done" : ""}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleTaskClick(task.id)}
                        >
                          <span
                            className="task__checkbox"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleToggle(task.id);
                            }}
                          >
                            {isDone ? "✓" : ""}
                          </span>
                          <span>
                            <span className="task__text">{task.label}</span>
                            <span className="task__meta task__meta--compact">
                              <span className="task__pill-group task__pill-group--left">
                                <span className="task__pill task__pill--clickable">
                                  {task.paper}
                                </span>
                                <span className="task__pill task__pill--lab task__pill--clickable">
                                  {task.lab}
                                </span>
                              </span>
                              <span className="task__meta-right">
                                {(task.dueDate || task.endDate) && (
                                  <span className="task__dates">
                                    {task.dueDate && (
                                      <span>
                                        Due {formatDate(task.dueDate)}
                                      </span>
                                    )}
                                    {task.endDate && (
                                      <span>
                                        {task.dueDate ? " · " : ""}
                                        End {formatDate(task.endDate)}
                                      </span>
                                    )}
                                  </span>
                                )}
                                <span className="task__pill-group task__pill-group--right">
                                  <span className="task__pill task__pill--role">
                                    {task.role}
                                  </span>
                                  <span className="task__pill task__pill--stage">
                                    {task.stage}
                                  </span>
                                </span>
                              </span>
                            </span>
                            {task.subtasks && (
                              <ul className="task__subtasks">
                                {task.subtasks.map((subtask, index) => (
                                  <li key={index}>{subtask}</li>
                                ))}
                              </ul>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                </div>

                <aside className="tasks-layout__side" aria-label="Summary">
                  <div className="tasks-layout__side-section">
                    <h3>By role</h3>
                    <ul>
                      <li>
                        Reviewer tasks <span>{reviewerCount}</span>
                      </li>
                      <li>
                        Author tasks <span>{authorCount}</span>
                      </li>
                      <li>
                        Pipeline tasks <span>{pipelineCount}</span>
                      </li>
                    </ul>
                  </div>
                  <div className="tasks-layout__side-section">
                    <h3>By stage</h3>
                    <ul>
                      <li>
                        Planning <span>{planningCount}</span>
                      </li>
                      <li>
                        In progress <span>{inProgressCount}</span>
                      </li>
                      <li>
                        In review <span>{reviewCount}</span>
                      </li>
                      <li>
                        Ready to submit <span>{readyCount}</span>
                      </li>
                    </ul>
                  </div>
                </aside>
              </div>
            </div>
          </article>
        </section>
        {activeTask && (
          <div
            className="task-modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                handleCloseModal();
              }
            }}
          >
            <div className="task-modal">
              <header className="task-modal__header">
                <div>
                  <div className="task-modal__pill-row">
                    <span className="task__pill task__pill--lab">
                      {activeTask.lab}
                    </span>
                    <span className="task__pill task__pill--role">
                      {activeTask.role}
                    </span>
                    <span className="task__pill task__pill--stage">
                      {activeTask.stage}
                    </span>
                  </div>
                  <input
                    className="task-modal__title-input"
                    value={activeTask.label}
                    readOnly
                  />
                </div>
                <button
                  type="button"
                  className="task-modal__close"
                  onClick={handleCloseModal}
                >
                  Close
                </button>
              </header>
              <div className="task-modal__body">
                <div className="task-modal__grid">
                  <div className="task-modal__field">
                    <label>Paper</label>
                    <input
                      type="text"
                      value={activeTask.paper}
                      readOnly
                    />
                  </div>
                  <div className="task-modal__field">
                    <label>Lab</label>
                    <input
                      type="text"
                      value={activeTask.lab}
                      readOnly
                    />
                  </div>
                  <div className="task-modal__field">
                    <label>Role</label>
                    <select
                      value={activeTask.role}
                      disabled
                    >
                      <option value="Reviewer">Reviewer</option>
                      <option value="Author">Author</option>
                      <option value="Pipeline">Pipeline</option>
                    </select>
                  </div>
                  <div className="task-modal__field">
                    <label>Stage</label>
                    <select
                      value={activeTask.stage}
                      disabled
                    >
                      <option value="Planning">Planning</option>
                      <option value="In progress">In progress</option>
                      <option value="Review">Review</option>
                      <option value="Ready to submit">Ready to submit</option>
                    </select>
                  </div>
                  <div className="task-modal__field">
                    <label>Due date</label>
                    <input
                      type="date"
                      value={activeTask.dueDate ?? ""}
                      disabled
                    />
                  </div>
                  <div className="task-modal__field">
                    <label>End date</label>
                    <input
                      type="date"
                      value={activeTask.endDate ?? ""}
                      disabled
                    />
                  </div>
                </div>

                <div className="task-modal__field task-modal__field--subtasks">
                  <label>Subtasks</label>
                  <div className="task-modal__subtasks">
                    {(activeTask.subtasks ?? []).map((subtask, index) => (
                      <div
                        key={index}
                        className="task-modal__subtask-row"
                      >
                        <input
                          type="text"
                          value={subtask}
                          onChange={(event) =>
                            handleSubtaskChange(
                              activeTask.id,
                              index,
                              event.target.value
                            )
                          }
                          placeholder="Describe the next concrete step"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveSubtask(activeTask.id, index)
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="button button--subtle task-modal__add-subtask"
                      onClick={() => handleAddSubtask(activeTask.id)}
                    >
                      Add subtask
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
      </LabProvider>
    </AuthGuard>
  );
}
