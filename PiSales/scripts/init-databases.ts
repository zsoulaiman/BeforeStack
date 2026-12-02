#!/usr/bin/env node
/**
 * Database Initialization Script
 * 
 * Run this script to create the database schemas for both platforms:
 * node scripts/init-databases.js
 */

const { Pool } = require('pg');

// Database configurations
const PLATFORM_DB_URL = process.env.PLATFORM_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/platform_db';
const ENTERPRISE_DB_URL = process.env.ENTERPRISE_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/enterprise_db';
const POSTGRES_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/postgres';

async function createDatabaseIfNotExists(dbName: string): Promise<void> {
  const pool = new Pool({ connectionString: POSTGRES_URL });
  
  try {
    // Check if database exists
    const result = await pool.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [dbName]
    );
    
    if (result.rows.length === 0) {
      // Create database
      await pool.query(`CREATE DATABASE ${dbName}`);
      console.log(`✅ Created database: ${dbName}`);
    } else {
      console.log(`ℹ️  Database already exists: ${dbName}`);
    }
  } catch (error: any) {
    if (error.code === '42P04') {
      // Database already exists
      console.log(`ℹ️  Database already exists: ${dbName}`);
    } else {
      throw error;
    }
  } finally {
    await pool.end();
  }
}

async function initializePlatformSchema(): Promise<void> {
  const pool = new Pool({ connectionString: PLATFORM_DB_URL });
  
  try {
    const { PLATFORM_SCHEMA } = await import('../lib/database/platform-db');
    await pool.query(PLATFORM_SCHEMA);
    console.log('✅ Platform database schema initialized');
  } finally {
    await pool.end();
  }
}

async function initializeEnterpriseSchema(): Promise<void> {
  const pool = new Pool({ connectionString: ENTERPRISE_DB_URL });
  
  try {
    const { ENTERPRISE_SCHEMA } = await import('../lib/database/enterprise-db');
    await pool.query(ENTERPRISE_SCHEMA);
    console.log('✅ Enterprise database schema initialized');
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  console.log('🚀 Starting database initialization...\n');
  
  try {
    // Create databases
    console.log('📦 Creating databases...');
    await createDatabaseIfNotExists('platform_db');
    await createDatabaseIfNotExists('enterprise_db');
    console.log('');
    
    // Initialize schemas
    console.log('📋 Initializing schemas...');
    await initializePlatformSchema();
    await initializeEnterpriseSchema();
    console.log('');
    
    console.log('🎉 All databases initialized successfully!');
    console.log('');
    console.log('Database URLs:');
    console.log(`  Platform:   ${PLATFORM_DB_URL}`);
    console.log(`  Enterprise: ${ENTERPRISE_DB_URL}`);
    console.log('');
    console.log('Next steps:');
    console.log('  1. Update your .env file with the database URLs');
    console.log('  2. Start your application');
    
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    process.exit(1);
  }
}

main();
