#!/bin/bash

# Combined startup script for Team13 project
# Usage: ./start.sh [frontend|backend|ai|both|all]

SCRIPT_DIR="$(dirname "$0")"

show_help() {
    echo "🚀 Team13 Project Startup Script"
    echo ""
    echo "Usage: ./start.sh [option]"
    echo ""
    echo "Options:"
    echo "  frontend   - Start only the frontend (Next.js)"
    echo "  backend    - Start only the backend (FastAPI)"
    echo "  ai         - Start only the AI service"
    echo "  both       - Start frontend and backend"
    echo "  all        - Start frontend, backend, and AI service (default)"
    echo "  help       - Show this help message"
    echo ""
    echo "Services:"
    echo "  🌐 Frontend: http://localhost:3000"
    echo "  📡 Backend:  http://localhost:8000"
    echo "  🤖 AI:       http://localhost:2500"
    echo "  📚 API Docs: http://localhost:8000/docs"
}

start_frontend() {
    echo "🌐 Starting Frontend..."
    if [ -f "$SCRIPT_DIR/start-frontend.sh" ]; then
        "$SCRIPT_DIR/start-frontend.sh"
    else
        echo "❌ Frontend startup script not found!"
        exit 1
    fi
}

start_backend() {
    echo "📡 Starting Backend..."
    if [ -f "$SCRIPT_DIR/start-backend.sh" ]; then
        "$SCRIPT_DIR/start-backend.sh"
    else
        echo "❌ Backend startup script not found!"
        exit 1
    fi
}

start_ai() {
    echo "🤖 Starting AI service..."
    if [ -f "$SCRIPT_DIR/start-ai.sh" ]; then
        "$SCRIPT_DIR/start-ai.sh"
    else
        echo "❌ AI startup script not found!"
        exit 1
    fi
}

start_both() {
    echo "🚀 Starting Frontend and Backend..."
    echo "📝 Note: This will run both services in parallel"
    echo "📝 Press Ctrl+C to stop both services"
    echo ""

    # Function to handle cleanup
    cleanup() {
        echo ""
        echo "🛑 Stopping all services..."
        # Kill background processes (works on both Linux and macOS)
        if command -v pkill >/dev/null 2>&1; then
            pkill -P $$ 2>/dev/null || true
        else
            # Fallback method
            for job in $(jobs -p); do
                kill "$job" 2>/dev/null || true
            done
        fi
        exit 0
    }

    # Set trap for cleanup
    trap cleanup SIGINT SIGTERM

    # Start backend in background
    echo "📡 Starting Backend..."
    "$SCRIPT_DIR/start-backend.sh" &
    BACKEND_PID=$!

    # Wait a moment for backend to start
    sleep 3

    # Start frontend in background
    echo "🌐 Starting Frontend..."
    "$SCRIPT_DIR/start-frontend.sh" &
    FRONTEND_PID=$!

    echo ""
    echo "✅ Frontend and backend started!"
    echo "🌐 Frontend: http://localhost:3000"
    echo "📡 Backend:  http://localhost:8000"
    echo "📚 API Docs: http://localhost:8000/docs"
    echo ""
    echo "📝 Press Ctrl+C to stop all services"

    # Wait for processes
    wait $BACKEND_PID $FRONTEND_PID
}

start_all() {
    echo "🚀 Starting Frontend, Backend, and AI service..."
    echo "📝 Note: This will run all services in parallel"
    echo "📝 Press Ctrl+C to stop all services"
    echo ""

    cleanup() {
        echo ""
        echo "🛑 Stopping all services..."
        if command -v pkill >/dev/null 2>&1; then
            pkill -P $$ 2>/dev/null || true
        else
            for job in $(jobs -p); do
                kill "$job" 2>/dev/null || true
            done
        fi
        exit 0
    }

    trap cleanup SIGINT SIGTERM

    echo "🤖 Starting AI service..."
    "$SCRIPT_DIR/start-ai.sh" &
    AI_PID=$!

    sleep 3

    echo "📡 Starting Backend..."
    "$SCRIPT_DIR/start-backend.sh" &
    BACKEND_PID=$!

    sleep 3

    echo "🌐 Starting Frontend..."
    "$SCRIPT_DIR/start-frontend.sh" &
    FRONTEND_PID=$!

    echo ""
    echo "✅ All services started!"
    echo "🤖 AI:       http://localhost:2500"
    echo "📡 Backend:  http://localhost:8000"
    echo "🌐 Frontend: http://localhost:3000"
    echo "📚 API Docs: http://localhost:8000/docs"
    echo ""
    echo "📝 Press Ctrl+C to stop all services"

    wait $AI_PID $BACKEND_PID $FRONTEND_PID
}

# Main script logic
case "${1:-all}" in
    "frontend")
        start_frontend
        ;;
    "backend")
        start_backend
        ;;
    "ai")
        start_ai
        ;;
    "both")
        start_both
        ;;
    "all")
        start_all
        ;;
    "help"|"-h"|"--help")
        show_help
        ;;
    *)
        echo "❌ Unknown option: $1"
        echo ""
        show_help
        exit 1
        ;;
esac
