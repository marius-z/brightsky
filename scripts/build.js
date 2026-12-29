const fs = require('fs').promises;
const path = require('path');

async function build() {
  const rootDir = path.resolve(__dirname, '..');
  const srcDir = path.join(rootDir, 'src');
  const distDir = path.join(rootDir, 'dist');
  
  const jsFileName = 'brightsky-radar.js';
  const osmFileName = 'osm.js';
  const indexFileName = 'index.html';
  const inlineFileName = 'inline.html';
  const inlineTemplateFileName = 'inline-template.html';

  // clean dist directory
  await fs.rm(distDir, { recursive: true, force: true });
  console.log(`Removed/cleaned ${distDir} directory.`);

  // recreate dist directory
  await fs.mkdir(distDir, { recursive: true });

  // copy index.html
  const srcIndexPath = path.join(srcDir, indexFileName);
  const distIndexPath = path.join(distDir, indexFileName);
  await fs.copyFile(srcIndexPath, distIndexPath);
  console.log(`Copied ${srcIndexPath} to ${distIndexPath}`);

  // copy brightsky-radar.js
  const srcJsPath = path.join(srcDir, jsFileName);
  const distJsPath = path.join(distDir, jsFileName);
  await fs.copyFile(srcJsPath, distJsPath);
  console.log(`Copied ${srcJsPath} to ${distJsPath}`);

  // copy osm.js
  const srcOsmPath = path.join(srcDir, osmFileName);
  const distOsmPath = path.join(distDir, osmFileName);
  await fs.copyFile(srcOsmPath, distOsmPath);
  console.log(`Copied ${srcOsmPath} to ${distOsmPath}`);

  // create inline.html
  const srcTemplatePath = path.join(srcDir, inlineTemplateFileName);
  const srcContent = await fs.readFile(srcJsPath, 'utf8');
  const templateContent = await fs.readFile(srcTemplatePath, 'utf8');

  const inlineHtmlPath = path.join(distDir, inlineFileName);
  const inlineHtml = templateContent.replace('{{SRC_CONTENT}}', srcContent);
  await fs.writeFile(inlineHtmlPath, inlineHtml, 'utf8');

  console.log(`Built ${inlineHtmlPath} with inlined ${jsFileName}`);

  console.log(`\nCopy and/or open ${inlineFileName} anywhere.`);
  console.log(`Or run 'npm run serve' to start a local server.`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
