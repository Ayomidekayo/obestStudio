import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

import { Prisma, PrismaClient } from '../src/generated/prisma/client.ts';
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is missing. Add it to apps/api/.env before seeding.');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const permissionDefinitions = [
  ['dashboard.read', 'dashboard', 'read', 'View the authorised dashboard.'],
  ['profile.read', 'profile', 'read', 'View own profile.'],
  ['profile.update', 'profile', 'update', 'Update own profile.'],
  ['users.read', 'users', 'read', 'View staff accounts.'],
  ['users.invite', 'users', 'invite', 'Invite staff members.'],
  ['users.approvals.read', 'users', 'approvals_read', 'View staff registrations awaiting role assignment.'],
  ['users.roles.assign', 'users', 'roles_assign', 'Assign roles to registered staff members.'],
  ['users.update', 'users', 'update', 'Update staff accounts.'],
  ['users.suspend', 'users', 'suspend', 'Suspend or reactivate staff accounts.'],
  ['roles.read', 'roles', 'read', 'View roles and permissions.'],
  ['roles.manage', 'roles', 'manage', 'Configure roles and permissions.'],
  ['clients.read', 'clients', 'read', 'View customer records.'],
  ['clients.manage', 'clients', 'manage', 'Create and update customer records.'],
  ['leads.read', 'leads', 'read', 'View prospective customer enquiries.'],
  ['leads.manage', 'leads', 'manage', 'Manage lead follow-ups and conversion.'],
  ['bookings.read', 'bookings', 'read', 'View authorised bookings.'],
  ['bookings.create', 'bookings', 'create', 'Create bookings.'],
  ['bookings.update', 'bookings', 'update', 'Update bookings.'],
  ['bookings.assign', 'bookings', 'assign', 'Assign bookings and work to staff.'],
  ['sessions.read', 'sessions', 'read', 'View assigned photography sessions.'],
  ['sessions.manage', 'sessions', 'manage', 'Create, assign and manage photography sessions.'],
  ['sessions.update_own', 'sessions', 'update_own', 'Update the status of assigned photography sessions.'],
  ['photos.raw.read', 'photos', 'raw_read', 'View authorised original photographs.'],
  ['photos.raw.upload', 'photos', 'raw_upload', 'Upload original photographs.'],
  ['photos.selection.manage', 'photos', 'selection_manage', 'Manage client photo selections.'],
  ['photos.edit.read', 'photos', 'edit_read', 'View assigned photo editing tasks.'],
  ['photos.edit.upload', 'photos', 'edit_upload', 'Upload edited photographs.'],
  ['photos.approve', 'photos', 'approve', 'Approve edited photographs for delivery.'],
  ['photos.assign.read', 'photos', 'assign_read', 'View and monitor photo editing assignments.'],
  ['photos.assign.manage', 'photos', 'assign_manage', 'Create, assign and manage photo editing assignments.'],
  ['photos.assignment.reopen', 'photos', 'assignment_reopen', 'Reopen a locked editing assignment with a documented reason.'],
  ['podcasts.jobs.read', 'podcasts', 'jobs_read', 'View assigned podcast jobs.'],
  ['podcasts.jobs.manage', 'podcasts', 'jobs_manage', 'Manage podcast editing jobs.'],
  ['podcasts.assets.download', 'podcasts', 'assets_download', 'Download assigned podcast assets.'],
  ['podcasts.assets.upload', 'podcasts', 'assets_upload', 'Upload edited podcast assets.'],
  ['podcasts.delivery.approve', 'podcasts', 'delivery_approve', 'Approve podcast deliverables.'],
  ['website.content.manage', 'website', 'content_manage', 'Manage public website content.'],
  ['media.read', 'media', 'read', 'View authorised media assets.'],
  ['media.manage', 'media', 'manage', 'Upload, replace and organise media assets.'],
  ['services.manage', 'services', 'manage', 'Create and manage studio services.'],
  ['categories.manage', 'categories', 'manage', 'Create and manage service categories.'],
  ['packages.read', 'packages', 'read', 'View photography packages.'],
  ['packages.manage', 'packages', 'manage', 'Create and manage packages.'],
  ['coupons.manage', 'coupons', 'manage', 'Create and manage coupons.'],
  ['announcements.manage', 'announcements', 'manage', 'Schedule homepage announcements and seasonal greetings.'],
  ['payments.read', 'payments', 'read', 'View payment records and payment activity.'],
  ['payments.record_manual', 'payments', 'record_manual', 'Record a reported bank transfer for verification.'],
  ['payments.verify_manual', 'payments', 'verify_manual', 'Verify or reject a manual payment after checking the bank transaction.'],
  ['payments.settings.read', 'payments', 'settings_read', 'View the studio bank-transfer settings.'],
  ['payments.settings.manage', 'payments', 'settings_manage', 'Create and update bank-transfer details while the owner lock is disabled.'],
  ['payments.settings.lock', 'payments', 'settings_lock', 'Lock or unlock bank-transfer settings. Reserved for the owner.'],
  ['payments.refund', 'payments', 'refund', 'Initiate or record authorised refunds.'],
  ['reports.read', 'reports', 'read', 'View management reports.'],
  ['settings.manage', 'settings', 'manage', 'Manage business settings.'],
  ['audit.read', 'audit', 'read', 'View audit history.'],
  ['client.portal.read', 'client_portal', 'read', 'Access own client portal information.'],
  ['chat.read', 'chat', 'read', 'View staff conversations and messages.'],
  ['chat.send', 'chat', 'send', 'Send messages to authorised conversations.'],
  ['chat.groups.create', 'chat', 'groups_create', 'Create group conversations.'],
] as const;

const roleDefinitions: Array<{ code: string; name: string; description: string; permissions: string[] }> = [
  {
    code: 'OWNER',
    name: 'Owner',
    description: 'Business owner with complete platform control, payment oversight and authority to lock sensitive settings.',
    // Owner receives every seeded permission, including bank-settings lock/unlock.
    permissions: permissionDefinitions.map(([code]) => code),
  },
  {
    code: 'ADMIN',
    name: 'Administrator',
    description: 'Manages staff, configuration and daily operations, but cannot override owner-only controls.',
    permissions: permissionDefinitions
      .map(([code]) => code)
      .filter((code) => ![
        'settings.manage',
        'users.approvals.read',
        'users.roles.assign',
        'payments.settings.lock',
      ].includes(code)),
  },
  {
    code: 'SECRETARY',
    name: 'Secretary',
    description: 'Handles day-to-day customer, booking and payment operations. Bank details can only be changed while the owner has unlocked payment settings.',
    permissions: [
      'dashboard.read',
      'profile.read',
      'profile.update',
      'clients.read',
      'clients.manage',
      'leads.read',
      'leads.manage',
      'bookings.read',
      'bookings.create',
      'bookings.update',
      'bookings.assign',
      'sessions.read',
      'sessions.manage',
      'photos.selection.manage',
      'photos.raw.read',
      'photos.assign.read',
      'photos.assign.manage',
      'photos.approve',
      'payments.read',
      'payments.record_manual',
      'payments.verify_manual',
      'payments.settings.read',
      'payments.settings.manage',
      'reports.read',
      'website.content.manage',
      'media.read',
      'media.manage',
      'services.manage',
      'categories.manage',
      'packages.read',
      'packages.manage',
      'coupons.manage',
      'announcements.manage',
    ],
  },
  {
    code: 'CAMERAMAN',
    name: 'Photographer / Cameraman',
    description: 'Handles assigned shoots, uploads original photographs and can also complete editing work assigned to them.',
    permissions: ['dashboard.read', 'profile.read', 'profile.update', 'bookings.read', 'sessions.read', 'sessions.update_own', 'photos.raw.read', 'photos.raw.upload', 'photos.edit.read', 'photos.edit.upload'],
  },
  {
    code: 'PHOTO_EDITOR',
    name: 'Photo Editor',
    description: 'Works on assigned photo-editing jobs and uploads edited photographs.',
    permissions: ['dashboard.read', 'profile.read', 'profile.update', 'photos.raw.read', 'photos.edit.read', 'photos.edit.upload'],
  },
  {
    code: 'PODCAST_EDITOR',
    name: 'Podcast Editor',
    description: 'Works on assigned podcast audio and video editing jobs.',
    permissions: ['dashboard.read', 'profile.read', 'profile.update', 'podcasts.jobs.read', 'podcasts.jobs.manage', 'podcasts.assets.download', 'podcasts.assets.upload'],
  },
  {
    code: 'STAFF',
    name: 'General Staff',
    description: 'General staff access. Additional permissions are granted explicitly.',
    permissions: ['dashboard.read', 'profile.read', 'profile.update'],
  },
  {
    code: 'CLIENT',
    name: 'Client',
    description: 'Optional customer account. Guest customers do not need a User account.',
    permissions: ['profile.read', 'profile.update', 'client.portal.read'],
  },
];
 const sitePageDefaults = [
    { slug: 'home', name: 'Homepage', title: 'Homepage', metaTitle: 'Obest Photo Studio | Stories worth keeping', metaDescription: 'Thoughtful photography for people, milestones and the details worth remembering.' },
    { slug: 'about', name: 'About us', title: 'About Obest', metaTitle: 'About Obest Photo Studio', metaDescription: 'Learn about the people and approach behind Obest Photo Studio.' },
    { slug: 'contact', name: 'Contact', title: 'Contact the studio', metaTitle: 'Contact Obest Photo Studio', metaDescription: 'Contact Obest Photo Studio about a photography session or booking.' },
  ];

  for (const page of sitePageDefaults) {
    await prisma.sitePage.upsert({
      where: { slug: page.slug },
      update: {}, // Never overwrite content edited by the owner when reseeding.
      create: { ...page, isPublished: false },
    });
  }
async function main() {
  for (const [code, module, action, description] of permissionDefinitions) {
    await prisma.permission.upsert({
      where: { code },
      update: { module, action, description },
      create: { code, module, action, description },
    });
  }

  // Fail early if a role references a permission that is not in permissionDefinitions.
const seededPermissionCodes = new Set<string>(
  permissionDefinitions.map(([code]) => code),
);

for (const role of roleDefinitions) {
  const missingPermissions = role.permissions.filter(
    (code) => !seededPermissionCodes.has(code),
  );

  if (missingPermissions.length > 0) {
    throw new Error(
      `Role ${role.code} references undefined permissions: ${missingPermissions.join(', ')}`,
    );
  }
}

  // Create the initial owner account after the OWNER role and its permissions exist.
  const ownerEmail = process.env.SEED_OWNER_EMAIL?.trim().toLowerCase();
  const ownerPassword = process.env.SEED_OWNER_PASSWORD;

  if (!ownerEmail || !ownerPassword) {
    throw new Error('SEED_OWNER_EMAIL and SEED_OWNER_PASSWORD are required.');
  }

  const passwordBytes = Buffer.byteLength(ownerPassword, 'utf8');
  if (passwordBytes < 12 || passwordBytes > 72) {
    throw new Error('Owner password must be between 12 and 72 bytes.');
  }

  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);
  if (!Number.isInteger(rounds) || rounds < 10 || rounds > 14) {
    throw new Error('BCRYPT_ROUNDS must be an integer between 10 and 14.');
  }

  await prisma.$transaction(async (tx) => {
    // Serialise concurrent seed runs to prevent duplicate initial-owner creation.
  await tx.$executeRaw`
  SELECT pg_advisory_xact_lock(731904221::bigint)
`;

    const ownerRole = await tx.role.findUnique({
      where: { code: 'OWNER' },
    });

    if (!ownerRole) {
      throw new Error('OWNER role was not created.');
    }

    const existingOwner = await tx.user.findFirst({
      where: {
        roles: {
          some: { role: { code: 'OWNER' } },
        },
      },
      select: { id: true, email: true },
    });

    if (existingOwner) {
      if (existingOwner.email?.toLowerCase() !== ownerEmail) {
        throw new Error(
          `Another owner already exists (${existingOwner.email}). Refusing to create a second owner.`,
        );
      }

      console.log(`Owner already exists: ${ownerEmail}. Password was not changed.`);
      return;
    }

    const existingUser = await tx.user.findUnique({
      where: { email: ownerEmail },
      select: { id: true },
    });

    const passwordHash = await bcrypt.hash(ownerPassword, rounds);
    const ownerData = {
      firstName: process.env.SEED_OWNER_FIRST_NAME?.trim() || 'Obest',
      lastName: process.env.SEED_OWNER_LAST_NAME?.trim() || 'Studio',
      passwordHash,
      status: 'ACTIVE' as const,
      emailVerifiedAt: new Date(),
    };

    const owner = existingUser
      ? await tx.user.update({
          where: { id: existingUser.id },
          data: ownerData,
        })
      : await tx.user.create({
          data: {
            email: ownerEmail,
            ...ownerData,
          },
        });

    await tx.userRole.upsert({
      where: {
        userId_roleId: {
          userId: owner.id,
          roleId: ownerRole.id,
        },
      },
      update: {},
      create: {
        userId: owner.id,
        roleId: ownerRole.id,
      },
    });

    console.log(`Initial owner created successfully: ${ownerEmail}`);
  });

  const packageDefinitions: Prisma.StudioPackageUncheckedCreateInput[] = [
    {
      slug: 'portrait-session', name: 'Portrait Session', category: 'PERSONAL PORTRAITS',
      tagline: 'A little more you.', shortDescription: 'A relaxed, guided studio session for portraits that feel natural, confident and completely yours.',
      description: 'A relaxed, guided studio session for portraits that feel natural, confident and completely yours.',
      priceKobo: 3500000, paymentPolicy: 'FLEXIBLE', depositPercentage: 30, allowPayLater: true, includedPhotos: 5,
      features: ['45-minute guided session', '5 professionally edited images', 'One outfit change', 'Private selection gallery'],
      badge: 'START HERE', imageUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1000&q=85',
      isFeatured: false, sortOrder: 1,
    },
    {
      slug: 'signature-experience', name: 'Signature Experience', category: 'CREATIVE PORTRAITS',
      tagline: 'Make room for the extraordinary.', shortDescription: 'More time, more variety and more room to create a set of images that tells your story.',
      description: 'More time, more variety and more room to create a set of images that tells your story.',
      priceKobo: 6500000, paymentPolicy: 'FLEXIBLE', depositPercentage: 30, allowPayLater: true, includedPhotos: 12,
      features: ['90-minute creative session', '12 professionally edited images', 'Two outfit changes', 'Creative direction and styling', 'Private selection gallery'],
      badge: 'MOST LOVED', imageUrl: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=1000&q=85',
      isFeatured: true, sortOrder: 2,
    },
    {
      slug: 'couple-story', name: 'The Couple Story', category: 'COUPLES & CELEBRATIONS',
      tagline: 'Two people. One beautiful story.', shortDescription: 'An easygoing session made for anniversaries, engagements and the everyday magic in between.',
      description: 'An easygoing session made for anniversaries, engagements and the everyday magic in between.',
      priceKobo: 12000000, paymentPolicy: 'DEPOSIT', depositPercentage: 40, allowPayLater: true, includedPhotos: 20,
      features: ['Two-hour session', '20 professionally edited images', 'Two locations or studio sets', 'Complimentary print selection', 'Private selection gallery'],
      badge: null, imageUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1000&q=85',
      isFeatured: false, sortOrder: 3,
    },
  ];

  for (const item of packageDefinitions) {
    await prisma.studioPackage.upsert({
      where: { slug: item.slug },
      update: item,
      create: item,
    });
  }
  const initialCategories = [
  {
    slug: 'personal-portraits',
    name: 'Personal Portraits',
    description: 'Professional portraits for individuals, milestones and personal branding.',
    sortOrder: 10,
  },
  {
    slug: 'creative-portraits',
    name: 'Creative Portraits',
    description: 'Styled portrait experiences shaped around your personality and creative direction.',
    sortOrder: 20,
  },
  {
    slug: 'couples-celebrations',
    name: 'Couples & Celebrations',
    description: 'Thoughtful photography for couples, engagements and meaningful celebrations.',
    sortOrder: 30,
  },
  {
    slug: 'events',
    name: 'Events & Occasions',
    description: 'Photography coverage for celebrations, ceremonies and special gatherings.',
    sortOrder: 40,
  },
  {
    slug: 'corporate-brand',
    name: 'Corporate & Brand Photography',
    description: 'Professional imagery for teams, businesses, products and campaigns.',
    sortOrder: 50,
  },
  {
    slug: 'podcast-production',
    name: 'Podcast Production',
    description: 'Studio recording and post-production support for audio and video podcasts.',
    sortOrder: 60,
  },
];

const seededCategoryIds = new Map<string, string>();
for (const category of initialCategories) {
  const record = await prisma.studioServiceCategory.upsert({
    where: { slug: category.slug },
    update: {},
    create: {
      ...category,
      imageUrl: null,
      startingPriceKobo: null,
      isActive: true,
    },
    select: { id: true },
  });
  seededCategoryIds.set(category.slug, record.id);
}

const legacyPackageCategoryLinks = [
  { legacyName: 'PERSONAL PORTRAITS', categorySlug: 'personal-portraits' },
  { legacyName: 'CREATIVE PORTRAITS', categorySlug: 'creative-portraits' },
  { legacyName: 'COUPLES & CELEBRATIONS', categorySlug: 'couples-celebrations' },
];

for (const mapping of legacyPackageCategoryLinks) {
  const serviceCategoryId = seededCategoryIds.get(mapping.categorySlug);
  if (!serviceCategoryId) continue;
  await prisma.studioPackage.updateMany({
    where: { category: mapping.legacyName, serviceCategoryId: null },
    data: { serviceCategoryId },
  });
}

console.log('Seeded initial service categories and linked existing demo packages.');

  const startsAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const endsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  const coupon = await prisma.coupon.upsert({
    where: { code: 'FESTIVE20' },
    update: {
      title: 'A little festive extra',
      description: 'Enjoy 20% off selected portrait experiences.',
      discountType: 'PERCENTAGE',
      discountValue: 20,
      startsAt,
      endsAt,
      isActive: true,
      isPublic: true,
      maxUses: null,
      minimumAmountKobo: null,
    },
    create: {
      code: 'FESTIVE20',
      title: 'A little festive extra',
      description: 'Enjoy 20% off selected portrait experiences.',
      discountType: 'PERCENTAGE',
      discountValue: 20,
      startsAt,
      endsAt,
      isActive: true,
      isPublic: true,
    },
  });

  await prisma.couponPackage.deleteMany({ where: { couponId: coupon.id } });
  const eligiblePackages = await prisma.studioPackage.findMany({ where: { slug: { in: ['portrait-session', 'signature-experience'] } } });
  for (const packageItem of eligiblePackages) {
    await prisma.couponPackage.create({ data: { couponId: coupon.id, packageId: packageItem.id } });
  }

  await prisma.seasonalAnnouncement.upsert({
    where: { slug: 'seasonal-warm-wishes-demo' },
    update: {
      title: 'A season worth remembering.',
      message: 'May your holidays be full of warmth, laughter and the people who make life beautiful. We would love to help you hold on to every moment.',
      buttonLabel: 'Explore festive sessions',
      buttonUrl: '#packages',
      displayMode: 'MODAL',
      theme: 'warm-gold',
      startsAt,
      endsAt,
      isActive: true,
      showOnHomepage: true,
      showOncePerVisitor: true,
      celebrationEffectEnabled: true,
      priority: 10,
    },
    create: {
      slug: 'seasonal-warm-wishes-demo',
      title: 'A season worth remembering.',
      message: 'May your holidays be full of warmth, laughter and the people who make life beautiful. We would love to help you hold on to every moment.',
      buttonLabel: 'Explore festive sessions',
      buttonUrl: '#packages',
      displayMode: 'MODAL',
      theme: 'warm-gold',
      startsAt,
      endsAt,
      isActive: true,
      showOnHomepage: true,
      showOncePerVisitor: true,
      celebrationEffectEnabled: true,
      priority: 10,
    },
  });

  console.log('Seed completed: permissions, roles, owner account, payment-settings permissions, demo packages, coupon and seasonal announcement.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
