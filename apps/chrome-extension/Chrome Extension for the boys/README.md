# Job Application AI Assistant Chrome Extension

An AI-powered Chrome extension that analyzes job postings and provides personalized recommendations based on your resume. It helps you understand how well you match a position and provides suggestions for your application.

## Features

- **Job Match Analysis**: Automatically analyzes job postings and calculates a match score based on your resume
- **Personalized Recommendations**: Get specific advice on what to emphasize in your application
- **Skills Gap Analysis**: Identifies missing skills and areas for improvement
- **Form Filling Assistance**: AI-powered suggestions for application form fields
- **Multi-Site Support**: Works on LinkedIn, Indeed, Glassdoor, and other major job sites

## Installation

1. Download or clone this repository to your local machine
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" in the top right corner
4. Click "Load unpacked" and select the `job-assistant-extension` directory
5. The extension icon should appear in your Chrome toolbar

## Setup

1. Click on the extension icon in your toolbar
2. **Add your OpenAI API Key**: 
   - Get an API key from [OpenAI](https://platform.openai.com/api-keys)
   - Enter it in the extension popup and click "Save"
3. **Upload your resume**:
   - Click "Upload Resume" 
   - Select your resume file (supports .txt, .pdf, or .docx)
4. Configure your preferences in the settings section

## Usage

### Automatic Analysis
When you visit a job posting page on supported sites, the extension will automatically:
- Extract job details
- Analyze how well your resume matches
- Display a match score and recommendations overlay

### Manual Analysis
Right-click on any job posting page and select "Analyze this job posting" from the context menu.

### Understanding the Results

- **Match Score**: 0-100% indicating how well you match the position
  - 70-100%: Strongly Recommended - You're a great fit!
  - 50-69%: Recommended - Good match with some gaps
  - Below 50%: Consider Applying - Significant gaps but still possible

- **Key Strengths**: Your qualifications that align well with the job
- **Missing Skills**: Areas to improve or emphasize differently
- **Application Tips**: Specific suggestions for your application

### Form Assistance
When filling out application forms, click on text fields to receive AI-powered suggestions based on the job context and your resume.

## Important Notes

- **Replace Icon Files**: The icon files in the `icons` directory are placeholders. Replace them with actual PNG images of the specified sizes.
- **API Costs**: This extension uses OpenAI's API which has usage costs. Monitor your usage on the OpenAI dashboard.
- **Privacy**: Your resume and API key are stored locally in your browser. No data is sent to external servers except for OpenAI API calls.

## Supported Job Sites

- LinkedIn
- Indeed
- Glassdoor
- Monster
- ZipRecruiter
- AngelList
- Greenhouse
- Lever
- Workday

## Troubleshooting

- **No analysis appearing**: Check that your API key is configured and you have uploaded a resume
- **Error messages**: Usually indicate API key issues or rate limiting
- **Icons not showing**: Replace the placeholder icon files with actual PNG images

## Future Enhancements

- PDF resume parsing
- Cover letter generation
- Application tracking
- Interview preparation tips
- Salary negotiation insights

## License

This extension is for personal use. Please ensure you comply with the terms of service of both OpenAI and the job sites you visit.