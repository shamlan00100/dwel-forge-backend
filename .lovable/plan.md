## What the error means

The message `infinite recursion detected in policy for relation "buildings"` means the database access rules are calling each other in a loop.

Current loop:

```text
/pm loads buildings
  -> buildings policy checks properties
    -> properties policy checks buildings
      -> buildings policy checks properties again
        -> database stops with recursion error
```

That is why it appears when adding a building: the add action triggers both a building write and a reload of the buildings list, and both touch the broken policy chain.

## Audit findings

1. **Recursive building/property policies**
   - `buildings` owner/tenant visibility policies query `properties`.
   - `properties` manager policy queries `buildings`.
   - This breaks `/pm` reads and building creation reloads.

2. **Empty unit schema mismatch**
   - The approved flow requires managers to create empty units before assigning an owner.
   - But `properties.landlord_id` is still required, and `properties.unit_mode` is still required.
   - The new `pm_add_empty_unit` function tries to save both as blank, so the database structure is not fully aligned with the flow.

3. **Manager isolation is conceptually correct but fragile until policies are fixed**
   - Existing manager accounts have separate PM company IDs.
   - The leak risk now comes from policy design and old shortcuts, not from shared PM assignment.

4. **Stale owner-side direct-link UI still exists**
   - `ManageUnitsDialog` still shows direct building linking and owner unit creation.
   - Those functions are now intentionally blocked, so the UI can lead owners into dead-end errors.

5. **Onboarding still contains old direct-link logic**
   - Landlord onboarding can still ask for a building code and call the blocked direct link function.
   - This conflicts with the approved manager-invites-owner flow.

6. **Tenant legacy claim path still exists**
   - `tenant_claim_unit` and a `UNIT-XXXXXX` input still allow a tenant-style direct claim path.
   - Since tenant flow is a follow-up, I would not redesign tenant UX now, but I recommend blocking or clearly deprecating this legacy path so it cannot bypass owner-issued tenant invites later.

7. **Backend function permissions are too broad**
   - Several privileged database functions are callable anonymously, even though most reject unauthenticated users internally.
   - This is not the current recursion error, but it is linked hardening work we can safely handle in the same database pass.

## Fix plan

### 1. Replace recursive access rules with non-recursive helper checks

Create/replace security helper functions that answer simple questions without triggering policy recursion:

```text
is_pm_of_building(building_id)
is_pm_of_property(property_id)
is_owner_in_building(building_id)
is_tenant_in_building(building_id)
is_owner_of_property(property_id)
```

Then update policies to use these helpers instead of directly joining back and forth between `buildings`, `properties`, and `leases`.

This specifically fixes:
- `/pm` loading buildings
- adding/editing/deleting PM buildings
- loading PM units
- owner building visibility
- tenant building visibility
- invite visibility for managers and owners

### 2. Align `properties` with the approved empty-unit workflow

Change `properties` so manager-created empty units can exist:

```text
landlord_id: nullable until owner accepts invite
unit_mode: nullable until owner chooses Resident or Investor
```

Keep the existing valid values when set:

```text
residential
investment
```

No new model is needed; this keeps the existing data model and only fixes what is missing.

### 3. Repair manager-to-owner functions

Update/confirm these functions:

- `pm_add_empty_unit`
  - only building managers can call it
  - building must belong to the current manager’s PM company
  - creates unit with no owner and no mode

- `pm_invite_unit_owner`
  - only manager of that building can invite
  - only unassigned units can be invited
  - one active owner invite per unit
  - remove/drop the obsolete older overload if it is no longer used by the app

- `accept_unit_invite`
  - invited email must match signed-in email
  - owner accept assigns only that unit to that owner
  - owner accept leaves `unit_mode` blank so owner must choose Resident/Investor
  - tenant accept remains supported but does not become the focus of this pass

### 4. Remove stale owner direct-link/add-unit paths

Update the owner dashboard so it no longer offers actions that are now blocked:

- remove `ManageUnitsDialog` from `/landlord`
- remove direct owner “add unit” and “link building code” paths from owner UI
- keep the unit mode controls in `PropertiesPanel`
- owner sees units only after manager invite acceptance

### 5. Clean onboarding to match the flow

Update onboarding so landlords are not asked to enter a building code.

Owner flow should be:

```text
manager creates building
manager creates empty unit
manager invites owner by email/phone
owner opens invite link
owner signs in with invited email
unit appears in owner dashboard
owner chooses Resident or Investor
```

Building managers still bootstrap/create their PM company if needed.

### 6. Optional but recommended: block the old tenant unit-key shortcut now

Because the approved long-term chain is owner-issued tenant invite, I recommend changing `tenant_claim_unit` to a clear blocked message, similar to the landlord direct-link block.

This avoids a future data-integrity issue where tenants can bypass the owner invite chain.

Tenant UI improvements can still be handled separately later.

### 7. Tighten function execution permissions

In the same migration:

- revoke anonymous execution on privileged helper/RPC functions
- grant execution only to signed-in users where the app needs it
- keep role checks inside every function as the main enforcement

This reduces unrelated security warnings without changing the app flow.

### 8. Verify with targeted checks

After implementation, verify:

- manager2 can add a building without recursion error
- manager2 sees only manager2 buildings/units
- manager3/new manager starts with empty dashboard after PM bootstrap
- manager can create an empty unit
- manager can invite owner for an unassigned unit
- owner accepts invite and sees only that unit
- owner can choose Resident/Investor
- no building/property policy recursion remains
- database linter does not show new critical issues from this migration