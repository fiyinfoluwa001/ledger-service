/**
 * Example migration — intentionally empty.
 *
 * Run `npm run db:create -- <name>` to scaffold a new migration.
 * node-pg-migrate timestamps the filename automatically.
 *
 * Inside each function you can either:
 *   - use the builder API: pgm.createTable('accounts', { ... })
 *   - write raw SQL:        pgm.sql('CREATE TABLE ...')
 *
 * @param {import('node-pg-migrate').MigrationBuilder} pgm
 */
exports.up = (pgm) => {
  // TODO: Add your CREATE TABLE / ALTER TABLE statements here.
  void pgm;
};

/**
 * @param {import('node-pg-migrate').MigrationBuilder} pgm
 */
exports.down = (pgm) => {
  // TODO: Add the inverse statements (DROP TABLE / ALTER TABLE) here.
  void pgm;
};
