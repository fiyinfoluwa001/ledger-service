exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
        CREATE TABLE ledger_entries (
        id                      UUID            PRIMARY KEY DEFAULT   gen_random_uuid(),
        transfer_id             UUID            NOT NULL REFERENCES transfers(id) ON DELETE RESTRICT,
        account_id              UUID            NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        amount                  BIGINT          NOT NULL CHECK (amount != 0),
        created_at              TIMESTAMPTZ     NOT NULL DEFAULT now(),
        currency                TEXT            NOT NULL CHECK (currency = upper(currency))
        );
        `);
};

exports.down = (pgm) => {
  pgm.sql(`DROP TABLE ledger_entries;`);
};
