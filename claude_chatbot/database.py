import logging
import os
from contextlib import contextmanager
from typing import Dict, List, Optional

import psycopg2
from psycopg2 import pool
from psycopg2.extras import RealDictCursor

# Configure logging
logger = logging.getLogger(__name__)


class Database:
    def __init__(self):
        # Platform database (default)
        self.platform_params = {
            "host": os.getenv("DB_HOST", "localhost"),
            "port": os.getenv("DB_PORT", "5432"),
            "database": os.getenv("DB_NAME", "platform_db"),
            "user": os.getenv("DB_USER", "postgres"),
            "password": os.getenv("DB_PASSWORD", "postgres"),
        }

        # Enterprise database (separate)
        self.enterprise_params = {
            "host": os.getenv("ENTERPRISE_DB_HOST", os.getenv("DB_HOST", "localhost")),
            "port": os.getenv("ENTERPRISE_DB_PORT", os.getenv("DB_PORT", "5432")),
            "database": os.getenv("ENTERPRISE_DB_NAME", "enterprise_db"),
            "user": os.getenv("ENTERPRISE_DB_USER", os.getenv("DB_USER", "postgres")),
            "password": os.getenv(
                "ENTERPRISE_DB_PASSWORD", os.getenv("DB_PASSWORD", "postgres")
            ),
        }

        # Keep legacy connection_params for backward compatibility
        self.connection_params = self.platform_params

        # Initialize connection pools for both databases
        try:
            self.pool = pool.ThreadedConnectionPool(
                minconn=2, maxconn=10, **self.platform_params
            )
            logger.info(
                "✅ Platform database connection pool initialized (2-10 connections)"
            )
        except Exception as e:
            logger.error(f"Failed to create platform connection pool: {e}")
            self.pool = None

        try:
            self.enterprise_pool = pool.ThreadedConnectionPool(
                minconn=1, maxconn=5, **self.enterprise_params
            )
            logger.info(
                "✅ Enterprise database connection pool initialized (1-5 connections)"
            )
        except Exception as e:
            logger.error(f"Failed to create enterprise connection pool: {e}")
            self.enterprise_pool = None

        self.init_database()

    @contextmanager
    def get_connection(self):
        """Context manager for database connections using connection pool"""
        conn = None
        try:
            if self.pool:
                conn = self.pool.getconn()
            else:
                # Fallback to direct connection if pool not available
                conn = psycopg2.connect(**self.connection_params)

            yield conn
            conn.commit()
        except Exception as e:
            if conn:
                conn.rollback()
            raise e
        finally:
            if conn:
                if self.pool:
                    self.pool.putconn(conn)
                else:
                    conn.close()

    @contextmanager
    def get_enterprise_connection(self):
        """Context manager for enterprise database connections"""
        conn = None
        try:
            if self.enterprise_pool:
                conn = self.enterprise_pool.getconn()
            else:
                conn = psycopg2.connect(**self.enterprise_params)

            yield conn
            conn.commit()
        except Exception as e:
            if conn:
                conn.rollback()
            raise e
        finally:
            if conn:
                if self.enterprise_pool:
                    self.enterprise_pool.putconn(conn)
                else:
                    conn.close()

    @contextmanager
    def get_connection_for_platform(self, platform: str = "custom_platform"):
        """Get connection for specified platform (custom_platform or enterprise_platform)"""
        if platform == "enterprise_platform":
            with self.get_enterprise_connection() as conn:
                yield conn
        else:
            with self.get_connection() as conn:
                yield conn

    def close_pool(self):
        """Close all connections in the pool"""
        if self.pool:
            self.pool.closeall()
            logger.info("Platform database connection pool closed")
        if self.enterprise_pool:
            self.enterprise_pool.closeall()
            logger.info("Enterprise database connection pool closed")

    def init_database(self):
        """Initialize database tables for both platform and enterprise databases"""
        # Initialize platform database
        self._init_tables_for_connection(self.get_connection)

        # Initialize enterprise database (if pool available)
        if self.enterprise_pool:
            try:
                self._init_tables_for_connection(self.get_enterprise_connection)
                logger.info("✅ Enterprise database tables initialized")
            except Exception as e:
                logger.error(f"Failed to initialize enterprise database: {e}")

    def _init_tables_for_connection(self, connection_getter):
        """Initialize tables using the provided connection getter"""
        with connection_getter() as conn:
            cursor = conn.cursor()

            # Create users table for authentication
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    username VARCHAR(255) UNIQUE NOT NULL,
                    email VARCHAR(255) UNIQUE NOT NULL,
                    name VARCHAR(255) NOT NULL,
                    password VARCHAR(255) NOT NULL,
                    phone VARCHAR(50),
                    company VARCHAR(255),
                    role VARCHAR(100),
                    bio TEXT,
                    profile_picture VARCHAR(500),
                    last_login TIMESTAMP,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create index for users email
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_users_email 
                ON users(email)
            """)

            # Create tenants table for multi-tenancy
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS tenants (
                    id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid()::text,
                    name VARCHAR(255) NOT NULL,
                    slug VARCHAR(100) UNIQUE NOT NULL,
                    logo_url TEXT,
                    status VARCHAR(20) DEFAULT 'active',
                    subscription_tier VARCHAR(50) DEFAULT 'free',
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
                )
            """)

            # Create tenant_users table - links users to tenants
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS tenant_users (
                    id SERIAL PRIMARY KEY,
                    tenant_id VARCHAR(255) NOT NULL,
                    user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    role VARCHAR(50) NOT NULL DEFAULT 'member',
                    status VARCHAR(20) NOT NULL DEFAULT 'active',
                    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    invited_by VARCHAR(36) REFERENCES users(id),
                    UNIQUE(tenant_id, user_id)
                )
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant ON tenant_users(tenant_id)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_tenant_users_user ON tenant_users(user_id)
            """)

            # Create roles table for RBAC
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS roles (
                    id SERIAL PRIMARY KEY,
                    name VARCHAR(100) NOT NULL,
                    description TEXT,
                    is_system_role BOOLEAN DEFAULT FALSE,
                    tenant_id VARCHAR(255),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Insert default system roles if they don't exist
            cursor.execute("""
                INSERT INTO roles (name, description, is_system_role) 
                SELECT 'Super Admin', 'Full system access', TRUE
                WHERE NOT EXISTS (SELECT 1 FROM roles WHERE name = 'Super Admin' AND is_system_role = TRUE)
            """)
            cursor.execute("""
                INSERT INTO roles (name, description, is_system_role) 
                SELECT 'Admin', 'Tenant administrator', TRUE
                WHERE NOT EXISTS (SELECT 1 FROM roles WHERE name = 'Admin' AND is_system_role = TRUE)
            """)
            cursor.execute("""
                INSERT INTO roles (name, description, is_system_role) 
                SELECT 'Member', 'Regular member', TRUE
                WHERE NOT EXISTS (SELECT 1 FROM roles WHERE name = 'Member' AND is_system_role = TRUE)
            """)
            cursor.execute("""
                INSERT INTO roles (name, description, is_system_role) 
                SELECT 'Viewer', 'Read-only access', TRUE
                WHERE NOT EXISTS (SELECT 1 FROM roles WHERE name = 'Viewer' AND is_system_role = TRUE)
            """)

            # Create user_roles table - assigns roles to users per tenant
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS user_roles (
                    id SERIAL PRIMARY KEY,
                    user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
                    tenant_id VARCHAR(255),
                    assigned_by VARCHAR(36) REFERENCES users(id),
                    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(user_id, role_id, tenant_id)
                )
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id)
            """)

            # Create tenant_invitations table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS tenant_invitations (
                    id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
                    tenant_id VARCHAR(255) NOT NULL,
                    email VARCHAR(255) NOT NULL,
                    role VARCHAR(50) DEFAULT 'member',
                    invited_by VARCHAR(36) REFERENCES users(id) ON DELETE CASCADE,
                    token VARCHAR(64) UNIQUE NOT NULL,
                    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
                    accepted_at TIMESTAMP WITH TIME ZONE,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                    UNIQUE(tenant_id, email)
                )
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_tenant_invitations_token ON tenant_invitations(token)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_tenant_invitations_email ON tenant_invitations(email)
            """)

            # Create permissions table for RBAC
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS permissions (
                    id SERIAL PRIMARY KEY,
                    name VARCHAR(100) UNIQUE NOT NULL,
                    resource VARCHAR(100) NOT NULL,
                    action VARCHAR(50) NOT NULL,
                    description TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create role_permissions junction table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS role_permissions (
                    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
                    permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
                    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    granted_by VARCHAR(36) REFERENCES users(id),
                    PRIMARY KEY (role_id, permission_id)
                )
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON role_permissions(role_id)
            """)

            # Insert default permissions
            default_permissions = [
                (
                    "organizations.create",
                    "organizations",
                    "create",
                    "Create organizations",
                ),
                ("organizations.read", "organizations", "read", "View organizations"),
                (
                    "organizations.update",
                    "organizations",
                    "update",
                    "Edit organizations",
                ),
                (
                    "organizations.delete",
                    "organizations",
                    "delete",
                    "Delete organizations",
                ),
                ("projects.create", "projects", "create", "Create projects"),
                ("projects.read", "projects", "read", "View projects"),
                ("projects.update", "projects", "update", "Edit projects"),
                ("projects.delete", "projects", "delete", "Delete projects"),
                ("users.invite", "users", "invite", "Invite users to tenant"),
                ("users.manage", "users", "manage", "Manage user roles"),
                ("tenants.settings", "tenants", "settings", "Manage tenant settings"),
                ("tenants.billing", "tenants", "billing", "Manage billing"),
            ]
            for perm in default_permissions:
                cursor.execute(
                    """
                    INSERT INTO permissions (name, resource, action, description)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (name) DO NOTHING
                """,
                    perm,
                )

            # Create helper function for tenant context (RLS support)
            cursor.execute("""
                CREATE OR REPLACE FUNCTION get_current_tenant_id()
                RETURNS VARCHAR(255) AS $$
                BEGIN
                    RETURN current_setting('app.current_tenant_id', true);
                EXCEPTION
                    WHEN OTHERS THEN
                        RETURN NULL;
                END;
                $$ LANGUAGE plpgsql SECURITY DEFINER
            """)

            cursor.execute("""
                CREATE OR REPLACE FUNCTION set_current_tenant(p_tenant_id VARCHAR(255))
                RETURNS VOID AS $$
                BEGIN
                    PERFORM set_config('app.current_tenant_id', p_tenant_id, false);
                END;
                $$ LANGUAGE plpgsql SECURITY DEFINER
            """)

            # Create organizations table - top-level container for projects
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS organizations (
                    id SERIAL PRIMARY KEY,
                    user_email VARCHAR(255) NOT NULL,
                    tenant_id VARCHAR(255),
                    name VARCHAR(255) NOT NULL,
                    description TEXT,
                    logo_url VARCHAR(500),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create index for organizations
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_organizations_user_email 
                ON organizations(user_email)
            """)

            # Create organization_members table for multi-tenancy
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS organization_members (
                    id SERIAL PRIMARY KEY,
                    organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
                    user_id VARCHAR(36) REFERENCES users(id) ON DELETE CASCADE,
                    role VARCHAR(50) NOT NULL DEFAULT 'MEMBER',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(organization_id, user_id)
                )
            """)

            # Create projects table - stores all project data (replaces localStorage)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS projects (
                    id SERIAL PRIMARY KEY,
                    user_email VARCHAR(255) NOT NULL,
                    organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
                    tenant_id VARCHAR(255),
                    name VARCHAR(255) NOT NULL,
                    client_name VARCHAR(255) NOT NULL,
                    provider VARCHAR(50) NOT NULL DEFAULT 'gcp',
                    purpose VARCHAR(255),
                    description TEXT,
                    architects VARCHAR(500),
                    service_account_loaded BOOLEAN DEFAULT FALSE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Add organization_id column if it doesn't exist (for existing databases)
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='projects' AND column_name='organization_id') THEN
                        ALTER TABLE projects ADD COLUMN organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
                    END IF;
                END $$;
            """)

            # Add icon_url column if it doesn't exist
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='projects' AND column_name='icon_url') THEN
                        ALTER TABLE projects ADD COLUMN icon_url VARCHAR(500);
                    END IF;
                END $$;
            """)

            # Add status column if it doesn't exist
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='projects' AND column_name='status') THEN
                        ALTER TABLE projects ADD COLUMN status VARCHAR(50) DEFAULT 'ongoing';
                    END IF;
                END $$;
            """)

            # Add closed_at column if it doesn't exist
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='projects' AND column_name='closed_at') THEN
                        ALTER TABLE projects ADD COLUMN closed_at TIMESTAMP;
                    END IF;
                END $$;
            """)

            # Create conversations table with project_id and tenant_id
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS conversations (
                    id SERIAL PRIMARY KEY,
                    user_email VARCHAR(255) NOT NULL,
                    project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
                    tenant_id VARCHAR(255),
                    title VARCHAR(500),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    session_id VARCHAR(255) UNIQUE NOT NULL,
                    architecture JSONB
                )
            """)

            # Add project_id column if it doesn't exist (for existing databases)
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='conversations' AND column_name='project_id') THEN
                        ALTER TABLE conversations ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE;
                    END IF;
                END $$;
            """)

            # Add platform column for isolation between public_diana and custom_platform
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='conversations' AND column_name='platform') THEN
                        ALTER TABLE conversations ADD COLUMN platform VARCHAR(50) DEFAULT 'custom_platform';
                    END IF;
                END $$;
            """)

            # Create index for platform filtering
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_conversations_platform 
                ON conversations(platform)
            """)

            # Create messages table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS messages (
                    id SERIAL PRIMARY KEY,
                    conversation_id INTEGER REFERENCES conversations(id) ON DELETE CASCADE,
                    role VARCHAR(50) NOT NULL,
                    content TEXT NOT NULL,
                    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    used_web_search BOOLEAN DEFAULT FALSE,
                    steps JSONB
                )
            """)

            # Create indexes for better performance
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_projects_user_email 
                ON projects(user_email)
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_conversations_user_email 
                ON conversations(user_email)
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_conversations_project_id 
                ON conversations(project_id)
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_conversations_session_id 
                ON conversations(session_id)
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_messages_conversation_id 
                ON messages(conversation_id)
            """)

            # Add tenant_id columns to existing tables (for database upgrades)
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='conversations') AND
                       NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='conversations' AND column_name='tenant_id') THEN
                        ALTER TABLE conversations ADD COLUMN tenant_id VARCHAR(255);
                    END IF;
                END $$;
            """)

            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='deals') AND
                       NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='deals' AND column_name='tenant_id') THEN
                        ALTER TABLE deals ADD COLUMN tenant_id VARCHAR(255);
                    END IF;
                END $$;
            """)

            # Skip designer_architectures - it's created later in init_designer_tables()
            # cursor.execute("""
            #     DO $$
            #     BEGIN
            #         IF NOT EXISTS (SELECT 1 FROM information_schema.columns
            #                        WHERE table_name='designer_architectures' AND column_name='tenant_id') THEN
            #             ALTER TABLE designer_architectures ADD COLUMN tenant_id VARCHAR(255);
            #         END IF;
            #     END $$;
            # """)

            # Add tenant_id to organizations if it doesn't exist (for existing databases)
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='organizations') AND
                       NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='organizations' AND column_name='tenant_id') THEN
                        ALTER TABLE organizations ADD COLUMN tenant_id VARCHAR(255);
                    END IF;
                END $$;
            """)

            # Add tenant_id to projects if it doesn't exist (for existing databases)
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='projects') AND
                       NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='projects' AND column_name='tenant_id') THEN
                        ALTER TABLE projects ADD COLUMN tenant_id VARCHAR(255);
                    END IF;
                END $$;
            """)

            # Create tenant_id indexes (only if column exists)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.columns 
                               WHERE table_name='organizations' AND column_name='tenant_id') THEN
                        CREATE INDEX IF NOT EXISTS idx_organizations_tenant ON organizations(tenant_id);
                    END IF;
                END $$;
            """)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.columns 
                               WHERE table_name='projects' AND column_name='tenant_id') THEN
                        CREATE INDEX IF NOT EXISTS idx_projects_tenant ON projects(tenant_id);
                    END IF;
                END $$;
            """)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.columns 
                               WHERE table_name='conversations' AND column_name='tenant_id') THEN
                        CREATE INDEX IF NOT EXISTS idx_conversations_tenant ON conversations(tenant_id);
                    END IF;
                END $$;
            """)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.columns 
                               WHERE table_name='deals' AND column_name='tenant_id') THEN
                        CREATE INDEX IF NOT EXISTS idx_deals_tenant ON deals(tenant_id);
                    END IF;
                END $$;
            """)
            # Skip designer_architectures - created later
            # cursor.execute("CREATE INDEX IF NOT EXISTS idx_designer_architectures_tenant ON designer_architectures(tenant_id)")

            # Enable Row Level Security on tenant-scoped tables
            # NOTE: RLS policies allow access when tenant_id matches OR is NULL (for backward compatibility)
            # Only enable RLS if the table exists
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='organizations') THEN
                        ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
                    END IF;
                END $$;
            """)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='projects') THEN
                        ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
                    END IF;
                END $$;
            """)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='conversations') THEN
                        ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
                    END IF;
                END $$;
            """)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='deals') THEN
                        ALTER TABLE deals ENABLE ROW LEVEL SECURITY;
                    END IF;
                END $$;
            """)
            # Skip designer_architectures - created later
            # cursor.execute("ALTER TABLE designer_architectures ENABLE ROW LEVEL SECURITY")

            # Create RLS policies for organizations (only if table exists)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='organizations') THEN
                        DROP POLICY IF EXISTS tenant_isolation_organizations ON organizations;
                        CREATE POLICY tenant_isolation_organizations ON organizations
                        FOR ALL USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);
                    END IF;
                END $$;
            """)

            # Create RLS policies for projects (only if table exists)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='projects') THEN
                        DROP POLICY IF EXISTS tenant_isolation_projects ON projects;
                        CREATE POLICY tenant_isolation_projects ON projects
                        FOR ALL USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);
                    END IF;
                END $$;
            """)

            # Create RLS policies for conversations (only if table exists)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='conversations') THEN
                        DROP POLICY IF EXISTS tenant_isolation_conversations ON conversations;
                        CREATE POLICY tenant_isolation_conversations ON conversations
                        FOR ALL USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);
                    END IF;
                END $$;
            """)

            # Create RLS policies for deals (only if table exists)
            cursor.execute("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='deals') THEN
                        DROP POLICY IF EXISTS tenant_isolation_deals ON deals;
                        CREATE POLICY tenant_isolation_deals ON deals
                        FOR ALL USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);
                    END IF;
                END $$;
            """)

            # Skip designer_architectures RLS - created later
            # cursor.execute("""
            #     DROP POLICY IF EXISTS tenant_isolation_designer_architectures ON designer_architectures
            # """)
            # cursor.execute("""
            #     CREATE POLICY tenant_isolation_designer_architectures ON designer_architectures
            #     FOR ALL USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL)
            # """)

            # ==================== CLIENT MENTAL MODEL TABLE ====================
            # Stores Diana's understanding of each client for adaptive behavior
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS client_mental_models (
                    id SERIAL PRIMARY KEY,
                    client_id VARCHAR(255) NOT NULL,
                    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
                    user_email VARCHAR(255) NOT NULL,
                    tenant_id VARCHAR(255),
                    
                    -- Persona assessment
                    persona JSONB DEFAULT '{
                        "role": "unknown",
                        "seniority": "unknown",
                        "domain": "",
                        "decision_power": "unknown"
                    }'::jsonb,
                    
                    -- Communication preferences
                    communication JSONB DEFAULT '{
                        "clarity": "medium",
                        "detail_preference": "medium",
                        "style": "unknown",
                        "language_level": "mixed"
                    }'::jsonb,
                    
                    -- Decision psychology
                    decision_psychology JSONB DEFAULT '{
                        "primary_driver": "unknown",
                        "risk_posture": "unknown",
                        "buying_style": "unknown",
                        "trust_level": "medium",
                        "objections_expected": []
                    }'::jsonb,
                    
                    -- Context inference (unstated goals, constraints, politics)
                    context_inference JSONB DEFAULT '{
                        "unstated_goals": [],
                        "unstated_constraints": [],
                        "political_factors": []
                    }'::jsonb,
                    
                    -- Organization maturity levels
                    org_maturity JSONB DEFAULT '{
                        "cloud_maturity": "medium",
                        "devops_maturity": "medium",
                        "security_maturity": "medium",
                        "data_maturity": "medium",
                        "platform_team_exists": false
                    }'::jsonb,
                    
                    -- Hard constraints
                    constraints JSONB DEFAULT '{
                        "time_pressure": "medium",
                        "budget_sensitivity": "medium",
                        "compliance_pressure": "low",
                        "availability_target": "unknown",
                        "regions_required": [],
                        "vendor_preference": "unknown"
                    }'::jsonb,
                    
                    -- Knowledge state (what we know vs don't know)
                    knowledge_state JSONB DEFAULT '{
                        "known": {
                            "current_stack": [],
                            "current_pain_points": [],
                            "success_metrics": []
                        },
                        "unknown": []
                    }'::jsonb,
                    
                    -- Behavior policy (how Diana should act)
                    behavior_policy JSONB DEFAULT '{
                        "explain_depth": "medium",
                        "ask_questions_first": true,
                        "max_questions": 8,
                        "options_count": 2,
                        "default_strategy": "min_ops",
                        "tone": "confident"
                    }'::jsonb,
                    
                    -- Evidence log (signals and inferences)
                    evidence_log JSONB DEFAULT '[]'::jsonb,
                    
                    -- Confidence scores
                    confidence JSONB DEFAULT '{
                        "overall": 0.3,
                        "fields": {}
                    }'::jsonb,
                    
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    
                    UNIQUE(client_id, user_email)
                )
            """)

            # Create indexes for client_mental_models
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_mental_models_client_id 
                ON client_mental_models(client_id)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_mental_models_user_email 
                ON client_mental_models(user_email)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_mental_models_project_id 
                ON client_mental_models(project_id)
            """)

            logger.info("✅ Client Mental Model table initialized")

            conn.commit()
            logger.info("✅ Database tables initialized successfully")

    def create_conversation(
        self,
        user_email: str,
        session_id: str,
        title: str = None,
        project_id: int = None,
        platform: str = "custom_platform",
    ) -> int:
        """Create a new conversation in the specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor()

            if not title:
                title = "New Conversation"

            # Include platform column for isolation between public_diana and custom_platform
            cursor.execute(
                """
                INSERT INTO conversations (user_email, session_id, title, project_id, platform)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id
            """,
                (user_email, session_id, title, project_id, platform),
            )

            conversation_id = cursor.fetchone()[0]
            return conversation_id

    def get_conversation_by_session(
        self, session_id: str, platform: str = "custom_platform"
    ) -> Optional[Dict]:
        """Get conversation by session_id from specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM conversations WHERE session_id = %s
            """,
                (session_id,),
            )
            return cursor.fetchone()

    def add_message(
        self,
        conversation_id: int,
        role: str,
        content: str,
        used_web_search: bool = False,
        steps: List[Dict] = None,
        platform: str = "custom_platform",
    ):
        """Add a message to a conversation in specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor()

            import json

            steps_json = json.dumps(steps) if steps else None

            cursor.execute(
                """
                INSERT INTO messages (conversation_id, role, content, used_web_search, steps)
                VALUES (%s, %s, %s, %s, %s)
            """,
                (conversation_id, role, content, used_web_search, steps_json),
            )

            # Update conversation's updated_at timestamp
            cursor.execute(
                """
                UPDATE conversations 
                SET updated_at = CURRENT_TIMESTAMP 
                WHERE id = %s
            """,
                (conversation_id,),
            )

    def update_conversation_title(
        self, conversation_id: int, title: str, platform: str = "custom_platform"
    ):
        """Update conversation title in specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                UPDATE conversations 
                SET title = %s, updated_at = CURRENT_TIMESTAMP 
                WHERE id = %s
            """,
                (title, conversation_id),
            )

    def get_user_conversations(
        self, user_email: str, project_id: int = None, platform: str = "custom_platform"
    ) -> List[Dict]:
        """Get all conversations for a user, optionally filtered by project, using specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)

            if project_id:
                # Include legacy conversations created before project scoping (project_id IS NULL)
                # Filter by platform for proper isolation
                cursor.execute(
                    """
                    SELECT c.*, 
                           (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id) as message_count,
                           (SELECT content FROM messages WHERE conversation_id = c.id AND role = 'user' ORDER BY timestamp ASC LIMIT 1) as first_message
                    FROM conversations c
                    WHERE c.user_email = %s AND (c.project_id = %s OR c.project_id IS NULL)
                    AND (c.platform = %s OR c.platform IS NULL)
                    ORDER BY c.updated_at DESC
                """,
                    (user_email, project_id, platform),
                )
            elif platform == "public_diana":
                # For public_diana, return only public_diana conversations (strict isolation)
                cursor.execute(
                    """
                    SELECT c.*, 
                           (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id) as message_count,
                           (SELECT content FROM messages WHERE conversation_id = c.id AND role = 'user' ORDER BY timestamp ASC LIMIT 1) as first_message
                    FROM conversations c
                    WHERE c.user_email = %s AND c.platform = 'public_diana'
                    ORDER BY c.updated_at DESC
                    LIMIT 50
                """,
                    (user_email,),
                )
            else:
                # For custom_platform without project_id, return conversations for that platform
                cursor.execute(
                    """
                    SELECT c.*, 
                           (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id) as message_count,
                           (SELECT content FROM messages WHERE conversation_id = c.id AND role = 'user' ORDER BY timestamp ASC LIMIT 1) as first_message
                    FROM conversations c
                    WHERE c.user_email = %s AND (c.platform = %s OR c.platform IS NULL OR c.platform = 'custom_platform')
                    AND c.platform != 'public_diana'
                    ORDER BY c.updated_at DESC
                    LIMIT 50
                """,
                    (user_email, platform),
                )
            return cursor.fetchall()

    def get_conversation_messages(
        self, conversation_id: int, platform: str = "custom_platform"
    ) -> List[Dict]:
        """Get all messages for a conversation from specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM messages 
                WHERE conversation_id = %s 
                ORDER BY timestamp ASC
            """,
                (conversation_id,),
            )

            messages = cursor.fetchall()

            # Steps is already parsed by psycopg2 RealDictCursor for JSONB type
            # No need to parse again

            return messages

    def delete_conversation(
        self, conversation_id: int, user_email: str, platform: str = "custom_platform"
    ) -> bool:
        """Delete a conversation from specified platform DB (messages will be cascade deleted)"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor()

            # Verify the conversation belongs to the user
            cursor.execute(
                """
                DELETE FROM conversations 
                WHERE id = %s AND user_email = %s
                RETURNING id
            """,
                (conversation_id, user_email),
            )

            deleted = cursor.fetchone()
            return deleted is not None

    def get_conversation_by_id(
        self, conversation_id: int, platform: str = "custom_platform"
    ) -> Optional[Dict]:
        """Get conversation by ID from specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM conversations WHERE id = %s
            """,
                (conversation_id,),
            )
            return cursor.fetchone()

    def update_conversation_title_by_session(
        self, session_id: str, title: str, platform: str = "custom_platform"
    ):
        """Update conversation title by session_id in specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                UPDATE conversations 
                SET title = %s, updated_at = CURRENT_TIMESTAMP 
                WHERE session_id = %s
            """,
                (title, session_id),
            )

    def delete_conversation_by_session(
        self, session_id: str, user_email: str, platform: str = "custom_platform"
    ) -> bool:
        """Delete a conversation by session_id (messages will be cascade deleted) from specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor()

            # Verify the conversation belongs to the user
            cursor.execute(
                """
                DELETE FROM conversations 
                WHERE session_id = %s AND user_email = %s
                RETURNING id
            """,
                (session_id, user_email),
            )

            deleted = cursor.fetchone()
            return deleted is not None

    def update_architecture(
        self,
        session_id: str,
        architecture: Dict,
        is_new: bool = False,
        platform: str = "custom_platform",
    ):
        """Update architecture for a conversation. Stores history of all architectures."""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            import json

            # Get current architecture to save in history
            cursor.execute(
                """
                SELECT architecture FROM conversations WHERE session_id = %s
            """,
                (session_id,),
            )
            result = cursor.fetchone()

            current_arch = (
                result["architecture"] if result and result["architecture"] else None
            )

            # Build new architecture with history
            if current_arch and not is_new:
                # Updating existing - add current to history
                history = current_arch.get("history", [])
                # Save current state to history (without its own history to avoid nesting)
                current_snapshot = {
                    "nodes": current_arch.get("nodes", []),
                    "edges": current_arch.get("edges", []),
                    "timestamp": current_arch.get("timestamp", ""),
                    "version": len(history) + 1,
                }
                history.append(current_snapshot)
                architecture["history"] = history
                logger.info(
                    f"📚 Saved previous architecture to history (version {len(history)})"
                )
            elif is_new and current_arch:
                # New architecture requested - save old one to history and start fresh
                history = current_arch.get("history", [])
                current_snapshot = {
                    "nodes": current_arch.get("nodes", []),
                    "edges": current_arch.get("edges", []),
                    "timestamp": current_arch.get("timestamp", ""),
                    "version": len(history) + 1,
                }
                history.append(current_snapshot)
                architecture["history"] = history
                logger.info(
                    f"🆕 New architecture requested - saved old to history (version {len(history)})"
                )
            else:
                # First architecture
                architecture["history"] = []

            architecture_json = json.dumps(architecture)

            cursor.execute(
                """
                UPDATE conversations 
                SET architecture = %s, updated_at = CURRENT_TIMESTAMP 
                WHERE session_id = %s
            """,
                (architecture_json, session_id),
            )
            logger.info(
                f"💾 Architecture saved to database for session: {session_id} (platform={platform})"
            )

    def get_architecture(
        self, session_id: str, platform: str = "custom_platform"
    ) -> Optional[Dict]:
        """Get architecture for a conversation from specified platform DB"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT architecture FROM conversations WHERE session_id = %s
            """,
                (session_id,),
            )
            result = cursor.fetchone()
            if result and result["architecture"]:
                return result["architecture"]
            return None

    # ==================== USER AUTH CRUD ====================

    def create_user(
        self, email: str, username: str, name: str, password: str
    ) -> Optional[Dict]:
        """Create a new user"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            try:
                cursor.execute(
                    """
                    INSERT INTO users (email, username, name, password)
                    VALUES (%s, %s, %s, %s)
                    RETURNING id, email, username, name, created_at
                """,
                    (email, username, name, password),
                )
                return dict(cursor.fetchone())
            except Exception as e:
                if (
                    "unique constraint" in str(e).lower()
                    or "duplicate key" in str(e).lower()
                ):
                    return None  # User already exists
                raise e

    def get_user_by_email(self, email: str) -> Optional[Dict]:
        """Get user by email"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT id, email, username, name, password, created_at FROM users WHERE email = %s
            """,
                (email,),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    # ==================== ORGANIZATIONS CRUD ====================

    def create_organization(
        self, user_email: str, name: str, description: str = None, logo_url: str = None
    ) -> Dict:
        """Create a new organization"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                INSERT INTO organizations (user_email, name, description, logo_url)
                VALUES (%s, %s, %s, %s)
                RETURNING *
            """,
                (user_email, name, description, logo_url),
            )
            return dict(cursor.fetchone())

    def get_user_organizations(self, user_email: str) -> List[Dict]:
        """Get all organizations for a user"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT o.*, 
                       (SELECT COUNT(*) FROM projects WHERE organization_id = o.id) as project_count
                FROM organizations o
                WHERE o.user_email = %s 
                ORDER BY o.updated_at DESC
            """,
                (user_email,),
            )
            return [dict(row) for row in cursor.fetchall()]

    def get_organization(self, org_id: int, user_email: str) -> Optional[Dict]:
        """Get a specific organization"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT o.*, 
                       (SELECT COUNT(*) FROM projects WHERE organization_id = o.id) as project_count
                FROM organizations o
                WHERE o.id = %s AND o.user_email = %s
            """,
                (org_id, user_email),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    def update_organization(
        self, org_id: int, user_email: str, **kwargs
    ) -> Optional[Dict]:
        """Update an organization"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)

            allowed_fields = ["name", "description", "logo_url"]
            updates = []
            values = []

            for field in allowed_fields:
                if field in kwargs:
                    updates.append(f"{field} = %s")
                    values.append(kwargs[field])

            if not updates:
                return self.get_organization(org_id, user_email)

            updates.append("updated_at = CURRENT_TIMESTAMP")
            values.extend([org_id, user_email])

            cursor.execute(
                f"""
                UPDATE organizations SET {', '.join(updates)}
                WHERE id = %s AND user_email = %s
                RETURNING *
            """,
                values,
            )

            result = cursor.fetchone()
            return dict(result) if result else None

    def delete_organization(self, org_id: int, user_email: str) -> bool:
        """Delete an organization (cascades to projects)"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                DELETE FROM organizations WHERE id = %s AND user_email = %s RETURNING id
            """,
                (org_id, user_email),
            )
            return cursor.fetchone() is not None

    # ==================== PROJECTS CRUD ====================

    def create_project(
        self,
        user_email: str,
        name: str,
        client_name: str,
        organization_id: int = None,
        provider: str = "gcp",
        purpose: str = None,
        description: str = None,
        architects: str = None,
        service_account_loaded: bool = False,
    ) -> Dict:
        """Create a new project"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                INSERT INTO projects (user_email, organization_id, name, client_name, provider, purpose, description, architects, service_account_loaded)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING *
            """,
                (
                    user_email,
                    organization_id,
                    name,
                    client_name,
                    provider,
                    purpose,
                    description,
                    architects,
                    service_account_loaded,
                ),
            )
            return dict(cursor.fetchone())

    def get_user_projects(
        self, user_email: str, organization_id: int = None
    ) -> List[Dict]:
        """Get all projects for a user, optionally filtered by organization"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            if organization_id:
                cursor.execute(
                    """
                    SELECT * FROM projects WHERE user_email = %s AND organization_id = %s ORDER BY updated_at DESC
                """,
                    (user_email, organization_id),
                )
            else:
                cursor.execute(
                    """
                    SELECT * FROM projects WHERE user_email = %s ORDER BY updated_at DESC
                """,
                    (user_email,),
                )
            return [dict(row) for row in cursor.fetchall()]

    def get_project(self, project_id: int, user_email: str) -> Optional[Dict]:
        """Get a specific project"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM projects WHERE id = %s AND user_email = %s
            """,
                (project_id, user_email),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    def update_project(
        self, project_id: int, user_email: str, **kwargs
    ) -> Optional[Dict]:
        """Update a project"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)

            # Build update query dynamically
            allowed_fields = [
                "name",
                "client_name",
                "provider",
                "purpose",
                "description",
                "architects",
                "service_account_loaded",
                "organization_id",
                "icon_url",
                "status",
                "closed_at",
            ]
            updates = []
            values = []

            logger.info(f"🔍 DB update_project - kwargs: {kwargs}")

            for field in allowed_fields:
                if field in kwargs:
                    updates.append(f"{field} = %s")
                    values.append(kwargs[field])

            if not updates:
                return self.get_project(project_id, user_email)

            updates.append("updated_at = CURRENT_TIMESTAMP")
            values.extend([project_id, user_email])

            query = f"""
                UPDATE projects SET {', '.join(updates)}
                WHERE id = %s AND user_email = %s
                RETURNING *
            """
            logger.info(f"🔍 DB update_project - Query: {query}")
            logger.info(f"🔍 DB update_project - Values: {values}")

            cursor.execute(query, values)

            result = cursor.fetchone()
            logger.info(
                f"✅ DB update_project - Result: {dict(result) if result else None}"
            )
            return dict(result) if result else None

    def delete_project(self, project_id: int, user_email: str) -> bool:
        """Delete a project (cascades to conversations and architectures)"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                DELETE FROM projects WHERE id = %s AND user_email = %s RETURNING id
            """,
                (project_id, user_email),
            )
            return cursor.fetchone() is not None

    def update_project_by_id(self, project_id: int, updates: Dict) -> Optional[Dict]:
        """Update a project by ID only (for internal use)"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)

            allowed_fields = [
                "name",
                "client_name",
                "provider",
                "purpose",
                "description",
                "architects",
                "service_account_loaded",
                "organization_id",
                "icon_url",
                "status",
                "closed_at",
            ]
            update_parts = []
            values = []

            for field in allowed_fields:
                if field in updates:
                    update_parts.append(f"{field} = %s")
                    values.append(updates[field])

            if not update_parts:
                return None

            update_parts.append("updated_at = CURRENT_TIMESTAMP")
            values.append(project_id)

            cursor.execute(
                f"""
                UPDATE projects SET {', '.join(update_parts)}
                WHERE id = %s
                RETURNING *
            """,
                values,
            )

            result = cursor.fetchone()
            return dict(result) if result else None

    # ==================== DESIGNER ARCHITECTURES CRUD ====================

    def init_designer_tables(self):
        """Initialize designer architecture tables for both platform and enterprise databases"""
        # Initialize platform database
        self._init_designer_tables_for_connection(self.get_connection)

        # Initialize enterprise database (if pool available)
        if self.enterprise_pool:
            try:
                self._init_designer_tables_for_connection(
                    self.get_enterprise_connection
                )
                logger.info("✅ Enterprise designer architecture tables initialized")
            except Exception as e:
                logger.warning(
                    f"⚠️ Failed to initialize enterprise designer tables: {e}"
                )

    def _init_designer_tables_for_connection(self, connection_getter):
        """Initialize designer tables using the provided connection getter"""
        with connection_getter() as conn:
            cursor = conn.cursor()

            # Create designer_architectures table with project_id and tenant_id
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS designer_architectures (
                    id SERIAL PRIMARY KEY,
                    user_email VARCHAR(255) NOT NULL,
                    project_id INTEGER,
                    tenant_id VARCHAR(255),
                    name VARCHAR(500) NOT NULL,
                    shapes JSONB DEFAULT '[]',
                    connections JSONB DEFAULT '[]',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Add project_id column if it doesn't exist
            cursor.execute("""
                DO $$ 
                BEGIN 
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                                   WHERE table_name='designer_architectures' AND column_name='project_id') THEN
                        ALTER TABLE designer_architectures ADD COLUMN project_id INTEGER;
                    END IF;
                END $$;
            """)

            # Create designer_architecture_versions table for version history
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS designer_architecture_versions (
                    id SERIAL PRIMARY KEY,
                    architecture_id INTEGER REFERENCES designer_architectures(id) ON DELETE CASCADE,
                    shapes JSONB DEFAULT '[]',
                    connections JSONB DEFAULT '[]',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create architecture_documentations table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS architecture_documentations (
                    id SERIAL PRIMARY KEY,
                    architecture_id INTEGER REFERENCES designer_architectures(id) ON DELETE CASCADE,
                    user_email VARCHAR(255) NOT NULL,
                    content TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create indexes
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_designer_arch_user_email 
                ON designer_architectures(user_email)
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_designer_versions_arch_id 
                ON designer_architecture_versions(architecture_id)
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_arch_docs_arch_id 
                ON architecture_documentations(architecture_id)
            """)

            conn.commit()
            logger.info("✅ Designer architecture tables initialized successfully")

    def init_presales_tables(self):
        """Initialize presales pipeline tables"""
        with self.get_connection() as conn:
            cursor = conn.cursor()

            # Create deals table - main presales pipeline data with tenant_id
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS deals (
                    id SERIAL PRIMARY KEY,
                    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    user_email VARCHAR(255) NOT NULL,
                    tenant_id VARCHAR(255),
                    name VARCHAR(500) NOT NULL,
                    client_name VARCHAR(255) NOT NULL,
                    value DECIMAL(15, 2) NOT NULL DEFAULT 0,
                    stage VARCHAR(100) NOT NULL DEFAULT 'sales',
                    priority VARCHAR(50) DEFAULT 'medium',
                    win_probability INTEGER DEFAULT 50,
                    assigned_to VARCHAR(255),
                    due_date DATE,
                    description TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create deal_activities table - track all activities/interactions
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS deal_activities (
                    id SERIAL PRIMARY KEY,
                    deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
                    activity_type VARCHAR(100) NOT NULL,
                    title VARCHAR(500) NOT NULL,
                    description TEXT,
                    due_date TIMESTAMP,
                    completed BOOLEAN DEFAULT FALSE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create deal_insights table - AI-powered insights
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS deal_insights (
                    id SERIAL PRIMARY KEY,
                    deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
                    insight_type VARCHAR(100) NOT NULL,
                    title VARCHAR(500) NOT NULL,
                    description TEXT,
                    priority VARCHAR(50) DEFAULT 'medium',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create client_shares table - for sharing project data with clients
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS client_shares (
                    id SERIAL PRIMARY KEY,
                    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    share_token VARCHAR(255) UNIQUE NOT NULL,
                    client_email VARCHAR(255),
                    expires_at TIMESTAMP,
                    view_count INTEGER DEFAULT 0,
                    last_viewed_at TIMESTAMP,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create indexes
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_deals_project_id ON deals(project_id)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_deals_user_email ON deals(user_email)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_deal_activities_deal_id ON deal_activities(deal_id)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_deal_insights_deal_id ON deal_insights(deal_id)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_client_shares_token ON client_shares(share_token)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_client_shares_project_id ON client_shares(project_id)
            """)

            conn.commit()
            logger.info("✅ Presales pipeline tables initialized successfully")

    def create_designer_architecture(
        self, user_email: str, name: str, shapes: list, connections: list
    ) -> Dict:
        """Create a new designer architecture"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            import json

            cursor.execute(
                """
                INSERT INTO designer_architectures (user_email, name, shapes, connections)
                VALUES (%s, %s, %s, %s)
                RETURNING id, user_email, name, shapes, connections, created_at, updated_at
            """,
                (user_email, name, json.dumps(shapes), json.dumps(connections)),
            )

            arch = cursor.fetchone()

            # Also create first version
            cursor.execute(
                """
                INSERT INTO designer_architecture_versions (architecture_id, shapes, connections)
                VALUES (%s, %s, %s)
            """,
                (arch["id"], json.dumps(shapes), json.dumps(connections)),
            )

            return dict(arch)

    def get_designer_architectures(self, user_email: str) -> List[Dict]:
        """Get all designer architectures for a user"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT a.*, 
                       (SELECT COUNT(*) FROM designer_architecture_versions WHERE architecture_id = a.id) as version_count
                FROM designer_architectures a
                WHERE a.user_email = %s
                ORDER BY a.updated_at DESC
            """,
                (user_email,),
            )
            return [dict(row) for row in cursor.fetchall()]

    def get_designer_architecture(
        self, arch_id: int, user_email: str
    ) -> Optional[Dict]:
        """Get a specific designer architecture"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM designer_architectures 
                WHERE id = %s AND user_email = %s
            """,
                (arch_id, user_email),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    def update_designer_architecture(
        self,
        arch_id: int,
        user_email: str,
        name: str = None,
        shapes: list = None,
        connections: list = None,
        create_version: bool = True,
    ) -> Optional[Dict]:
        """Update a designer architecture and optionally create a version"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            import json

            # Verify ownership
            cursor.execute(
                """
                SELECT * FROM designer_architectures WHERE id = %s AND user_email = %s
            """,
                (arch_id, user_email),
            )
            existing = cursor.fetchone()

            if not existing:
                return None

            # Build update query dynamically
            updates = []
            values = []

            if name is not None:
                updates.append("name = %s")
                values.append(name)

            if shapes is not None:
                updates.append("shapes = %s")
                values.append(json.dumps(shapes))

                # Create version if shapes changed
                if create_version:
                    cursor.execute(
                        """
                        INSERT INTO designer_architecture_versions (architecture_id, shapes, connections)
                        VALUES (%s, %s, %s)
                    """,
                        (
                            arch_id,
                            json.dumps(shapes),
                            json.dumps(connections or existing["connections"]),
                        ),
                    )

            if connections is not None:
                updates.append("connections = %s")
                values.append(json.dumps(connections))

            if updates:
                updates.append("updated_at = CURRENT_TIMESTAMP")
                values.append(arch_id)
                values.append(user_email)

                cursor.execute(
                    f"""
                    UPDATE designer_architectures 
                    SET {', '.join(updates)}
                    WHERE id = %s AND user_email = %s
                    RETURNING id, user_email, name, shapes, connections, created_at, updated_at
                """,
                    values,
                )

                return dict(cursor.fetchone())

            return dict(existing)

    def delete_designer_architecture(self, arch_id: int, user_email: str) -> bool:
        """Delete a designer architecture (versions cascade deleted)"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                DELETE FROM designer_architectures 
                WHERE id = %s AND user_email = %s
                RETURNING id
            """,
                (arch_id, user_email),
            )
            deleted = cursor.fetchone()
            return deleted is not None

    def get_designer_architecture_versions(
        self, arch_id: int, user_email: str
    ) -> List[Dict]:
        """Get all versions of a designer architecture"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)

            # Verify ownership first
            cursor.execute(
                """
                SELECT id FROM designer_architectures WHERE id = %s AND user_email = %s
            """,
                (arch_id, user_email),
            )
            if not cursor.fetchone():
                return []

            cursor.execute(
                """
                SELECT * FROM designer_architecture_versions 
                WHERE architecture_id = %s 
                ORDER BY created_at DESC
            """,
                (arch_id,),
            )
            return [dict(row) for row in cursor.fetchall()]

    def delete_designer_architecture_version(
        self, version_id: int, user_email: str
    ) -> bool:
        """Delete a specific version"""
        with self.get_connection() as conn:
            cursor = conn.cursor()

            # Verify ownership through join
            cursor.execute(
                """
                DELETE FROM designer_architecture_versions v
                USING designer_architectures a
                WHERE v.id = %s 
                  AND v.architecture_id = a.id 
                  AND a.user_email = %s
                RETURNING v.id
            """,
                (version_id, user_email),
            )
            deleted = cursor.fetchone()
            return deleted is not None

    # ==================== ARCHITECTURE DOCUMENTATION CRUD ====================

    def save_architecture_documentation(
        self, architecture_id: int, user_email: str, content: str
    ) -> Dict:
        """Save or update documentation for an architecture"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)

            # Check if documentation already exists
            cursor.execute(
                """
                SELECT id FROM architecture_documentations 
                WHERE architecture_id = %s AND user_email = %s
            """,
                (architecture_id, user_email),
            )
            existing = cursor.fetchone()

            if existing:
                # Update existing
                cursor.execute(
                    """
                    UPDATE architecture_documentations 
                    SET content = %s, updated_at = CURRENT_TIMESTAMP
                    WHERE architecture_id = %s AND user_email = %s
                    RETURNING id, architecture_id, user_email, content, created_at, updated_at
                """,
                    (content, architecture_id, user_email),
                )
            else:
                # Insert new
                cursor.execute(
                    """
                    INSERT INTO architecture_documentations (architecture_id, user_email, content)
                    VALUES (%s, %s, %s)
                    RETURNING id, architecture_id, user_email, content, created_at, updated_at
                """,
                    (architecture_id, user_email, content),
                )

            return dict(cursor.fetchone())

    def get_architecture_documentation(
        self, architecture_id: int, user_email: str
    ) -> Optional[Dict]:
        """Get documentation for an architecture"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM architecture_documentations 
                WHERE architecture_id = %s AND user_email = %s
            """,
                (architecture_id, user_email),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    def get_all_user_documentations(self, user_email: str) -> List[Dict]:
        """Get all documentations for a user with architecture names"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT d.*, a.name as architecture_name
                FROM architecture_documentations d
                JOIN designer_architectures a ON d.architecture_id = a.id
                WHERE d.user_email = %s
                ORDER BY d.updated_at DESC
            """,
                (user_email,),
            )
            return [dict(row) for row in cursor.fetchall()]

    # ==================== PRESALES PIPELINE CRUD ====================

    def create_deal(
        self,
        project_id: int,
        user_email: str,
        name: str,
        client_name: str,
        value: float,
        stage: str = "sales",
        **kwargs,
    ) -> Dict:
        """Create a new deal"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                INSERT INTO deals (project_id, user_email, name, client_name, value, stage, 
                                   priority, win_probability, assigned_to, due_date, description)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING *
            """,
                (
                    project_id,
                    user_email,
                    name,
                    client_name,
                    value,
                    stage,
                    kwargs.get("priority", "medium"),
                    kwargs.get("win_probability", 50),
                    kwargs.get("assigned_to"),
                    kwargs.get("due_date"),
                    kwargs.get("description"),
                ),
            )
            return dict(cursor.fetchone())

    def get_project_deals(self, project_id: int, user_email: str) -> List[Dict]:
        """Get all deals for a project"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM deals 
                WHERE project_id = %s AND user_email = %s 
                ORDER BY updated_at DESC
            """,
                (project_id, user_email),
            )
            return [dict(row) for row in cursor.fetchall()]

    def get_deal(self, deal_id: int, user_email: str) -> Optional[Dict]:
        """Get a specific deal"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM deals WHERE id = %s AND user_email = %s
            """,
                (deal_id, user_email),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    def update_deal(self, deal_id: int, user_email: str, **kwargs) -> Optional[Dict]:
        """Update a deal"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)

            allowed_fields = [
                "name",
                "client_name",
                "value",
                "stage",
                "priority",
                "win_probability",
                "assigned_to",
                "due_date",
                "description",
            ]
            updates = []
            values = []

            for field in allowed_fields:
                if field in kwargs:
                    updates.append(f"{field} = %s")
                    values.append(kwargs[field])

            if not updates:
                return self.get_deal(deal_id, user_email)

            updates.append("updated_at = CURRENT_TIMESTAMP")
            values.extend([deal_id, user_email])

            cursor.execute(
                f"""
                UPDATE deals SET {', '.join(updates)}
                WHERE id = %s AND user_email = %s
                RETURNING *
            """,
                values,
            )

            result = cursor.fetchone()
            return dict(result) if result else None

    def delete_deal(self, deal_id: int, user_email: str) -> bool:
        """Delete a deal"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                DELETE FROM deals WHERE id = %s AND user_email = %s RETURNING id
            """,
                (deal_id, user_email),
            )
            return cursor.fetchone() is not None

    def create_deal_activity(
        self, deal_id: int, activity_type: str, title: str, **kwargs
    ) -> Dict:
        """Create a deal activity"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                INSERT INTO deal_activities (deal_id, activity_type, title, description, due_date, completed)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING *
            """,
                (
                    deal_id,
                    activity_type,
                    title,
                    kwargs.get("description"),
                    kwargs.get("due_date"),
                    kwargs.get("completed", False),
                ),
            )
            return dict(cursor.fetchone())

    def get_deal_activities(self, deal_id: int) -> List[Dict]:
        """Get all activities for a deal"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM deal_activities WHERE deal_id = %s ORDER BY created_at DESC
            """,
                (deal_id,),
            )
            return [dict(row) for row in cursor.fetchall()]

    def create_deal_insight(
        self, deal_id: int, insight_type: str, title: str, **kwargs
    ) -> Dict:
        """Create a deal insight"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                INSERT INTO deal_insights (deal_id, insight_type, title, description, priority)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING *
            """,
                (
                    deal_id,
                    insight_type,
                    title,
                    kwargs.get("description"),
                    kwargs.get("priority", "medium"),
                ),
            )
            return dict(cursor.fetchone())

    def get_deal_insights(self, deal_id: int) -> List[Dict]:
        """Get all insights for a deal"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM deal_insights WHERE deal_id = %s ORDER BY created_at DESC
            """,
                (deal_id,),
            )
            return [dict(row) for row in cursor.fetchall()]

    def create_client_share(self, project_id: int, share_token: str, **kwargs) -> Dict:
        """Create a client share link"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                INSERT INTO client_shares (project_id, share_token, client_email, expires_at)
                VALUES (%s, %s, %s, %s)
                RETURNING *
            """,
                (
                    project_id,
                    share_token,
                    kwargs.get("client_email"),
                    kwargs.get("expires_at"),
                ),
            )
            return dict(cursor.fetchone())

    def get_client_share(self, share_token: str) -> Optional[Dict]:
        """Get client share by token"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM client_shares WHERE share_token = %s
            """,
                (share_token,),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    def update_share_view_count(self, share_token: str):
        """Update view count for a share"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                UPDATE client_shares 
                SET view_count = view_count + 1, last_viewed_at = CURRENT_TIMESTAMP
                WHERE share_token = %s
            """,
                (share_token,),
            )

    def get_project_kpis(self, project_id: int, user_email: str) -> Dict:
        """Calculate KPIs for a project"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)

            # Get deal statistics
            cursor.execute(
                """
                SELECT 
                    COUNT(*) as total_deals,
                    COALESCE(SUM(value), 0) as total_value,
                    COALESCE(AVG(win_probability), 0) as avg_win_prob,
                    COUNT(CASE WHEN stage = 'high' THEN 1 END) as high_priority,
                    COUNT(CASE WHEN stage = 'at_risk' THEN 1 END) as at_risk
                FROM deals
                WHERE project_id = %s AND user_email = %s
            """,
                (project_id, user_email),
            )

            stats = cursor.fetchone()

            # Get AI insights count
            cursor.execute(
                """
                SELECT COUNT(*) as ai_insights
                FROM deal_insights di
                JOIN deals d ON di.deal_id = d.id
                WHERE d.project_id = %s AND d.user_email = %s
            """,
                (project_id, user_email),
            )

            insights = cursor.fetchone()

            return {
                "total_pipeline": float(stats["total_value"]) if stats else 0,
                "active_deals": stats["total_deals"] if stats else 0,
                "avg_win_prob": int(stats["avg_win_prob"]) if stats else 0,
                "high_probability": stats["high_priority"] if stats else 0,
                "at_risk": stats["at_risk"] if stats else 0,
                "ai_insights": insights["ai_insights"] if insights else 0,
            }

    # ==================== PROJECT Q&A CRUD ====================

    def init_qa_tables(self):
        """Initialize Q&A and recommendations tables"""
        with self.get_connection() as conn:
            cursor = conn.cursor()

            # Create project_qa_questions table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS project_qa_questions (
                    id SERIAL PRIMARY KEY,
                    project_id INTEGER NOT NULL,
                    user_email VARCHAR(255) NOT NULL,
                    question TEXT NOT NULL,
                    answer TEXT,
                    category VARCHAR(100) DEFAULT 'General',
                    priority VARCHAR(50) DEFAULT 'Medium',
                    status VARCHAR(50) DEFAULT 'pending',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create project_recommendations table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS project_recommendations (
                    id SERIAL PRIMARY KEY,
                    project_id INTEGER NOT NULL,
                    user_email VARCHAR(255) NOT NULL,
                    recommendations JSONB NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            # Create indexes
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_qa_project_id 
                ON project_qa_questions(project_id)
            """)
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_rec_project_id 
                ON project_recommendations(project_id)
            """)

            logger.info("✅ Q&A and recommendations tables initialized")

    def create_qa_question(
        self,
        project_id: int,
        user_email: str,
        question: str,
        category: str = "General",
        priority: str = "Medium",
    ) -> Dict:
        """Create a new Q&A question"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                INSERT INTO project_qa_questions (project_id, user_email, question, category, priority)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING *
            """,
                (project_id, user_email, question, category, priority),
            )
            return dict(cursor.fetchone())

    def get_project_questions(self, project_id: int, user_email: str) -> List[Dict]:
        """Get all Q&A questions for a project"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM project_qa_questions 
                WHERE project_id = %s AND user_email = %s 
                ORDER BY priority DESC, created_at DESC
            """,
                (project_id, user_email),
            )
            return [dict(row) for row in cursor.fetchall()]

    def update_qa_answer(
        self, question_id: int, user_email: str, answer: str
    ) -> Optional[Dict]:
        """Update the answer for a Q&A question"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                UPDATE project_qa_questions 
                SET answer = %s, status = 'answered', updated_at = CURRENT_TIMESTAMP
                WHERE id = %s AND user_email = %s
                RETURNING *
            """,
                (answer, question_id, user_email),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    def save_project_recommendations(
        self, project_id: int, user_email: str, recommendations: List[str]
    ) -> Dict:
        """Save or update recommendations for a project"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)

            # Check if recommendations already exist
            cursor.execute(
                """
                SELECT id FROM project_recommendations 
                WHERE project_id = %s AND user_email = %s
            """,
                (project_id, user_email),
            )
            existing = cursor.fetchone()

            import json

            if existing:
                cursor.execute(
                    """
                    UPDATE project_recommendations 
                    SET recommendations = %s, updated_at = CURRENT_TIMESTAMP
                    WHERE project_id = %s AND user_email = %s
                    RETURNING *
                """,
                    (json.dumps(recommendations), project_id, user_email),
                )
            else:
                cursor.execute(
                    """
                    INSERT INTO project_recommendations (project_id, user_email, recommendations)
                    VALUES (%s, %s, %s)
                    RETURNING *
                """,
                    (project_id, user_email, json.dumps(recommendations)),
                )

            return dict(cursor.fetchone())

    def get_project_recommendations(
        self, project_id: int, user_email: str
    ) -> Optional[Dict]:
        """Get recommendations for a project"""
        with self.get_connection() as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM project_recommendations 
                WHERE project_id = %s AND user_email = %s
            """,
                (project_id, user_email),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    # ==================== CLIENT MENTAL MODEL CRUD ====================

    def get_mental_model(
        self, client_id: str, user_email: str, platform: str = "custom_platform"
    ) -> Optional[Dict]:
        """Get mental model for a client"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM client_mental_models 
                WHERE client_id = %s AND user_email = %s
            """,
                (client_id, user_email),
            )
            result = cursor.fetchone()
            return dict(result) if result else None

    def create_mental_model(
        self,
        client_id: str,
        user_email: str,
        project_id: int = None,
        initial_data: Dict = None,
        platform: str = "custom_platform",
    ) -> Dict:
        """Create a new mental model for a client"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            import json

            # Use provided data or defaults
            data = initial_data or {}

            cursor.execute(
                """
                INSERT INTO client_mental_models (
                    client_id, user_email, project_id,
                    persona, communication, decision_psychology,
                    context_inference, org_maturity, constraints,
                    knowledge_state, behavior_policy, evidence_log, confidence
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (client_id, user_email) 
                DO UPDATE SET updated_at = CURRENT_TIMESTAMP
                RETURNING *
            """,
                (
                    client_id,
                    user_email,
                    project_id,
                    (
                        json.dumps(data.get("persona", {}))
                        if data.get("persona")
                        else None
                    ),
                    (
                        json.dumps(data.get("communication", {}))
                        if data.get("communication")
                        else None
                    ),
                    (
                        json.dumps(data.get("decision_psychology", {}))
                        if data.get("decision_psychology")
                        else None
                    ),
                    (
                        json.dumps(data.get("context_inference", {}))
                        if data.get("context_inference")
                        else None
                    ),
                    (
                        json.dumps(data.get("org_maturity", {}))
                        if data.get("org_maturity")
                        else None
                    ),
                    (
                        json.dumps(data.get("constraints", {}))
                        if data.get("constraints")
                        else None
                    ),
                    (
                        json.dumps(data.get("knowledge_state", {}))
                        if data.get("knowledge_state")
                        else None
                    ),
                    (
                        json.dumps(data.get("behavior_policy", {}))
                        if data.get("behavior_policy")
                        else None
                    ),
                    (
                        json.dumps(data.get("evidence_log", []))
                        if data.get("evidence_log")
                        else None
                    ),
                    (
                        json.dumps(data.get("confidence", {}))
                        if data.get("confidence")
                        else None
                    ),
                ),
            )
            return dict(cursor.fetchone())

    def update_mental_model(
        self,
        client_id: str,
        user_email: str,
        updates: Dict,
        platform: str = "custom_platform",
    ) -> Optional[Dict]:
        """Update specific fields of a mental model"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            import json

            # Build dynamic update query
            set_clauses = []
            values = []

            jsonb_fields = [
                "persona",
                "communication",
                "decision_psychology",
                "context_inference",
                "org_maturity",
                "constraints",
                "knowledge_state",
                "behavior_policy",
                "evidence_log",
                "confidence",
            ]

            for field in jsonb_fields:
                if field in updates:
                    # Use jsonb_merge to update only specified keys
                    set_clauses.append(
                        f"{field} = COALESCE({field}, '{{}}') || %s::jsonb"
                    )
                    values.append(json.dumps(updates[field]))

            if not set_clauses:
                return self.get_mental_model(client_id, user_email, platform)

            set_clauses.append("updated_at = CURRENT_TIMESTAMP")

            query = f"""
                UPDATE client_mental_models 
                SET {', '.join(set_clauses)}
                WHERE client_id = %s AND user_email = %s
                RETURNING *
            """
            values.extend([client_id, user_email])

            cursor.execute(query, values)
            result = cursor.fetchone()
            return dict(result) if result else None

    def add_evidence_to_mental_model(
        self,
        client_id: str,
        user_email: str,
        signal: str,
        inference: str,
        field: str,
        confidence: float,
        source: str = "chat",
        platform: str = "custom_platform",
    ) -> Optional[Dict]:
        """Add an evidence entry to the mental model's evidence log"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            import json
            from datetime import datetime

            evidence_entry = {
                "timestamp": datetime.utcnow().isoformat(),
                "signal": signal,
                "inference": inference,
                "field": field,
                "confidence": confidence,
                "source": source,
            }

            # Append to evidence_log and update confidence for the field
            cursor.execute(
                """
                UPDATE client_mental_models 
                SET 
                    evidence_log = COALESCE(evidence_log, '[]'::jsonb) || %s::jsonb,
                    confidence = jsonb_set(
                        COALESCE(confidence, '{"overall": 0.3, "fields": {}}'::jsonb),
                        '{fields, """
                + field
                + """}',
                        %s::jsonb
                    ),
                    updated_at = CURRENT_TIMESTAMP
                WHERE client_id = %s AND user_email = %s
                RETURNING *
            """,
                (
                    json.dumps([evidence_entry]),
                    json.dumps(confidence),
                    client_id,
                    user_email,
                ),
            )

            result = cursor.fetchone()
            return dict(result) if result else None

    def get_mental_models_for_project(
        self, project_id: int, user_email: str, platform: str = "custom_platform"
    ) -> List[Dict]:
        """Get all mental models for a project"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                """
                SELECT * FROM client_mental_models 
                WHERE project_id = %s AND user_email = %s
                ORDER BY updated_at DESC
            """,
                (project_id, user_email),
            )
            return [dict(row) for row in cursor.fetchall()]

    def delete_mental_model(
        self, client_id: str, user_email: str, platform: str = "custom_platform"
    ) -> bool:
        """Delete a mental model"""
        with self.get_connection_for_platform(platform) as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                DELETE FROM client_mental_models 
                WHERE client_id = %s AND user_email = %s
                RETURNING id
            """,
                (client_id, user_email),
            )
            return cursor.fetchone() is not None

    def get_behavior_policy_for_client(
        self, client_id: str, user_email: str, platform: str = "custom_platform"
    ) -> Dict:
        """Get the behavior policy that Diana should use for this client"""
        model = self.get_mental_model(client_id, user_email, platform)
        if not model:
            # Return defaults
            return {
                "explain_depth": "medium",
                "ask_questions_first": True,
                "max_questions": 8,
                "options_count": 2,
                "default_strategy": "min_ops",
                "tone": "confident",
                "language_level": "mixed",
                "avoid_services": [],
                "prefer_services": [],
            }

        # Derive behavior from mental model
        policy = model.get("behavior_policy", {})
        comm = model.get("communication", {})
        org = model.get("org_maturity", {})
        decision = model.get("decision_psychology", {})
        constraints = model.get("constraints", {})

        # Adapt based on maturity
        avoid_services = []
        prefer_services = []

        if org.get("devops_maturity") == "low":
            avoid_services.extend(["GKE", "Anthos", "Kubernetes"])
            prefer_services.extend(["Cloud Run", "App Engine", "Cloud Functions"])

        if org.get("security_maturity") == "low":
            prefer_services.extend(["Cloud Armor", "Secret Manager", "IAP"])

        # Adapt strategy based on primary driver
        driver = decision.get("primary_driver", "unknown")
        if driver == "cost":
            policy["default_strategy"] = "min_cost"
        elif driver == "speed":
            policy["default_strategy"] = "fastest_delivery"
        elif driver == "risk":
            policy["default_strategy"] = "max_reliability"

        # Adapt tone based on style
        style = comm.get("style", "unknown")
        if style == "anxious":
            policy["tone"] = "reassuring"
        elif style == "skeptical":
            policy["tone"] = "data_driven"

        return {
            **policy,
            "language_level": comm.get("language_level", "mixed"),
            "avoid_services": avoid_services,
            "prefer_services": prefer_services,
            "time_pressure": constraints.get("time_pressure", "medium"),
            "budget_sensitivity": constraints.get("budget_sensitivity", "medium"),
        }


# Global database instance
db = Database()

# Initialize designer tables
db.init_designer_tables()

# Initialize presales pipeline tables
db.init_presales_tables()

# Initialize Q&A tables
db.init_qa_tables()
