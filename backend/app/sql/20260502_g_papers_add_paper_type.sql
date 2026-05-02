alter table papers
    add column if not exists paper_type varchar(30)
        check (paper_type in ('ACADEMIC_RESEARCH', 'SURVEY', 'CONFERENCE', 'WORKSHOP', 'THESIS'));
