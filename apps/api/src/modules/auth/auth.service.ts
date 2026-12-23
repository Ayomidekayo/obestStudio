import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';
import { env } from '../../config/env.js';
import { AppError } from '../../common/errors/app-error.js';
import {
  assignRolesToPendingStaff,
  createOwner,
  createPendingStaff,
  createRefreshSession,
  findRefreshSessionByHash,
  findUserByEmail,
  findUserWithAuthData,
  hasOwnerAccount,
  listAssignableRoles,
  listPendingStaffRegistrations,
  recordLogin,
  recordLogout,
  revokeAllUserSessions,
  revokeRefreshSession,
  rotateRefreshSession,
} from './auth.repository.js';
import type { AssignStaffRolesInput, OwnerBootstrapInput, RequestMetadata, StaffLoginInput, StaffRegistrationInput } from './auth.types.js';

type AuthUser = NonNullable<Awaited<ReturnType<typeof findUserByEmail>>>;

function accessSecret(): Uint8Array {
  const secret = env.JWT_ACCESS_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32 || secret.toLowerCase().includes('replace-with')) {
    throw new AppError('JWT_ACCESS_SECRET must be configured with at least 32 random characters.', 503);
  }
  return new TextEncoder().encode(secret);
}

export function verifyOwnerSetupSecret(provided: string | undefined): boolean {
  const configured = env.OWNER_SETUP_SECRET;
  if (!provided || !configured || configured.toLowerCase().includes('replace-with')) return false;
  const expected = Buffer.from(configured, 'utf8');
  const actual = Buffer.from(provided, 'utf8');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
function generateToken(): string {
  return randomBytes(48).toString('base64url');
}
function isUniqueError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

function toAuthUser(user: AuthUser) {
  const roles = user.roles.map(({ role }) => ({ code: role.code, name: role.name }));
  const permissions = [...new Set(user.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)))].sort();
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    status: user.status,
    roleAssigned: roles.length > 0,
    roles,
    permissions,
  };
}

async function createAccessToken(userId: string): Promise<string> {
  return new SignJWT({ purpose: 'staff-session' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuer('obest-studio-api')
    .setAudience('obest-studio-staff')
    .setIssuedAt()
    .setExpirationTime(`${env.ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(accessSecret());
}

async function issueSession(user: AuthUser, metadata: RequestMetadata) {
  const accessToken = await createAccessToken(user.id);
  const refreshToken = generateToken();
  await createRefreshSession({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
    metadata,
  });
  return { accessToken, refreshToken, expiresIn: env.ACCESS_TOKEN_TTL_SECONDS, user: toAuthUser(user) };
}

export async function registerStaff(input: StaffRegistrationInput) {
  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  try {
    const user = await createPendingStaff({
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email.toLowerCase(),
      ...(input.phone ? { phone: input.phone } : {}),
      passwordHash,
    });
    return user;
  } catch (error) {
    if (isUniqueError(error)) throw new AppError('An account already exists with this email address or phone number.', 409);
    throw error;
  }
}

export async function signInStaff(input: StaffLoginInput, metadata: RequestMetadata) {
  const user = await findUserByEmail(input.email.toLowerCase());
  if (!user || !user.passwordHash) throw new AppError('Invalid email address or password.', 401);
  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) throw new AppError('Invalid email address or password.', 401);
  if (user.status === 'SUSPENDED' || user.status === 'DISABLED' || user.status === 'INVITED') {
    throw new AppError('This staff account is not currently allowed to sign in.', 403);
  }
  if (user.status !== 'ACTIVE' && user.status !== 'PENDING_APPROVAL') {
    throw new AppError('This staff account is not currently allowed to sign in.', 403);
  }
  const session = await issueSession(user, metadata);
  await recordLogin(user.id, metadata);
  return session;
}

export async function bootstrapOwner(input: OwnerBootstrapInput, metadata: RequestMetadata) {
  accessSecret();
  if (await hasOwnerAccount()) throw new AppError('An owner account has already been initialized.', 409);
  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  try {
    const owner = await createOwner({
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email.toLowerCase(),
      passwordHash,
      metadata,
    });
    if (!owner) throw new AppError('An owner account has already been initialized.', 409);
    return owner;
  } catch (error) {
    if (isUniqueError(error)) throw new AppError('That email address is already registered.', 409);
    throw error;
  }
}

export async function refreshStaffSession(refreshToken: string | undefined, metadata: RequestMetadata) {
  if (!refreshToken) throw new AppError('Your session has expired. Sign in again.', 401);
  const oldHash = hashToken(refreshToken);
  const existing = await findRefreshSessionByHash(oldHash);
  if (!existing) throw new AppError('Your session has expired. Sign in again.', 401);
  if (existing.revokedAt) {
    await revokeAllUserSessions(existing.userId);
    throw new AppError('This session is no longer valid. Sign in again.', 401);
  }
  if (existing.expiresAt <= new Date() || !['ACTIVE', 'PENDING_APPROVAL'].includes(existing.user.status)) {
    await revokeRefreshSession(oldHash);
    throw new AppError('Your session has expired. Sign in again.', 401);
  }

  const user = await findUserWithAuthData(existing.userId);
  if (!user) throw new AppError('This staff account is no longer active.', 403);
  const accessToken = await createAccessToken(user.id);
  const nextRefreshToken = generateToken();
  const rotated = await rotateRefreshSession({
    sessionId: existing.id,
    userId: existing.userId,
    oldTokenHash: oldHash,
    newTokenHash: hashToken(nextRefreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
    metadata,
  });
  if (!rotated) throw new AppError('Your session was already refreshed. Sign in again.', 401);
  return { accessToken, refreshToken: nextRefreshToken, expiresIn: env.ACCESS_TOKEN_TTL_SECONDS, user: toAuthUser(user) };
}

export async function signOutStaff(refreshToken: string | undefined, userId: string | undefined, metadata: RequestMetadata) {
  let resolvedUserId = userId;
  if (refreshToken) {
    const tokenHash = hashToken(refreshToken);
    const session = await findRefreshSessionByHash(tokenHash);
    await revokeRefreshSession(tokenHash);
    resolvedUserId ??= session?.userId;
  }
  await recordLogout(resolvedUserId, metadata);
}

export async function getAuthenticatedStaff(userId: string) {
  const user = await findUserWithAuthData(userId);
  if (!user) throw new AppError('Staff account not found or no longer active.', 403);
  return toAuthUser(user);
}

export async function getPendingStaffRegistrations() {
  return listPendingStaffRegistrations();
}

export async function getAssignableStaffRoles() {
  return listAssignableRoles();
}

export async function assignStaffRoles(userId: string, assignedById: string, input: AssignStaffRolesInput, metadata: RequestMetadata) {
  const result = await assignRolesToPendingStaff({ userId, assignedById, roleCodes: input.roleCodes, metadata });
  if (!result) throw new AppError('Staff registration was not found.', 404);
  if ('conflict' in result) throw new AppError('This staff account is no longer awaiting role assignment.', 409);
  if ('invalidRoles' in result) throw new AppError('One or more selected roles are invalid or inactive.', 422);
  // Return only the public auth profile. Never expose passwordHash or other DB-only fields.
  return getAuthenticatedStaff(userId);
}
