const themeToggle = document.getElementById('themeToggle');
const youtubeUrl = document.getElementById('youtubeUrl');
const clearBtn = document.getElementById('clearBtn');
const generateBtn = document.getElementById('generateBtn');

const inputSection = document.getElementById('inputSection');
const loadingSection = document.getElementById('loadingSection');
const outputSection = document.getElementById('outputSection');
const loadingStatus = document.getElementById('loadingStatus');

const videoTitle = document.getElementById('videoTitle');
const videoThumb = document.getElementById('videoThumb');

const summaryContent = document.getElementById('summaryContent');
const keypointsContent = document.getElementById('keypointsContent');

const flashcardDeck = document.getElementById('flashcardDeck');
const flashcardCounter = document.getElementById('flashcardCounter');

const prevCard = document.getElementById('prevCard');
const nextCard = document.getElementById('nextCard');

const toast = document.getElementById('toast');

let flashcards = [];
let cardIndex = 0;
let currentTaskId = null;


// ======================================================
// API — Flask backend for AI generation
// ======================================================
const API = 'http://127.0.0.1:5001';

// Node backend for saving to MongoDB
const NODE_API = 'http://localhost:3000';


// ======================================================
// THEME
// ======================================================
function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('nf-theme', theme);
}

themeToggle?.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  setTheme(current === 'dark' ? 'light' : 'dark');
});

setTheme(localStorage.getItem('nf-theme') || 'dark');


// ======================================================
// CLEAR
// ======================================================
clearBtn?.addEventListener('click', () => {
  youtubeUrl.value = '';
  youtubeUrl.focus();
});


// ======================================================
// ENTER SUPPORT
// ======================================================
youtubeUrl?.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') generateBtn.click();
});


// ======================================================
// TOAST
// ======================================================
function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}


// ======================================================
// LOADING
// ======================================================
function setLoading(text) {
  if (!loadingStatus) return;
  loadingStatus.textContent = text;
}


// ======================================================
// BUTTON STATE
// ======================================================
function setButtonLoading(state) {
  generateBtn.disabled = state;
  generateBtn.innerHTML = state
    ? '<span class="btn-inner">Generating...</span>'
    : '<span class="btn-inner"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Generate Notes</span><div class="btn-glow"></div>';
}


// ======================================================
// SUMMARY
// ======================================================
function renderSummary(text) {
  if (!text) {
    summaryContent.innerHTML = '<p>No summary available</p>';
    return;
  }
  // Split by newlines or periods to create paragraphs
  const paragraphs = text.split(/\n\n|\n/).filter(p => p.trim());
  summaryContent.innerHTML = paragraphs.map(p => `<p>${p.trim()}</p>`).join('');
}


// ======================================================
// KEY POINTS
// ======================================================
function renderKeyPoints(points) {
  keypointsContent.innerHTML = '';

  if (!Array.isArray(points) || points.length === 0) {
    keypointsContent.innerHTML = '<li>No key points found</li>';
    return;
  }

  points.forEach((point, index) => {
    const li = document.createElement('li');
    li.className = 'key-point-item';
    li.style.animationDelay = `${index * 0.08}s`;
    li.innerHTML = `
      <div class="kp-icon"><div class="kp-dot"></div></div>
      <span>${point || 'N/A'}</span>
    `;
    keypointsContent.appendChild(li);
  });
}


// ======================================================
// THUMBNAIL
// ======================================================
function renderThumbnail(url) {
  if (!videoThumb) return;
  if (!url) { videoThumb.innerHTML = ''; return; }
  videoThumb.innerHTML = `<img src="${url}" alt="thumbnail" loading="lazy">`;
}


// ======================================================
// FLASHCARDS
// ======================================================
function renderFlashcards(cards) {
  flashcardDeck.innerHTML = '';
  flashcards = Array.isArray(cards) ? cards : [];
  cardIndex = 0;

  if (flashcards.length === 0) {
    flashcardDeck.innerHTML = '<p>No flashcards available</p>';
    flashcardCounter.textContent = '0 / 0';
    return;
  }

  flashcards.forEach((card, index) => {
    const div = document.createElement('div');
    div.className = 'flashcard';

    const q = card?.q || 'No question';
    const a = card?.a || 'No answer';

    div.innerHTML = `
      <div class="card-inner">
        <div class="card-face card-front">
          <div class="card-label">Question</div>
          <div class="card-text">${q}</div>
        </div>
        <div class="card-face card-back">
          <div class="card-label">Answer</div>
          <div class="card-text">${a}</div>
        </div>
      </div>
    `;

    div.addEventListener('click', () => div.classList.toggle('flipped'));

    if (index !== 0) div.style.display = 'none';

    flashcardDeck.appendChild(div);
  });

  updateCounter();
}


// ======================================================
// FLASHCARD COUNTER
// ======================================================
function updateCounter() {
  flashcardCounter.textContent = `${cardIndex + 1} / ${flashcards.length}`;
}


// ======================================================
// SHOW CARD
// ======================================================
function showCard(index) {
  document.querySelectorAll('.flashcard').forEach((card, i) => {
    card.style.display = i === index ? 'block' : 'none';
    card.classList.remove('flipped');
  });
  updateCounter();
}


// ======================================================
// NAVIGATION
// ======================================================
prevCard?.addEventListener('click', () => {
  if (cardIndex > 0) { cardIndex--; showCard(cardIndex); }
});

nextCard?.addEventListener('click', () => {
  if (cardIndex < flashcards.length - 1) { cardIndex++; showCard(cardIndex); }
});


// ======================================================
// AUDIO BUTTON
// ======================================================
function setupAudioButton(taskId) {
  let btn = document.getElementById('audioDownloadBtn');

  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'audioDownloadBtn';
    btn.innerHTML = '🔊 Download Audio';
    btn.style.cssText = `margin-top:16px;padding:12px 18px;border:none;border-radius:12px;cursor:pointer;font-size:14px;background:var(--accent-1,#6c63ff);color:#fff;font-weight:600;transition:all 0.2s;`;
    const anchor = videoTitle?.parentElement || outputSection;
    anchor.appendChild(btn);
  }

  const freshBtn = btn.cloneNode(true);
  btn.replaceWith(freshBtn);

  freshBtn.addEventListener('click', async () => {
    try {
      freshBtn.innerHTML = 'Preparing Audio...';
      const response = await fetch(`${API}/audio/${taskId}`);
      const blob = await response.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'summary.mp3';
      link.click();
      freshBtn.innerHTML = '🔊 Download Audio';
    } catch {
      showToast('Audio download failed');
      freshBtn.innerHTML = '🔊 Download Audio';
    }
  });
}


// ======================================================
// SAVE NOTE TO MONGODB
// ======================================================
async function saveNoteToMongoDB(videoUrl, result) {
  try {
    const token = localStorage.getItem("token");
    if (!token) return; // Not logged in

    const res = await fetch(`${NODE_API}/api/notes/save`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        videoUrl: videoUrl,
        videoTitle: result.title || 'YouTube Video',
        thumbnail: result.thumbnail || '',
        summary: result.summary || '',
        keypoints: result.keypoints || [],
        flashcards: result.flashcards || []
      })
    });

    if (res.ok) {
      console.log("✅ Note saved to MongoDB");
    } else {
      console.log("❌ Failed to save note");
    }
  } catch (err) {
    console.log("Save error:", err);
  }
}


// ======================================================
// MAIN GENERATE
// ======================================================
generateBtn?.addEventListener('click', async () => {
  const url = youtubeUrl.value.trim();

  // VALIDATION
  if (!url) return showToast('Enter a video URL');
  if (!url.startsWith('http')) {
    return showToast('Please enter a valid URL');
  }

  // Check auth
  const token = localStorage.getItem("token");
  if (!token) {
    showToast('Please login first');
    return;
  }

  // UI
  setButtonLoading(true);
  inputSection.style.display = 'none';
  loadingSection.classList.add('visible');
  outputSection.classList.remove('visible');

  // LOADER TEXTS
  const loadingTexts = [
    'Fetching YouTube transcript...',
    'Analyzing video with AI...',
    'Generating detailed summary...',
    'Creating key points...',
    'Building 8 flashcards...',
    'Finalizing notes...'
  ];

  try {
    setLoading('Starting analysis...');

    // START TASK
    const initRes = await fetch(`${API}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });

    const initData = await initRes.json();

    if (!initData?.task_id) {
      throw new Error(initData?.error || 'Failed to start processing');
    }

    currentTaskId = initData.task_id;

    // POLLING
    let result;
    let attempts = 0;

    while (attempts < 120) {
      const response = await fetch(`${API}/result/${currentTaskId}`);
      result = await response.json();

      if (result?.status === 'done') break;
      if (result?.status === 'error') {
        throw new Error(result.message || 'Backend error');
      }

      setLoading(loadingTexts[attempts % loadingTexts.length]);

      await new Promise(resolve => setTimeout(resolve, 1000));
      attempts++;
    }

    if (!result || result.status !== 'done') {
      throw new Error('Processing timeout');
    }

    // SHOW OUTPUT
    loadingSection.classList.remove('visible');
    outputSection.classList.add('visible');
    outputSection.scrollIntoView({ behavior: 'smooth' });

    // TITLE
    videoTitle.textContent = result.title || 'AI Video Notes';

    // CONTENT
    renderThumbnail(result.thumbnail || '');
    renderSummary(result.summary || '');
    renderKeyPoints(result.keypoints || []);
    renderFlashcards(result.flashcards || []);

    // AUDIO
    setupAudioButton(currentTaskId);

    // SAVE TO MONGODB
    await saveNoteToMongoDB(url, result);

    // SUCCESS
    showToast('Notes generated & saved successfully!');

  } catch (error) {
    console.error(error);
    loadingSection.classList.remove('visible');
    inputSection.style.display = 'block';
    showToast(error.message || 'Failed to process video');
  } finally {
    setButtonLoading(false);
  }
});


// ======================================================
// TABS SWITCHING
// ======================================================
const tabs = document.querySelectorAll('.tab');
const panels = document.querySelectorAll('.tab-panel');

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    panels.forEach(p => p.classList.remove('active'));

    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');

    const targetId = `panel-${tab.getAttribute('data-tab')}`;
    const targetPanel = document.getElementById(targetId);
    if (targetPanel) targetPanel.classList.add('active');
  });
});


// ======================================================
// RESET BUTTON
// ======================================================
const resetBtn = document.getElementById('resetBtn');
if (resetBtn) {
  resetBtn.addEventListener('click', () => {
    outputSection.classList.remove('visible');
    inputSection.style.display = 'block';
    youtubeUrl.value = '';
    youtubeUrl.focus();
  });
}


// ======================================================
// COPY BUTTONS
// ======================================================
const copyBtns = document.querySelectorAll('.copy-btn');
copyBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const targetId = btn.getAttribute('data-target');
    const targetEl = document.getElementById(targetId);
    if (targetEl) {
      navigator.clipboard.writeText(targetEl.innerText);
      showToast('Copied to clipboard!');
    }
  });
});


// ======================================================
// COPY ALL
// ======================================================
const copyAllBtn = document.getElementById('copyAllBtn');
if (copyAllBtn) {
  copyAllBtn.addEventListener('click', () => {
    let fullText = `Title: ${videoTitle.textContent}\n\n`;
    fullText += `--- SUMMARY ---\n${summaryContent.innerText}\n\n`;
    fullText += `--- KEY POINTS ---\n${keypointsContent.innerText}\n\n`;

    if (flashcards.length > 0) {
      fullText += `--- FLASHCARDS ---\n`;
      flashcards.forEach((c, i) => {
        fullText += `Q${i+1}: ${c.q}\nA${i+1}: ${c.a}\n\n`;
      });
    }

    navigator.clipboard.writeText(fullText);
    showToast('All notes copied!');
  });
}


// ======================================================
// DOWNLOAD SUMMARY
// ======================================================
const downloadSummaryBtn = document.getElementById('downloadSummaryBtn');
if (downloadSummaryBtn) {
  downloadSummaryBtn.addEventListener('click', () => {
    let fullText = `Title: ${videoTitle.textContent}\n\n`;
    fullText += `--- SUMMARY ---\n${summaryContent.innerText}\n\n`;
    fullText += `--- KEY POINTS ---\n${keypointsContent.innerText}\n\n`;

    if (flashcards.length > 0) {
      fullText += `--- FLASHCARDS ---\n`;
      flashcards.forEach((c, i) => {
        fullText += `Q${i+1}: ${c.q}\nA${i+1}: ${c.a}\n\n`;
      });
    }

    const blob = new Blob([fullText], { type: 'text/plain' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'noteflow-notes.txt';
    link.click();
    showToast('Notes downloaded!');
  });
}