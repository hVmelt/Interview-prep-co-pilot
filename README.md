# Interview Co-Pilot

AI-powered interview practice app built for a CMU hackathon.

## Features
- Paste a job description → get tailored interview questions
- Upload your resume PDF for extra personalization
- Behavioral, technical & situational question types
- Voice input (speak your answers)
- AI feedback with a score out of 10
- Regenerate any question you don't like
- End-of-session score summary

## Setup

1. Get an Anthropic API key at https://console.anthropic.com
2. Open `app.js` and replace `YOUR_ANTHROPIC_API_KEY` with your key
3. Open `index.html` in a browser — that's it, no build step needed!

```js
// app.js line ~16
const API_KEY = 'sk-ant-...';
```

## File structure

```
interview-copilot/
├── index.html   — markup & layout
├── style.css    — all styles
├── app.js       — logic + Anthropic API calls
└── README.md
```

## Notes
- Voice input works in Chrome and Edge (Web Speech API)
- PDF resume upload sends the file directly to Claude for context
- For production, move the API key to a backend server — never expose it client-side
