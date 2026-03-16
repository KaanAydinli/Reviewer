from typing import Dict
from .paper_schema import Paper, PaperStatus, PaperRole

# In-memory mock database
MOCK_PAPERS: Dict[str, Paper] = {
    "1": Paper(
        id="1",
        title="Transformer Architectures for Natural Language Understanding",
        status=PaperStatus.published,
        overleafUrl="https://www.overleaf.com",
        reviewers=[
            {"name": "Emma Wilson", "avatar": "EW", "reviewComplete": True},
            {"name": "James Taylor", "avatar": "JT", "reviewComplete": True},
        ],
        abstract="This paper presents a comprehensive study exploring the fundamental aspects of the research domain."
    ),
    "2": Paper(
        id="2",
        title="Ethical Considerations in AI Decision Making Systems",
        status=PaperStatus.in_progress,
        overleafUrl="https://www.overleaf.com",
        reviewers=[
            {"name": "You", "avatar": "YO", "reviewComplete": False},
            {"name": "Sarah Lee", "avatar": "SL", "reviewComplete": True},
        ],
    ),
    "3": Paper(
        id="3",
        title="Federated Learning for Privacy-Preserving Medical Diagnosis",
        status=PaperStatus.draft,
        overleafUrl="https://www.overleaf.com",
        reviewers=[
            {"name": "Emma Wilson", "avatar": "EW", "reviewComplete": True},
            {"name": "James Taylor", "avatar": "JT", "reviewComplete": False},
        ],
    )
}


def can_transition_paper_status(current: PaperStatus, next_status: PaperStatus, user_role: PaperRole) -> bool:
    """
    Validates the paper status transition rules.
    1. Normal linear flow: Draft -> Waiting Review -> In Progress -> Review Done -> Published
    2. Only author can move backward.
    3. Backward only from Review Done to -> Draft, Waiting Review, or In Progress.
    4. Only author can publish.
    """
    
    # 1. Linear forward rules
    if current == PaperStatus.draft and next_status == PaperStatus.waiting_review:
        return True
    if current == PaperStatus.waiting_review and next_status == PaperStatus.in_progress:
        return True
    if current == PaperStatus.in_progress and next_status == PaperStatus.review_done:
        return True
        
    # 2. Publish rule: Only Author
    if next_status == PaperStatus.published:
        if current == PaperStatus.review_done and user_role == PaperRole.author:
            return True
        return False
        
    # 3. Backward rules: Author only
    if user_role == PaperRole.author:
        if current == PaperStatus.review_done:
            if next_status in [PaperStatus.draft, PaperStatus.waiting_review, PaperStatus.in_progress]:
                return True
                
    # If not explicitly allowed above, it's invalid.
    return False

def get_all_papers():
    return list(MOCK_PAPERS.values())

def get_paper(paper_id: str):
    return MOCK_PAPERS.get(paper_id)

def update_paper_status(paper_id: str, new_status: PaperStatus, user_role: PaperRole):
    paper = get_paper(paper_id)
    if not paper:
        raise ValueError("Paper not found")
        
    if not can_transition_paper_status(paper.status, new_status, user_role):
        raise PermissionError(f"Cannot transition from {paper.status} to {new_status} as {user_role}")
        
    paper.status = new_status
    MOCK_PAPERS[paper_id] = paper
    return paper
