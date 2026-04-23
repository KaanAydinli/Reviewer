# Considerations & Open Questions

## Venues

- **Shared spec update semantics** — `PUT /venues/{id}/format-spec` and `PUT /venues/{id}/reference-spec`
  currently update the spec row in place. Since a spec can be shared across multiple venues, this affects
  all venues pointing to it. Consider copy-on-write (create new spec, update only this venue's FK) before
  exposing these endpoints to non-admin users.

## Citation Styles

- **Validate bib_names on creation** — when `POST /citation-styles` is called with `bib_names`, we should verify
  that each name actually corresponds to a known `.bib` style (e.g. cross-check against a curated list or
  the `bibliographystyle` values we've seen in the wild). Right now any string is accepted.
