/**
 * TEST SCRIPT - Run with: npx ts-node scripts/test-gcs.ts
 * Or add to package.json: "test:gcs": "ts-node scripts/test-gcs.ts"
 */

import { Storage } from '@google-cloud/storage';
import * as fs from 'fs';
import * as path from 'path';

async function testGCS() {
  console.log('========================================');
  console.log('GCS CONNECTION TEST');
  console.log('========================================\n');

  // 1. Check service account file
  const possiblePaths = [
    '/app/mistio-account.json',
    path.join(process.cwd(), 'mistio-account.json'),
    './mistio-account.json'
  ];

  let keyFilePath: string | null = null;
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      keyFilePath = p;
      console.log(`✅ Service account found: ${p}`);
      break;
    } else {
      console.log(`❌ Not found: ${p}`);
    }
  }

  if (!keyFilePath) {
    console.error('\n❌ FATAL: No service account file found!');
    return;
  }

  // 2. Initialize storage
  console.log('\n--- Initializing Storage ---');
  let storage: Storage;
  try {
    storage = new Storage({
      keyFilename: keyFilePath,
      projectId: 'mistio-479814'
    });
    console.log('✅ Storage client initialized');
  } catch (error) {
    console.error('❌ Failed to initialize storage:', error);
    return;
  }

  // 3. Test bucket access
  const bucketName = 'custom_platform';
  console.log(`\n--- Testing bucket: ${bucketName} ---`);
  
  try {
    const bucket = storage.bucket(bucketName);
    const [exists] = await bucket.exists();
    console.log(`✅ Bucket exists: ${exists}`);
    
    if (!exists) {
      console.error('❌ Bucket does not exist!');
      return;
    }
  } catch (error) {
    console.error('❌ Error checking bucket:', error);
    return;
  }

  // 4. Test creating a file
  const testPath = 'test_folder/test_file_' + Date.now() + '.txt';
  console.log(`\n--- Creating test file: ${testPath} ---`);
  
  try {
    const bucket = storage.bucket(bucketName);
    const file = bucket.file(testPath);
    await file.save('test content', { contentType: 'text/plain' });
    console.log('✅ Test file created successfully!');
    
    // Clean up
    await file.delete();
    console.log('✅ Test file deleted');
  } catch (error: any) {
    console.error('❌ Error creating test file:', error.message);
    console.error('Full error:', error);
    return;
  }

  // 5. Test the actual project folder creation path
  const userEmail = 'so.zarria@gmail.com';
  const orgName = 'iioo';
  const projectName = 'test_project_' + Date.now();
  
  const sanitizedEmail = userEmail.toLowerCase().replace('@', '_at_').replace(/\./g, '_');
  const sanitizedOrg = orgName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const sanitizedProject = projectName.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  
  const filesPath = `${sanitizedEmail}/orgs/${sanitizedOrg}/${sanitizedProject}/files/.keep`;
  const imagesPath = `${sanitizedEmail}/orgs/${sanitizedOrg}/${sanitizedProject}/images/.keep`;
  
  console.log(`\n--- Testing actual project paths ---`);
  console.log(`Files path: ${filesPath}`);
  console.log(`Images path: ${imagesPath}`);
  
  try {
    const bucket = storage.bucket(bucketName);
    
    // Create files folder
    console.log('\nCreating files folder...');
    const filesFile = bucket.file(filesPath);
    await filesFile.save('', { contentType: 'text/plain' });
    console.log('✅ Files folder created!');
    
    // Create images folder
    console.log('Creating images folder...');
    const imagesFile = bucket.file(imagesPath);
    await imagesFile.save('', { contentType: 'text/plain' });
    console.log('✅ Images folder created!');
    
    console.log('\n========================================');
    console.log('✅ ALL TESTS PASSED!');
    console.log('========================================');
    console.log(`\nCheck your GCS bucket for:`);
    console.log(`  ${sanitizedEmail}/orgs/${sanitizedOrg}/${sanitizedProject}/`);
    
  } catch (error: any) {
    console.error('❌ Error creating project folders:', error.message);
    console.error('Full error:', error);
  }
}

testGCS().catch(console.error);
