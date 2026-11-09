exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
        CREATE TABLE transfers (
        id                      UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        idempotency_key         TEXT            NOT NULL UNIQUE,
        created_at              TIMESTAMPTZ     NOT NULL DEFAULT now(),
        status                  TEXT            NOT NULL  DEFAULT 'pending'
                                CHECK           (status IN ('pending', 'settled', 'failed', 'refunded')),                
        error_message           TEXT,
        currency                TEXT            NOT NULL CHECK  (currency = upper(currency)),
        amount                  BIGINT          NOT NULL CHECK  (amount > 0)
        );
        `);
};

exports.down = (pgm) => {
  pgm.sql(`DROP TABLE transfers;`);
};
