import { z } from 'zod';

// User Schema
export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  displayName: z.string().nullable(),
  photoURL: z.string().url().nullable(),
  subscription: z.enum(['free', 'pro', 'enterprise']),
  createdAt: z.date(),
  lastLogin: z.date(),
  metadata: z.object({
    resumeCount: z.number().default(0),
    applicationCount: z.number().default(0),
    lastResumeUpdate: z.date().nullable()
  }).optional()
});

// Resume Schema
export const ResumeSchema = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string(),
  originalContent: z.string(),
  parsedData: z.object({
    personalInfo: z.object({
      name: z.string(),
      email: z.string().email(),
      phone: z.string().optional(),
      linkedin: z.string().optional(),
      github: z.string().optional(),
      location: z.string().optional()
    }),
    summary: z.string().optional(),
    experience: z.array(z.object({
      company: z.string(),
      position: z.string(),
      startDate: z.string(),
      endDate: z.string().optional(),
      description: z.string(),
      achievements: z.array(z.string())
    })),
    education: z.array(z.object({
      institution: z.string(),
      degree: z.string(),
      field: z.string(),
      startDate: z.string(),
      endDate: z.string().optional(),
      gpa: z.string().optional()
    })),
    skills: z.array(z.string()),
    certifications: z.array(z.object({
      name: z.string(),
      issuer: z.string(),
      date: z.string(),
      expiryDate: z.string().optional()
    })).optional()
  }),
  aiAnalysis: z.object({
    score: z.number().min(0).max(100),
    strengths: z.array(z.string()),
    improvements: z.array(z.string()),
    keywords: z.array(z.string()),
    atsCompatibility: z.number().min(0).max(100)
  }).optional(),
  versions: z.array(z.object({
    id: z.string(),
    createdAt: z.date(),
    changes: z.string(),
    content: z.string()
  })),
  createdAt: z.date(),
  updatedAt: z.date()
});

// Job Application Schema
export const JobApplicationSchema = z.object({
  id: z.string(),
  userId: z.string(),
  resumeId: z.string(),
  jobUrl: z.string().url(),
  companyName: z.string(),
  position: z.string(),
  description: z.string(),
  requirements: z.array(z.string()),
  status: z.enum(['saved', 'applied', 'interview', 'rejected', 'offer', 'accepted']),
  notes: z.string().optional(),
  customizedResume: z.string().optional(),
  coverLetter: z.string().optional(),
  appliedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  metadata: z.object({
    source: z.enum(['manual', 'chrome-extension', 'api']),
    matchScore: z.number().min(0).max(100).optional(),
    salary: z.object({
      min: z.number().optional(),
      max: z.number().optional(),
      currency: z.string().default('USD')
    }).optional()
  })
});

// Workflow Execution Schema (for n8n integration)
export const WorkflowExecutionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  workflowId: z.string(),
  workflowName: z.string(),
  status: z.enum(['pending', 'running', 'completed', 'failed']),
  input: z.any(),
  output: z.any().nullable(),
  error: z.string().nullable(),
  startTime: z.date(),
  endTime: z.date().nullable(),
  duration: z.number().nullable()
});

// Analytics Event Schema
export const AnalyticsEventSchema = z.object({
  id: z.string(),
  userId: z.string(),
  eventType: z.enum([
    'resume_upload',
    'resume_analysis',
    'job_application',
    'extension_install',
    'extension_use',
    'workflow_trigger',
    'subscription_change'
  ]),
  properties: z.record(z.any()),
  timestamp: z.date(),
  sessionId: z.string().optional()
});

// Type exports
export type User = z.infer<typeof UserSchema>;
export type Resume = z.infer<typeof ResumeSchema>;
export type JobApplication = z.infer<typeof JobApplicationSchema>;
export type WorkflowExecution = z.infer<typeof WorkflowExecutionSchema>;
export type AnalyticsEvent = z.infer<typeof AnalyticsEventSchema>;