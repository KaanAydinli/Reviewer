import uuid
from app.paper.paper_models import ReviewerInfo, PaperOut, ReviewerStats, CreatePaperRequest, UpdatePaperStatusRequest
from fastapi import HTTPException

# ---------- In-memory data store ----------

_reviewers: dict[str, dict] = {
    "r1": {"id": "r1", "name": "Emma Wilson", "avatar": "EW", "email": "emma@lab.com"},
    "r2": {"id": "r2", "name": "James Taylor", "avatar": "JT", "email": "james@lab.com"},
    "r3": {"id": "r3", "name": "Sarah Lee", "avatar": "SL", "email": "sarah@lab.com"},
    "r4": {"id": "r4", "name": "Michael Park", "avatar": "MP", "email": "michael@lab.com"},
}

_papers: dict[str, dict] = {
    "p1": {
        "id": "p1",
        "title": "Transformer Architectures for Natural Language Understanding",
        "status": "published",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "This paper presents a comprehensive study on transformer architectures and their applications in natural language understanding tasks.",
        "authors": ["Alex Chen", "Sarah Lee", "Michael Park"],
        "reviewer_ids": ["r1", "r2"],
    },
    "p2": {
        "id": "p2",
        "title": "Ethical Considerations in AI Decision Making Systems",
        "status": "reviewing",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "We explore the ethical implications of autonomous decision-making systems powered by artificial intelligence.",
        "authors": ["Emma Wilson", "James Taylor"],
        "reviewer_ids": ["r3", "r1"],
    },
    "p3": {
        "id": "p3",
        "title": "Federated Learning for Privacy-Preserving Medical Diagnosis",
        "status": "draft",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "A federated learning framework that enables collaborative model training without sharing sensitive patient data.",
        "authors": ["Lara Moon", "Michael Park", "Alex Chen"],
        "reviewer_ids": [],
    },
    "p4": {
        "id": "p4",
        "title": "Causal Inference Methods in Observational Studies",
        "status": "reviewing",
        "overleaf_url": "https://www.overleaf.com",
        "abstract": "Novel methods for causal inference from observational data, with applications in social science research.",
        "authors": ["Lara Moon", "Alex Chen"],
        "reviewer_ids": ["r3", "r4"],
    },
}


# ---------- Helper ----------

def _build_paper_out(paper: dict) -> PaperOut:
    reviewers = [
        ReviewerInfo(**_reviewers[rid])
        for rid in paper["reviewer_ids"]
        if rid in _reviewers
    ]
    return PaperOut(
        id=paper["id"],
        title=paper["title"],
        status=paper["status"],
        overleaf_url=paper["overleaf_url"],
        abstract=paper.get("abstract"),
        authors=paper.get("authors", []),
        reviewer_count=len(reviewers),
        reviewers=reviewers,
    )


# ---------- Service functions ----------

def get_all_papers(exclude_drafts: bool = False) -> list[PaperOut]:
    """Return all papers. If exclude_drafts=True, draft papers are hidden (host view)."""
    return [
        _build_paper_out(p)
        for p in _papers.values()
        if not (exclude_drafts and p["status"] == "draft")
    ]


def create_paper(req: CreatePaperRequest) -> PaperOut:
    """Create a new draft paper."""
    paper_id = str(uuid.uuid4())[:8]
    paper = {
        "id": paper_id,
        "title": req.title,
        "status": "draft",
        "overleaf_url": req.overleaf_url,
        "abstract": req.abstract,
        "authors": req.authors,
        "reviewer_ids": [],
    }
    _papers[paper_id] = paper
    return _build_paper_out(paper)


def get_paper(paper_id: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    return _build_paper_out(_papers[paper_id])


def update_paper_status(paper_id: str, req: UpdatePaperStatusRequest) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    
    if req.status not in ["draft", "waiting", "reviewing", "review_done", "published"]:
        raise HTTPException(status_code=400, detail=f"Invalid status: {req.status}")
    
    paper = _papers[paper_id]

    if req.status == "reviewing" and len(paper.get("reviewer_ids", [])) == 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot transition to 'In Review'. Please assign at least 1 reviewer first."
        )

    paper["status"] = req.status
    
    if req.status == "draft":
        paper["reviewer_ids"] = []  # Clear reviewers if it becomes a draft
        
    return _build_paper_out(paper)


def get_paper_reviewers(paper_id: str) -> list[ReviewerInfo]:
    paper = get_paper(paper_id)
    return paper.reviewers


def get_reviewer_stats(reviewer_id: str) -> ReviewerStats:
    if reviewer_id not in _reviewers:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    reviewer = _reviewers[reviewer_id]

    # Find all papers that include this reviewer
    assigned_papers = [
        _build_paper_out(p)
        for p in _papers.values()
        if reviewer_id in p["reviewer_ids"]
    ]

    # Active = papers with status != 'published'
    active_count = sum(1 for p in assigned_papers if p.status != "published")

    return ReviewerStats(
        reviewer_id=reviewer["id"],
        name=reviewer["name"],
        avatar=reviewer["avatar"],
        email=reviewer["email"],
        active_paper_count=active_count,
        papers=assigned_papers,
    )


def assign_reviewer(paper_id: str, reviewer_id: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    if reviewer_id not in _reviewers:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    paper = _papers[paper_id]

    # Draft papers cannot have reviewers assigned
    if paper["status"] == "draft":
        raise HTTPException(
            status_code=400,
            detail="Cannot assign reviewers to a draft paper. Publish or move to reviewing first."
        )

    if reviewer_id not in paper["reviewer_ids"]:
        paper["reviewer_ids"].append(reviewer_id)

    return _build_paper_out(paper)


def unassign_reviewer(paper_id: str, reviewer_id: str) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    if reviewer_id not in _reviewers:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    paper = _papers[paper_id]
    if reviewer_id in paper["reviewer_ids"]:
        paper["reviewer_ids"].remove(reviewer_id)

    return _build_paper_out(paper)
