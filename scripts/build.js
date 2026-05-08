const fs = require('fs').promises;
const path = require('path');

async function build() {
  const rootDir = path.resolve(__dirname, '..');
  const testDir = path.join(rootDir, 'test');
  const templatePath = path.join(__dirname, 'test-template.html');
  const srcPath = path.join(rootDir, 'src', 'bright-sky-radar.js');

  // Read source javascript and template
  const srcContent = await fs.readFile(srcPath, 'utf8');
  const templateContent = await fs.readFile(templatePath, 'utf8');

  // Write test/test.html
  const testHtmlPath = path.join(testDir, 'test.html');
  const testHtml = templateContent.replace('{{SRC_CONTENT}}', srcContent);
  await fs.mkdir(testDir, { recursive: true });
  await fs.writeFile(testHtmlPath, testHtml, 'utf8');

  console.log(`Built ${testHtmlPath} with inlined bright-sky-radar.js`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
