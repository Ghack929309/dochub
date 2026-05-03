-- Admin role management
-- Stores is_admin flag in Supabase auth.users.raw_app_meta_data.
-- This can only be set by a service-role caller (not the end user).
--
-- Usage (run as service role / postgres superuser):
--
--   SELECT grant_admin('user@example.com');      -- grant
--   SELECT grant_admin('user@example.com', FALSE); -- revoke
--
-- OR directly via Supabase dashboard:
--   Authentication → Users → click user → Edit → app_metadata: {"is_admin": true}

CREATE OR REPLACE FUNCTION grant_admin(
    p_email   TEXT,
    p_value   BOOLEAN DEFAULT TRUE
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    UPDATE auth.users
    SET raw_app_meta_data =
        jsonb_set(
            COALESCE(raw_app_meta_data, '{}'),
            '{is_admin}',
            to_jsonb(p_value)
        )
    WHERE email = p_email;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'User with email % not found', p_email;
    END IF;
END;
$$;

-- Grant execute to postgres (service role runs as postgres)
GRANT EXECUTE ON FUNCTION grant_admin(TEXT, BOOLEAN) TO postgres;
