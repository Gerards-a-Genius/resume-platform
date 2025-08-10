# Troubleshooting Guide

## Issue: Extension Gets Stuck on "Extracting job details"

### Common Causes & Solutions:

1. **API Key Issues**
   - Open the extension popup and check if "API key configured" is shown
   - Try re-entering your API key
   - Verify the key starts with `sk-`
   - Check if your OpenAI account has credits

2. **Resume Not Uploaded**
   - Make sure you've uploaded a resume in the extension popup
   - Try re-uploading your resume
   - Use a .txt file for best results

3. **Network/CORS Issues**
   - Check if you're behind a corporate firewall
   - Try on a different network
   - Check browser console for CORS errors

4. **Browser Extension Conflicts**
   - Disable other extensions temporarily
   - Try in an incognito window (with the extension allowed)

### Debug Steps:

1. **Open Debug Console**
   ```
   file:///Users/gerardmartelly/job-assistant-extension/debug.html
   ```

2. **Check Browser Console**
   - Right-click on the job page → Inspect
   - Go to Console tab
   - Look for red error messages
   - Check for messages starting with "Job analysis error:"

3. **Check Background Script Logs**
   - Go to `chrome://extensions/`
   - Find "Job Application AI Assistant"
   - Click "Service Worker" link
   - Check the console for errors

4. **Test Individual Components**
   - Use the debug console to test API connection
   - Try the "Run Test Analysis" button
   - Check if manual analysis works (right-click → "Analyze this job posting")

### Quick Fixes:

1. **Reload the Extension**
   ```
   chrome://extensions/ → Click reload button
   ```

2. **Clear Extension Data**
   - Extension popup → "Clear All Data"
   - Re-enter API key and upload resume

3. **Check Permissions**
   - Make sure the extension has permissions for the job site you're on
   - Try on LinkedIn, Indeed, or Glassdoor

### Error Messages & Solutions:

- **"No API key found"**: Add your OpenAI API key in the extension popup
- **"Invalid API key"**: Your key may be incorrect or revoked
- **"Rate limit exceeded"**: Wait a few minutes, OpenAI has usage limits
- **"Network error"**: Check your internet connection
- **"No job posting found"**: The page may not be a recognized job posting

### Still Having Issues?

1. Check the browser console for specific error messages
2. Try the debug console to isolate the problem
3. Make sure you're on a supported job site
4. Verify your OpenAI API key has available credits