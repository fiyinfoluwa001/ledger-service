exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE transfers
      ADD COLUMN from_account_id UUID NOT NULL REFERENCES accounts(id),
      ADD COLUMN to_account_id   UUID NOT NULL REFERENCES accounts(id);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE transfers
      DROP COLUMN from_account_id,
      DROP COLUMN to_account_id;
  `);
};
