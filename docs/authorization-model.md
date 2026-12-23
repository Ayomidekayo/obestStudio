# Identity and access model

## Accounts versus people

- `User` represents a person who can authenticate to the application.
- `Client` represents a customer record and exists independently of authentication.
- A guest customer can have a `Client` record without a `User` account.
- A client may later register; linking the new User to an existing Client requires verified contact ownership.
- Staff self-registration creates a `PENDING_APPROVAL` user with no role and no operational permissions.

## Roles

- `OWNER`
- `ADMIN`
- `SECRETARY`
- `CAMERAMAN` (photographer / camera operator)
- `PHOTO_EDITOR`
- `PODCAST_EDITOR`
- `STAFF`
- `CLIENT` (for customers who choose to register)

A user may hold multiple roles. The current self-registration approval UI assigns one or more predefined staff roles. The `OWNER` role is excluded from normal assignment.

## Authorization rules

- Use permission identifiers in backend middleware and services, not frontend-only role checks.
- Pending staff may access only authentication/status routes and cannot access operational resources.
- Only the owner role has `users.approvals.read` and `users.roles.assign` in the current seed policy.
- Normal staff role assignment cannot grant `OWNER` or `CLIENT`.
- Role and permission changes, owner bootstrap, and login events are written to `AuditLog`.
- Add resource-level checks in services for every assigned job. A photographer must only access jobs assigned to them; editors only access their own tasks and authorised source files.
- A client must only access their own bookings, selections and deliveries. Gallery access must use a scoped, revocable and expiring token.
- Protect the last owner account from accidental removal or suspension when implementing owner-management actions.

## Guest customer flow

1. Validate the booking form and contact information.
2. Find or create a `Client` record.
3. Create the booking against `Client.id`; do not require a `User` record.
4. Send a booking reference and a short-lived verification link or OTP in the notification milestone.
5. Scope gallery and delivery access to the relevant booking, not to a guessable customer ID.
6. If a customer later creates an account, verify the contact channel and link it to the existing customer record.
