#!/usr/bin/env node
const { writeFileSync } = require('fs');
const { join } = require('path');

const name = process.argv[2];
if (!name) {
  console.error('Usage: npm run db:create -- <migration-name>');
  process.exit(1);
}

const d = new Date();
const pad = (n) => String(n).padStart(2, '0');
const ts =
  d.getFullYear() +
  pad(d.getMonth() + 1) +
  pad(d.getDate()) +
  pad(d.getHours()) +
  pad(d.getMinutes()) +
  pad(d.getSeconds());

const filename = join(process.cwd(), 'migrations', `${ts}_${name}.js`);

const template = `exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(\`
    -- TODO: Add your CREATE TABLE / ALTER TABLE / CREATE INDEX statements here.
  \`);
};

exports.down = (pgm) => {
  pgm.sql(\`
    -- TODO: Add the inverse statements here (DROP TABLE / DROP INDEX etc.).
  \`);
};
`;

writeFileSync(filename, template);
console.log(`Created migrations/${ts}_${name}.js`);
