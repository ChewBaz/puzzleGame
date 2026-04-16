// extract-inline-js.js
const fs = require('fs-extra');
const path = require('path');
const cheerio = require('cheerio');

const srcDir = './'; // your source folder
const distDir = './'; // output folder

fs.ensureDirSync(distDir);

const htmlFiles = fs.readdirSync(srcDir).filter(f => f.endsWith('.html'));

htmlFiles.forEach(file => {
  const filePath = path.join(srcDir, file);
  const html = fs.readFileSync(filePath, 'utf8');

  const $ = cheerio.load(html);

  $('script:not([src]):not([data-keep-inline])').each((i, el) => {
    const jsContent = $(el).html();
    const jsFileName = file.replace('.html', `.js`); //.inline${i}.js
    fs.writeFileSync(path.join(distDir, jsFileName), jsContent);

    // Replace inline script with reference to new JS file
    $(el).attr('src', `index-obfuscated.js`).html('');
  });

  fs.writeFileSync(path.join(distDir, file), $.html());
});

console.log('✅ Inline scripts extracted to separate JS files.');