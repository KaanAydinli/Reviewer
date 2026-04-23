# Considerations & Open Questions

## Citation Styles

- **Validate bib_names on creation** — when `POST /citation-styles` is called with `bib_names`, we should verify
  that each name actually corresponds to a known `.bib` style (e.g. cross-check against a curated list or
  the `bibliographystyle` values we've seen in the wild). Right now any string is accepted.
