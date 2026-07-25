import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  try {
    // 1. Create society
    let society = await prisma.society.findFirst({
      where: { name: 'Green Valley Residency' },
    });
    if (!society) {
      society = await prisma.society.create({
        data: {
          name: 'Green Valley Residency',
          address: '123 Residency Lane',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
          contactEmail: 'admin@greenvalley.com',
          contactPhone: '+919000000000',
        },
      });
    }

    // 2. Create blocks
    const blockA = await prisma.block.upsert({
      where: {
        societyId_name: {
          societyId: society.id,
          name: 'A',
        },
      },
      update: {},
      create: {
        name: 'A',
        floors: 10,
        societyId: society.id,
      },
    });

    const blockB = await prisma.block.upsert({
      where: {
        societyId_name: {
          societyId: society.id,
          name: 'B',
        },
      },
      update: {},
      create: {
        name: 'B',
        floors: 8,
        societyId: society.id,
      },
    });

    // 3. Create flats in block A: 101, 102, 103
    const flatA101 = await prisma.flat.upsert({
      where: {
        blockId_flatNumber: {
          blockId: blockA.id,
          flatNumber: '101',
        },
      },
      update: {},
      create: {
        flatNumber: '101',
        floor: 1,
        blockId: blockA.id,
      },
    });

    const flatA102 = await prisma.flat.upsert({
      where: {
        blockId_flatNumber: {
          blockId: blockA.id,
          flatNumber: '102',
        },
      },
      update: {},
      create: {
        flatNumber: '102',
        floor: 1,
        blockId: blockA.id,
      },
    });

    const flatA103 = await prisma.flat.upsert({
      where: {
        blockId_flatNumber: {
          blockId: blockA.id,
          flatNumber: '103',
        },
      },
      update: {},
      create: {
        flatNumber: '103',
        floor: 1,
        blockId: blockA.id,
      },
    });

    // 3. Create flats in block B: 201, 202, 203
    const flatB201 = await prisma.flat.upsert({
      where: {
        blockId_flatNumber: {
          blockId: blockB.id,
          flatNumber: '201',
        },
      },
      update: {},
      create: {
        flatNumber: '201',
        floor: 2,
        blockId: blockB.id,
      },
    });

    const flatB202 = await prisma.flat.upsert({
      where: {
        blockId_flatNumber: {
          blockId: blockB.id,
          flatNumber: '202',
        },
      },
      update: {},
      create: {
        flatNumber: '202',
        floor: 2,
        blockId: blockB.id,
      },
    });

    const flatB203 = await prisma.flat.upsert({
      where: {
        blockId_flatNumber: {
          blockId: blockB.id,
          flatNumber: '203',
        },
      },
      update: {},
      create: {
        flatNumber: '203',
        floor: 2,
        blockId: blockB.id,
      },
    });

    // 4. Create gates
    let mainGate = await prisma.gate.findFirst({
      where: { societyId: society.id, name: 'Main Gate' },
    });
    if (!mainGate) {
      mainGate = await prisma.gate.create({
        data: {
          name: 'Main Gate',
          type: 'MAIN',
          societyId: society.id,
        },
      });
    }

    let backGate = await prisma.gate.findFirst({
      where: { societyId: society.id, name: 'Back Gate' },
    });
    if (!backGate) {
      backGate = await prisma.gate.create({
        data: {
          name: 'Back Gate',
          type: 'SERVICE',
          societyId: society.id,
        },
      });
    }

    // 5. Create users
    const adminUser = await prisma.user.upsert({
      where: { phone: '+919000000001' },
      update: {},
      create: {
        phone: '+919000000001',
        name: 'Admin User',
        role: UserRole.SOCIETY_ADMIN,
        isActive: true,
      },
    });

    const residentUser = await prisma.user.upsert({
      where: { phone: '+919000000002' },
      update: {},
      create: {
        phone: '+919000000002',
        name: 'Swapnil Patil',
        role: UserRole.RESIDENT,
        isActive: true,
      },
    });

    const guardUser = await prisma.user.upsert({
      where: { phone: '+919000000003' },
      update: {},
      create: {
        phone: '+919000000003',
        name: 'Guard Singh',
        role: UserRole.GUARD,
        isActive: true,
      },
    });

    // 6. Create resident record for Swapnil linked to flat A-101
    const resident = await prisma.resident.upsert({
      where: { userId: residentUser.id },
      update: {},
      create: {
        userId: residentUser.id,
        societyId: society.id,
        flatId: flatA101.id,
        isOwner: true,
        isApproved: true,
        approvedAt: new Date(),
      },
    });

    // 7. Create guard record for Guard Singh linked to Main Gate
    const guard = await prisma.guard.upsert({
      where: { userId: guardUser.id },
      update: {},
      create: {
        userId: guardUser.id,
        societyId: society.id,
        gateId: mainGate.id,
        shift: 'MORNING',
        isActive: true,
      },
    });

    // 8. Create notices for the society
    const notice1 = await prisma.notice.create({
      data: {
        societyId: society.id,
        title: 'Water Maintenance Notice',
        body: 'Water maintenance will be conducted on Saturday from 6 AM to 2 PM. Please plan accordingly.',
        type: 'MAINTENANCE',
        isPinned: true,
      },
    });

    const notice2 = await prisma.notice.create({
      data: {
        societyId: society.id,
        title: 'Annual Society Meeting',
        body: 'Annual General Meeting scheduled for next month. Details will be shared soon.',
        type: 'EVENT',
        isPinned: false,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    console.log('✅ Seed complete');
    console.log(`Created Society: ${society.name}`);
    console.log(`Created Blocks: ${blockA.name}, ${blockB.name}`);
    console.log(`Created Flats: A-101, A-102, A-103, B-201, B-202, B-203`);
    console.log(`Created Gates: ${mainGate.name}, ${backGate.name}`);
    console.log(`Created Users: ${adminUser.name}, ${residentUser.name}, ${guardUser.name}`);
    console.log(`Created Resident: ${residentUser.name} in Flat A-101`);
    console.log(`Created Guard: ${guardUser.name} at ${mainGate.name}`);
    console.log(`Created Notices: ${notice1.title}, ${notice2.title}`);
  } catch (error) {
    console.error('Seeding error:', error);
    process.exit(1);
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
