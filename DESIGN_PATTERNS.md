# Design Patterns Used

## Adapter Pattern
- **Files:** 
  - `backend/app/auth/dependencies.py`
  - `ai/src/aireviewer/tools/index.ts`
  - `backend/app/papers/models.py`
- **Structure:** Adapter components convert incompatible external interfaces into a unified internal interface. Examples include adapting cookie-based authentication to FastAPI OAuth2, wrapping Playwright page objects into tool executors, and mapping ORM/database objects into Pydantic response models.

## Composite Pattern
- **Files:** 
  - `backend/app/paper_analysis/models/latex_object.py`
  - `backend/app/paper_analysis/parser/utils.py`
  - `backend/app/papers/models.py`
- **Structure:** A tree-like structure is used where `LatexObject` acts as the base abstraction. Composite nodes such as `LatexEnvironment` contain children of the same type, allowing recursive traversal of LaTeX documents and nested API response objects.

## Facade Pattern
- **Files:** 
  - `backend/app/db/db.py`
  - `frontend/src/lib/api.ts`
- **Structure:** Simplified interfaces wrap complex subsystems. The backend centralizes Supabase client setup and database calls, while the frontend provides unified API functions that hide HTTP request details and error handling.

## Strategy Pattern
- **Files:** 
  - `backend/app/paper_analysis/format_checker/format_checker.py`
  - `backend/app/paper_analysis/reference_checker/reference_checker.py`
  - `backend/app/paper_analysis/models/rules.py`
- **Structure:** A common `Rule` interface defines a `check(context)` method. Each validation rule (formatting, citation, layout, etc.) is implemented as a separate strategy class, allowing flexible and extensible checking pipelines.

## Factory Method Pattern
- **File:** `backend/app/paper_analysis/llm_client.py`
- **Structure:** The `make_llm_client()` function creates and returns appropriate LLM client implementations (e.g., ClaudeClient, DeepSeekClient) based on configuration, abstracting object creation behind a common interface.
