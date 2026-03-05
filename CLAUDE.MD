# Team13 AI Agent Guide

Welcome to the Team13 workspace. This document serves as a guide for AI agents operating within this repository, providing detailed insights into the project stack and frontend architecture to ensure code consistency and adherence to established conventions.

## 1. Project Overview & Structure

Team13 is defined by a multi-service architecture comprising a Next.js (TypeScript) client, a Python backend core API, and a TypeScript AI service with an Overleaf mock API.

The repository structure is organized as follows:

- `frontend/` - Next.js (TypeScript) application acting as the UI client (Default Port: 3000)
- `backend/` - Core Python API server (Default Port: 8000)
- `ai/` - TypeScript AI Service & Overleaf Mock API (Default Port: 2500)
- `docs/` & `Deliverables/` - System documentation, diagrams, and course artifacts

The frontend is the primary entry point for user interactions. It communicates with the backend services to deliver a dynamic and data-driven user experience.

## 2. Frontend Architecture & Routing

The frontend relies on **Next.js with the App Router**, implementing a file-based routing architecture located under `frontend/src/app`.

- **App Router Paradigm**: Every directory mapped under `src/app/` corresponds to a standard URL route segment. The `page.tsx` file defines the actual rendered UI for that specific boundary.
- **Dynamic & Nested Routes**: Directories named with square brackets (e.g., `[id]`) generate dynamic route parameters. Nested directories inherently form nested URL paths.
- **Layouts**: `layout.tsx` files handle persistent structural UI (such as global headers or sidebars) that automatically wraps child route segments without unmounting during navigation.
- **Global Stylings**: Broad styling resets and configuration variables are defined in `src/app/globals.css`.

## 3. UI Components, Hooks & Conventions

A clean, modular UI ecosystem drives the Next.js frontend, centered heavily around reusability.

### Key Working Directories

- **`components/`**: Houses all reusable, modular UI logic. General visual primitives go into a sub-folder (like `ui/`), while larger scoped elements sit at the surface (e.g., `Header.tsx`, `AuthCard.tsx`).
- **`hooks/`**: Consolidates custom React hooks handling application state or lifecycle logic. If a functional block relies on React internal hooks (`useState`, `useEffect`), it belongs here. Examples: `useAuth`, `useDebounce`.
- **`lib/`**: Contains raw, pure TypeScript logic completely decoupled from React render flows. Examples include API wrappers, formatter scripts (`utils.ts`), and standard types/interfaces.

### AI Agent Conventions & Directives

- **Component Identity**: Use strict `PascalCase` matching between file names and component function names (e.g., `AuthCard.tsx` exports `AuthCard`).
- **Export Standards**: Always utilize standard named exports for components, except inside route handler files (`page.tsx`, `layout.tsx`) which require `export default`.
- **Logic Segregation**: Enforce Separation of Concerns. Keep logic non-polluted from UI definitions when possible by leveraging the `lib` and `hooks` directories appropriately.
- **UI/UX Target**: Always prioritize a highly premium and interactive user feel. Adhere closely to existing design tokens, smooth dynamic micro-animations, and structured, polished responsive designs. Let the interfaces look alive and professional at first glance.
