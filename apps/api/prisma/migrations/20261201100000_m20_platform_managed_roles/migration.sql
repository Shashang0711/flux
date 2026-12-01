-- M20: roles are defined by the platform administrator only. The tenant permission
-- 'role.manage' is retired; remove grants of it so no stale rows remain.
DELETE FROM role_permissions WHERE permission_key = 'role.manage';
