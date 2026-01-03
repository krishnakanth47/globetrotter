#!/bin/bash

# GlobeTrotter Deployment Script

echo "🚀 Starting GlobeTrotter Deployment..."

# Install Backend Dependencies
echo "📦 Installing backend dependencies..."
cd backend
pip install -r requirements.txt

# Start Backend Server
echo "🔧 Starting backend server..."
python app.py &
BACKEND_PID=$!

# Wait for backend to start
sleep 5

# Open Frontend
echo "🌐 Opening frontend..."
cd ../frontend

# If Python 3 is available, serve frontend
if command -v python3 &> /dev/null; then
    python3 -m http.server 8000 &
    FRONTEND_PID=$!
    
    echo "✅ Application is running!"
    echo "🌍 Backend: http://localhost:5000"
    echo "🎨 Frontend: http://localhost:8000"
    echo ""
    echo "📝 Test Credentials:"
    echo "   Email: test@example.com"
    echo "   Password: test123"
    
    # Wait for user to press Ctrl+C
    trap "kill $BACKEND_PID $FRONTEND_PID" EXIT
    wait
else
    echo "⚠️  Python 3 not found. Please open index.html manually in your browser."
    echo "Backend is running on http://localhost:5000"
    wait $BACKEND_PID
fi