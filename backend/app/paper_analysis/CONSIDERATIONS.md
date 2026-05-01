# Considerations & Open Questions

## Pending / Deferred

- **Converter output delivery (NOT IMPLEMENTED)** — `PaperConverter.convert()` and `anonymize()` produce
  `review_tex` in memory but there is currently no mechanism to:
  - Push the converted `.tex` back to an Overleaf project via Git
  - Offer the result as a file download
  - Create a new Overleaf project from the output
  The `ConversionJob.output_url` and `output_tex` columns exist and are ready, but the Git push /
  download endpoint is not yet built. Design the delivery mechanism before wiring `converter_service.py`
  into `routes.py`.

- **Wire analysis run → AI comment posting** — after `_execute_run` completes, call the AI service
  (`POST /api/comments/post-range`) to post violation comments back to the Overleaf project.
  Decide: post for ERROR/WARNING only or all severities? Wait or fire-and-forget?

- **`papers.status` CHECK constraint** — deferred until pipeline routes are implemented.
  Current column accepts any string; add a CHECK once valid statuses are defined.

- **Pipeline position UNIQUE constraints** — `pipeline_template_steps` and `main_paper_pipeline_steps`
  should each have `UNIQUE(pipeline_id, position)` to prevent duplicate step positions.
  Deferred until pipeline work begins.



## Venues

- **Shared spec update semantics** — `PUT /venues/{id}/format-spec` and `PUT /venues/{id}/reference-spec`
  currently update the spec row in place. Since a spec can be shared across multiple venues, this affects
  all venues pointing to it. Consider copy-on-write (create new spec, update only this venue's FK) before
  exposing these endpoints to non-admin users.

## Citation Styles

- **Validate bib_names on creation** — when `POST /citation-styles` is called with `bib_names`, we should verify
  that each name actually corresponds to a known `.bib` style (e.g. cross-check against a curated list or
  the `bibliographystyle` values we've seen in the wild). Right now any string is accepted.
