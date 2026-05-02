# Paper Creation & Lifecycle

End-to-end reference for how a paper is created and progresses through the review pipeline.

---

## 1. Creating a Paper

### Frontend entry point

**Component:** `frontend/src/components/papers/NewPaperDialog.tsx`  
**Opened by:** "New paper" button in `PapersTab.tsx`

| Field | Required | Validation |
|---|---|---|
| Overleaf URL | yes | must contain `overleaf.com/project/` |
| Invite URL | yes | must contain `overleaf.com` |

On submit the frontend calls two things in parallel:
1. `POST /papers` — creates the DB record
2. `acceptOverleafInvite(inviteUrl)` — non-blocking, failure is ignored

### Backend endpoint

`POST /papers` → 201 `PaperOut`

Request body (`CreatePaperRequest`):
```json
{
  "overleaf_url": "https://www.overleaf.com/project/<id>",
  "overleaf_invite_url": "https://www.overleaf.com/...",
  "lab_id": "<uuid>"
}
```

**What `create_paper()` does:**
1. Checks actor is a lab member
2. Validates `overleaf_url` format (must contain "overleaf", 10–2048 chars)
3. Checks for duplicate non-deleted paper in the same lab (raises 409)
4. Looks up any previously deleted paper at the same URL to inherit the round number
5. Fires async Overleaf scrape (non-blocking):
   - Extracts title and author names
   - Matches author names against lab members
   - Inserts matched author IDs into `paper_authors`
6. Inserts `papers` row (status defaults to `WAITING_FOR_REVIEW`)
7. Seeds a `paper_reviews_meta` row with all-null/false defaults

Title is empty string and authors are empty if the scrape fails — paper creation never blocks on this.

---

## 2. Status Lifecycle

```
WAITING_FOR_REVIEW
      │  trigger: start_review()  [host or author]
      │  requires: ≥1 PENDING or RESCHEDULED reviewer
      ▼
CITATION_CHECK           ← auto format/citation checks run here (async)
      │  trigger: automatic after checks complete
      ▼
REVIEW_IN_PROGRESS       ← human reviewers are actively reviewing
      │  trigger: all reviewers reach COMPLETED
      │           (_settle_review_phase runs automatically)
      ▼
AI_REVIEW                ← Playwright bot leaves comments on Overleaf
      │  trigger: automatic after AI review finishes
      ▼
AI_CHECKLIST             ← authors confirm/dismiss AI checklist items
      │  trigger: update_checklist(complete=true)  [author or host]
      ▼
REVIEW_DONE              ← authors rate reviewers here
      │  trigger: update_checklist marks paper ready
      ▼
READY_TO_SUBMIT          ← terminal state

[any status]
      │  trigger: restart_round()  [host or author]
      ▼
WAITING_FOR_REVIEW (round += 1, meta cleared)
```

### Reviewer status sub-lifecycle

```
PENDING → COMPLETED    complete_review()
PENDING → DECLINED     submit_decline()  + host resolves APPROVE
PENDING → RESCHEDULED  submit_reschedule() + host resolves APPROVE (new_deadline)
```

Reviewer can be removed entirely at any time by the host (`DELETE /papers/{id}/reviewers/{rid}`).

---

## 3. All API Endpoints

### Papers

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/papers` | member | Create paper |
| `GET` | `/papers?lab_id=` | member | List papers |
| `GET` | `/papers/{id}` | member | Get paper |
| `DELETE` | `/papers/{id}` | host | Soft-delete paper |

### Reviewer management

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/papers/{id}/reviewer-candidates` | host | Lab members eligible to review |
| `POST` | `/papers/{id}/assign-reviewers` | host | Assign reviewers + set deadlines |
| `DELETE` | `/papers/{id}/reviewers/{rid}` | host | Remove a reviewer |
| `POST` | `/papers/{id}/set-deadline` | host | Set global or per-reviewer deadline |

`assign-reviewers` body:
```json
{
  "user_ids": ["<uuid>", ...],
  "deadline": "2026-06-01",
  "response_deadline": "2026-05-15",
  "paper_deadline": "2026-07-01"
}
```

### Review workflow

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/papers/{id}/start-review` | host / author | Move to CITATION_CHECK |
| `POST` | `/reviews/{rid}/complete` | reviewer (self) | Mark own review done |
| `POST` | `/reviews/{rid}/decline` | reviewer (self) | Request to decline |
| `POST` | `/reviews/{rid}/reschedule` | reviewer (self) | Request deadline change |
| `POST` | `/papers/{id}/requests/{req_id}/resolve` | host | Approve/reject decline or reschedule |

### Quality checks & AI review

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/papers/{id}/run-citation-check` | host / author | Mark citation check done |
| `POST` | `/papers/{id}/run-format-check` | host / author | Mark format check done |
| `POST` | `/papers/{id}/ai-review/retry` | host | Re-run AI review |

### Ratings, checklist, notifications

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/papers/{id}/ratings` | author / host | Submit reviewer ratings (1–5) |
| `POST` | `/papers/{id}/checklist` | author / host | Update/complete AI checklist |
| `POST` | `/papers/{id}/notify-reviewers` | author / host | Send notifications |
| `GET` | `/papers/{id}/activity` | member | Activity feed |

### Round management

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/papers/{id}/restart` | host / author | Start new round (READY_TO_SUBMIT only) |

---

## 4. Roles & Permissions

| Role | Who |
|---|---|
| `host` | Lab host |
| `author` | Paper author (matched at creation or added later) |
| `reviewer` | Assigned reviewer |
| `member` | Any other lab member |

Priority: host > author > reviewer > member. Non-lab-members get 403 on all routes.

---

## 5. Key Database Tables

| Table | What it holds |
|---|---|
| `papers` | Core record: lab_id, overleaf_url, status, round, created_by, deleted_at |
| `paper_authors` | Author assignments (paper_id, user_id) |
| `paper_reviewers` | Reviewer assignments with status + deadline per round |
| `paper_reviewer_requests` | Decline / reschedule requests from reviewers |
| `paper_reviews_meta` | Metadata: deadlines, ai_review_error, checklist_state, citation_checked |
| `review_ratings` | Author ratings of individual reviewers (1–5 + reason) |
| `paper_activity` | Append-only event log |

---

## 6. `paper_reviews_meta` fields

| Column | Type | Set by |
|---|---|---|
| `global_deadline` | date | `set_deadline()` |
| `response_deadline` | date | `assign_reviewers()` |
| `paper_deadline` | date | `assign_reviewers()` |
| `citation_checked` | bool | `run_citation_check()` |
| `format_checked` | bool | `run_format_check()` |
| `ai_review_started_at` | timestamptz | async AI review start |
| `ai_review_done_at` | timestamptz | async AI review end |
| `ai_review_error` | text | async AI review failure |
| `checklist_state` | jsonb | `update_checklist()` |

---

## 7. Activity Events

| Event | Triggered by |
|---|---|
| `paper.created` | `create_paper()` |
| `paper.archived` | `delete_paper()` |
| `paper.restarted` | `restart_round()` |
| `reviewers.assigned` | `assign_reviewers()` |
| `deadline.updated` | `set_deadline()` |
| `reviewer.completed` | `complete_review()` |
| `reviewer.declined` | `submit_decline()` |
| `reviewer.rescheduled` | `submit_reschedule()` |
| `reviewer.request_resolved` | `resolve_request()` |
| `ratings.submitted` | `submit_ratings()` |
| `ai_review.started` | async AI review |
| `ai_review.done` | async AI review |
| `ai_review.failed` | async AI review |
| `checklist.completed` | `update_checklist(complete=true)` |
| `paper.ready_to_submit` | `update_checklist(complete=true)` |

---

## 8. Frontend API calls (`frontend/src/lib/papers.ts`)

| Function | Endpoint |
|---|---|
| `createPaper(url, invite, labId)` | `POST /papers` |
| `getPaper(id)` | `GET /papers/{id}` |
| `listPapers(labId)` | `GET /papers?lab_id=` |
| `deletePaper(id)` | `DELETE /papers/{id}` |
| `listReviewerCandidates(id)` | `GET /papers/{id}/reviewer-candidates` |
| `assignReviewers(id, body)` | `POST /papers/{id}/assign-reviewers` |
| `removeReviewer(paperId, reviewerId)` | `DELETE /papers/{id}/reviewers/{rid}` |
| `startReview(id)` | `POST /papers/{id}/start-review` |
| `completeReview(rid)` | `POST /reviews/{rid}/complete` |
| `submitDecline(rid, reason)` | `POST /reviews/{rid}/decline` |
| `submitReschedule(rid, body)` | `POST /reviews/{rid}/reschedule` |
| `resolveRequest(paperId, reqId, body)` | `POST /papers/{id}/requests/{req_id}/resolve` |
| `setDeadline(id, body)` | `POST /papers/{id}/set-deadline` |
| `submitRatings(id, ratings)` | `POST /papers/{id}/ratings` |
| `updateChecklist(id, body)` | `POST /papers/{id}/checklist` |
| `notifyReviewers(id, body)` | `POST /papers/{id}/notify-reviewers` |
| `retryAiReview(id)` | `POST /papers/{id}/ai-review/retry` |
| `restartRound(id)` | `POST /papers/{id}/restart` |
| `listPaperActivity(id)` | `GET /papers/{id}/activity` |
