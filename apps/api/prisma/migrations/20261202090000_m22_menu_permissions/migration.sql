-- M22: per-menu permissions. Each sidebar menu has View plus the actions it supports
-- (Create, Edit, Delete, Approve / reject, Publish). Existing roles keep exactly the access
-- they had: every earlier module-wide key is converted to the menu keys it covered.

CREATE TEMP TABLE permission_map (old_key TEXT NOT NULL, new_key TEXT NOT NULL) ON COMMIT DROP;
INSERT INTO permission_map (old_key, new_key) VALUES
    ('user.view', 'users.view'),
    ('user.manage', 'users.view'), ('user.manage', 'users.create'), ('user.manage', 'users.edit'),
    ('user.manage', 'roles.view'),
    ('role.view', 'roles.view'),
    ('audit.view', 'audit-log.view'),
    ('reference-data.manage', 'reference-data.view'), ('reference-data.manage', 'reference-data.create'),
    ('reference-data.manage', 'reference-data.edit'), ('reference-data.manage', 'reference-data.delete'),
    ('custom-field.manage', 'custom-fields.view'), ('custom-field.manage', 'custom-fields.create'),
    ('custom-field.manage', 'custom-fields.edit'),
    ('client.view', 'clients.view'),
    ('client.manage', 'clients.view'), ('client.manage', 'clients.create'), ('client.manage', 'clients.edit'),
    ('vessel.view', 'vessels.view'),
    ('vessel.manage', 'vessels.view'), ('vessel.manage', 'vessels.create'), ('vessel.manage', 'vessels.edit'),
    ('fleet.manage', 'vessels.view'), ('fleet.manage', 'vessels.edit'),
    ('lab-setup.view', 'service-types.view'), ('lab-setup.view', 'kits.view'), ('lab-setup.view', 'bottle-types.view'),
    ('lab-setup.manage', 'service-types.view'), ('lab-setup.manage', 'service-types.create'),
    ('lab-setup.manage', 'service-types.edit'), ('lab-setup.manage', 'kits.view'),
    ('lab-setup.manage', 'kits.create'), ('lab-setup.manage', 'kits.edit'),
    ('lab-setup.manage', 'bottle-types.view'), ('lab-setup.manage', 'bottle-types.create'),
    ('lab-setup.manage', 'bottle-types.edit'),
    ('receiving.view', 'receiving.view'), ('receiving.view', 'registration-queue.view'),
    ('receiving.receive', 'receiving.view'), ('receiving.receive', 'registration-queue.view'),
    ('receiving.receive', 'receiving.create'), ('receiving.receive', 'receiving.edit'),
    ('sample.view', 'testing.view'), ('sample.view', 'batches.view'), ('sample.view', 'samples.view'),
    ('sample.register', 'testing.view'), ('sample.register', 'batches.view'), ('sample.register', 'samples.view'),
    ('sample.register', 'batches.create'),
    ('sample.test', 'testing.view'), ('sample.test', 'batches.view'), ('sample.test', 'samples.view'),
    ('sample.test', 'samples.edit'),
    ('report.view', 'sample-update.view'), ('report.view', 'lab-reports.view'),
    ('report.upload', 'sample-update.view'), ('report.upload', 'lab-reports.view'),
    ('report.upload', 'lab-reports.create'), ('report.upload', 'lab-reports.edit'),
    ('report.review', 'lab-reports.view'), ('report.review', 'report-review.view'),
    ('report.review', 'report-review.approve'),
    ('report.publish', 'lab-reports.view'), ('report.publish', 'publish.view'),
    ('report.publish', 'publish.publish'),
    ('invoice.view', 'invoices.view'),
    ('invoice.manage', 'invoices.view'), ('invoice.manage', 'invoices.create'),
    ('invoice.manage', 'invoices.edit'), ('invoice.manage', 'invoices.delete');

INSERT INTO role_permissions (tenant_id, role_id, permission_key)
SELECT DISTINCT rp.tenant_id, rp.role_id, m.new_key
FROM role_permissions rp
JOIN permission_map m ON m.old_key = rp.permission_key
ON CONFLICT DO NOTHING;

-- Remove the earlier keys (receiving.view and client-portal.view keep their names).
DELETE FROM role_permissions
WHERE permission_key IN (SELECT old_key FROM permission_map WHERE old_key <> new_key)
  AND permission_key NOT IN (SELECT new_key FROM permission_map);
