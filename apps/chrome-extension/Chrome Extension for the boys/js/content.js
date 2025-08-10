// Content script that runs on job posting pages
let overlayElement = null;
let backdropElement = null;
let floatingButton = null;
let isAnalyzing = false;
let hasAnalyzed = false;
let chatMessages = [];
let currentJobData = null;
let conversationContext = [];
let analysisData = null;
let activeTab = 'overview';

// Initialize when page loads
// Check if chrome.storage is available before initializing
if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
  initializeContentScript();
} else {
  // If Chrome APIs aren't ready, wait for them
  console.log('Waiting for Chrome APIs to be available...');
  setTimeout(() => {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      initializeContentScript();
    } else {
      console.error('Chrome APIs not available');
    }
  }, 100);
}

async function initializeContentScript() {
  try {
    const settings = await chrome.storage.sync.get(['autoAnalyze', 'showOverlay']);
  
  // Detect page type
  const isJobPage = detectJobPage();
  const isApplicationPage = detectApplicationPage();
  
  if (isJobPage || isApplicationPage) {
    // Create floating action button
    createFloatingButton();
    
    if (isApplicationPage) {
      // Show application helper indicator
      showApplicationHelperIndicator();
      
      // If on application page, open chat immediately to help
      if (settings.autoAnalyze !== false) {
        setTimeout(() => {
          startApplicationHelper();
        }, 1500);
      }
    } else {
      // Show job detected indicator
      showJobDetectedIndicator();
      
      if (settings.autoAnalyze !== false) {
        // Wait for page to load then analyze
        setTimeout(() => {
          analyzeJobPosting();
        }, 2000);
      }
    }
  }
  
  // Listen for manual analysis requests
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'analyzeJob') {
        analyzeJobPosting();
        sendResponse({ status: 'analyzing' });
      }
    });
  }
  
  // Monitor for form fields - especially important for ATS
  observeFormFields();
  } catch (error) {
    console.error('Error initializing content script:', error);
  }
}

function showApplicationHelperIndicator() {
  const indicator = document.createElement('div');
  indicator.className = 'job-assistant-indicator application-helper';
  indicator.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M9 11H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2zm2-7h-1V2h-2v2H8V2H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11z"/>
    </svg>
    <span>Application helper ready! Click the assistant button for help.</span>
  `;
  
  document.body.appendChild(indicator);
  
  // Keep it visible longer for application pages
  setTimeout(() => {
    indicator.style.opacity = '0';
    setTimeout(() => indicator.remove(), 300);
  }, 5000);
}

async function startApplicationHelper() {
  // Extract any job data from the application page
  currentJobData = extractJobData();
  
  // Get stored resume
  const resumeData = await chrome.storage.local.get('resume');
  if (!resumeData.resume) {
    await showChatInterface();
    addMessage('assistant', 'I see you\'re on an application page! I can help you fill out this application. First, please upload your resume in the extension popup so I can provide personalized assistance.');
    return;
  }
  
  // Initialize conversation for application help
  conversationContext = [{
    role: 'system',
    content: `You are a helpful job application assistant. The user is on an application form page. 
    
Current URL: ${window.location.href}
Page Title: ${document.title}

User's Resume: ${resumeData.resume.content}

Help the user fill out this application form. Provide specific suggestions for form fields, help write cover letters, and answer any questions about the application process. Be proactive in offering help.

When responding, use markdown formatting for better readability:
- Use **bold** for emphasis and important points
- Use bullet points or numbered lists for multiple items
- Use \`inline code\` for specific terms or values
- Use headers (##) to organize longer responses
- Use *italics* for subtle emphasis or notes`
  }];
  
  // Show chat interface
  await showChatInterface();
  
  // Send initial helper message
  addMessage('assistant', `I'm here to help you with this application! I can:

• Suggest answers for form fields
• Help write your cover letter
• Tailor your responses to the role
• Review your application before submitting

What would you like help with first?`);
}

function detectJobPage() {
  const url = window.location.href;
  const pageText = document.body.innerText.toLowerCase();
  
  // ATS-specific patterns
  const atsPatterns = [
    // Greenhouse
    /greenhouse\.io/,
    /boards\.greenhouse\.io/,
    // Lever
    /lever\.co/,
    /jobs\.lever\.co/,
    // Ashby
    /ashbyhq\.com/,
    /jobs\.ashbyhq\.com/,
    // Workday
    /workday\.com/,
    /myworkdayjobs\.com/,
    // Other ATS systems
    /bamboohr\.com.*job/,
    /icims\.com/,
    /taleo\.net/,
    /successfactors\.com/,
    /smartrecruiters\.com/,
    /jazz\.co/,
    /breezy\.hr/,
    /workable\.com/,
    /jobvite\.com/,
    /ultipro\.com/,
    /paylocity\.com/,
    /newton\.co/,
    /fountain\.com/,
    // Generic patterns
    /careers\./,
    /jobs\./,
    /apply\./,
    /\/careers\//,
    /\/jobs\//,
    /\/job\//,
    /\/position\//,
    /\/opening\//,
    /\/application\//
  ];
  
  // Job board patterns
  const jobBoardPatterns = [
    /linkedin\.com\/jobs\/view/,
    /indeed\.com\/viewjob/,
    /glassdoor\.com\/job-listing/,
    /monster\.com\/job-openings/,
    /ziprecruiter\.com\/jobs/,
    /angel\.co\/.*\/jobs/
  ];
  
  // Check if it's an ATS or job board URL
  const isAtsUrl = atsPatterns.some(pattern => pattern.test(url));
  const isJobBoardUrl = jobBoardPatterns.some(pattern => pattern.test(url));
  
  // Enhanced keyword detection for ATS pages
  const atsKeywords = [
    'submit application',
    'apply for this job',
    'application form',
    'candidate information',
    'work experience',
    'education history',
    'cover letter',
    'resume/cv',
    'upload resume',
    'attach resume'
  ];
  
  const jobKeywords = [
    'job description',
    'requirements',
    'qualifications',
    'apply now',
    'responsibilities',
    'what you\'ll do',
    'what we\'re looking for',
    'about the role',
    'position overview'
  ];
  
  const hasAtsContent = atsKeywords.some(keyword => pageText.includes(keyword));
  const hasJobContent = jobKeywords.some(keyword => pageText.includes(keyword));
  
  // Check for form elements that indicate application page
  const hasApplicationForm = document.querySelector('form[id*="application"], form[class*="application"], form[action*="submit"], input[name*="resume"], input[name*="cover"], textarea[name*="cover"]') !== null;
  
  return isAtsUrl || isJobBoardUrl || hasAtsContent || hasJobContent || hasApplicationForm;
}

function detectApplicationPage() {
  const url = window.location.href;
  const pageText = document.body.innerText.toLowerCase();
  
  // Check for application-specific indicators
  const applicationIndicators = [
    // URL patterns
    /\/apply\//,
    /\/application\//,
    /\/submit/,
    // Form elements
    document.querySelector('input[type="file"][name*="resume"]'),
    document.querySelector('textarea[name*="cover"]'),
    document.querySelector('form[id*="application"]'),
    // Text content
    pageText.includes('submit application'),
    pageText.includes('upload your resume'),
    pageText.includes('attach your cv')
  ];
  
  return applicationIndicators.some(indicator => !!indicator);
}

function createFloatingButton() {
  floatingButton = document.createElement('div');
  floatingButton.className = 'job-assistant-fab';
  floatingButton.innerHTML = `
    <div class="fab-icon">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M21 21l-6-6m6 6l-3-3m-4.5-1.5a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z"/>
      </svg>
    </div>
    <div class="fab-tooltip">Analyze Job Match</div>
  `;
  
  floatingButton.addEventListener('click', async () => {
    if (!isAnalyzing) {
      if (hasAnalyzed && overlayElement) {
        // If already analyzed and chat is open, just focus it
        const chatInput = overlayElement.querySelector('.chat-input');
        if (chatInput) chatInput.focus();
      } else if (hasAnalyzed && !overlayElement) {
        // If analyzed but chat was closed, reopen it
        await showChatInterface();
        updateAnalysisPanel();
      } else {
        // First time analyzing
        analyzeJobPosting();
      }
    }
  });
  
  document.body.appendChild(floatingButton);
}

function showJobDetectedIndicator() {
  const indicator = document.createElement('div');
  indicator.className = 'job-assistant-indicator';
  indicator.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M9 11H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2zm2-7h-1V2h-2v2H8V2H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11z"/>
    </svg>
    <span>Job posting detected</span>
  `;
  
  document.body.appendChild(indicator);
  
  // Fade out after 3 seconds
  setTimeout(() => {
    indicator.style.opacity = '0';
    setTimeout(() => indicator.remove(), 300);
  }, 3000);
}

async function analyzeJobPosting() {
  if (isAnalyzing) return;
  isAnalyzing = true;
  hasAnalyzed = true;
  
  // Extract job posting data first
  console.log('Extracting job data...');
  currentJobData = extractJobData();
  
  if (!currentJobData.title && !currentJobData.description) {
    console.log('No job posting found on this page');
    await showChatInterface();
    addMessage('assistant', 'I couldn\'t find a job posting on this page. Could you navigate to a job listing and try again?');
    isAnalyzing = false;
    return;
  }
  
  // Get stored resume
  const resumeData = await chrome.storage.local.get('resume');
  if (!resumeData.resume) {
    await showChatInterface();
    addMessage('assistant', 'I need your resume to analyze this job posting. Please upload your resume in the extension popup first.');
    isAnalyzing = false;
    return;
  }
  
  // Store resume in context
  conversationContext = [{
    role: 'system',
    content: `You are a helpful job application assistant. The user is viewing a job posting for: ${currentJobData.title} at ${currentJobData.company}. 
    
Job Description: ${currentJobData.description}

User's Resume: ${resumeData.resume.content}

Provide personalized advice about this job opportunity. Be conversational and helpful.

When responding, use markdown formatting for better readability:
- Use **bold** for emphasis and important points
- Use bullet points or numbered lists for multiple items
- Use \`inline code\` for specific terms or values
- Use headers (##) to organize longer responses
- Use *italics* for subtle emphasis or notes`
  }];
  
  // Show loading state first
  await showChatInterface(true);
  
  try {
    // Send to background script for initial analysis
    const response = await chrome.runtime.sendMessage({
      action: 'analyzeJobMatch',
      jobData: currentJobData,
      resume: resumeData.resume.content
    });
    
    if (response.error) {
      throw new Error(response.error);
    }
    
    // Store analysis data
    analysisData = response;
    
    // Update UI with analysis
    await showChatInterface(false);
    updateAnalysisPanel();
    
    // Add initial message to chat
    addMessage('assistant', `## Analysis Complete! 🎯

I've completed a comprehensive analysis of the **${currentJobData.title}** position at **${currentJobData.company}**.

### Match Results
- **Overall Score:** \`${response.matchScore}%\`
- **Recommendation:** ***${response.recommendation}***

### Summary
${response.detailedAnalysis || `Based on my analysis, you're a ${response.matchScore >= 70 ? '**strong**' : response.matchScore >= 50 ? '**moderate**' : '**potential**'} candidate for this role.`}

### Key Highlights
- ✅ You have **${response.keyPoints?.length || 0} matching strengths**
- 📌 **${response.missingSkills?.length || 0} areas** could be strengthened  
- 💡 I've identified **${response.suggestions?.length || 0} specific tips** for your application

---

💬 *Explore the tabs on the left for detailed insights, or ask me anything about this role, the company, or how to strengthen your application!*`);
    
  } catch (error) {
    console.error('Analysis error:', error);
    await showChatInterface(false);
    addMessage('assistant', `I encountered an error analyzing this job posting: ${error.message}. Please try again or check your settings.`);
  }
  
  isAnalyzing = false;
}

async function initializeConversationContext() {
  try {
    // Extract basic job data if not already done
    if (!currentJobData || !currentJobData.title) {
      currentJobData = extractJobData();
    }
    
    // Get resume data
    const resumeData = await chrome.storage.local.get('resume');
    const resumeContent = resumeData.resume?.content || 'No resume uploaded yet.';
    
    // Initialize conversation context
    conversationContext = [{
      role: 'system',
      content: `You are a helpful job application assistant. ${currentJobData?.title ? `The user is viewing a job posting for: ${currentJobData.title} at ${currentJobData.company || 'a company'}.` : 'The user is browsing job postings.'}
      
${currentJobData?.description ? `Job Description: ${currentJobData.description}` : ''}

User's Resume: ${resumeContent}

Provide helpful advice about job applications. Be conversational and supportive.

When responding, use markdown formatting for better readability:
- Use **bold** for emphasis and important points
- Use bullet points or numbered lists for multiple items
- Use \`inline code\` for specific terms or values
- Use headers (##) to organize longer responses
- Use *italics* for subtle emphasis or notes`
    }];
  } catch (error) {
    console.error('Error initializing conversation context:', error);
    // Provide a basic context as fallback
    conversationContext = [{
      role: 'system',
      content: 'You are a helpful job application assistant. Help the user with their job search and application questions. Use markdown formatting for better readability.'
    }];
  }
}

async function showChatInterface(loading = false) {
  // Ensure conversation context is initialized
  if (!conversationContext || conversationContext.length === 0) {
    await initializeConversationContext();
  }
  
  // Remove existing overlay
  if (overlayElement) {
    overlayElement.remove();
  }
  if (backdropElement) {
    backdropElement.remove();
  }
  
  // Create backdrop
  backdropElement = document.createElement('div');
  backdropElement.className = 'job-assistant-backdrop';
  document.body.appendChild(backdropElement);
  
  // Create main overlay
  overlayElement = document.createElement('div');
  overlayElement.className = 'job-assistant-overlay';
  overlayElement.innerHTML = createDashboardInterface(loading);
  
  // Add all event listeners
  setupEventListeners();
  
  document.body.appendChild(overlayElement);
  
  // Focus chat input if not loading
  if (!loading) {
    const chatInput = overlayElement.querySelector('.chat-input');
    if (chatInput) chatInput.focus();
  }
}

function setupEventListeners() {
  // Close button
  const closeBtn = overlayElement.querySelector('.close-btn');
  const closeOverlay = () => {
    overlayElement.remove();
    backdropElement.remove();
    overlayElement = null;
    backdropElement = null;
    // Restore focus to the floating button
    floatingButton?.focus();
  };
  
  closeBtn.addEventListener('click', closeOverlay);
  
  // Escape key handling
  const handleEscapeKey = (e) => {
    if (e.key === 'Escape' && overlayElement) {
      closeOverlay();
      document.removeEventListener('keydown', handleEscapeKey);
    }
  };
  document.addEventListener('keydown', handleEscapeKey);
  
  // Focus trap
  const focusableElements = overlayElement.querySelectorAll(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
  );
  const firstFocusable = focusableElements[0];
  const lastFocusable = focusableElements[focusableElements.length - 1];
  
  // Focus first element
  setTimeout(() => firstFocusable?.focus(), 100);
  
  // Trap focus within overlay
  overlayElement.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      if (e.shiftKey) {
        if (document.activeElement === firstFocusable) {
          e.preventDefault();
          lastFocusable.focus();
        }
      } else {
        if (document.activeElement === lastFocusable) {
          e.preventDefault();
          firstFocusable.focus();
        }
      }
    }
  });
  
  // Tab switching with keyboard support
  overlayElement.querySelectorAll('.tab-button').forEach((btn, index) => {
    btn.setAttribute('role', 'tab');
    btn.setAttribute('tabindex', index === 0 ? '0' : '-1');
    btn.setAttribute('aria-selected', btn.classList.contains('active'));
    btn.setAttribute('aria-controls', `tabpanel-${btn.dataset.tab}`);
    
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    
    // Keyboard navigation
    btn.addEventListener('keydown', (e) => {
      const tabs = Array.from(overlayElement.querySelectorAll('.tab-button'));
      const currentIndex = tabs.indexOf(btn);
      let nextIndex;
      
      switch(e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          nextIndex = currentIndex > 0 ? currentIndex - 1 : tabs.length - 1;
          tabs[nextIndex].focus();
          tabs[nextIndex].click();
          break;
        case 'ArrowRight':
          e.preventDefault();
          nextIndex = currentIndex < tabs.length - 1 ? currentIndex + 1 : 0;
          tabs[nextIndex].focus();
          tabs[nextIndex].click();
          break;
        case 'Home':
          e.preventDefault();
          tabs[0].focus();
          tabs[0].click();
          break;
        case 'End':
          e.preventDefault();
          tabs[tabs.length - 1].focus();
          tabs[tabs.length - 1].click();
          break;
      }
    });
  });
  
  // Chat functionality
  const sendBtn = overlayElement.querySelector('.send-button');
  const chatInput = overlayElement.querySelector('.chat-input');
  
  if (sendBtn && chatInput) {
    sendBtn.addEventListener('click', () => handleSendMessage());
    
    chatInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendMessage();
      }
    });
    
    // Auto-resize textarea
    chatInput.addEventListener('input', () => {
      chatInput.style.height = 'auto';
      chatInput.style.height = Math.min(chatInput.scrollHeight, 100) + 'px';
    });
  }
  
  // Quick action buttons (including those in action buttons)
  overlayElement.querySelectorAll('.quick-action, .action-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.question) {
        const chatInput = overlayElement.querySelector('.chat-input');
        if (chatInput) {
          chatInput.value = btn.dataset.question;
          handleSendMessage();
        }
      }
    });
  });
  
  // Copy buttons
  overlayElement.querySelectorAll('.copy-button').forEach(btn => {
    btn.setAttribute('data-tooltip', 'Copy');
    btn.addEventListener('click', async (e) => {
      const button = e.currentTarget;
      const text = button.closest('.strength-item, .weakness-item, .tip-item')?.textContent.trim() || '';
      
      try {
        await navigator.clipboard.writeText(text);
        button.innerHTML = '✓';
        button.classList.add('success');
        button.setAttribute('data-tooltip', 'Copied!');
        
        setTimeout(() => {
          button.innerHTML = '📋';
          button.classList.remove('success');
          button.setAttribute('data-tooltip', 'Copy');
        }, 2000);
      } catch (err) {
        console.error('Failed to copy:', err);
        button.setAttribute('data-tooltip', 'Failed to copy');
      }
    });
  });
  
  // Export button
  const exportBtn = overlayElement.querySelector('.export-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => exportAnalysis());
  }
  
  // Generate Resume button
  const generateResumeBtn = overlayElement.querySelector('#generate-resume-btn');
  if (generateResumeBtn) {
    generateResumeBtn.addEventListener('click', () => showResumeGenerationModal());
  }
  
  // Notes auto-save
  const notesTextarea = overlayElement.querySelector('.notes-textarea');
  if (notesTextarea) {
    notesTextarea.addEventListener('input', debounce(() => {
      saveNotes(notesTextarea.value);
    }, 1000));
  }
  
  // Scroll to bottom button
  const scrollButton = overlayElement.querySelector('.scroll-to-bottom');
  if (scrollButton) {
    scrollButton.addEventListener('click', () => {
      const messagesContainer = overlayElement.querySelector('#chat-messages');
      messagesContainer.scrollTo({
        top: messagesContainer.scrollHeight,
        behavior: 'smooth'
      });
    });
  }
  
  // Monitor scroll position
  const messagesContainer = overlayElement.querySelector('#chat-messages');
  if (messagesContainer) {
    messagesContainer.addEventListener('scroll', debounce(() => {
      updateScrollButtonVisibility();
    }, 100));
  }
}

function switchTab(tabName) {
  activeTab = tabName;
  
  // Update tab buttons with ARIA
  overlayElement.querySelectorAll('.tab-button').forEach(btn => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive);
    btn.setAttribute('tabindex', isActive ? '0' : '-1');
  });
  
  // Update tab content with ARIA
  overlayElement.querySelectorAll('.tab-pane').forEach(pane => {
    const isActive = pane.dataset.tab === tabName;
    pane.classList.toggle('active', isActive);
    pane.setAttribute('aria-hidden', !isActive);
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('id', `tabpanel-${pane.dataset.tab}`);
    
    // Lazy load content if not already loaded
    if (isActive && pane.dataset.lazy === 'true') {
      loadTabContent(pane, tabName);
      pane.dataset.lazy = 'false'; // Mark as loaded
    }
  });
  
  // Announce tab change for screen readers
  const announcement = document.createElement('div');
  announcement.setAttribute('role', 'status');
  announcement.setAttribute('aria-live', 'polite');
  announcement.classList.add('sr-only');
  announcement.textContent = `${tabName} tab selected`;
  document.body.appendChild(announcement);
  setTimeout(() => announcement.remove(), 1000);
}

// Lazy load tab content
function loadTabContent(pane, tabName) {
  // Show loading skeleton
  pane.innerHTML = `
    <div class="analysis-card">
      <div class="skeleton skeleton-title"></div>
      <div class="skeleton skeleton-text"></div>
      <div class="skeleton skeleton-text"></div>
    </div>
  `;
  
  // Load actual content with a small delay for smoothness
  requestAnimationFrame(() => {
    switch(tabName) {
      case 'strengths':
        pane.innerHTML = createStrengthsTabContent();
        break;
      case 'gaps':
        pane.innerHTML = createGapsTabContent();
        break;
      case 'tips':
        pane.innerHTML = createTipsTabContent();
        break;
      case 'notes':
        pane.innerHTML = createNotesTabContent();
        initializeNotesTab(pane);
        break;
    }
    
    // Add event listeners for copy buttons in the newly loaded content
    pane.querySelectorAll('.copy-button').forEach(btn => {
      btn.addEventListener('click', handleCopyButton);
    });
  });
}

// Handle copy button clicks
async function handleCopyButton(e) {
  const button = e.currentTarget;
  const text = button.closest('.strength-item, .weakness-item, .tip-item')?.textContent.trim() || '';
  
  try {
    await navigator.clipboard.writeText(text);
    button.innerHTML = '✓';
    button.classList.add('success-animation');
    button.setAttribute('aria-label', 'Copied!');
    
    // Create floating tooltip
    const tooltip = document.createElement('div');
    tooltip.className = 'copy-tooltip';
    tooltip.textContent = 'Copied!';
    button.appendChild(tooltip);
    
    setTimeout(() => {
      button.innerHTML = '📋';
      button.classList.remove('success-animation');
      button.setAttribute('aria-label', button.getAttribute('aria-label').replace('Copied!', 'Copy'));
      tooltip.remove();
    }, 2000);
  } catch (err) {
    console.error('Failed to copy:', err);
    button.classList.add('error-animation');
    setTimeout(() => button.classList.remove('error-animation'), 1000);
  }
}

// Initialize notes tab functionality
function initializeNotesTab(pane) {
  const textarea = pane.querySelector('.notes-textarea');
  if (!textarea) return;
  
  // Load saved notes
  const savedNotes = localStorage.getItem(`job-notes-${currentJobData?.url || 'default'}`);
  if (savedNotes) {
    textarea.value = savedNotes;
  }
  
  // Auto-save notes with debouncing
  let saveTimeout;
  textarea.addEventListener('input', () => {
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      localStorage.setItem(`job-notes-${currentJobData?.url || 'default'}`, textarea.value);
      
      // Show save indicator
      const saveIndicator = document.createElement('div');
      saveIndicator.className = 'save-indicator';
      saveIndicator.textContent = 'Notes saved';
      textarea.parentElement.appendChild(saveIndicator);
      
      setTimeout(() => saveIndicator.remove(), 2000);
    }, 1000);
  });
}

function createDashboardInterface(loading = false) {
  const jobTitle = currentJobData?.title || 'Job';
  const company = currentJobData?.company || 'Company';
  
  if (loading) {
    return `
      <div class="overlay-header">
        <div class="header-left">
          <div class="header-logo">🎯</div>
          <div class="header-title">
            <h3>Job Application AI Assistant</h3>
          </div>
        </div>
        <div class="header-actions">
          <button class="close-btn header-btn">&times;</button>
        </div>
      </div>
      <div class="loading-container" style="flex: 1; display: flex; align-items: center; justify-content: center;">
        <div style="text-align: center;">
          <div class="loading-spinner" style="width: 80px; height: 80px; margin: 0 auto 20px;"></div>
          <h2 style="color: #4a5568; margin-bottom: 10px;">Analyzing Job Posting...</h2>
          <p style="color: #718096;">Comparing your resume with the ${jobTitle} position at ${company}</p>
        </div>
      </div>
    `;
  }
  
  return `
    <a href="#main-content" class="skip-link">Skip to main content</a>
    <header class="overlay-header" role="banner">
      <div class="header-left">
        <div class="header-logo">🎯</div>
        <div class="header-title">
          <h3>Job Application AI Assistant</h3>
        </div>
        <div class="job-context-badge">${jobTitle} @ ${company}</div>
      </div>
      <div class="header-actions">
        <button class="header-btn export-btn" aria-label="Export analysis to file">
          <span aria-hidden="true">📥</span>
          Export Analysis
        </button>
        <button class="close-btn header-btn" aria-label="Close assistant">&times;</button>
      </div>
    </header>
    
    <main class="overlay-main-content" id="main-content" role="main">
      <!-- Left Panel - Analysis Dashboard -->
      <section class="analysis-panel" aria-label="Job match analysis">
        ${createMatchScoreSection()}
        <nav role="tablist" aria-label="Analysis sections">
          ${createAnalysisTabs()}
        </nav>
        <div class="tab-content" role="region" aria-live="polite">
          ${createTabContent()}
        </div>
      </section>
      
      <!-- Right Panel - Chat -->
      <section class="chat-panel" aria-label="AI Assistant chat">
        <div class="chat-messages" id="chat-messages" role="log" aria-label="Chat messages" aria-live="polite">
          ${chatMessages.map(msg => createMessageHTML(msg)).join('')}
        </div>
        <button class="scroll-to-bottom" title="Scroll to bottom" aria-label="Scroll to bottom of chat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M19 14l-7 7m0 0l-7-7m7 7V3"/>
          </svg>
        </button>
        ${createChatInput()}
      </section>
    </main>
  `;
}

function createMatchScoreSection() {
  if (!analysisData) return '';
  
  const scoreClass = analysisData.matchScore >= 70 ? 'high' : 
                     analysisData.matchScore >= 50 ? 'medium' : 'low';
  
  return `
    <div class="match-score-section">
      <div class="match-score-large">
        <div class="score-circle-large">
          <svg class="score-ring" viewBox="0 0 140 140">
            <circle cx="70" cy="70" r="60" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="12"/>
            <circle cx="70" cy="70" r="60" fill="none" stroke="white" stroke-width="12"
                    stroke-dasharray="${Math.PI * 120}" 
                    stroke-dashoffset="${Math.PI * 120 * (1 - analysisData.matchScore / 100)}"
                    stroke-linecap="round"/>
          </svg>
          <div class="score-value-large">${analysisData.matchScore}%</div>
        </div>
        <div class="score-label-large">Match Score</div>
        <div style="font-size: 16px; opacity: 0.9; margin-top: 10px;">
          ${analysisData.recommendation}
        </div>
      </div>
    </div>
  `;
}

function createAnalysisTabs() {
  return `
    <div class="analysis-tabs">
      <button class="tab-button active" data-tab="overview">
        <span class="tab-icon">📊</span>
        Overview
      </button>
      <button class="tab-button" data-tab="strengths">
        <span class="tab-icon">💪</span>
        Strengths
      </button>
      <button class="tab-button" data-tab="gaps">
        <span class="tab-icon">🎯</span>
        Gaps
      </button>
      <button class="tab-button" data-tab="tips">
        <span class="tab-icon">💡</span>
        Tips
      </button>
      <button class="tab-button" data-tab="notes">
        <span class="tab-icon">📝</span>
        Notes
      </button>
    </div>
  `;
}

function createTabContent() {
  if (!analysisData) return '';
  
  // Only render the active tab initially for better performance
  return `
    <div class="tab-pane active" data-tab="overview" id="tabpanel-overview" role="tabpanel" aria-labelledby="tab-overview">
      ${createOverviewTabContent()}
    </div>
    <div class="tab-pane" data-tab="strengths" id="tabpanel-strengths" role="tabpanel" aria-labelledby="tab-strengths" data-lazy="true"></div>
    <div class="tab-pane" data-tab="gaps" id="tabpanel-gaps" role="tabpanel" aria-labelledby="tab-gaps" data-lazy="true"></div>
    <div class="tab-pane" data-tab="tips" id="tabpanel-tips" role="tabpanel" aria-labelledby="tab-tips" data-lazy="true"></div>
    <div class="tab-pane" data-tab="notes" id="tabpanel-notes" role="tabpanel" aria-labelledby="tab-notes" data-lazy="true"></div>
  `;
}

// Create individual tab content functions for lazy loading
// Helper function to ensure values are strings
function ensureString(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null) {
    if (value.text) return String(value.text);
    if (value.content) return String(value.content);
    if (value.description) return String(value.description);
    return 'Not specified';
  }
  return String(value);
}

function createOverviewTabContent() {
  return `
    <div class="analysis-card">
      <h4>📊 Job Information</h4>
      <div class="job-info-grid">
        <div class="info-item">
          <span class="info-label">Position:</span>
          <span class="info-value">${ensureString(currentJobData?.title) || 'Not specified'}</span>
        </div>
        <div class="info-item">
          <span class="info-label">Company:</span>
          <span class="info-value">${ensureString(currentJobData?.company) || 'Not specified'}</span>
        </div>
        <div class="info-item">
          <span class="info-label">Location:</span>
          <span class="info-value">${ensureString(currentJobData?.location) || 'Not specified'}</span>
        </div>
        <div class="info-item">
          <span class="info-label">Type:</span>
          <span class="info-value">${ensureString(currentJobData?.jobType) || 'Not specified'}</span>
        </div>
        <div class="info-item">
          <span class="info-label">Experience:</span>
          <span class="info-value">${ensureString(currentJobData?.experienceLevel) || 'Not specified'}</span>
        </div>
        <div class="info-item">
          <span class="info-label">Salary:</span>
          <span class="info-value">${ensureString(analysisData.salaryExpectation || currentJobData?.salary) || 'Not specified'}</span>
        </div>
      </div>
    </div>
      
    <div class="analysis-card">
      <h4>📈 Detailed Analysis</h4>
      <p style="line-height: 1.8; color: #4a5568; white-space: pre-wrap;">
        ${analysisData.detailedAnalysis || `You're a <strong>${analysisData.matchScore >= 70 ? 'strong' : analysisData.matchScore >= 50 ? 'moderate' : 'potential'}</strong> match for this ${currentJobData?.title || 'position'}. ${analysisData.matchScore >= 70 ? 'Your experience aligns well with the requirements.' : analysisData.matchScore >= 50 ? 'You have several matching qualifications with some areas to address.' : 'Consider highlighting transferable skills and addressing the gaps.'}`}
      </p>
    </div>
    
    <div class="analysis-card">
      <h4>🏢 Company Insights</h4>
      <p style="line-height: 1.6; color: #4a5568;">
        ${analysisData.companyInsights || 'No specific company insights available at this time.'}
      </p>
    </div>
    
    <div class="analysis-card">
      <h4>🎯 Top Matching Strengths</h4>
      ${(analysisData.keyPoints?.slice(0, 3) || []).map((point, index) => `
        <div class="strength-item">
          <span class="item-icon">✅</span>
          <span class="item-number">${index + 1}.</span>
          ${ensureString(point)}
          <button class="copy-button" aria-label="Copy strength ${index + 1}">📋</button>
        </div>
      `).join('')}
    </div>
    
    <div class="analysis-card">
      <h4>⚡ Quick Actions</h4>
      <div class="action-buttons">
        <button class="action-btn action-btn-primary" id="generate-resume-btn">
          <span>🚀</span>
          Generate Resume
        </button>
        <button class="action-btn action-btn-secondary quick-action" data-question="Help me tailor my resume for this ${currentJobData?.title || 'position'}">
          <span>📄</span>
          Tailor Tips
        </button>
        <button class="action-btn action-btn-secondary quick-action" data-question="Write a cover letter for this ${currentJobData?.title || 'position'} at ${currentJobData?.company || 'this company'}">
          <span>✉️</span>
          Cover Letter
        </button>
      </div>
    </div>
  `;
}

function createStrengthsTabContent() {
  return `
    <div class="analysis-card">
      <h4>💪 Your Matching Strengths</h4>
      <p class="section-intro">These are the key areas where your experience and skills align well with the job requirements:</p>
      ${(analysisData.keyPoints || []).map((point, index) => `
        <div class="strength-item detailed">
          <span class="item-icon">✅</span>
          <span class="item-number">${index + 1}.</span>
          <div class="item-content">
            <div class="item-text">${ensureString(point)}</div>
          </div>
          <button class="copy-button" aria-label="Copy strength ${index + 1}">📋</button>
        </div>
      `).join('')}
    </div>
    
    ${currentJobData?.requirements?.length > 0 ? `
    <div class="analysis-card">
      <h4>📋 Job Requirements</h4>
      <p class="section-intro">Original requirements from the job posting:</p>
      <ul class="requirements-list">
        ${currentJobData.requirements.map(req => `<li>${ensureString(req)}</li>`).join('')}
      </ul>
    </div>
    ` : ''}
  `;
}

function createGapsTabContent() {
  return `
    <div class="analysis-card">
      <h4>🎯 Areas to Address</h4>
      <p class="section-intro">These skills or experiences were mentioned in the job posting but may need strengthening in your application:</p>
      ${(analysisData.missingSkills || []).map((skill, index) => `
        <div class="weakness-item detailed">
          <span class="item-icon">📌</span>
          <span class="item-number">${index + 1}.</span>
          <div class="item-content">
            <div class="item-text">${ensureString(skill)}</div>
          </div>
          <button class="copy-button" aria-label="Copy gap ${index + 1}">📋</button>
        </div>
      `).join('')}
    </div>
    
    <div class="analysis-card">
      <h4>📚 How to Bridge the Gaps</h4>
      <div class="tips-list">
        <div class="tip-item">
          <span class="tip-icon">1️⃣</span>
          <strong>Highlight Transferable Skills:</strong> Focus on similar technologies or experiences that demonstrate your ability to learn quickly.
        </div>
        <div class="tip-item">
          <span class="tip-icon">2️⃣</span>
          <strong>Show Learning Initiative:</strong> Mention any courses, certifications, or self-study in these areas.
        </div>
        <div class="tip-item">
          <span class="tip-icon">3️⃣</span>
          <strong>Emphasize Adaptability:</strong> Provide examples of quickly mastering new skills in previous roles.
        </div>
        <div class="tip-item">
          <span class="tip-icon">4️⃣</span>
          <strong>Address in Cover Letter:</strong> Acknowledge gaps honestly while expressing enthusiasm to grow in these areas.
        </div>
      </div>
    </div>
  `;
}

function createTipsTabContent() {
  return `
    <div class="analysis-card">
      <h4>💡 Personalized Application Strategy</h4>
      <p class="section-intro">Follow these specific recommendations to maximize your chances:</p>
      ${(analysisData.suggestions || []).map((tip, index) => `
        <div class="tip-item detailed">
          <span class="item-icon">💡</span>
          <span class="item-number">${index + 1}.</span>
          <div class="item-content">
            <div class="item-text">${ensureString(tip)}</div>
          </div>
          <button class="copy-button" aria-label="Copy tip ${index + 1}">📋</button>
        </div>
      `).join('')}
    </div>
    
    ${currentJobData?.skills?.length > 0 ? `
    <div class="analysis-card">
      <h4>🔧 Key Skills to Highlight</h4>
      <div class="skills-grid">
        ${currentJobData.skills.map(skill => `
          <span class="skill-tag">${ensureString(skill)}</span>
        `).join('')}
      </div>
    </div>
    ` : ''}
    
    ${currentJobData?.benefits?.length > 0 ? `
    <div class="analysis-card">
      <h4>🎁 Company Benefits</h4>
      <ul class="benefits-list">
        ${currentJobData.benefits.map(benefit => `<li>${ensureString(benefit)}</li>`).join('')}
      </ul>
    </div>
    ` : ''}
  `;
}

function createNotesTabContent() {
  return `
    <div class="notes-section">
      <h4>📝 Your Notes</h4>
      <textarea class="notes-textarea" placeholder="Add your thoughts, ideas, or reminders about this job application..." aria-label="Personal notes about this job"></textarea>
    </div>
  `;
}

function createChatInput() {
  const isApplicationPage = detectApplicationPage();
  
  // Different quick actions for application pages
  const quickActions = isApplicationPage ? [
    { text: 'Cover Letter', question: 'Help me write a cover letter for this position' },
    { text: 'Why This Role', question: 'Help me answer "Why are you interested in this role?"' },
    { text: 'Field Help', question: 'What should I write in this field?' },
    { text: 'Review App', question: 'Can you review my application before I submit?' }
  ] : [
    { text: 'Key Requirements', question: 'What are the key requirements for this role?' },
    { text: 'Resume Tips', question: 'How can I tailor my resume for this position?' },
    { text: 'Interview Prep', question: 'What questions should I prepare for the interview?' },
    { text: 'Salary Info', question: 'What\'s the typical salary range for this role?' }
  ];
  
  return `
    <div class="chat-input-container">
      <div class="quick-actions" role="group" aria-label="Quick action suggestions">
        ${quickActions.map(action => 
          `<button class="quick-action" data-question="${action.question}" aria-label="${action.text} - ${action.question}">${action.text}</button>`
        ).join('')}
      </div>
      <div class="chat-input-wrapper">
        <textarea 
          class="chat-input" 
          placeholder="${isApplicationPage ? 'Ask for help with any part of this application...' : 'Ask me anything about this job...'}" 
          rows="1"
          aria-label="Chat message input"
          aria-describedby="chat-instructions"
        ></textarea>
        <span id="chat-instructions" class="sr-only">Press Enter to send message, Shift+Enter for new line</span>
        <button class="send-button" aria-label="Send message">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <line x1="22" y1="2" x2="11" y2="13"></line>
            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
          </svg>
        </button>
      </div>
    </div>
  `;
}

function parseMarkdownToHTML(text) {
  // First escape HTML to prevent XSS
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
  
  // Headers
  html = html.replace(/^### (.*$)/gim, '<h3 class="chat-h3">$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2 class="chat-h2">$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1 class="chat-h1">$1</h1>');
  
  // Bold
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/__(.+?)__/g, '<strong>$1</strong>');
  
  // Italic
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  html = html.replace(/_(.+?)_/g, '<em>$1</em>');
  
  // Code blocks
  html = html.replace(/```(.*?)\n([\s\S]*?)```/g, '<pre class="code-block"><code class="language-$1">$2</code></pre>');
  
  // Inline code
  html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  
  // Lists
  html = html.replace(/^\* (.+)$/gim, '<li class="bullet-item">$1</li>');
  html = html.replace(/^- (.+)$/gim, '<li class="bullet-item">$1</li>');
  html = html.replace(/^\d+\. (.+)$/gim, '<li class="numbered-item">$1</li>');
  
  // Wrap consecutive list items
  html = html.replace(/(<li class="bullet-item">.*<\/li>\n?)+/g, function(match) {
    return '<ul class="chat-list">' + match + '</ul>';
  });
  html = html.replace(/(<li class="numbered-item">.*<\/li>\n?)+/g, function(match) {
    return '<ol class="chat-list">' + match + '</ol>';
  });
  
  // Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" class="chat-link">$1</a>');
  
  // Line breaks - single spacing
  html = html.replace(/\n\n+/g, '</p><p>'); // Multiple line breaks become paragraph breaks
  html = html.replace(/\n/g, '<br>'); // Single line breaks stay as line breaks
  
  // Wrap in paragraphs
  html = '<p>' + html + '</p>';
  
  // Clean up empty paragraphs
  html = html.replace(/<p><\/p>/g, '');
  html = html.replace(/<p>(<h[1-3]|<ul|<ol|<pre)/g, '$1');
  html = html.replace(/(<\/h[1-3]>|<\/ul>|<\/ol>|<\/pre>)<\/p>/g, '$1');
  
  return html;
}

function createMessageHTML(message) {
  const time = new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  
  // Use markdown parsing for assistant messages, plain text for user messages
  const formattedContent = message.role === 'assistant' 
    ? parseMarkdownToHTML(message.content)
    : message.content
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
        .replace(/\n/g, '<br>');
    
  return `
    <div class="message ${message.role}">
      <div class="message-avatar">${message.role === 'user' ? 'U' : 'AI'}</div>
      <div>
        <div class="message-content">${formattedContent}</div>
        <div class="message-time">${time}</div>
      </div>
    </div>
  `;
}

function addMessage(role, content) {
  const message = {
    role,
    content,
    timestamp: Date.now()
  };
  
  chatMessages.push(message);
  
  // Limit chat messages in memory for performance
  if (chatMessages.length > 100) {
    chatMessages = chatMessages.slice(-100);
  }
  
  if (overlayElement) {
    const messagesContainer = overlayElement.querySelector('#chat-messages');
    
    // Use requestAnimationFrame for smooth rendering
    requestAnimationFrame(() => {
      const messageHTML = createMessageHTML(message);
      messagesContainer.insertAdjacentHTML('beforeend', messageHTML);
      
      // Smooth scroll to bottom with a slight delay for animation
      setTimeout(() => {
        messagesContainer.scrollTo({
          top: messagesContainer.scrollHeight,
          behavior: 'smooth'
        });
      }, 100);
      
      // Update scroll button visibility
      updateScrollButtonVisibility();
    });
  }
  
  return message;
}

function updateScrollButtonVisibility() {
  const messagesContainer = overlayElement?.querySelector('#chat-messages');
  const scrollButton = overlayElement?.querySelector('.scroll-to-bottom');
  
  if (!messagesContainer || !scrollButton) return;
  
  const isScrolledUp = messagesContainer.scrollHeight - messagesContainer.scrollTop - messagesContainer.clientHeight > 100;
  
  if (isScrolledUp) {
    scrollButton.classList.add('visible');
  } else {
    scrollButton.classList.remove('visible');
  }
}

function showTypingIndicator() {
  const messagesContainer = overlayElement.querySelector('#chat-messages');
  const typingHTML = `
    <div class="message assistant typing-message">
      <div class="message-avatar">AI</div>
      <div class="typing-indicator">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    </div>
  `;
  
  // Use requestAnimationFrame for smooth rendering
  requestAnimationFrame(() => {
    messagesContainer.insertAdjacentHTML('beforeend', typingHTML);
    
    // Smooth scroll to show typing indicator
    setTimeout(() => {
      messagesContainer.scrollTo({
        top: messagesContainer.scrollHeight,
        behavior: 'smooth'
      });
    }, 50);
  });
}

function removeTypingIndicator() {
  const typingMessage = overlayElement.querySelector('.typing-message');
  if (typingMessage) {
    typingMessage.remove();
  }
}

async function handleSendMessage() {
  const chatInput = overlayElement.querySelector('.chat-input');
  const message = chatInput.value.trim();
  
  if (!message) return;
  
  // Clear input
  chatInput.value = '';
  
  // Send message
  await sendMessage(message);
}

async function sendMessage(message) {
  // Add user message
  addMessage('user', message);
  
  // Disable send button and input while processing
  const sendButton = overlayElement.querySelector('.send-button');
  const chatInput = overlayElement.querySelector('.chat-input');
  if (sendButton) {
    sendButton.disabled = true;
    sendButton.classList.add('loading');
  }
  if (chatInput) {
    chatInput.disabled = true;
    chatInput.placeholder = 'AI is thinking...';
  }
  
  // Show typing indicator
  showTypingIndicator();
  
  try {
    // Check if Chrome runtime is available
    if (!chrome.runtime || !chrome.runtime.sendMessage) {
      throw new Error('Chrome runtime API not available');
    }
    
    console.log('Sending message to background script:', message);
    
    // Send to background script
    const response = await chrome.runtime.sendMessage({
      action: 'chatWithAssistant',
      message: message,
      context: conversationContext,
      jobData: currentJobData
    });
    
    console.log('Received response from background:', response);
    
    // Remove typing indicator
    removeTypingIndicator();
    
    if (!response) {
      throw new Error('No response received from background script');
    }
    
    if (response.error) {
      addMessage('assistant', `Sorry, I encountered an error: ${response.error}`);
    } else {
      addMessage('assistant', response.content);
      
      // Update conversation context
      conversationContext.push({ role: 'user', content: message });
      conversationContext.push({ role: 'assistant', content: response.content });
      
      // Keep context manageable (last 10 messages)
      if (conversationContext.length > 20) {
        conversationContext = [
          conversationContext[0], // Keep system message
          ...conversationContext.slice(-19)
        ];
      }
    }
    
    // Re-enable send button and input
    if (sendButton) {
      sendButton.disabled = false;
      sendButton.classList.remove('loading');
    }
    if (chatInput) {
      chatInput.disabled = false;
      chatInput.placeholder = 'Ask me anything about this job...';
      chatInput.focus();
    }
  } catch (error) {
    removeTypingIndicator();
    
    // Re-enable send button and input on error
    if (sendButton) {
      sendButton.disabled = false;
      sendButton.classList.remove('loading');
    }
    if (chatInput) {
      chatInput.disabled = false;
      chatInput.placeholder = 'Ask me anything about this job...';
    }
    console.error('Chat error details:', error);
    
    let errorMessage = 'Sorry, I encountered an error. ';
    let errorType = 'general';
    
    if (error.message.includes('API key')) {
      errorMessage += 'Please check that your OpenAI API key is configured in the extension settings.';
      errorType = 'api-key';
    } else if (error.message.includes('Chrome runtime')) {
      errorMessage += 'The extension seems to be having connection issues. Please try reloading the page.';
      errorType = 'connection';
    } else {
      errorMessage += 'Please try again or check the extension settings.';
    }
    
    // Add error message with retry button
    const errorId = Date.now();
    const errorHTML = `
      <div class="message assistant error-msg" data-error-id="${errorId}">
        <div class="message-avatar">AI</div>
        <div>
          <div class="error-message">
            <h4>⚠️ ${errorType === 'api-key' ? 'API Key Error' : errorType === 'connection' ? 'Connection Error' : 'Error'}</h4>
            <p>${errorMessage}</p>
            ${errorType !== 'api-key' ? `<button class="retry-button" data-message="${message}" data-error-id="${errorId}">
              <span class="retry-icon">↻</span> Try Again
            </button>` : ''}
          </div>
          <div class="message-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
        </div>
      </div>
    `;
    
    const messagesContainer = overlayElement.querySelector('#chat-messages');
    messagesContainer.insertAdjacentHTML('beforeend', errorHTML);
    
    // Add retry button listener
    if (errorType !== 'api-key') {
      const retryBtn = messagesContainer.querySelector(`[data-error-id="${errorId}"] .retry-button`);
      retryBtn?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.classList.add('loading');
        btn.innerHTML = '<span class="retry-icon">↻</span> Retrying...';
        
        // Remove error message and retry
        const errorMsg = messagesContainer.querySelector(`[data-error-id="${errorId}"]`);
        errorMsg?.remove();
        
        // Retry sending the message
        await sendMessage(message);
      });
    }
    
    updateScrollButtonVisibility();
  }
  
  // Always re-enable inputs at the end
  finally {
    const sendBtn = overlayElement.querySelector('.send-button');
    const input = overlayElement.querySelector('.chat-input');
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.classList.remove('loading');
    }
    if (input) {
      input.disabled = false;
      const isApplicationPage = detectApplicationPage();
      input.placeholder = isApplicationPage ? 'Ask for help with any part of this application...' : 'Ask me anything about this job...';
    }
  }
}

function updateLoadingStep(stepNumber) {
  const steps = overlayElement?.querySelectorAll('.loading-steps .step');
  if (!steps) return;
  
  steps.forEach((step, index) => {
    if (index < stepNumber) {
      step.classList.add('active');
    } else {
      step.classList.remove('active');
    }
  });
}

function updateFloatingButton(state, score = null) {
  if (!floatingButton) return;
  
  const icon = floatingButton.querySelector('.fab-icon');
  const tooltip = floatingButton.querySelector('.fab-tooltip');
  
  switch (state) {
    case 'loading':
      icon.innerHTML = `
        <div class="fab-spinner"></div>
      `;
      floatingButton.classList.add('loading');
      break;
      
    case 'complete':
      // Show chat icon instead of score
      icon.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
      `;
      floatingButton.classList.remove('loading');
      floatingButton.classList.add('analyzed');
      tooltip.textContent = 'Open Job Chat';
      break;
      
    case 'error':
      icon.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
      `;
      floatingButton.classList.remove('loading');
      floatingButton.classList.add('error');
      break;
      
    default:
      icon.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 21l-6-6m6 6l-3-3m-4.5-1.5a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z"/>
        </svg>
      `;
      floatingButton.className = 'job-assistant-fab';
      tooltip.textContent = 'Analyze Job Match';
  }
}

function extractJobData() {
  const data = {
    url: window.location.href,
    title: '',
    company: '',
    location: '',
    salary: '',
    jobType: '',
    experienceLevel: '',
    description: '',
    requirements: [],
    responsibilities: [],
    skills: [],
    benefits: [],
    qualifications: []
  };
  
  // LinkedIn job extraction
  if (window.location.hostname.includes('linkedin.com')) {
    data.title = document.querySelector('h1')?.textContent?.trim() || '';
    data.company = document.querySelector('.job-details-jobs-unified-top-card__company-name')?.textContent?.trim() || 
                   document.querySelector('[data-tracking-control-name="public_jobs_topcard-org-name"]')?.textContent?.trim() || '';
    data.location = document.querySelector('.job-details-jobs-unified-top-card__bullet')?.textContent?.trim() || '';
    data.jobType = document.querySelector('.job-details-jobs-unified-top-card__job-insight span')?.textContent?.trim() || '';
    
    const descriptionElement = document.querySelector('.jobs-description__content') || 
                               document.querySelector('.description__text') ||
                               document.querySelector('[data-tracking-control-name="public_jobs_show-more-html-btn"]')?.parentElement;
    data.description = descriptionElement?.innerText?.trim() || '';
    
    // Extract sections from description
    const sections = extractSectionsFromDescription(data.description);
    data.requirements = sections.requirements;
    data.responsibilities = sections.responsibilities;
    data.qualifications = sections.qualifications;
    data.benefits = sections.benefits;
  }
  
  // Indeed job extraction
  else if (window.location.hostname.includes('indeed.com')) {
    data.title = document.querySelector('[data-testid="job-title"]')?.textContent?.trim() || 
                 document.querySelector('h1')?.textContent?.trim() || '';
    data.company = document.querySelector('[data-testid="company-name"]')?.textContent?.trim() || '';
    data.description = document.querySelector('#jobDescriptionText')?.textContent?.trim() || '';
  }
  
  // ATS-specific extraction
  else if (window.location.hostname.includes('greenhouse.io') || window.location.hostname.includes('boards.greenhouse.io')) {
    data.title = document.querySelector('.app-title')?.textContent?.trim() || 
                 document.querySelector('h1')?.textContent?.trim() || '';
    data.company = document.querySelector('.company-name')?.textContent?.trim() || '';
    data.description = document.querySelector('.content')?.textContent?.trim() || '';
  }
  
  else if (window.location.hostname.includes('lever.co')) {
    data.title = document.querySelector('.posting-headline h2')?.textContent?.trim() || '';
    data.company = document.querySelector('.posting-headline .posting-categories location')?.textContent?.trim() || '';
    data.description = document.querySelector('.posting-description')?.textContent?.trim() || '';
  }
  
  else if (window.location.hostname.includes('ashbyhq.com')) {
    data.title = document.querySelector('h1')?.textContent?.trim() || '';
    data.company = document.querySelector('[class*="company"]')?.textContent?.trim() || '';
    data.description = document.querySelector('[class*="description"]')?.textContent?.trim() || '';
  }
  
  else if (window.location.hostname.includes('workday.com') || window.location.hostname.includes('myworkdayjobs.com')) {
    data.title = document.querySelector('[data-automation-id="jobTitle"]')?.textContent?.trim() || '';
    data.company = document.querySelector('[data-automation-id="company"]')?.textContent?.trim() || '';
    data.description = document.querySelector('[data-automation-id="jobDescription"]')?.textContent?.trim() || '';
  }
  
  // Generic extraction for other sites
  else {
    // Try to find job title
    const h1Elements = document.querySelectorAll('h1');
    for (const h1 of h1Elements) {
      const text = h1.textContent?.trim();
      if (text && text.length > 10 && text.length < 100) {
        data.title = text;
        break;
      }
    }
    
    // Try to find company name
    const companySelectors = [
      '[class*="company"]', '[id*="company"]',
      '[class*="employer"]', '[id*="employer"]',
      '[class*="organization"]', '[id*="organization"]'
    ];
    for (const selector of companySelectors) {
      const elem = document.querySelector(selector);
      if (elem && elem.textContent?.trim()) {
        data.company = elem.textContent.trim();
        break;
      }
    }
    
    // Try to find job description
    const possibleDescElements = document.querySelectorAll(
      '[class*="description"], [id*="description"], [class*="job-content"], [class*="job-details"], [class*="posting"], .content, .job-description'
    );
    let longestText = '';
    for (const elem of possibleDescElements) {
      const text = elem.textContent?.trim() || '';
      if (text.length > longestText.length && text.length > 100) {
        longestText = text;
      }
    }
    data.description = longestText;
  }
  
  // Extract skills and requirements from description
  if (data.description) {
    // Extract skills more comprehensively
    const skillPatterns = [
      /(?:required |desired |preferred )?(?:skills|technologies|tools|stack|experience with)[:\s]*([\s\S]{0,1000}?)(?=\n\n|requirements|responsibilities|qualifications|$)/gi,
      /(?:proficiency|experience|knowledge|familiarity)\s+(?:in|with|of)[:\s]*([\s\S]{0,500}?)(?=\.|\n|$)/gi,
      /(?:must have|should have)[:\s]*([\s\S]{0,500}?)(?=\.|\n|$)/gi
    ];
    
    let allSkills = [];
    for (const pattern of skillPatterns) {
      const matches = data.description.matchAll(pattern);
      for (const match of matches) {
        if (match[1]) {
          allSkills = allSkills.concat(extractListItems(match[1]));
        }
      }
    }
    
    // Also look for technology keywords
    const techKeywords = extractTechnologyKeywords(data.description);
    allSkills = allSkills.concat(techKeywords);
    
    // Deduplicate and clean
    data.skills = [...new Set(allSkills)].filter(skill => skill.length > 2 && skill.length < 100).slice(0, 20);
    
    // If we didn't find requirements/responsibilities through section extraction, try patterns
    if (data.requirements.length === 0) {
      const reqPattern = /(?:requirements|qualifications|you will need|we're looking for)[:\s]*([\s\S]{0,1500}?)(?=\n\n|responsibilities|$)/gi;
      const reqMatch = reqPattern.exec(data.description);
      if (reqMatch) {
        data.requirements = extractListItems(reqMatch[1]);
      }
    }
    
    if (data.responsibilities.length === 0) {
      const respPattern = /(?:responsibilities|duties|you will|what you'll do)[:\s]*([\s\S]{0,1500}?)(?=\n\n|requirements|qualifications|$)/gi;
      const respMatch = respPattern.exec(data.description);
      if (respMatch) {
        data.responsibilities = extractListItems(respMatch[1]);
      }
    }
  }
  
  // Ensure we have at least some data
  if (!data.title && !data.description) {
    // Last resort - try to get any heading as title
    const headings = document.querySelectorAll('h1, h2');
    for (const h of headings) {
      const text = h.textContent?.trim();
      if (text && text.length > 5 && text.length < 100 && !text.toLowerCase().includes('sign in')) {
        data.title = text;
        break;
      }
    }
    
    // Get the largest text block as description
    const allTextBlocks = document.querySelectorAll('p, div');
    let largestText = '';
    for (const block of allTextBlocks) {
      const text = block.innerText?.trim() || '';
      if (text.length > largestText.length && text.length > 200) {
        largestText = text;
      }
    }
    data.description = largestText;
  }
  
  return data;
}

function extractSectionsFromDescription(description) {
  const sections = {
    requirements: [],
    responsibilities: [],
    qualifications: [],
    benefits: []
  };
  
  if (!description) return sections;
  
  // Split description into lines for processing
  const lines = description.split('\n');
  let currentSection = null;
  let currentContent = [];
  
  const sectionKeywords = {
    requirements: ['requirements', 'required', 'must have', 'minimum qualifications', 'what we need'],
    responsibilities: ['responsibilities', 'duties', 'what you\'ll do', 'your role', 'key responsibilities'],
    qualifications: ['qualifications', 'preferred', 'nice to have', 'bonus points', 'ideal candidate'],
    benefits: ['benefits', 'perks', 'what we offer', 'compensation', 'why join']
  };
  
  for (const line of lines) {
    const lowerLine = line.toLowerCase().trim();
    
    // Check if this line starts a new section
    let newSection = null;
    for (const [section, keywords] of Object.entries(sectionKeywords)) {
      if (keywords.some(keyword => lowerLine.includes(keyword))) {
        newSection = section;
        break;
      }
    }
    
    if (newSection) {
      // Save previous section content
      if (currentSection && currentContent.length > 0) {
        sections[currentSection] = extractListItems(currentContent.join('\n'));
      }
      currentSection = newSection;
      currentContent = [];
    } else if (currentSection && line.trim()) {
      currentContent.push(line);
    }
  }
  
  // Don't forget the last section
  if (currentSection && currentContent.length > 0) {
    sections[currentSection] = extractListItems(currentContent.join('\n'));
  }
  
  return sections;
}

function extractTechnologyKeywords(text) {
  if (!text) return [];
  
  // Common technology keywords to look for
  const techPatterns = [
    // Programming languages
    /\b(JavaScript|TypeScript|Python|Java|C\+\+|C#|Ruby|Go|Rust|Swift|Kotlin|PHP|Scala|R)\b/gi,
    // Frameworks
    /\b(React|Angular|Vue|Node\.js|Express|Django|Flask|Spring|Rails|Laravel|Next\.js|Gatsby)\b/gi,
    // Databases
    /\b(MySQL|PostgreSQL|MongoDB|Redis|Elasticsearch|DynamoDB|Cassandra|Oracle|SQL Server)\b/gi,
    // Cloud/DevOps
    /\b(AWS|Azure|GCP|Google Cloud|Docker|Kubernetes|Jenkins|Terraform|Ansible|CI\/CD)\b/gi,
    // Other tools
    /\b(Git|Linux|REST|GraphQL|Microservices|Agile|Scrum|JIRA|Machine Learning|AI|Data Science)\b/gi
  ];
  
  const found = [];
  for (const pattern of techPatterns) {
    const matches = text.match(pattern) || [];
    found.push(...matches);
  }
  
  return [...new Set(found)]; // Deduplicate
}

function extractListItems(text) {
  const items = [];
  const lines = text.split('\n');
  
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length > 5 && trimmed.length < 200) {
      // Remove bullet points and numbers
      const cleaned = trimmed.replace(/^[\d\-\*\•\·\◦\‣\⁃\▪\▫]+\s*/, '');
      if (cleaned) {
        items.push(cleaned);
      }
    }
  }
  
  return items.slice(0, 20); // Limit to 20 items
}

async function showOverlay(data) {
  const settings = await chrome.storage.sync.get('showOverlay');
  if (settings.showOverlay === false) return;
  
  // Remove existing overlay
  if (overlayElement) {
    overlayElement.remove();
  }
  
  // Create new overlay
  overlayElement = document.createElement('div');
  overlayElement.className = 'job-assistant-overlay';
  overlayElement.innerHTML = createOverlayContent(data);
  
  // Add close button functionality
  overlayElement.querySelector('.close-btn').addEventListener('click', () => {
    overlayElement.remove();
    overlayElement = null;
  });
  
  // Add re-analyze button functionality
  const reanalyzeBtn = overlayElement.querySelector('.btn-reanalyze');
  if (reanalyzeBtn) {
    reanalyzeBtn.addEventListener('click', () => {
      overlayElement.remove();
      overlayElement = null;
      analyzeJobPosting();
    });
  }
  
  // Add save button functionality
  const saveBtn = overlayElement.querySelector('.btn-save');
  if (saveBtn) {
    saveBtn.addEventListener('click', async () => {
      const jobUrl = saveBtn.dataset.jobUrl;
      const analysisData = {
        url: jobUrl,
        date: new Date().toISOString(),
        analysis: data
      };
      
      // Save to storage
      const saved = await chrome.storage.local.get('savedAnalyses');
      const analyses = saved.savedAnalyses || [];
      analyses.push(analysisData);
      await chrome.storage.local.set({ savedAnalyses: analyses });
      
      saveBtn.textContent = 'Saved!';
      saveBtn.disabled = true;
    });
  }
  
  document.body.appendChild(overlayElement);
}

function createOverlayContent(data) {
  let content = `
    <div class="overlay-header ${data.type}">
      <h3>${data.title}</h3>
      <button class="close-btn">&times;</button>
    </div>
    <div class="overlay-content">
  `;
  
  // Loading state
  if (data.type === 'loading') {
    content += `
      <div class="loading-container">
        <div class="loading-spinner"></div>
        <p class="loading-message">${data.message}</p>
        <div class="loading-steps">
          <div class="step active">Extracting job details</div>
          <div class="step">Analyzing requirements</div>
          <div class="step">Matching with your resume</div>
          <div class="step">Generating recommendations</div>
        </div>
      </div>
    `;
  }
  
  // Success state with analysis results
  else if (data.matchScore !== undefined) {
    const scoreClass = data.matchScore >= 70 ? 'high' : data.matchScore >= 50 ? 'medium' : 'low';
    content += `
      <div class="match-score ${scoreClass}">
        <div class="score-circle">
          <span class="score-value">${data.matchScore}%</span>
          <span class="score-label">Match</span>
        </div>
      </div>
      <div class="recommendation">${data.recommendation}</div>
    `;
    
    if (data.keyPoints && data.keyPoints.length > 0) {
      content += `
        <div class="section">
          <h4>Key Strengths</h4>
          <ul class="points-list">
            ${data.keyPoints.map(point => `<li>${point}</li>`).join('')}
          </ul>
        </div>
      `;
    }
    
    if (data.missingSkills && data.missingSkills.length > 0) {
      content += `
        <div class="section">
          <h4>Skills to Highlight or Develop</h4>
          <ul class="points-list missing">
            ${data.missingSkills.map(skill => `<li>${skill}</li>`).join('')}
          </ul>
        </div>
      `;
    }
    
    if (data.suggestions && data.suggestions.length > 0) {
      content += `
        <div class="section">
          <h4>Application Tips</h4>
          <ul class="points-list suggestions">
            ${data.suggestions.map(tip => `<li>${tip}</li>`).join('')}
          </ul>
        </div>
      `;
    }
    
    // Add save/share options
    content += `
      <div class="overlay-actions">
        <button class="btn-small btn-save" data-job-url="${window.location.href}">Save Analysis</button>
        <button class="btn-small btn-reanalyze">Re-analyze</button>
      </div>
    `;
  }
  
  // Error/Warning states
  else if (data.message) {
    content += `<p class="message">${data.message}</p>`;
  }
  
  content += '</div>';
  return content;
}

function observeFormFields() {
  // Monitor for form fields being focused
  document.addEventListener('focusin', async (e) => {
    try {
      const target = e.target;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
        // Check if Chrome APIs are available
        if (!chrome.storage || !chrome.storage.sync) {
          console.error('Chrome storage API not available');
          return;
        }
        
        const settings = await chrome.storage.sync.get('formAssist');
        if (settings.formAssist === false) return;
      
      // Get all field identifiers
      const fieldName = (target.name || '').toLowerCase();
      const fieldId = (target.id || '').toLowerCase();
      const fieldPlaceholder = (target.placeholder || '').toLowerCase();
      const fieldLabel = target.labels?.[0]?.textContent?.toLowerCase() || '';
      const fieldClass = (target.className || '').toLowerCase();
      
      // Combine all identifiers
      const fieldContext = `${fieldName} ${fieldId} ${fieldPlaceholder} ${fieldLabel} ${fieldClass}`;
      
      // Enhanced field detection for ATS systems
      const relevantFields = [
        // Cover letter fields
        'cover', 'letter', 'cover_letter', 'coverletter',
        // Motivation fields
        'why', 'interest', 'motivation', 'passionate', 'excited',
        // Experience fields
        'experience', 'background', 'previous', 'work_history',
        // Skills and qualifications
        'qualification', 'skill', 'expertise', 'competenc',
        // Salary fields
        'salary', 'compensation', 'expected', 'desired',
        // Availability
        'available', 'start_date', 'notice_period',
        // Additional info
        'additional', 'comment', 'note', 'anything_else',
        // Common ATS fields
        'tell_us', 'describe', 'explain', 'summary',
        // Achievement fields
        'achievement', 'accomplishment', 'proud',
        // Diversity fields
        'diversity', 'veteran', 'disability',
        // Reference fields
        'reference', 'referral', 'hear_about'
      ];
      
      // Check if this is a relevant field
      const isRelevantField = relevantFields.some(field => fieldContext.includes(field));
      
      // Also check for generic text areas on application pages
      const isApplicationPage = detectApplicationPage();
      const isLargeTextField = (target.tagName === 'TEXTAREA' || 
                               (target.tagName === 'INPUT' && target.type === 'text' && target.size > 30));
      
      if (isRelevantField || (isApplicationPage && isLargeTextField)) {
        showFormAssistance(target);
      }
    }
    } catch (error) {
      console.error('Error in form field observer:', error);
    }
  });
}

async function showFormAssistance(field) {
  const fieldContext = {
    name: field.name,
    id: field.id,
    placeholder: field.placeholder,
    label: field.labels?.[0]?.textContent || ''
  };
  
  // Get AI suggestion for this field
  const response = await chrome.runtime.sendMessage({
    action: 'getFormSuggestion',
    fieldContext: fieldContext,
    jobContext: extractJobData()
  });
  
  if (response.suggestion) {
    showFieldTooltip(field, response.suggestion);
  }
}

function showFieldTooltip(field, suggestion) {
  // Create tooltip element
  const tooltip = document.createElement('div');
  tooltip.className = 'job-assistant-tooltip';
  tooltip.innerHTML = `
    <div class="tooltip-header">AI Suggestion</div>
    <div class="tooltip-content">${suggestion}</div>
    <button class="tooltip-use">Use this</button>
  `;
  
  // Position tooltip near field
  const rect = field.getBoundingClientRect();
  tooltip.style.top = `${rect.bottom + window.scrollY + 5}px`;
  tooltip.style.left = `${rect.left + window.scrollX}px`;
  
  // Add use button functionality
  tooltip.querySelector('.tooltip-use').addEventListener('click', () => {
    field.value = suggestion;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    tooltip.remove();
  });
  
  // Remove tooltip when field loses focus
  field.addEventListener('blur', () => {
    setTimeout(() => tooltip.remove(), 200);
  }, { once: true });
  
  document.body.appendChild(tooltip);
}

async function updateStatistics(matchScore) {
  try {
    if (!chrome.storage || !chrome.storage.local) {
      console.error('Chrome storage API not available');
      return;
    }
    
    const stats = await chrome.storage.local.get(['jobsAnalyzed', 'totalMatchScore']);
    
    const jobsAnalyzed = (stats.jobsAnalyzed || 0) + 1;
    const totalMatchScore = (stats.totalMatchScore || 0) + matchScore;
    const averageMatchRate = Math.round(totalMatchScore / jobsAnalyzed);
    
    await chrome.storage.local.set({
      jobsAnalyzed: jobsAnalyzed,
      totalMatchScore: totalMatchScore,
      averageMatchRate: averageMatchRate
    });
  } catch (error) {
    console.error('Error updating statistics:', error);
  }
}

function updateAnalysisPanel() {
  if (!overlayElement || !analysisData) return;
  
  // Update match score section
  const scoreSection = overlayElement.querySelector('.match-score-section');
  if (scoreSection) {
    scoreSection.innerHTML = createMatchScoreSection();
  }
  
  // Update tab content
  const tabContent = overlayElement.querySelector('.tab-content');
  if (tabContent) {
    tabContent.innerHTML = createTabContent();
  }
  
  // Re-attach event listeners for new elements
  setupEventListeners();
}

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

async function saveNotes(notes) {
  const jobUrl = window.location.href;
  const notesData = await chrome.storage.local.get('jobNotes') || {};
  notesData.jobNotes = notesData.jobNotes || {};
  notesData.jobNotes[jobUrl] = {
    notes: notes,
    jobTitle: currentJobData?.title,
    company: currentJobData?.company,
    date: new Date().toISOString()
  };
  await chrome.storage.local.set(notesData);
}

async function exportAnalysis() {
  if (!analysisData || !currentJobData) return;
  
  const exportData = {
    job: {
      title: currentJobData.title,
      company: currentJobData.company,
      url: window.location.href,
      description: currentJobData.description
    },
    analysis: {
      matchScore: analysisData.matchScore,
      recommendation: analysisData.recommendation,
      keyStrengths: analysisData.keyPoints,
      gaps: analysisData.missingSkills,
      tips: analysisData.suggestions
    },
    chat: chatMessages,
    exportDate: new Date().toISOString()
  };
  
  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `job-analysis-${currentJobData.company}-${currentJobData.title}.json`.replace(/[^a-z0-9]/gi, '-').toLowerCase();
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function showResumeGenerationModal() {
  // Check if n8n webhook is configured
  const { n8nWebhookUrl } = await chrome.storage.sync.get('n8nWebhookUrl');
  if (!n8nWebhookUrl) {
    addMessage('assistant', `## ⚠️ Configuration Required

Please configure your **n8n webhook URL** in the extension settings first.

### How to set it up:
1. Click the extension icon in your browser
2. Find the "n8n Integration" section
3. Paste your webhook URL
4. Click Save

*Need help finding your webhook URL? Check your n8n workflow's trigger node.*`);
    return;
  }
  
  // Get stored user data
  const userData = await chrome.storage.sync.get(['userName', 'userEmail']);
  
  // Create modal
  const modal = document.createElement('div');
  modal.className = 'job-assistant-modal-backdrop';
  modal.innerHTML = `
    <div class="job-assistant-modal">
      <div class="modal-header">
        <h3>🚀 Generate Tailored Resume</h3>
        <button class="modal-close">&times;</button>
      </div>
      <div class="modal-body">
        <p class="modal-description">
          We'll use AI to create a resume tailored specifically for the <strong>${currentJobData?.title}</strong> position at <strong>${currentJobData?.company}</strong>.
        </p>
        
        <div class="modal-form">
          <div class="form-group">
            <label for="user-name">Your Name</label>
            <input type="text" id="user-name" placeholder="John Doe" value="${userData.userName || ''}" required>
          </div>
          
          <div class="form-group">
            <label for="user-email">Email (to receive your resume)</label>
            <input type="email" id="user-email" placeholder="john@example.com" value="${userData.userEmail || ''}" required>
          </div>
          
          <div class="form-info">
            <p>📧 Your tailored resume will be sent to this email address</p>
            <p>⏱️ Generation typically takes 2-3 minutes</p>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-cancel">Cancel</button>
        <button class="btn-generate" id="confirm-generate">
          <span class="btn-icon">🚀</span>
          Generate Resume
        </button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Focus on first empty field
  const nameInput = modal.querySelector('#user-name');
  const emailInput = modal.querySelector('#user-email');
  if (!nameInput.value) {
    nameInput.focus();
  } else if (!emailInput.value) {
    emailInput.focus();
  }
  
  // Handle modal events
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.querySelector('.btn-cancel').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.remove();
  });
  
  // Handle generate button
  modal.querySelector('#confirm-generate').addEventListener('click', async () => {
    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    
    if (!name || !email) {
      alert('Please fill in all fields');
      return;
    }
    
    if (!isValidEmail(email)) {
      alert('Please enter a valid email address');
      return;
    }
    
    // Save user data for future use
    await chrome.storage.sync.set({ userName: name, userEmail: email });
    
    // Close modal and start generation
    modal.remove();
    generateResume({ name, email });
  });
}

async function generateResume(userData) {
  // Show loading state
  addMessage('assistant', `## 🚀 Starting Resume Generation

Your tailored resume is being created by the AI...

### What's happening:
- 📝 Analyzing the job requirements
- 🔍 Matching your experience to the role
- ✨ Optimizing keywords and formatting
- 📧 Preparing to send to **${userData.email}**

*This typically takes 2-3 minutes. I'll notify you when it's complete!*`);
  
  // Get resume content
  const resumeData = await chrome.storage.local.get('resume');
  if (!resumeData.resume) {
    addMessage('assistant', `## ❌ Error: Resume Not Found

Please upload your resume in the extension settings first.

### Steps to fix:
1. Click the extension icon
2. Paste your resume in the text area
3. Click "Save Resume"
4. Try generating again

*Your resume is required to create a tailored version for this job.*`);
    return;
  }
  
  try {
    // Send request to background script
    const response = await chrome.runtime.sendMessage({
      action: 'generateResume',
      jobData: currentJobData,
      userData: userData,
      resumeContent: resumeData.resume.content
    });
    
    if (response.error) {
      throw new Error(response.error);
    }
    
    // Show success message
    addMessage('assistant', `## ✅ Resume Generation Complete!

${response.message}

### What happens next:
- 📬 Check your email at **${userData.email}**
- 📎 Your AI-optimized resume for ***${currentJobData?.title}*** will arrive shortly
- 🗂️ Also check your spam folder if you don't see it
- ⏰ Emails typically arrive within 2-5 minutes

### Pro Tips:
- Review the tailored resume before submitting
- Use it as a base and make final adjustments as needed
- Save a copy for future reference

*Good luck with your application! 🍀*`);
    
  } catch (error) {
    console.error('Resume generation error:', error);
    addMessage('assistant', `## ❌ Generation Failed

**Error:** ${error.message}

### Troubleshooting:
1. **Check n8n webhook** - Is your workflow active?
2. **Verify webhook URL** - Make sure it's correctly configured
3. **Check n8n logs** - Look for any workflow errors
4. **Try again** - Sometimes temporary issues occur

*Need help? Double-check your n8n workflow configuration.*`);
  }
}

function isValidEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}