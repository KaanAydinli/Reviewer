#!/bin/bash

# AI service startup script
echo "🚀 Starting AI service..."

# Change to ai directory
cd "$(dirname "$0")/ai"

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "📦 Installing npm dependencies..."
    npm install
    if [ $? -ne 0 ]; then
        echo "❌ Failed to install npm dependencies"
        exit 1
    fi
else
    echo "✅ Dependencies already installed"
fi

# Check if .env file exists
if [ ! -f ".env" ]; then
    echo "⚠️  .env file not found. Please copy .env.example to .env and configure it."
fi

echo "🎯 Building AI service..."
npm run build
if [ $? -ne 0 ]; then
    echo "❌ Failed to build AI service"
    exit 1
fi

echo "🤖 AI service will be available at: http://localhost:2500"
echo ""
npm run start
