#!/bin/bash

# Quick script to share your dev server with a tester

echo "🚀 Starting ExecuteOS dev server..."
echo ""

# Start dev server in background
npm run dev > /tmp/executeos-dev.log 2>&1 &
DEV_PID=$!

echo "✅ Dev server starting (PID: $DEV_PID)"
echo ""

# Wait a moment for server to start
sleep 3

# Get local IP
LOCAL_IP=$(ifconfig | grep "inet " | grep -v 127.0.0.1 | head -1 | awk '{print $2}')

if [ -z "$LOCAL_IP" ]; then
    LOCAL_IP="localhost"
fi

echo "📍 Local access:"
echo "   http://localhost:3000"
echo "   http://$LOCAL_IP:3000"
echo ""

# Check if ngrok is installed
if command -v ngrok &> /dev/null; then
    echo "🌐 Starting ngrok tunnel..."
    ngrok http 3000 > /tmp/ngrok.log 2>&1 &
    NGROK_PID=$!
    sleep 3
    
    # Try to get ngrok URL (requires ngrok API or manual check)
    echo "   Check ngrok dashboard: http://localhost:4040"
    echo "   Or run: curl http://localhost:4040/api/tunnels"
    echo ""
else
    echo "💡 Install ngrok for external access:"
    echo "   brew install ngrok  # Mac"
    echo "   Or download from: https://ngrok.com/download"
    echo ""
fi

echo "📋 Share with tester:"
echo "   - Local network: http://$LOCAL_IP:3000"
if [ ! -z "$NGROK_PID" ]; then
    echo "   - External: Check ngrok dashboard"
fi
echo ""
echo "📝 Health check:"
echo "   http://localhost:3000/api/healthz"
echo ""
echo "🛑 To stop:"
echo "   kill $DEV_PID"
if [ ! -z "$NGROK_PID" ]; then
    echo "   kill $NGROK_PID"
fi
echo ""
