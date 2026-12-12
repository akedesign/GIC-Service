CREATE TABLE IF NOT EXISTS referral_ledger (
 generation INTEGER PRIMARY KEY,
 revision INTEGER NOT NULL,
 payload TEXT NOT NULL
);
