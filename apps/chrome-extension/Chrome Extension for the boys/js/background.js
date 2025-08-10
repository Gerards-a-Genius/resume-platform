// Background service worker for AI processing

// Listen for messages from content scripts and popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'analyzeJobMatch') {
    handleJobAnalysis(request.jobData, request.resume)
      .then(sendResponse)
      .catch(error => sendResponse({ error: error.message }));
    return true; // Keep the message channel open for async response
  }
  
  if (request.action === 'chatWithAssistant') {
    console.log('Received chat message request:', request.message);
    handleChatMessage(request.message, request.context, request.jobData)
      .then(response => {
        console.log('Sending chat response back to content script');
        sendResponse(response);
      })
      .catch(error => {
        console.error('Error in handleChatMessage:', error);
        sendResponse({ error: error.message });
      });
    return true;
  }
  
  if (request.action === 'getFormSuggestion') {
    handleFormSuggestion(request.fieldContext, request.jobContext)
      .then(sendResponse)
      .catch(error => sendResponse({ error: error.message }));
    return true;
  }
  
  if (request.action === 'generateResume') {
    handleResumeGeneration(request.jobData, request.userData, request.resumeContent)
      .then(sendResponse)
      .catch(error => sendResponse({ error: error.message }));
    return true;
  }
});

async function handleJobAnalysis(jobData, resumeContent) {
  try {
    console.log('Starting job analysis...');
    
    // Get API key
    const { apiKey } = await chrome.storage.sync.get('apiKey');
    if (!apiKey) {
      throw new Error('Please configure your OpenAI API key in the extension settings');
    }
    
    console.log('API key found, preparing prompt...');
    
    // Prepare the prompt for GPT
    const prompt = createJobAnalysisPrompt(jobData, resumeContent);
    
    console.log('Calling OpenAI API...');
    
    // Call OpenAI API
    const analysis = await callOpenAI(apiKey, prompt);
    
    console.log('API response received, parsing...');
    
    // Parse the response
    const result = parseJobAnalysis(analysis);
    
    console.log('Analysis complete:', result);
    return result;
    
  } catch (error) {
    console.error('Job analysis error:', error);
    throw error;
  }
}

function createJobAnalysisPrompt(jobData, resumeContent) {
  return `You are an expert career counselor and job application assistant. Analyze the following job posting and resume to provide comprehensive, detailed matching insights.

JOB POSTING:
Title: ${jobData.title || 'Not specified'}
Company: ${jobData.company || 'Not specified'}
URL: ${jobData.url || 'Not specified'}
Full Description:
${jobData.description || 'No description available'}

Extracted Requirements: ${jobData.requirements?.join(', ') || 'None identified'}
Extracted Responsibilities: ${jobData.responsibilities?.join(', ') || 'None identified'}
Extracted Skills: ${jobData.skills?.join(', ') || 'None identified'}

RESUME:
${resumeContent}

PROVIDE A COMPREHENSIVE ANALYSIS WITH THE FOLLOWING:

1. MATCH SCORE (0-100): Calculate based on:
   - Technical skills alignment
   - Experience level match
   - Industry/domain relevance
   - Education requirements
   - Soft skills fit

2. OVERALL RECOMMENDATION: Choose one:
   - "Strongly Recommended" (80-100% match)
   - "Recommended" (60-79% match)
   - "Consider Applying" (40-59% match)
   - "Not Recommended" (0-39% match)

3. KEY STRENGTHS (provide exactly 5):
   - Be specific about which experiences/skills from the resume match the job
   - Include both technical and soft skills
   - Reference specific achievements or projects when relevant

4. GAPS/MISSING SKILLS (provide exactly 5):
   - Identify specific requirements from the job not clearly shown in resume
   - Include both must-have and nice-to-have skills
   - Be constructive and suggest how to address each gap

5. APPLICATION TIPS (provide exactly 5):
   - Specific advice on tailoring the resume
   - Which accomplishments to highlight
   - Cover letter focus areas
   - Interview preparation suggestions
   - Networking or research recommendations

6. DETAILED ANALYSIS:
   - A 2-3 paragraph summary explaining the match
   - Specific examples of alignment
   - Risk factors to consider
   - Growth potential in this role

FORMAT YOUR RESPONSE AS VALID JSON:
{
  "matchScore": <number 0-100>,
  "recommendation": "<one of the 4 options above>",
  "keyPoints": [
    "<specific strength 1>",
    "<specific strength 2>",
    "<specific strength 3>",
    "<specific strength 4>",
    "<specific strength 5>"
  ],
  "missingSkills": [
    "<gap 1 with suggestion>",
    "<gap 2 with suggestion>",
    "<gap 3 with suggestion>",
    "<gap 4 with suggestion>",
    "<gap 5 with suggestion>"
  ],
  "suggestions": [
    "<actionable tip 1>",
    "<actionable tip 2>",
    "<actionable tip 3>",
    "<actionable tip 4>",
    "<actionable tip 5>"
  ],
  "detailedAnalysis": "<2-3 paragraph analysis>",
  "salaryExpectation": "<estimated salary range based on role and experience>",
  "companyInsights": "<brief insights about the company culture/values if apparent>"
}`;
}

async function callOpenAI(apiKey, prompt) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: 'gpt-4.1-nano-2025-04-14',
      messages: [
        {
          role: 'system',
          content: 'You are an expert career counselor and job matching specialist. You provide detailed, actionable insights for job seekers. Always respond with valid, well-structured JSON that includes comprehensive analysis. Be specific, practical, and encouraging while maintaining professional honesty about fit and gaps. Use clear, concise language in your responses.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.7,
      max_tokens: 2000
    })
  });
  
  if (!response.ok) {
    const errorText = await response.text();
    console.error('OpenAI API error response:', errorText);
    let errorMessage = 'OpenAI API error';
    
    try {
      const error = JSON.parse(errorText);
      errorMessage = error.error?.message || errorMessage;
    } catch (e) {
      errorMessage = `API Error (${response.status}): ${errorText.substring(0, 100)}`;
    }
    
    throw new Error(errorMessage);
  }
  
  const data = await response.json();
  return data.choices[0].message.content;
}

function parseJobAnalysis(analysisText) {
  try {
    // Extract JSON from the response
    const jsonMatch = analysisText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Invalid response format');
    }
    
    const analysis = JSON.parse(jsonMatch[0]);
    
    // Ensure we have exactly 5 items for each array
    const ensureFiveItems = (arr, defaultItem) => {
      if (!Array.isArray(arr)) return [defaultItem];
      
      // Convert any objects to strings
      const stringArray = arr.map(item => {
        if (typeof item === 'string') return item;
        if (typeof item === 'object' && item !== null) {
          // If it's an object with a text or content property, use that
          if (item.text) return String(item.text);
          if (item.content) return String(item.content);
          if (item.description) return String(item.description);
          // Otherwise, try to extract meaningful text
          return JSON.stringify(item);
        }
        return String(item);
      });
      
      if (stringArray.length >= 5) return stringArray.slice(0, 5);
      const result = [...stringArray];
      while (result.length < 5) {
        result.push(defaultItem);
      }
      return result;
    };
    
    // Validate and sanitize the response
    const result = {
      matchScore: Math.min(100, Math.max(0, parseInt(analysis.matchScore) || 0)),
      recommendation: analysis.recommendation || 'Consider Applying',
      keyPoints: ensureFiveItems(analysis.keyPoints, 'Additional strength to be identified'),
      missingSkills: ensureFiveItems(analysis.missingSkills, 'Additional area for development'),
      suggestions: ensureFiveItems(analysis.suggestions, 'Additional tip to be provided'),
      detailedAnalysis: analysis.detailedAnalysis || 'Detailed analysis is being generated...',
      salaryExpectation: analysis.salaryExpectation || 'Salary information not available',
      companyInsights: analysis.companyInsights || 'Company insights not available'
    };
    
    // Log if any arrays contain objects (for debugging)
    if (result.keyPoints.some(item => typeof item === 'object')) {
      console.warn('keyPoints contains objects:', result.keyPoints);
    }
    if (result.missingSkills.some(item => typeof item === 'object')) {
      console.warn('missingSkills contains objects:', result.missingSkills);
    }
    if (result.suggestions.some(item => typeof item === 'object')) {
      console.warn('suggestions contains objects:', result.suggestions);
    }
    
    return result;
    
  } catch (error) {
    console.error('Error parsing analysis:', error);
    
    // Return a comprehensive default analysis if parsing fails
    return {
      matchScore: 50,
      recommendation: 'Unable to fully analyze - Consider Applying',
      keyPoints: [
        'Your resume is being analyzed',
        'Technical skills assessment in progress',
        'Experience alignment being evaluated',
        'Education match being verified',
        'Soft skills compatibility being assessed'
      ],
      missingSkills: [
        'Full analysis pending - check required skills',
        'Verify technical requirements match',
        'Confirm experience level expectations',
        'Review any certification requirements',
        'Assess industry-specific knowledge needs'
      ],
      suggestions: [
        'Ensure your resume is properly formatted',
        'Highlight relevant experience prominently',
        'Include quantifiable achievements',
        'Tailor your resume to match job keywords',
        'Prepare examples for behavioral questions'
      ],
      detailedAnalysis: 'Full analysis is being generated. Please ensure your resume includes all relevant experience, skills, and achievements for the most accurate assessment.',
      salaryExpectation: 'Salary analysis pending',
      companyInsights: 'Company research being compiled'
    };
  }
}

async function handleFormSuggestion(fieldContext, jobContext) {
  try {
    const { apiKey } = await chrome.storage.sync.get('apiKey');
    if (!apiKey) {
      throw new Error('API key not configured');
    }
    
    // Get stored resume for context
    const { resume } = await chrome.storage.local.get('resume');
    if (!resume) {
      return { suggestion: '' };
    }
    
    const prompt = createFormSuggestionPrompt(fieldContext, jobContext, resume.content);
    const suggestion = await callOpenAI(apiKey, prompt);
    
    return { suggestion: cleanSuggestion(suggestion) };
    
  } catch (error) {
    console.error('Form suggestion error:', error);
    return { suggestion: '' };
  }
}

async function handleChatMessage(message, context, jobData) {
  try {
    console.log('Handling chat message:', message);
    
    // Get API key
    const { apiKey } = await chrome.storage.sync.get('apiKey');
    if (!apiKey) {
      throw new Error('Please configure your OpenAI API key in the extension settings');
    }
    
    // Build messages array with context
    const messages = [...context];
    
    // Add the new user message
    messages.push({
      role: 'user',
      content: message
    });
    
    console.log('Sending to OpenAI with context length:', messages.length);
    
    // Call OpenAI API
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4.1-nano-2025-04-14',
        messages: messages,
        temperature: 0.7,
        max_tokens: 800
      })
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('OpenAI API error:', errorText);
      throw new Error('Failed to get response from AI');
    }
    
    const data = await response.json();
    const assistantMessage = data.choices[0].message.content;
    
    console.log('Chat response received');
    
    return {
      content: assistantMessage
    };
    
  } catch (error) {
    console.error('Chat error:', error);
    throw error;
  }
}

function createFormSuggestionPrompt(fieldContext, jobContext, resumeContent) {
  return `You are helping fill out a job application form. Based on the field context and job posting, provide a concise, professional suggestion for this field.

FIELD CONTEXT:
Field Name: ${fieldContext.name}
Field ID: ${fieldContext.id}
Placeholder: ${fieldContext.placeholder}
Label: ${fieldContext.label}

JOB CONTEXT:
Title: ${jobContext.title}
Company: ${jobContext.company}
Description (excerpt): ${jobContext.description.substring(0, 500)}

RESUME (excerpt):
${resumeContent.substring(0, 500)}

Provide a brief, appropriate response for this form field. Keep it concise (1-3 sentences max) and tailored to both the job and the candidate's background. Do not include any explanation or metadata - just the text to be used in the field.`;
}

function cleanSuggestion(suggestion) {
  // Remove any quotes, explanations, or metadata
  return suggestion
    .replace(/^["']|["']$/g, '')
    .replace(/^(Here's|Here is|Try:|Suggestion:)\s*/i, '')
    .trim();
}

// Handle extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log('Job Application AI Assistant installed');
  
  // Create context menu item
  chrome.contextMenus.create({
    id: 'analyzeJob',
    title: 'Analyze this job posting',
    contexts: ['page']
  });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'analyzeJob') {
    chrome.tabs.sendMessage(tab.id, { action: 'analyzeJob' });
  }
});

async function handleResumeGeneration(jobData, userData, resumeContent) {
  try {
    console.log('Starting resume generation...');
    
    // Get n8n webhook URL from settings
    const { n8nWebhookUrl } = await chrome.storage.sync.get('n8nWebhookUrl');
    if (!n8nWebhookUrl) {
      throw new Error('Please configure your n8n webhook URL in the extension settings');
    }
    
    // Prepare the data for n8n
    const formData = {
      Name: userData.name || 'User',
      Email: userData.email || '',
      URL: jobData.url || window.location.href,
      Resume: resumeContent || ''
    };
    
    console.log('Sending to n8n webhook...');
    
    // Call n8n webhook
    const response = await fetch(n8nWebhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(formData)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('n8n webhook error:', errorText);
      throw new Error(`Failed to generate resume: ${response.status} ${response.statusText}`);
    }
    
    const result = await response.json();
    console.log('Resume generation complete');
    
    return {
      success: true,
      message: 'Resume generated successfully! Check your email.',
      result: result
    };
    
  } catch (error) {
    console.error('Resume generation error:', error);
    throw error;
  }
}