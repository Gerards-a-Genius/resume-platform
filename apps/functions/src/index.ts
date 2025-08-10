import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import cors from 'cors';
import express from 'express';

// Initialize Firebase Admin
admin.initializeApp();

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// User onCreate trigger
export const onUserCreate = functions.auth.user().onCreate(async (user) => {
  const { uid, email, displayName, photoURL } = user;
  
  // Create user document in Firestore
  await admin.firestore().collection('users').doc(uid).set({
    uid,
    email,
    displayName,
    photoURL,
    subscription: 'free',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    lastLogin: admin.firestore.FieldValue.serverTimestamp()
  });

  // Send welcome email (integrate with n8n webhook)
  if (process.env.N8N_WEBHOOK_URL) {
    await fetch(`${process.env.N8N_WEBHOOK_URL}/user-welcome`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid, email, displayName })
    });
  }

  return null;
});

// Resume analysis endpoint
app.post('/api/analyze-resume', async (req, res) => {
  try {
    const { userId, resumeContent } = req.body;
    
    if (!userId || !resumeContent) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Trigger n8n workflow for resume analysis
    if (process.env.N8N_WEBHOOK_URL) {
      const response = await fetch(`${process.env.N8N_WEBHOOK_URL}/analyze-resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, resumeContent })
      });

      const result = await response.json();
      
      // Store analysis result in Firestore
      const resumeRef = await admin.firestore().collection('resumes').add({
        userId,
        originalContent: resumeContent,
        aiAnalysis: result,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return res.json({ 
        success: true, 
        resumeId: resumeRef.id,
        analysis: result 
      });
    }

    return res.status(500).json({ error: 'Analysis service not configured' });
  } catch (error) {
    console.error('Resume analysis error:', error);
    return res.status(500).json({ error: 'Failed to analyze resume' });
  }
});

// Job application tracking
app.post('/api/track-application', async (req, res) => {
  try {
    const { userId, jobData } = req.body;
    
    if (!userId || !jobData) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const applicationRef = await admin.firestore().collection('job-applications').add({
      userId,
      ...jobData,
      status: 'saved',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return res.json({ 
      success: true, 
      applicationId: applicationRef.id 
    });
  } catch (error) {
    console.error('Application tracking error:', error);
    return res.status(500).json({ error: 'Failed to track application' });
  }
});

// n8n webhook handler
app.post('/api/webhook/n8n', async (req, res) => {
  try {
    const { event, data } = req.body;
    
    console.log('Received n8n webhook:', { event, data });
    
    // Process different webhook events
    switch (event) {
      case 'resume-analyzed':
        // Update resume with analysis results
        await admin.firestore().collection('resumes').doc(data.resumeId).update({
          aiAnalysis: data.analysis,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        break;
        
      case 'workflow-completed':
        // Log workflow execution
        await admin.firestore().collection('workflow-executions').add({
          ...data,
          timestamp: admin.firestore.FieldValue.serverTimestamp()
        });
        break;
        
      default:
        console.log('Unknown webhook event:', event);
    }
    
    return res.json({ success: true });
  } catch (error) {
    console.error('Webhook processing error:', error);
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// Export Express app as Cloud Function
export const api = functions.https.onRequest(app);