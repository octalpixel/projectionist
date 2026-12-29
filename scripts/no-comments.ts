import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.ts', '*.css', '*.html', '*.js'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter(Boolean);

const COMMENT = /(^|\s)(\/\/|\/\*)|<!--/;
const found = files.flatMap((file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line, index) => (COMMENT.test(line) && !line.includes('COMMENT =') ? [`${file}:${index + 1}: ${line.trim()}`] : [])),
);

if (found.length > 0) {
  console.error(`Remove these comments. Move lasting knowledge to docs/.\n${found.join('\n')}`);
  process.exit(1);
}
