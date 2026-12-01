CREATE SCHEMA IF NOT EXISTS serodeep_auth;

CREATE TABLE IF NOT EXISTS serodeep_auth.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    workspace_name TEXT NOT NULL,
    password_hash TEXT,
    google_subject TEXT,
    role TEXT NOT NULL DEFAULT 'unassigned'
        CHECK (role IN ('unassigned', 'viewer', 'ml_analyst', 'workspace_admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE serodeep_auth.users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE serodeep_auth.users ADD COLUMN IF NOT EXISTS google_subject TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_google_subject_idx
    ON serodeep_auth.users (google_subject)
    WHERE google_subject IS NOT NULL;

CREATE TABLE IF NOT EXISTS serodeep_auth.sessions (
    token_hash CHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES serodeep_auth.users (id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx
    ON serodeep_auth.sessions (user_id);

CREATE INDEX IF NOT EXISTS sessions_expiration_idx
    ON serodeep_auth.sessions (expires_at);
