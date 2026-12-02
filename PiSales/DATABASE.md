# PiSales Database Architecture

## Overview

PiSales uses **two separate PostgreSQL databases** to maintain complete isolation between the Platform (SMB) and Enterprise Platform:

| Database | URL Path | Purpose |
|----------|----------|---------|
| `platform_db` | `/platform` | Standard SMB platform features |
| `enterprise_db` | `/enterprise-platform` | Enterprise features with additional capabilities |

## Quick Start

### 1. Prerequisites

- PostgreSQL 14+ running locally
- Node.js 18+

### 2. Create Databases

```bash
# Connect to PostgreSQL
psql -U postgres

# Create databases
CREATE DATABASE platform_db;
CREATE DATABASE enterprise_db;
\q
```

### 3. Initialize Schemas

```bash
# From the PiSales directory
npm run db:init
```

Or manually:
```bash
npx ts-node scripts/init-databases.ts
```

### 4. Configure Environment

Copy `env.example` to `.env.local` and update:

```env
PLATFORM_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/platform_db
ENTERPRISE_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/enterprise_db
```

## Database Schemas

### Platform Database (`platform_db`)

**Core Tables:**
- `users` - User accounts with IAP integration
- `organizations` - Client organizations
- `organization_members` - Organization membership
- `projects` - Cloud projects
- `project_members` - Project team members

**Features:**
- `architectures` - Cloud architecture designs
- `architecture_versions` - Version history
- `qa_data` - Q&A questionnaires
- `deals` - Presales deals/opportunities
- `deal_documents` - Deal attachments
- `deal_activities` - Deal activity log
- `documents` - Generated/uploaded documents
- `chat_sessions` - Diana AI chat sessions
- `chat_messages` - Chat message history
- `recommendations` - AI recommendations

**System:**
- `activity_log` - User activity tracking
- `share_links` - Client portal share links
- `file_uploads` - File upload tracking

### Enterprise Database (`enterprise_db`)

Includes all Platform tables plus:

**Enhanced Features:**
- Extended user roles and permissions
- Project priority and budget tracking
- Deal probability and competitors
- Document approval workflow
- Compliance checks
- Team management
- Project metrics/analytics
- Notifications system

## Data Models

### User
```typescript
interface User {
  id: string;
  email: string;
  name?: string;
  image?: string;
  iap_user_id?: string;  // GCP IAP User ID
  created_at: Date;
  updated_at: Date;
  last_login_at?: Date;
}
```

### Organization
```typescript
interface Organization {
  id: number;
  name: string;
  description?: string;
  logo_url?: string;  // GCS URL
  created_at: Date;
  updated_at: Date;
}
```

### Project
```typescript
interface Project {
  id: number;
  organization_id: number;
  name: string;
  client_name: string;
  provider: 'GCP' | 'AWS' | 'AZURE';
  purpose?: string;
  description?: string;
  icon_url?: string;
  service_account_path?: string;  // GCS path
  service_account_loaded: boolean;
  architects?: string;
  status: 'ONGOING' | 'CLOSED' | 'ARCHIVED';
  closed_at?: Date;
  created_at: Date;
  updated_at: Date;
}
```

### Architecture
```typescript
interface Architecture {
  id: number;
  project_id?: number;
  user_id: string;
  name: string;
  description?: string;
  shapes: JSON;       // Array of shape objects
  connections: JSON;  // Array of connection objects
  thumbnail?: string;
  is_template: boolean;
  created_at: Date;
  updated_at: Date;
}
```

### Deal
```typescript
interface Deal {
  id: number;
  project_id: number;
  name: string;
  client_name?: string;
  value: number;
  stage: 'SALES' | 'REQUIREMENTS' | 'PROPOSAL' | 'SUBMISSION' | 'UPDATE' | 'RENEWAL' | 'WON' | 'LOST';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  due_date?: Date;
  description?: string;
  assigned_to?: string;
  created_at: Date;
  updated_at: Date;
  closed_at?: Date;
}
```

## File Storage

Files are stored in GCP Cloud Storage (or local filesystem in development):

| Upload Type | Bucket/Path | Max Size |
|-------------|-------------|----------|
| Logo | `logo/` | 5MB |
| Icon | `icon/` | 2MB |
| Service Account | `service-account/` | 100KB |
| Document | `document/` | 50MB |
| Attachment | `attachment/` | 50MB |

### Configuration

```env
# Local development
USE_LOCAL_STORAGE=true
LOCAL_STORAGE_PATH=./uploads

# Production (GCS)
USE_LOCAL_STORAGE=false
GCS_PLATFORM_BUCKET=pisales-platform-files
GCS_ENTERPRISE_BUCKET=pisales-enterprise-files
```

## GCP IAP Authentication

When deployed behind GCP IAP, the application reads these headers:

- `X-Goog-Authenticated-User-Email` - User's email
- `X-Goog-Authenticated-User-ID` - User's unique ID
- `X-Goog-IAP-JWT-Assertion` - JWT for validation

### Configuration

```env
IAP_ENABLED=true
IAP_EXPECTED_AUDIENCE=/projects/PROJECT_NUMBER/global/backendServices/SERVICE_ID
```

## Migration to Cloud SQL

When ready to migrate to GCP Cloud SQL:

1. Create Cloud SQL PostgreSQL instances
2. Update connection strings:
   ```env
   PLATFORM_DATABASE_URL=postgresql://user:pass@/platform_db?host=/cloudsql/PROJECT:REGION:INSTANCE
   ENTERPRISE_DATABASE_URL=postgresql://user:pass@/enterprise_db?host=/cloudsql/PROJECT:REGION:INSTANCE
   ```
3. Run migrations: `npm run db:migrate`
4. Update GCS bucket permissions

## Backup & Recovery

### Local Development
```bash
# Backup
pg_dump platform_db > platform_backup.sql
pg_dump enterprise_db > enterprise_backup.sql

# Restore
psql platform_db < platform_backup.sql
psql enterprise_db < enterprise_backup.sql
```

### Cloud SQL
Use Cloud SQL automated backups and point-in-time recovery.

## Troubleshooting

### Connection Issues
```bash
# Test connection
psql -h localhost -U postgres -d platform_db -c "SELECT 1"
```

### Schema Issues
```bash
# Re-run schema initialization
npm run db:init
```

### Permission Issues
```sql
-- Grant permissions
GRANT ALL PRIVILEGES ON DATABASE platform_db TO your_user;
GRANT ALL PRIVILEGES ON DATABASE enterprise_db TO your_user;
```
