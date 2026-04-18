from handoff follow-ups

- `DocumentClassRule` treats document class options in `FormatSpec.allowed_class_options` as explicitly allowed.
- Any option not listed in `required_class_options` or `allowed_class_options` emits a `WARNING`, unless it is in `forbidden_class_options`, which emits an `ERROR`.
- Frontend support is needed so users or venue admins can explicitly allow additional document class options. The UI should expose `allowed_class_options` as a configurable list instead of forcing users to accept warnings for legitimate venue-specific extras.
- Parser/counting follow-up: `PaperParser` now stores component counts (`front_matter_word_count`, `body_word_count`, `abstract_word_count`, `references_word_count`, `appendix_word_count`) plus separate footnote counts, and `PaperLengthRule` combines them per venue policy.
