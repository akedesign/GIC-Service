"""SQLite checks for the proposed D1 schema; these are not cloud integration tests."""
import pathlib
import sqlite3
import unittest

SCHEMA = pathlib.Path(__file__).parents[1] / 'migrations' / '0001_initial.sql'
NOW = '2026-12-01T00:00:00.000Z'


class SchemaTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.executescript(SCHEMA.read_text())
        self.db.execute('INSERT INTO users (id,username,role,password_hash,password_salt,password_algorithm,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
                        ('u1', 'owner', 'Manager', 'test-only', 'test-only', 'test-only', NOW, NOW))
        self.db.execute('INSERT INTO records (kind,id,display_number,payload_json,created_at,updated_at,updated_by) VALUES (?,?,?,?,?,?,?)',
                        ('client', 'c1', '270001', '{}', NOW, NOW, 'u1'))
        self.db.commit()

    def tearDown(self):
        self.db.close()

    def test_stale_editor_cannot_overwrite_new_revision(self):
        sql = "UPDATE records SET payload_json=?, revision=revision+1 WHERE kind='client' AND id='c1' AND revision=?"
        self.assertEqual(self.db.execute(sql, ('{"company":"new"}', 1)).rowcount, 1)
        self.assertEqual(self.db.execute(sql, ('{"company":"stale"}', 1)).rowcount, 0)
        self.assertEqual(self.db.execute('SELECT payload_json,revision FROM records').fetchone(), ('{"company":"new"}', 2))

    def test_duplicate_display_number_is_rejected(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute('INSERT INTO records (kind,id,display_number,payload_json,created_at,updated_at,updated_by) VALUES (?,?,?,?,?,?,?)',
                            ('client', 'c2', '270001', '{}', NOW, NOW, 'u1'))

    def test_history_survives_record_removal_and_deduplicates(self):
        sql = 'INSERT INTO events (event_id,entity_kind,entity_id,event_type,actor_json,payload_json,server_received_at,clock_source,source) VALUES (?,?,?,?,?,?,?,?,?)'
        values = ('e1', 'client', 'c1', 'client.created', '{}', '{}', NOW, 'device', 'legacy-import')
        self.db.execute(sql, values)
        self.db.execute("DELETE FROM records WHERE id='c1'")
        self.assertEqual(self.db.execute('SELECT count(*) FROM events').fetchone()[0], 1)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(sql, values)

    def test_failed_batch_rolls_back_prior_record_change(self):
        with self.assertRaises(sqlite3.IntegrityError):
            with self.db:
                self.db.execute("UPDATE records SET revision=2")
                self.db.execute("INSERT INTO records SELECT * FROM records")
        self.assertEqual(self.db.execute('SELECT revision FROM records').fetchone()[0], 1)

    def test_invalid_or_oversized_payload_is_rejected(self):
        for payload in ('not json', '{"x":"' + 'ก' * 400000 + '"}'):
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute('UPDATE records SET payload_json=?', (payload,))

    def test_file_requires_existing_owner_record(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute('INSERT INTO files (id,object_key,owner_kind,owner_id,filename,mime_type,byte_size,sha256,state,uploaded_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                            ('f1', 'private/f1', 'client', 'missing', 'audit.pdf', 'application/pdf', 100, 'test-hash', 'staged', 'u1', NOW))


if __name__ == '__main__':
    unittest.main()
