#!/bin/bash

# Frontend startup script
echo "🚀 Starting Frontend..."

# Change to frontend directory
cd "$(dirname "$0")/frontend"

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "📦 Installing npm dependencies..."
    npm install
    if [ $? -ne 0 ]; then
        echo "❌ Failed to install npm dependencies"
        echo "💡 Please make sure Node.js and npm are installed"
        exit 1
    fi
else
    echo "✅ Dependencies already installed"
fi

# Check if .env file exists
if [ ! -f ".env" ]; then
    echo "⚠️  .env file not found. Please copy .env.example to .env and configure it."
    echo "📋 Available example: .env.example"
fi

# Start the development server
echo "🎯 Starting Next.js development server..."
echo "🌐 Frontend will be available at: http://localhost:3000"
echo ""
npm run dev