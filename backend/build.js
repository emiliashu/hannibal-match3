const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

async function build() {
  const source = path.resolve(__dirname, '../frontend');
  const files = await fs.readdir(source, { recursive: true });
  for (const file of files.filter(name => name.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', path.join(source, file)], { stdio: 'inherit' });
  }
  await fs.cp(source, path.join(__dirname, 'dist'), { recursive: true });
  console.log('Frontend copied to backend/dist');
}

build().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
