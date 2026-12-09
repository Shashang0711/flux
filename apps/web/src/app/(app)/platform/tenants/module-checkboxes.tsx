import { MODULES, type ModuleKey } from '@flux/shared';
import { GrantList } from '@/components/grant-list';

const sections: { label: string; keys: readonly ModuleKey[]; included?: string }[] = [
  { label: 'Platform', keys: [], included: 'Organisation settings, Roles, and platform audit log' },
  { label: 'Masters', keys: ['lab-setup'], included: 'FLUX defaults and Organisation lists' },
  { label: 'Clients', keys: ['clients', 'vessels', 'client-portal'] },
  { label: 'Samples', keys: ['receiving', 'samples', 'reports'] },
  { label: 'Administration', keys: [], included: 'Users, Custom fields, and audit log' },
  { label: 'Finance', keys: ['finance'] },
];

export const organisationModuleGroups = sections.map(({ label, keys, included }) => ({
  label,
  included,
  modules: MODULES.filter((module) => keys.includes(module.key)),
}));

/** The organisation's catalogue grouped by the sidebar sections it supports. */
export function OrganisationModuleList({
  selected,
  editable = false,
}: {
  selected: readonly ModuleKey[];
  editable?: boolean;
}) {
  return (
    <div className={editable ? 'stack' : 'grid-2'}>
      {organisationModuleGroups.map(({ label, included, modules }) => {
        const listed = editable
          ? modules.filter((module) => selected.includes(module.key))
          : modules;
        if (!included && listed.length === 0) return null;
        return (
          <div key={label} className="stack" style={{ gap: 8 }}>
            <h3 className="field-label" style={{ margin: 0 }}>
              {label}
            </h3>
            {included && (
              <p className="muted" style={{ margin: 0 }}>
                {included} · Always included
              </p>
            )}
            {editable
              ? listed.map((module) => (
                  <label key={module.key} className="check">
                    <input type="checkbox" name="modules" value={module.key} defaultChecked />
                    <span>
                      {module.name}
                      <br />
                      <span className="muted">{module.description}</span>
                    </span>
                  </label>
                ))
              : listed.length > 0 && (
                  <GrantList
                    items={listed.map((module) => ({
                      ...module,
                      granted: selected.includes(module.key),
                    }))}
                  />
                )}
          </div>
        );
      })}
    </div>
  );
}
