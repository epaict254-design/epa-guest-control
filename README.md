# epa-guest-control

Staff & Guest Clearance Control System

A PWA for managing visitor access, staff item control, and shift handovers at Epashikino Resort & Spa, Nakuru, Kenya.

## Features

### Gate Operations
- Visitor arrival logging with identity, purpose, arrival mode, group size
- Kenyan license plate validation (old & new formats)
- Duplicate/blacklist checks with real-time alerts
- Release checklist (items returned, badge returned, plate check)
- Personal staff items recorded with the security officer on duty, staff name/ID, selected department, and a separate custody record per item
- Staff item release with authorisation verification

### Reception Operations
- Live split board: "Expected at Desk" vs "Elsewhere in Hotel"
- Arrival alerts with mute toggle
- Visit notes and resident/visitor status toggle
- Clear/Undo visitor clearance (before gate release)

### Supervisor Operations
- Supabase-backed issued-item review queue
- Self-approval is blocked by the database
- Rejections require a recorded reason

### Shift Handover
- Supabase-backed gate/reception shift sign-out and incoming acknowledgement
- Server-calculated snapshots of active visits, issued/personal items, and open notes
- Department-scoped handover notes with acknowledgements and closure

### Management & Admin
- Manager dashboard with live counts, overstay/pending-item exceptions, and audit history
- Visitor, staff-item, personal-item, and handover CSV exports
- Read-only audit log viewer
- ICT Admin: staff invitations, role/active-status management, device management, and system settings
- Visit purpose/arrival mode choices are database-constrained; editable reference-data tables do not exist yet

### Security & Compliance
- Role-based access control (Supabase RLS and server-side RPC enforcement)
- Append-only audit logs (blocked updates/deletes)
- Minimal data collection
- Private storage with role-based rules

### PWA
- Installable manifest, service worker
- Responsive layouts for phones, tablets, and PCs, with touch-friendly controls and accessible zoom
- Optimized for low-end Android tablets
- High contrast themes for outdoor/night use
- i18n structure (EN/SW)

## Tech Stack

- **Frontend**: React 18 + TypeScript (strict) + Vite + Tailwind CSS v4
- **State**: TanStack Query + Zustand
- **Routing**: React Router v7
- **Forms**: React Hook Form + Zod
- **Backend**: Supabase (Postgres, Auth, RLS, RPCs, and Edge Functions)
- **Testing**: Vitest + React Testing Library + Playwright
- **Deploy**: Vercel (frontend) + Firebase (backend)

## Project Structure

```
epa-gatereception-control/
├── src/
│   ├── components/          # React components
│   │   ├── ui/              # Base UI components
│   │   ├── forms/           # Form components
│   │   ├── gate/            # Gate-specific components
│   │   ├── reception/       # Reception components
│   │   ├── supervisor/      # Supervisor components
│   │   ├── manager/         # Manager dashboard
│   │   ├── admin/           # ICT Admin components
│   │   └── shift/           # Shift handover components
│   ├── hooks/               # Custom React hooks
│   ├── lib/                 # Library configurations
│   │   ├── firebase/        # Current Firebase config
│   │   └── supabase/        # Supabase migration client
│   ├── services/            # Business logic services
│   ├── stores/              # Zustand stores
│   ├── types/               # TypeScript types
│   ├── utils/               # Utility functions
│   ├── contexts/            # React contexts
│   └── pages/               # Page components
├── functions/               # Cloud Functions (TypeScript)
│   └── src/
├── firestore_rules/         # Firestore security rules
├── storage_rules/           # Storage security rules
├── supabase/                # Supabase configuration, SQL migrations, and seed
├── public/                  # Static assets
├── .env.example             # Environment template
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 20+
- Firebase CLI (`npm i -g firebase-tools`)
- Firebase project with Authentication, Firestore, Storage, Functions enabled

### Installation

```bash
# Clone and install
cd epa-gatereception-control
npm install

# Install functions dependencies
cd functions && npm install && cd ..

# Copy environment template
cp .env.example .env
# Edit .env with your Firebase config
```

### Firebase Setup

1. Create Firebase project at https://console.firebase.google.com
2. Enable Authentication (Email/Password)
3. Create Firestore database (start in production mode)
4. Create Storage bucket
5. Enable Cloud Functions (Node.js 20)
6. Get web app config from Project Settings > General
7. Fill in `.env` with your config values

### Deploy Security Rules

```bash
# Deploy Firestore rules
firebase deploy --only firestore:rules

# Deploy Storage rules
firebase deploy --only storage
```

### Seed Initial Data

```bash
# Add service account key to functions/
# Then run seed script
cd functions
npm run build
node lib/seed.js

# Staff accounts are created and managed in Supabase.
```

### Development

```bash
# Start frontend dev server
npm run dev

# Start Firebase emulators (in separate terminal)
cd functions && npm run serve
```

### Building

```bash
# Build frontend for production
npm run build

# Build functions
cd functions && npm run build
```

### Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Run all tests
npm run test:all
```

### Deployment

The frontend is built with `npm run build` and deployed to Vercel with the `dist` output directory. The Vercel rewrite configuration supports direct navigation to application routes.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel project environment for Production and Preview deployments. Use only the Supabase publishable/anon key in the browser; never add a service-role key to frontend environment variables.

Supabase remains the hosted backend. UI-only releases do not require a database migration.

## Environment Variables

| Variable | Description |
|----------|-------------|
| `VITE_FIREBASE_API_KEY` | Firebase Web API Key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth Domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase Project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase Storage Bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | FCM Sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase App ID |
| `VITE_FIREBASE_MEASUREMENT_ID` | GA Measurement ID |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable/anon key for the browser client |
| `VITE_USE_EMULATORS` | Use local emulators (dev only) |
| `VITE_SUPABASE_URL` | Supabase project URL (used after the app runtime cutover) |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable/anon key (safe for browser use with RLS enabled) |

## Supabase Migration

Supabase Auth, Gate, Reception, Supervisor, Manager, ICT Admin, and Shift Handover workflows
are integrated with the current project. The department workflow migration adds audited admin
profile updates and guarded handover lifecycle RPCs. Local migrations are in
`supabase/migrations`; local development can apply them with:

1. Install the Supabase CLI and run `supabase start` for a local project.
2. Apply the migration and seed with `supabase db reset`.
3. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your local `.env`.
4. Public sign-up is disabled. ICT Admin invitations use the `admin-users` Edge Function and
   Supabase Auth email delivery; configure an Auth email provider before inviting staff.
   Never enter or share staff passwords.
5. Register a physical active gate device in `public.devices` before recording arrivals or
   releasing visitors; Gate operations remain unavailable until one is registered.
6. Read `visitors` without `id_number`; retrieve that field only through
   `rpc('get_visitor_identity', ...)` with a recorded access reason.

Never put a Supabase service-role key in the browser or a `VITE_` variable. The client
foundation is lazy-loaded and reports a clear configuration error when first requested.
Visitor/vehicle photo uploads remain intentionally out of scope. The legacy Firebase offline
service is not used by the active Supabase workflows and must not be presented as a verified
offline-sync feature. Reference-data editing and PDF exports are not currently implemented.

## Roles & Permissions

| Role | Gate | Reception | Supervisor | Manager | ICT Admin |
|------|------|-----------|------------|---------|-----------|
| Log Arrivals | ✅ | ❌ | ❌ | ✅ | ✅ |
| Release Visitors | ✅ | ❌ | ❌ | ✅ | ❌ |
| View All Visitors | ❌ | ✅ | ❌ | ✅ | ✅ |
| Clear/Undo Visitors | ❌ | ✅ | ❌ | ✅ | ❌ |
| Request Staff Items | ✅ | ✅ | ✅ | ✅ | ❌ |
| Authorise Items | ❌ | ❌ | ✅* | ✅ | ❌ |
| Release Staff Items | ✅ | ❌ | ❌ | ✅ | ❌ |
| Personal Items | ✅ | ❌ | ❌ | ❌ | ❌ |
| Shift Handover | ✅ | ✅ | ❌ | ✅ | ✅ |
| View Reports | ❌ | ❌ | ❌ | ✅ | ✅ |
| View Audit Logs | ❌ | ❌ | ❌ | ✅ | ✅ |
| Manage Users | ❌ | ❌ | ❌ | ❌ | ✅ |
| Override Status | ❌ | ❌ | ❌ | ✅** | ❌ |

* Cannot authorise own requests
** Requires mandatory reason

## Data Protection

- Visitor identity numbers are retrieved only through the reason-logged identity RPC.
- Supabase RLS and server-side RPCs enforce access to operational records.
- Retention automation, privacy notices, and data-access/deletion request workflows still
  require operational and legal review; settings values alone do not enforce data deletion.

## Offline Support

- The service worker caches the app shell.
- Active Supabase workflows require a network connection.
- The legacy Firebase IndexedDB write queue is not used by current workflows.

## Accessibility

- WCAG 2.1 AA compliant
- High contrast mode for sunlight/night
- Large touch targets (48dp minimum)
- Screen reader support
- Keyboard navigation

## License

Proprietary - Epashikino Resort & Spa