// ─── State ───────────────────────────────────────────────────────────────────
let selectedTypes = ['behavioral', 'technical', 'situational'];
let questionCount = 5;
let questions = [];
let scores = [];
let currentQ = 0;
let isLoading = false;
let recognition = null;
let isRecording = false;
let pdfBase64 = '';

const API_KEY = 'YOUR_ANTHROPIC_API_KEY';

// ─── DOM refs ────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);

// ─── Pill selection ──────────────────────────────────────────────────────────
document.querySelectorAll('.pill[data-type]').forEach(p => {
  p.addEventListener('click', () => {
    const t = p.dataset.type;
    if (selectedTypes.includes(t)) {
      if (selectedTypes.length === 1) return; // keep at least one
      selectedTypes = selectedTypes.filter(x => x !== t);
      p.classList.remove('active');
    } else {
      selectedTypes.push(t);
      p.classList.add('active');
    }
  });
});

document.querySelectorAll('.pill[data-count]').forEach(p => {
  p.addEventListener('click', () => {
    document.querySelectorAll('.pill[data-count]').forEach(x => x.classList.remove('active'));
    p.classList.add('active');
    questionCount = parseInt(p.dataset.count);
  });
});

// ─── PDF Upload ──────────────────────────────────────────────────────────────
const pdfInput = $('pdfInput');
const pdfDrop = $('pdfDrop');
const pdfStatus = $('pdfStatus');

pdfDrop.addEventListener('dragover', e => {
  e.preventDefault();
  pdfDrop.classList.add('dragover');
});
pdfDrop.addEventListener('dragleave', () => pdfDrop.classList.remove('dragover'));
pdfDrop.addEventListener('drop', e => {
  e.preventDefault();
  pdfDrop.classList.remove('dragover');
  if (e.dataTransfer.files[0]) handlePDF(e.dataTransfer.files[0]);
});
pdfInput.addEventListener('change', () => {
  if (pdfInput.files[0]) handlePDF(pdfInput.files[0]);
});

function handlePDF(file) {
  if (!file.name.toLowerCase().endsWith('.pdf')) return;
  pdfStatus.textContent = 'Reading PDF...';
  pdfStatus.style.display = 'block';
  const reader = new FileReader();
  reader.onload = e => {
    pdfBase64 = e.target.result.split(',')[1];
    pdfStatus.textContent = '✓ ' + file.name + ' uploaded';
  };
  reader.onerror = () => {
    pdfStatus.textContent = 'Failed to read file.';
  };
  reader.readAsDataURL(file);
}

// ─── Voice Input ─────────────────────────────────────────────────────────────
const micBtn = $('micBtn');
const micLabel = $('micLabel');
const voiceStatus = $('voiceStatus');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (!SpeechRecognition) {
  micBtn.style.display = 'none';
  voiceStatus.textContent = 'Voice input not supported in this browser (try Chrome)';
  voiceStatus.style.display = 'block';
} else {
  micBtn.addEventListener('click', toggleRecording);
}

function toggleRecording() {
  if (isRecording) {
    recognition.stop();
    return;
  }
  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';

  const existingText = $('answerBox').value;

  recognition.onstart = () => {
    isRecording = true;
    micBtn.classList.add('recording');
    micLabel.textContent = 'Stop recording';
    voiceStatus.textContent = 'Listening...';
  };

  recognition.onresult = e => {
    let interim = '';
    let final = existingText;
    for (let i = 0; i < e.results.length; i++) {
      if (e.results[i].isFinal) final += e.results[i][0].transcript + ' ';
      else interim = e.results[i][0].transcript;
    }
    $('answerBox').value = final + interim;
  };

  recognition.onend = () => {
    isRecording = false;
    micBtn.classList.remove('recording');
    micLabel.textContent = 'Record answer';
    voiceStatus.textContent = '';
  };

  recognition.onerror = e => {
    isRecording = false;
    micBtn.classList.remove('recording');
    micLabel.textContent = 'Record answer';
    voiceStatus.textContent = e.error === 'not-allowed'
      ? 'Microphone access denied'
      : 'Error: ' + e.error;
  };

  recognition.start();
}

// ─── Anthropic API ───────────────────────────────────────────────────────────
async function callClaude(messages, system) {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      system,
      messages,
    }),
  });
  const data = await resp.json();
  if (data.error) throw new Error(data.error.message);
  return data.content.map(b => b.text || '').join('');
}

function buildResumeContext() {
  return $('resume').value.trim();
}

async function generateQuestions(count) {
  const jd = $('jd').value.trim();
  const resume = buildResumeContext();
  const typesStr = selectedTypes.join(', ');

  const system = `You are an expert technical recruiter. Generate exactly ${count} interview questions as a JSON array. Return ONLY valid JSON, no markdown backticks, no preamble. Format: [{"type":"behavioral|technical|situational","question":"..."}]. Types to include: ${typesStr}. Distribute evenly across types.`;

  let content;
  if (pdfBase64) {
    content = [
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 } },
      { type: 'text', text: `Job description:\n${jd}\n\nGenerate tailored interview questions based on this resume and job description.` },
    ];
  } else {
    content = `Job description:\n${jd}\n\n${resume ? 'Candidate background:\n' + resume : ''}`;
  }

  const raw = await callClaude([{ role: 'user', content }], system);
  const cleaned = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}

// ─── Session start ────────────────────────────────────────────────────────────
$('startBtn').addEventListener('click', async () => {
  const jd = $('jd').value.trim();
  const err = $('setup-error');
  if (!jd) { err.style.display = 'block'; return; }
  err.style.display = 'none';

  const btn = $('startBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="loading-dots"><span></span><span></span><span></span></span>';

  try {
    questions = await generateQuestions(questionCount);
    scores = [];
    currentQ = 0;
    $('setup').style.display = 'none';
    $('interviewArea').style.display = 'block';
    renderQuestion();
  } catch (e) {
    btn.disabled = false;
    btn.textContent = 'Start interview session →';
    err.textContent = 'Failed to generate questions: ' + e.message;
    err.style.display = 'block';
  }
});

// ─── Regenerate question ──────────────────────────────────────────────────────
$('regenBtn').addEventListener('click', async () => {
  const btn = $('regenBtn');
  btn.disabled = true;
  btn.textContent = '↻ Loading...';
  $('feedbackCard').style.display = 'none';
  $('answerArea').style.display = 'block';
  $('answerBox').value = '';

  try {
    const newQs = await generateQuestions(1);
    questions[currentQ] = newQs[0];
    renderQuestion();
  } catch (e) {
    console.error('Regen failed:', e);
  }

  btn.disabled = false;
  btn.textContent = '↻ New question';
});

// ─── Render question ──────────────────────────────────────────────────────────
function renderQuestion() {
  if (currentQ >= questions.length) { showSummary(); return; }

  const q = questions[currentQ];
  const pct = Math.round((currentQ / questions.length) * 100);
  $('progressFill').style.width = pct + '%';
  $('qNumber').textContent = `${currentQ + 1} / ${questions.length}`;
  $('questionText').textContent = q.question;

  const badge = $('qTypeBadge');
  badge.textContent = q.type;
  badge.className = 'q-type-badge badge-' + q.type;

  $('answerBox').value = '';
  $('feedbackCard').style.display = 'none';
  $('answer-error').style.display = 'none';
  $('answerArea').style.display = 'block';
  $('submitBtn').disabled = false;
  $('submitBtn').textContent = 'Get feedback →';
}

// ─── Submit answer ────────────────────────────────────────────────────────────
$('submitBtn').addEventListener('click', async () => {
  const answer = $('answerBox').value.trim();
  const ansErr = $('answer-error');
  if (!answer) { ansErr.style.display = 'block'; return; }
  ansErr.style.display = 'none';
  if (isLoading) return;
  isLoading = true;

  if (isRecording) recognition.stop();

  const btn = $('submitBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="loading-dots"><span></span><span></span><span></span></span>';

  const q = questions[currentQ];
  const jd = $('jd').value.trim();

  try {
    const system = `You are a senior interviewer giving candid, constructive feedback. Return ONLY valid JSON with no markdown: {"score":<integer 1-10>,"label":"<2-3 word verdict>","feedback":"<2-3 sentences covering: what was strong, what to improve, one concrete tip>"}. Be specific and honest.`;
    const userMsg = `Job context: ${jd.substring(0, 600)}\n\nQuestion (${q.type}): ${q.question}\n\nCandidate's answer: ${answer}`;

    const raw = await callClaude([{ role: 'user', content: userMsg }], system);
    const result = JSON.parse(raw.replace(/```json|```/g, '').trim());

    scores.push(result.score);

    const col = result.score >= 8 ? '#1D9E75' : result.score >= 5 ? '#BA7517' : '#E24B4A';
    $('scoreNum').textContent = result.score;
    $('scoreNum').style.color = col;
    $('scoreLabel').textContent = result.label;
    $('feedbackText').textContent = result.feedback;

    $('feedbackCard').style.display = 'block';
    $('answerArea').style.display = 'none';
  } catch (e) {
    btn.disabled = false;
    btn.textContent = 'Get feedback →';
    ansErr.textContent = 'Could not get feedback. Check your API key and try again.';
    ansErr.style.display = 'block';
  }

  isLoading = false;
});

$('skipBtn').addEventListener('click', () => { currentQ++; renderQuestion(); });
$('nextBtn').addEventListener('click', () => { currentQ++; renderQuestion(); });

// ─── Summary ──────────────────────────────────────────────────────────────────
function showSummary() {
  $('progressFill').style.width = '100%';
  $('questionCard').style.display = 'none';
  $('answerArea').style.display = 'none';
  $('feedbackCard').style.display = 'none';

  const avg = scores.length
    ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
    : '—';
  $('avgScore').textContent = avg;

  const avgNum = parseFloat(avg);
  $('avgScore').style.color = avgNum >= 8 ? '#1D9E75' : avgNum >= 5 ? '#BA7517' : '#E24B4A';

  $('scoreGrid').innerHTML = scores.map((s, i) => {
    const c = s >= 8 ? '#1D9E75' : s >= 5 ? '#BA7517' : '#E24B4A';
    return `<div class="score-mini">
      <div class="num" style="color:${c}">${s}/10</div>
      <div class="lbl">Question ${i + 1}</div>
    </div>`;
  }).join('');

  $('summaryCard').style.display = 'block';
}

// ─── Restart ──────────────────────────────────────────────────────────────────
$('restartBtn').addEventListener('click', () => {
  $('setup').style.display = 'block';
  $('interviewArea').style.display = 'none';
  $('questionCard').style.display = 'block';
  $('summaryCard').style.display = 'none';
  $('startBtn').disabled = false;
  $('startBtn').textContent = 'Start interview session →';
  $('progressFill').style.width = '0%';
  pdfBase64 = '';
  $('pdfStatus').style.display = 'none';
  pdfInput.value = '';
});
