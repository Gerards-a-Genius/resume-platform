# Resume Platform - AI-Powered Resume Optimization

A comprehensive, modular web application for AI-powered resume optimization, job application tracking, and workflow automation.

## 🚀 Tech Stack

- **Frontend**: Next.js 15 with TypeScript, Tailwind CSS
- **Backend**: Firebase (Auth, Firestore, Functions, Storage)
- **Automation**: n8n workflow automation
- **Chrome Extension**: Job application assistant
- **Monorepo**: Turborepo with pnpm workspaces

## 📁 Project Structure

```
resume-platform/
├── apps/
│   ├── web/                 # Next.js frontend application
│   ├── chrome-extension/    # Chrome extension for job applications
│   └── functions/           # Firebase Cloud Functions
├── packages/
│   ├── ui/                  # Shared UI components
│   ├── auth/                # Authentication logic
│   ├── database/            # Database schemas and types
│   └── utils/               # Shared utilities
└── automation/
    └── workflows/           # n8n workflow definitions
```

## 🛠️ Prerequisites

- Node.js 18+
- pnpm 8.14.1+
- Firebase CLI
- n8n (self-hosted or cloud)
- Google Chrome (for extension development)

## 🚀 Getting Started

### 1. Clone the repository

```bash
git clone <repository-url>
cd resume-platform
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Set up environment variables

Copy the example environment file and fill in your values:

```bash
cp apps/web/.env.example apps/web/.env.local
```

Required environment variables:
- Firebase configuration
- n8n webhook URLs
- API endpoints

### 4. Set up Firebase

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login to Firebase
firebase login

# Initialize Firebase project
firebase init

# Select:
# - Firestore
# - Functions
# - Storage
# - Hosting (optional)
```

### 5. Start development servers

```bash
# Start all services
pnpm dev

# Or start individually:
pnpm --filter @resume-platform/web dev       # Next.js app
pnpm --filter @resume-platform/functions serve # Firebase emulator
```

## 📦 Available Scripts

- `pnpm dev` - Start all development servers
- `pnpm build` - Build all packages
- `pnpm test` - Run tests
- `pnpm lint` - Run linting
- `pnpm format` - Format code with Prettier

## 🔧 Configuration

### Firebase Setup

1. Create a new Firebase project at https://console.firebase.google.com
2. Enable Authentication (Email/Password and Google)
3. Create a Firestore database
4. Set up Cloud Storage
5. Copy configuration to `.env.local`

### n8n Integration

1. Set up n8n instance (self-hosted or cloud)
2. Create webhooks for:
   - Resume analysis
   - User onboarding
   - Job application tracking
3. Add webhook URLs to environment variables

### Chrome Extension

1. Navigate to `apps/chrome-extension`
2. Load unpacked extension in Chrome
3. Configure API endpoints

## 🚢 Deployment

### Vercel (Frontend)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

### Firebase (Backend)

```bash
# Deploy functions
firebase deploy --only functions

# Deploy everything
firebase deploy
```

### Chrome Extension

1. Package the extension:
```bash
cd apps/chrome-extension
zip -r extension.zip . -x "*.git*" "node_modules/*"
```
2. Upload to Chrome Web Store

## 📊 Architecture Overview

```
┌─── Frontend (Vercel) ───┐
│   Next.js Application   │
│   • Authentication UI   │
│   • Dashboard           │
│   • Real-time Updates   │
└─────────────────────────┘
           ↓
┌─── Backend (Firebase) ──┐
│   • Auth Service        │
│   • Firestore DB        │
│   • Cloud Functions     │
│   • File Storage        │
└─────────────────────────┘
           ↓
┌─── Automation (n8n) ────┐
│   • Workflow Engine     │
│   • External APIs       │
│   • Scheduled Tasks     │
│   • Event Processing    │
└─────────────────────────┘
```

## 🔐 Security

- Firebase Security Rules for data access control
- Environment variables for sensitive configuration
- HTTPS-only communication
- JWT token-based authentication
- Input validation and sanitization

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is private and proprietary.

## 💡 Features

- **AI-Powered Resume Analysis**: Leverage Claude and Gemini for intelligent resume optimization
- **Chrome Extension**: Apply to jobs directly from job boards
- **Workflow Automation**: n8n integration for complex automation workflows
- **Real-time Updates**: Firebase real-time database for instant updates
- **Modular Architecture**: Scalable monorepo structure
- **Type Safety**: Full TypeScript implementation
- **Cloud Native**: Serverless architecture with auto-scaling

## 🛣️ Roadmap

- [ ] Phase 1: MVP with core features
- [ ] Phase 2: Enhanced analytics dashboard
- [ ] Phase 3: Advanced workflow automation
- [ ] Phase 4: Enterprise features and scaling

## 📞 Support

For issues and questions, please open a GitHub issue or contact the development team.