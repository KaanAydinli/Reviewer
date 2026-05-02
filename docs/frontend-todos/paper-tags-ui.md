# Paper Tags — Frontend TODO

## What exists in the backend

- `GET /paper-analysis/tags` — list all tags (id, name, slug, description, is_system)
- `POST /paper-analysis/tags` — create a custom tag `{ name, slug, description }`
- `DELETE /paper-analysis/tags/{tag_id}` — delete (system tags return 409)
- `PUT /paper-analysis/papers/{paper_id}/tag` — assign or clear a tag `{ tag_id: number | null }`
- `AnalysisPaperOut.tag` — each paper now carries its current tag or null

Two system tags are seeded and cannot be deleted: **Industry** and **Research**.

## Frontend work needed

### 1. Assign tag when viewing a paper
- In the analysis paper detail view, show a tag selector (dropdown or pill buttons)
- Options come from `GET /paper-analysis/tags`
- On select, call `PUT /paper-analysis/papers/{id}/tag` with `{ tag_id }`
- Show a clear/unset option that sends `{ tag_id: null }`
- System tags (is_system: true) should be visually distinct (e.g. lock icon)

### 2. Show tag on paper cards / list
- In the analysis papers list, render the tag as a small badge next to the paper title
- Industry → one colour, Research → another, custom tags → neutral

### 3. Tags settings page (under lab settings or admin)
- List all tags with name, slug, description, and a system badge
- "New tag" form: name, slug (auto-derived from name), optional description
- Delete button on non-system tags (system tags show a locked state)
- Calls `POST /paper-analysis/tags` and `DELETE /paper-analysis/tags/{id}`
