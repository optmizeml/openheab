# Quick Start - Share ExecuteOS with Tester

## ✅ Step 1: Start Dev Server

```bash
npm run dev
```

Server will start at: `http://localhost:3000`

## ✅ Step 2: Get Your Local IP

Your local IP is: **192.168.1.100**

Share this URL: `http://192.168.1.100:3000`

*(Only works if tester is on same WiFi network)*

## ✅ Step 3: External Access (Optional)

If tester is NOT on your network, use ngrok:

### Install ngrok (if needed):
```bash
brew install ngrok
```

### Start ngrok tunnel:
```bash
ngrok http 3000
```

This will show you a public URL like: `https://abc123.ngrok.io`

**Share that URL with your tester!**

---

## 🎯 What to Share with Tester

**URL:** `http://192.168.1.100:3000` (or ngrok URL)

**Instructions:**
1. Visit the URL
2. Click "Try demo" to see how it works
3. Click "Sign in" → "Continue with Google"
4. Type a task: "Get me 5 new clients"
5. Click "Hand this over"
6. Watch it execute!

---

## 🔍 Verify It's Working

Check health endpoint:
```bash
curl http://localhost:3000/api/healthz
```

Should return: `{"status":"ok",...}`

---

## 🛑 To Stop

Press `Ctrl+C` in the terminal running `npm run dev`

If using ngrok, press `Ctrl+C` in that terminal too.

---

## 📝 Full Guide

See `TESTER_ACCESS_GUIDE.md` for detailed instructions and troubleshooting.
