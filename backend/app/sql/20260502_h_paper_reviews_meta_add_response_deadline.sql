alter table paper_reviews_meta
    add column if not exists response_deadline date;
