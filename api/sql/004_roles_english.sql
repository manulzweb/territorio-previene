-- 004 · Data migration: Spanish role values stored by Better Auth -> English (NAMING.md §2). Idempotent.
-- Better Auth's admin plugin may store several roles separated by commas.
UPDATE "user"
   SET role = array_to_string(ARRAY(
         SELECT CASE trim(r) WHEN 'planificador' THEN 'planner' WHEN 'campo' THEN 'field' WHEN 'familia' THEN 'family' ELSE trim(r) END
           FROM unnest(string_to_array(role, ',')) AS r), ',')
 WHERE role ~ '(^|,)\s*(planificador|campo|familia)\s*(,|$)';
