#!/bin/bash

# Combined startup script for Team13 project
# Usage: ./start.sh [frontend|backend|both]

SCRIPT_DIR="$(dirname "$0")"

show_help() {
    echo "🚀 Team13 Project Startup Script"
    echo ""
    echo "Usage: ./start.sh [option]"
    echo ""
    echo "Options:"
    echo "  frontend   - Start only the frontend (Next.js)"
    echo "  backend    - Start only the backend (FastAPI)"
    echo "  both       - Start both frontend and backend (default)"
    echo "  help       - Show this help message"
    echo ""
    echo "Services:"
    echo "  🌐 Frontend: http://localhost:3000"
    echo "  📡 Backend:  http://localhost:8000"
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

start_both() {
    echo "🚀 Starting Both Frontend and Backend..."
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
    echo "✅ Both services started!"
    echo "🌐 Frontend: http://localhost:3000"
    echo "📡 Backend:  http://localhost:8000"
    echo "📚 API Docs: http://localhost:8000/docs"
    echo ""
    echo "📝 Press Ctrl+C to stop all services"

    # Wait for processes
    wait $BACKEND_PID $FRONTEND_PID
}

# Main script logic
case "${1:-both}" in
    "frontend")
        start_frontend
        ;;
    "backend")
        start_backend
        ;;
    "both")
        start_both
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