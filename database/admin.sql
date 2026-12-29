-- Superadmin role. Applied once; scripts/superadmin.mjs checks before applying.
ALTER TABLE users ADD COLUMN role ENUM('user','superadmin') NOT NULL DEFAULT 'user';
