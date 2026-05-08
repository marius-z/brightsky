const fs = require('fs').promises;
const path = require('path');

async function clean() {
  const rootDir = path.resolve(__dirname, '..');
  const testDir = path.join(rootDir, 'test');

  await fs.rm(testDir, { recursive: true, force: true });
  
  console.log(`Removed ${testDir} directory.`);
}

clean().catch((err) => {
  console.error(err);
  process.exit(1);
});