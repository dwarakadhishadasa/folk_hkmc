-- One sign-in per person, one staff record per program.
--
-- `public.users.id` was both the staff record's key and the person's sign-in
-- id, so a person could hold one record, in one program. FOLK and Gita Life
-- share this database, so an email used in FOLK was refused in Gita Life.
-- `UNIQUE (program_id, email)` already allowed it; only the key did not.
--
-- After this migration:
--   * `users.id` is the staff record's own id. Every existing record keeps its
--     id, so nothing that points at a staff record changes.
--   * `users.auth_user_id` is the sign-in (`auth.users.id`), once per program.
--   * The read rules compare with `caller_user_id()`: the caller's Active record
--     in the program the app names in its `x-program-id` header. The header only
--     chooses between records the caller already has. Naming a program they are
--     not in reads nothing.
--
-- Run this BEFORE deploying the code that reads `auth_user_id`. The app version
-- that is live meanwhile keeps working: it sends no header and writes no
-- `auth_user_id`, so the trigger in section 2 fills the column from `id`, and
-- `caller_user_id()` falls back to the record whose id is the sign-in id, which
-- is every record that exists today.
--
-- Re-runnable. Policies are altered in place, so no table is ever without one,
-- and a policy that is missing stops the migration instead of being recreated.

-- Give up quickly, changing nothing, rather than queue behind a long read and
-- hold up every staff page.
SET LOCAL lock_timeout = '10s';

-- ============================================================================
-- 1. The staff record's own id, and the sign-in it belongs to.
-- ============================================================================
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS auth_user_id UUID;

UPDATE public.users SET auth_user_id = id WHERE auth_user_id IS NULL;

ALTER TABLE public.users ALTER COLUMN auth_user_id SET NOT NULL;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_auth_user_id_fkey;
ALTER TABLE public.users
  ADD CONSTRAINT users_auth_user_id_fkey
  FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_auth_user_id_program_id_key;
ALTER TABLE public.users
  ADD CONSTRAINT users_auth_user_id_program_id_key UNIQUE (auth_user_id, program_id);

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_id_fkey;
ALTER TABLE public.users ALTER COLUMN id SET DEFAULT gen_random_uuid();

COMMENT ON COLUMN public.users.id IS
  'The staff record. A person''s first record reuses their sign-in id; a record in a second program has its own.';
COMMENT ON COLUMN public.users.auth_user_id IS
  'The sign-in this record belongs to (auth.users.id). One person may have one record per program.';

-- ============================================================================
-- 2. A writer that does not know the new column still works.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.users_default_auth_user_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.auth_user_id IS NULL THEN
    NEW.auth_user_id := NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.users_default_auth_user_id() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS users_default_auth_user_id ON public.users;
CREATE TRIGGER users_default_auth_user_id
  BEFORE INSERT ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.users_default_auth_user_id();

-- ============================================================================
-- 3. Who is calling. `caller_user_id()` is the one place that turns a sign-in
--    into a staff record; the other helpers keep their rules and ask it.
-- ============================================================================

-- NULL unless the caller has an Active record in the requested program.
CREATE OR REPLACE FUNCTION public.caller_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.id
  FROM public.users u
  CROSS JOIN (
    SELECT NULLIF(
      NULLIF(current_setting('request.headers', true), '')::json ->> 'x-program-id',
      ''
    ) AS program_id
  ) requested
  WHERE u.auth_user_id = auth.uid()
    AND u.status = 'Active'
    AND CASE
      WHEN requested.program_id IS NULL THEN u.id = u.auth_user_id
      ELSE u.program_id = requested.program_id
    END
$$;

REVOKE ALL ON FUNCTION public.caller_user_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.caller_user_id() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.caller_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.role
  FROM public.users u
  WHERE u.id = public.caller_user_id()
    AND u.status = 'Active'
$$;

CREATE OR REPLACE FUNCTION public.caller_program_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.program_id
  FROM public.users u
  WHERE u.id = public.caller_user_id()
    AND u.status = 'Active'
$$;

CREATE OR REPLACE FUNCTION public.caller_assigned_preacher_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id
  FROM public.users u
  JOIN public.users p ON p.id = u.assigned_preacher_id
  WHERE u.id = public.caller_user_id()
    AND u.status = 'Active'
    AND p.status = 'Active'
    AND p.program_id = u.program_id
    AND p.role IN ('Admin', 'Preacher')
$$;

CREATE OR REPLACE FUNCTION public.caller_effective_location_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN u.role = 'Preacher' THEN COALESCE(u.location_ids, '{}'::uuid[])
    WHEN u.role IN ('Volunteer', 'Assistant') THEN (
      SELECT COALESCE(p.location_ids, '{}'::uuid[])
      FROM public.users p
      WHERE p.id = u.assigned_preacher_id
        AND p.status = 'Active'
        AND p.program_id = u.program_id
        AND p.role IN ('Admin', 'Preacher')
    )
    ELSE '{}'::uuid[]
  END
  FROM public.users u
  WHERE u.id = public.caller_user_id()
    AND u.status = 'Active'
$$;

-- Every session whose attendance the caller may read. The attendance rule used to
-- ask `caller_can_read_attendance_session()` for each row, and the contacts page
-- reads every attendance row in the program; this answers once per query.
CREATE OR REPLACE FUNCTION public.caller_attendance_session_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(array_agg(s.id), '{}'::uuid[])
  FROM public.sessions s
  WHERE s.program_id = (SELECT public.caller_program_id())
    AND (
      (SELECT public.caller_role()) = 'Admin'
      OR (
        (SELECT public.caller_role()) = 'Preacher'
        AND (
          s.preacher_id = (SELECT public.caller_user_id())
          OR s.created_by = (SELECT public.caller_user_id())
          OR s.created_by IN (
            SELECT u.id
            FROM public.users u
            WHERE u.assigned_preacher_id = (SELECT public.caller_user_id())
              AND u.status = 'Active'
          )
        )
      )
      OR (
        (SELECT public.caller_role()) = 'Assistant'
        AND (SELECT public.caller_assigned_preacher_id()) IS NOT NULL
        AND (
          s.preacher_id = (SELECT public.caller_assigned_preacher_id())
          OR s.created_by = (SELECT public.caller_assigned_preacher_id())
          OR s.created_by = (SELECT public.caller_user_id())
        )
      )
    )
$$;

REVOKE ALL ON FUNCTION public.caller_attendance_session_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.caller_attendance_session_ids() TO authenticated, service_role;

-- No rule asks this any more. Kept, and answered from the list above, so the two
-- cannot disagree.
CREATE OR REPLACE FUNCTION public.caller_can_read_attendance_session(p_session_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(p_session_id = ANY (public.caller_attendance_session_ids()), false)
$$;

CREATE OR REPLACE FUNCTION public.caller_assignable_user_ids()
RETURNS UUID[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller public.users%ROWTYPE;
  v_base UUID[];
BEGIN
  SELECT u.* INTO v_caller
  FROM public.users u
  WHERE u.id = public.caller_user_id()
    AND u.status = 'Active';

  IF NOT FOUND THEN
    RETURN '{}'::uuid[];
  END IF;

  v_base := CASE v_caller.role
    WHEN 'Admin' THEN (
      SELECT COALESCE(array_agg(s.id), '{}'::uuid[])
      FROM public.users s
      WHERE s.program_id = v_caller.program_id
        AND s.status = 'Active'
    )
    WHEN 'Preacher' THEN (
      SELECT COALESCE(array_agg(s.id), '{}'::uuid[])
      FROM public.users s
      WHERE s.program_id = v_caller.program_id
        AND s.status = 'Active'
        AND s.assigned_preacher_id = v_caller.id
    ) || v_caller.id
    WHEN 'Assistant' THEN (
      SELECT COALESCE(array_agg(s.id), '{}'::uuid[])
      FROM public.users s
      WHERE s.program_id = v_caller.program_id
        AND s.status = 'Active'
        AND s.assigned_preacher_id = public.caller_assigned_preacher_id()
    ) || v_caller.id || CASE
      WHEN public.caller_assigned_preacher_id() IS NOT NULL
        THEN ARRAY[public.caller_assigned_preacher_id()]::uuid[]
      ELSE '{}'::uuid[]
    END
    ELSE '{}'::uuid[]
  END;

  RETURN (
    SELECT COALESCE(array_agg(candidate.id), '{}'::uuid[])
    FROM unnest(v_base) AS candidate(id)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.dialer_callers dc
      WHERE dc.user_id = candidate.id
        AND dc.is_active = false
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.caller_assistant_user_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(array_agg(u.id), ARRAY[]::UUID[])
  FROM public.users u
  WHERE u.assigned_preacher_id = public.caller_user_id()
    AND u.status = 'Active'
$$;

-- ============================================================================
-- 4. The read rules. Each one is the rule in force today with `auth.uid()`
--    replaced by the caller's staff record. `(SELECT ...)` makes Postgres ask
--    who is calling once per query; without it every helper runs once per row,
--    and each now has a second look-up to do. The last six rules never named
--    `auth.uid()`; they are here for that reason alone.
-- ============================================================================
ALTER POLICY "Users can read own row or program rows as admin" ON public.users
  USING (
    (SELECT public.caller_role()) IS NOT NULL
    AND (
      id = (SELECT public.caller_user_id())
      OR ((SELECT public.caller_role()) = 'Admin' AND program_id = (SELECT public.caller_program_id()))
    )
  );

ALTER POLICY "Contacts are scoped by caller role and program" ON public.contacts
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (
      (SELECT public.caller_role()) = 'Admin'
      OR ((SELECT public.caller_role()) = 'Preacher' AND assigned_preacher_id = (SELECT public.caller_user_id()))
      OR ((SELECT public.caller_role()) = 'Assistant' AND assigned_preacher_id = (SELECT public.caller_assigned_preacher_id()))
    )
  );

ALTER POLICY "Sessions are scoped by creator, preacher and program" ON public.sessions
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (
      (SELECT public.caller_role()) = 'Admin'
      OR (
        (SELECT public.caller_role()) = 'Preacher'
        AND (
          preacher_id = (SELECT public.caller_user_id())
          OR created_by = (SELECT public.caller_user_id())
          OR created_by IN (
            SELECT u.id
            FROM public.users u
            WHERE u.assigned_preacher_id = (SELECT public.caller_user_id())
              AND u.status = 'Active'
          )
        )
      )
      OR (
        (SELECT public.caller_role()) = 'Assistant'
        AND (SELECT public.caller_assigned_preacher_id()) IS NOT NULL
        AND (
          preacher_id = (SELECT public.caller_assigned_preacher_id())
          OR created_by = (SELECT public.caller_assigned_preacher_id())
          OR created_by = (SELECT public.caller_user_id())
        )
      )
    )
  );

ALTER POLICY "dialer_campaigns are scoped like sessions" ON public.dialer_campaigns
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (
      ((SELECT public.caller_role()) = 'Admin' AND created_by = (SELECT public.caller_user_id()))
      OR (
        (SELECT public.caller_role()) = 'Preacher'
        AND (
          owner_preacher_id = (SELECT public.caller_user_id())
          OR created_by = (SELECT public.caller_user_id())
          OR created_by IN (
            SELECT u.id
            FROM public.users u
            WHERE u.assigned_preacher_id = (SELECT public.caller_user_id())
              AND u.status = 'Active'
          )
        )
      )
      OR (
        (SELECT public.caller_role()) = 'Assistant'
        AND (SELECT public.caller_assigned_preacher_id()) IS NOT NULL
        AND (
          owner_preacher_id = (SELECT public.caller_assigned_preacher_id())
          OR created_by = (SELECT public.caller_assigned_preacher_id())
          OR created_by = (SELECT public.caller_user_id())
        )
      )
    )
  );

ALTER POLICY "dialer_campaigns are readable by an own caller" ON public.dialer_campaigns
  USING (
    program_id = (SELECT public.caller_program_id())
    AND EXISTS (
      SELECT 1
      FROM public.dialer_assignments a
      JOIN public.dialer_callers c ON c.id = a.caller_id
      WHERE a.campaign_id = dialer_campaigns.id
        AND c.program_id = dialer_campaigns.program_id
        AND c.user_id = (SELECT public.caller_user_id())
    )
  );

ALTER POLICY "dialer_callers are readable by an own caller" ON public.dialer_callers
  USING (
    program_id = (SELECT public.caller_program_id())
    AND user_id = (SELECT public.caller_user_id())
  );

ALTER POLICY "dialer_assignments are readable by scoped campaign admins" ON public.dialer_assignments
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (
      (SELECT public.caller_role()) = 'Admin'
      OR ((SELECT public.caller_role()) = 'Preacher' AND EXISTS (
        SELECT 1 FROM public.contacts ct
        WHERE ct.id = dialer_assignments.contact_id
          AND ct.assigned_preacher_id = (SELECT public.caller_user_id())
      ))
      OR ((SELECT public.caller_role()) = 'Assistant' AND EXISTS (
        SELECT 1 FROM public.contacts ct
        WHERE ct.id = dialer_assignments.contact_id
          AND ct.assigned_preacher_id = (SELECT public.caller_assigned_preacher_id())
      ))
    )
  );

ALTER POLICY "dialer_assignments are readable by an own caller" ON public.dialer_assignments
  USING (
    program_id = (SELECT public.caller_program_id())
    AND EXISTS (
      SELECT 1 FROM public.dialer_callers c
      WHERE c.id = dialer_assignments.caller_id
        AND c.program_id = dialer_assignments.program_id
        AND c.user_id = (SELECT public.caller_user_id())
    )
  );

ALTER POLICY "dialer_call_logs are readable by scoped campaign admins" ON public.dialer_call_logs
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (
      (SELECT public.caller_role()) = 'Admin'
      OR ((SELECT public.caller_role()) = 'Preacher' AND EXISTS (
        SELECT 1
        FROM public.dialer_assignments a
        JOIN public.contacts ct ON ct.id = a.contact_id
        WHERE a.id = dialer_call_logs.assignment_id
          AND ct.assigned_preacher_id = (SELECT public.caller_user_id())
      ))
      OR ((SELECT public.caller_role()) = 'Assistant' AND EXISTS (
        SELECT 1
        FROM public.dialer_assignments a
        JOIN public.contacts ct ON ct.id = a.contact_id
        WHERE a.id = dialer_call_logs.assignment_id
          AND ct.assigned_preacher_id = (SELECT public.caller_assigned_preacher_id())
      ))
    )
  );

ALTER POLICY "dialer_call_logs are readable by an own caller" ON public.dialer_call_logs
  USING (
    program_id = (SELECT public.caller_program_id())
    AND EXISTS (
      SELECT 1 FROM public.dialer_callers c
      WHERE c.id = dialer_call_logs.caller_id
        AND c.program_id = dialer_call_logs.program_id
        AND c.user_id = (SELECT public.caller_user_id())
    )
  );

ALTER POLICY "dialer_survey_questions are readable by an own caller" ON public.dialer_survey_questions
  USING (
    program_id = (SELECT public.caller_program_id())
    AND EXISTS (
      SELECT 1
      FROM public.dialer_assignments a
      JOIN public.dialer_callers c ON c.id = a.caller_id
      WHERE a.campaign_id = dialer_survey_questions.campaign_id
        AND c.program_id = dialer_survey_questions.program_id
        AND c.user_id = (SELECT public.caller_user_id())
    )
  );

ALTER POLICY "dialer_survey_options are readable by an own caller" ON public.dialer_survey_options
  USING (
    program_id = (SELECT public.caller_program_id())
    AND EXISTS (
      SELECT 1
      FROM public.dialer_survey_questions q
      JOIN public.dialer_assignments a ON a.campaign_id = q.campaign_id
      JOIN public.dialer_callers c ON c.id = a.caller_id
      WHERE q.id = dialer_survey_options.question_id
        AND c.program_id = dialer_survey_options.program_id
        AND c.user_id = (SELECT public.caller_user_id())
    )
  );

ALTER POLICY "dialer_contact_profiles are readable by scoped campaign admins" ON public.dialer_contact_profiles
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (
      (SELECT public.caller_role()) = 'Admin'
      OR ((SELECT public.caller_role()) = 'Preacher' AND EXISTS (
        SELECT 1 FROM public.contacts ct
        WHERE ct.id = dialer_contact_profiles.contact_id
          AND ct.assigned_preacher_id = (SELECT public.caller_user_id())
      ))
      OR ((SELECT public.caller_role()) = 'Assistant' AND EXISTS (
        SELECT 1 FROM public.contacts ct
        WHERE ct.id = dialer_contact_profiles.contact_id
          AND ct.assigned_preacher_id = (SELECT public.caller_assigned_preacher_id())
      ))
    )
  );

ALTER POLICY "dialer_contact_profiles are readable by an own caller" ON public.dialer_contact_profiles
  USING (
    program_id = (SELECT public.caller_program_id())
    AND EXISTS (
      SELECT 1
      FROM public.dialer_assignments a
      JOIN public.dialer_callers c ON c.id = a.caller_id
      WHERE a.contact_id = dialer_contact_profiles.contact_id
        AND c.program_id = dialer_contact_profiles.program_id
        AND c.user_id = (SELECT public.caller_user_id())
    )
  );

ALTER POLICY "dialer_survey_responses are readable by scoped campaign admins" ON public.dialer_survey_responses
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (
      (SELECT public.caller_role()) = 'Admin'
      OR ((SELECT public.caller_role()) = 'Preacher' AND EXISTS (
        SELECT 1
        FROM public.dialer_call_logs l
        JOIN public.dialer_assignments a ON a.id = l.assignment_id
        JOIN public.contacts ct ON ct.id = a.contact_id
        WHERE l.id = dialer_survey_responses.call_log_id
          AND ct.assigned_preacher_id = (SELECT public.caller_user_id())
      ))
      OR ((SELECT public.caller_role()) = 'Assistant' AND EXISTS (
        SELECT 1
        FROM public.dialer_call_logs l
        JOIN public.dialer_assignments a ON a.id = l.assignment_id
        JOIN public.contacts ct ON ct.id = a.contact_id
        WHERE l.id = dialer_survey_responses.call_log_id
          AND ct.assigned_preacher_id = (SELECT public.caller_assigned_preacher_id())
      ))
    )
  );

ALTER POLICY "dialer_survey_responses are readable by an own caller" ON public.dialer_survey_responses
  USING (
    program_id = (SELECT public.caller_program_id())
    AND EXISTS (
      SELECT 1
      FROM public.dialer_call_logs l
      JOIN public.dialer_callers c ON c.id = l.caller_id
      WHERE l.id = dialer_survey_responses.call_log_id
        AND c.program_id = dialer_survey_responses.program_id
        AND c.user_id = (SELECT public.caller_user_id())
    )
  );

ALTER POLICY "contact_comments readable by the patch's staff" ON public.contact_comments
  USING (
    program_id = (SELECT public.caller_program_id())
    AND EXISTS (
      SELECT 1
      FROM public.contacts c
      WHERE c.id = contact_comments.contact_id
        AND c.program_id = contact_comments.program_id
        AND (
          (
            (SELECT public.caller_role()) IN ('Admin', 'Preacher')
            AND c.assigned_preacher_id = (SELECT public.caller_user_id())
          )
          OR (
            (SELECT public.caller_role()) = 'Assistant'
            AND c.assigned_preacher_id = (SELECT public.caller_assigned_preacher_id())
          )
        )
    )
  );

ALTER POLICY "contact_comment_reactions readable by the patch's staff" ON public.contact_comment_reactions
  USING (
    program_id = (SELECT public.caller_program_id())
    AND EXISTS (
      SELECT 1
      FROM public.contact_comments cc
      JOIN public.contacts c ON c.id = cc.contact_id
      WHERE cc.id = contact_comment_reactions.comment_id
        AND cc.program_id = contact_comment_reactions.program_id
        AND c.program_id = cc.program_id
        AND (
          (
            (SELECT public.caller_role()) IN ('Admin', 'Preacher')
            AND c.assigned_preacher_id = (SELECT public.caller_user_id())
          )
          OR (
            (SELECT public.caller_role()) = 'Assistant'
            AND c.assigned_preacher_id = (SELECT public.caller_assigned_preacher_id())
          )
        )
    )
  );

ALTER POLICY "contact_views readable to owner or collaborators" ON public.contact_views
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (SELECT public.caller_role()) IN ('Admin', 'Preacher', 'Assistant')
    AND (
      visibility = 'collaborative'
      OR owner_user_id IS NULL
      OR owner_user_id = (SELECT public.caller_user_id())
    )
  );

ALTER POLICY "staff_view_preferences readable by their owner" ON public.staff_view_preferences
  USING (
    user_id = (SELECT public.caller_user_id())
    AND program_id = (SELECT public.caller_program_id())
  );

ALTER POLICY "Attendance is scoped by session preacher and program" ON public.attendance
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (
      (SELECT public.caller_role()) = 'Admin'
      OR session_id = ANY ((SELECT public.caller_attendance_session_ids())::uuid[])
    )
  );

ALTER POLICY "Locations are scoped by effective locations and program" ON public.locations
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (
      (SELECT public.caller_role()) = 'Admin'
      OR id = ANY ((SELECT public.caller_effective_location_ids())::uuid[])
    )
  );

ALTER POLICY "dialer_callers are readable by an admin in program" ON public.dialer_callers
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (SELECT public.caller_role()) = 'Admin'
  );

ALTER POLICY "dialer_callers are readable by their assignable set" ON public.dialer_callers
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (SELECT public.caller_role()) IN ('Preacher', 'Assistant')
    AND user_id = ANY ((SELECT public.caller_assignable_user_ids())::uuid[])
  );

ALTER POLICY "dialer_survey_questions are readable by admins in program" ON public.dialer_survey_questions
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (SELECT public.caller_role()) IN ('Admin', 'Preacher', 'Assistant')
  );

ALTER POLICY "dialer_survey_options are readable by admins in program" ON public.dialer_survey_options
  USING (
    program_id = (SELECT public.caller_program_id())
    AND (SELECT public.caller_role()) IN ('Admin', 'Preacher', 'Assistant')
  );

NOTIFY pgrst, 'reload schema';
