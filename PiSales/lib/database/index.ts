/**
 * Database Index - Export all database utilities
 */

export * from './platform-db';
export * from './enterprise-db';

import { initializePlatformDatabase } from './platform-db';
import { initializeEnterpriseDatabase } from './enterprise-db';

/**
 * Initialize both databases
 */
export async function initializeAllDatabases(): Promise<void> {
  console.log('🚀 Initializing databases...');
  
  try {
    await initializePlatformDatabase();
    await initializeEnterpriseDatabase();
    console.log('✅ All databases initialized successfully');
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    throw error;
  }
}
