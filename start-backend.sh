#!/bin/bash

# Backend startup script
echo "🚀 Starting Backend..."

# Change to backend directory
cd "$(dirname "$0")/backend"

# Check if virtual environment exists
if [ ! -d "venv" ]; then
    echo "📦 Creating virtual environment..."
    # Try python3 first, then python as fallback
    if command -v python3 >/dev/null 2>&1; then
        python3 -m venv venv
    elif command -v python >/dev/null 2>&1; then
        python -m venv venv
    else
        echo "❌ Python not found. Please install Python 3.8 or higher"
        exit 1
    fi

    if [ $? -ne 0 ]; then
        echo "❌ Failed to create virtual environment"
        exit 1
    fi
fi

# Activate virtual environment
echo "🔧 Activating virtual environment..."
source venv/bin/activate

# Check if requirements are installed by trying to import fastapi
echo "📋 Checking dependencies..."
if ! python -c "import fastapi" 2>/dev/null; then
    echo "📥 Installing requirements..."
    pip install --upgrade pip
    pip install -r requirements.txt
    if [ $? -ne 0 ]; then
        echo "❌ Failed to install requirements"
        exit 1
    fi
fi

# Ensure uvicorn command exists in the active environment
if ! command -v uvicorn >/dev/null 2>&1; then
    echo "📥 uvicorn not found in environment, installing..."
    pip install uvicorn
    if [ $? -ne 0 ]; then
        echo "❌ Failed to install uvicorn"
        exit 1
    fi
fi


# Start the backend server
echo "🎯 Starting FastAPI server..."
echo "📡 Backend will be available at: http://localhost:8000"
echo "📚 API docs will be available at: http://localhost:8000/docs"
echo ""
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload