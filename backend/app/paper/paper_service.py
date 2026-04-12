import uuid
from app.paper.paper_models import (
    ReviewerInfo, PaperOut, ReviewerStats, CreatePaperRequest, 
    UpdatePaperStatusRequest, ReviewerRequestCreate, ReviewerRequestOut,
    UserNotification
)
from fastapi import HTTPException
from datetime import datetime
import uuid

# ---------- In-memory data store ----------

_reviewers: dict[str, dict] = {
    "r1": {"id": "r1", "name": "Emma Wilson", "avatar": "EW", "email": "emma@lab.com"},
    "r2": {"id": "r2", "name": "James Taylor", "avatar": "JT", "email": "james@lab.com"},
    "r3": {"id": "r3", "name": "Sarah Lee", "avatar": "SL", "email": "sarah@lab.com"},
    "r4": {"id": "r4", "name": "Michael Park", "avatar": "MP", "email": "michael@lab.com"},
}

_notifications: list[dict] = []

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
        "reviewer_ids": ["r3"],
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
        "declined_reviewer_ids": [],
    },
}


# ---------- Helper ----------

def _build_paper_out(paper: dict) -> PaperOut:
    reviewers = [
        ReviewerInfo(**_reviewers[rid])
        for rid in paper["reviewer_ids"]
        if rid in _reviewers
    ]
    requests = []
    if "requests" in paper:
        for rid, req in paper["requests"].items():
            if rid in _reviewers:
                requests.append(ReviewerRequestOut(
                    type=req["type"],
                    reason=req["reason"],
                    status=req["status"],
                    reviewer_info=ReviewerInfo(**_reviewers[rid])
                ))

    declined_reviewers = [
        ReviewerInfo(**_reviewers[rid])
        for rid in paper.get("declined_reviewer_ids", [])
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
        declined_reviewers=declined_reviewers,
        requests=requests,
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

    # Active = papers in reviewing states only (not draft/published)
    active_count = sum(1 for p in assigned_papers if p.status in ["waiting", "reviewing", "review_done"])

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

    # Draft and published papers cannot have reviewers assigned
    if paper["status"] in ["draft", "published"]:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot assign reviewers to a {paper['status']} paper."
        )

    # An author cannot review their own paper
    if _reviewers[reviewer_id]["name"] in paper.get("authors", []):
        raise HTTPException(
            status_code=400,
            detail="An author of the paper cannot be assigned as its reviewer."
        )

    if reviewer_id not in paper.get("reviewer_ids", []):
        if "reviewer_ids" not in paper:
            paper["reviewer_ids"] = []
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
        # Notify the reviewer that they were unassigned
        msg = f"You have been unassigned from the paper '{paper['title']}' by the host."
        _notifications.append({
            "id": str(uuid.uuid4()),
            "reviewer_id": reviewer_id,
            "message": msg,
            "paper_id": None,
            "created_at": datetime.utcnow(),
            "read": False
        })

    return _build_paper_out(paper)


def create_reviewer_request(paper_id: str, reviewer_id: str, req: ReviewerRequestCreate) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")
    if reviewer_id not in _reviewers:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")

    paper = _papers[paper_id]
    if reviewer_id not in paper.get("reviewer_ids", []):
        raise HTTPException(status_code=400, detail="Reviewer is not assigned to this paper")

    if "requests" not in paper:
        paper["requests"] = {}

    paper["requests"][reviewer_id] = {
        "type": req.type,
        "reason": req.reason,
        "status": "pending"
    }

    return _build_paper_out(paper)


def resolve_reviewer_request(paper_id: str, reviewer_id: str, accept: bool) -> PaperOut:
    if paper_id not in _papers:
        raise HTTPException(status_code=404, detail=f"Paper '{paper_id}' not found")

    paper = _papers[paper_id]
    if "requests" not in paper or reviewer_id not in paper["requests"]:
        raise HTTPException(status_code=404, detail="No request found for this reviewer")

    req = paper["requests"][reviewer_id]
    req_type = req["type"]

    if accept:
        req["status"] = "approved"
        if req_type == "decline":
            if reviewer_id in paper.get("reviewer_ids", []):
                paper["reviewer_ids"].remove(reviewer_id)
            if "declined_reviewer_ids" not in paper:
                paper["declined_reviewer_ids"] = []
            if reviewer_id not in paper["declined_reviewer_ids"]:
                paper["declined_reviewer_ids"].append(reviewer_id)
        
        msg = f"Your request to {req_type} the paper '{paper['title']}' has been accepted by the host."
    else:
        req["status"] = "rejected"
        msg = f"Your request to {req_type} the paper '{paper['title']}' has been rejected by the host. Please continue your review or contact the host."

    _notifications.append({
        "id": str(uuid.uuid4()),
        "reviewer_id": reviewer_id,
        "message": msg,
        "paper_id": paper_id,
        "created_at": datetime.utcnow(),
        "read": False
    })

    return _build_paper_out(paper)


def get_reviewer_notifications(reviewer_id: str) -> list[UserNotification]:
    if reviewer_id not in _reviewers:
        raise HTTPException(status_code=404, detail=f"Reviewer '{reviewer_id}' not found")
    
    return [
        UserNotification(**n) 
        for n in _notifications 
        if n["reviewer_id"] == reviewer_id and not n["read"]
    ]


def dismiss_notification(reviewer_id: str, notification_id: str):
    found = False
    for n in _notifications:
        if n["reviewer_id"] == reviewer_id and n["id"] == notification_id:
            n["read"] = True
            found = True
            break
    if not found:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"status": "success"}
