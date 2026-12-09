-- 007 · The alerts, notifications and family modules now use the English tables (NAMING.md §5).
-- Drop the temporary Spanish compatibility views from 005. Views only: no table or row is touched.
DROP VIEW IF EXISTS auditoria;
DROP VIEW IF EXISTS zona_elemento;
DROP VIEW IF EXISTS hogar;
DROP VIEW IF EXISTS inmueble;
DROP VIEW IF EXISTS ingesta;
