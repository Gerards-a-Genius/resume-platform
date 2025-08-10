document.addEventListener('DOMContentLoaded', function() {
  // Load saved settings
  loadSettings();
  
  // Development helper - auto-fill API key if not set
  chrome.storage.sync.get(['apiKey'], (result) => {
    if (!result.apiKey) {
      const apiKeyInput = document.getElementById('api-key');
      apiKeyInput.placeholder = 'Click Save to use your API key';
      // You can manually paste your key here when testing
    }
  });
  
  // API Key handling
  const apiKeyInput = document.getElementById('api-key');
  const saveApiKeyBtn = document.getElementById('save-api-key');
  const apiStatus = document.getElementById('api-status');
  
  saveApiKeyBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      showStatus(apiStatus, 'Please enter an API key', 'error');
      return;
    }
    
    // Save API key
    await chrome.storage.sync.set({ apiKey: apiKey });
    showStatus(apiStatus, 'API key saved successfully', 'success');
    apiKeyInput.value = '';
  });
  
  // n8n Webhook handling
  const n8nWebhookInput = document.getElementById('n8n-webhook');
  const saveN8nWebhookBtn = document.getElementById('save-n8n-webhook');
  const n8nStatus = document.getElementById('n8n-status');
  
  saveN8nWebhookBtn.addEventListener('click', async () => {
    const webhookUrl = n8nWebhookInput.value.trim();
    if (!webhookUrl) {
      showStatus(n8nStatus, 'Please enter a webhook URL', 'error');
      return;
    }
    
    // Validate URL format
    try {
      new URL(webhookUrl);
    } catch (e) {
      showStatus(n8nStatus, 'Please enter a valid URL', 'error');
      return;
    }
    
    // Save webhook URL
    await chrome.storage.sync.set({ n8nWebhookUrl: webhookUrl });
    showStatus(n8nStatus, 'Webhook URL saved successfully', 'success');
  });
  
  // Resume text handling
  const resumeTextarea = document.getElementById('resume-text');
  const saveResumeBtn = document.getElementById('save-resume');
  const clearResumeBtn = document.getElementById('clear-resume');
  const resumeStatus = document.getElementById('resume-status');
  const resumePreview = document.getElementById('resume-preview');
  
  // Load existing resume if any
  chrome.storage.local.get('resume', (data) => {
    if (data.resume && data.resume.content) {
      resumeTextarea.value = data.resume.content;
      updateResumePreview(data.resume);
    }
  });
  
  saveResumeBtn.addEventListener('click', async () => {
    const resumeText = resumeTextarea.value.trim();
    
    if (!resumeText) {
      showStatus(resumeStatus, 'Please paste your resume text', 'error');
      return;
    }
    
    // Count words to validate it's a real resume
    const wordCount = resumeText.split(/\s+/).length;
    if (wordCount < 50) {
      showStatus(resumeStatus, 'Resume seems too short. Please paste your complete resume.', 'error');
      return;
    }
    
    // Store resume data
    const resumeData = {
      name: 'My Resume',
      content: resumeText,
      uploadDate: new Date().toISOString(),
      wordCount: wordCount
    };
    
    await chrome.storage.local.set({ resume: resumeData });
    
    showStatus(resumeStatus, 'Resume saved successfully!', 'success');
    updateResumePreview(resumeData);
  });
  
  clearResumeBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear your resume?')) {
      resumeTextarea.value = '';
      chrome.storage.local.remove('resume');
      resumePreview.innerHTML = '';
      resumePreview.className = 'resume-preview';
      showStatus(resumeStatus, 'Resume cleared', 'success');
    }
  });
  
  // Settings handling
  const autoAnalyze = document.getElementById('auto-analyze');
  const showOverlay = document.getElementById('show-overlay');
  const formAssist = document.getElementById('form-assist');
  
  [autoAnalyze, showOverlay, formAssist].forEach(checkbox => {
    checkbox.addEventListener('change', saveSettings);
  });
  
  // Clear data handling
  document.getElementById('clear-data').addEventListener('click', async () => {
    if (confirm('Are you sure you want to clear all data?')) {
      await chrome.storage.local.clear();
      await chrome.storage.sync.clear();
      location.reload();
    }
  });
  
  // Load statistics
  loadStatistics();
});

function showStatus(element, message, type) {
  element.textContent = message;
  element.className = `status ${type}`;
  setTimeout(() => {
    element.className = 'status';
  }, 3000);
}

async function loadSettings() {
  const settings = await chrome.storage.sync.get(['apiKey', 'n8nWebhookUrl', 'autoAnalyze', 'showOverlay', 'formAssist']);
  
  if (settings.apiKey) {
    document.getElementById('api-status').textContent = 'API key configured';
    document.getElementById('api-status').className = 'status success';
  }
  
  if (settings.n8nWebhookUrl) {
    document.getElementById('n8n-webhook').value = settings.n8nWebhookUrl;
    document.getElementById('n8n-status').textContent = 'Webhook configured';
    document.getElementById('n8n-status').className = 'status success';
  }
  
  document.getElementById('auto-analyze').checked = settings.autoAnalyze !== false;
  document.getElementById('show-overlay').checked = settings.showOverlay !== false;
  document.getElementById('form-assist').checked = settings.formAssist !== false;
  
  // Check for stored resume
  const resumeData = await chrome.storage.local.get('resume');
  if (resumeData.resume) {
    updateResumePreview(resumeData.resume);
  }
}

async function saveSettings() {
  const settings = {
    autoAnalyze: document.getElementById('auto-analyze').checked,
    showOverlay: document.getElementById('show-overlay').checked,
    formAssist: document.getElementById('form-assist').checked
  };
  
  await chrome.storage.sync.set(settings);
}

function updateResumePreview(resumeData) {
  const preview = document.getElementById('resume-preview');
  const wordCount = resumeData.wordCount || resumeData.content.split(/\s+/).length;
  const uploadDate = new Date(resumeData.uploadDate).toLocaleDateString();
  
  preview.innerHTML = `
    <strong>✅ Resume saved</strong><br>
    <small>${wordCount} words • Last updated: ${uploadDate}</small><br>
    <small style="color: #48bb78;">Ready for job matching analysis</small>
  `;
  preview.className = 'resume-preview active';
}

async function loadStatistics() {
  const stats = await chrome.storage.local.get(['jobsAnalyzed', 'averageMatchRate']);
  
  document.getElementById('jobs-analyzed').textContent = stats.jobsAnalyzed || 0;
  document.getElementById('match-rate').textContent = stats.averageMatchRate ? 
    `${Math.round(stats.averageMatchRate)}%` : '-';
}