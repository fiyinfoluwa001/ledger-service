exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
        CREATE TABLE accounts (
        id                  UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
        name                TEXT          NOT NULL,
        currency            TEXT          NOT NULL CHECK (currency = upper(currency)),
        created_at          TIMESTAMPTZ    NOT NULL DEFAULT now()
        );
        `);
};

exports.down = (pgm) => {
  pgm.sql(`DROP TABLE accounts;`);
};
