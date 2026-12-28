-- Executed only on first database initialization.
-- Enable PostGIS and create isolated test database.
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

SELECT 'CREATE DATABASE crewline_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'crewline_test')\gexec

\c crewline_test
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
