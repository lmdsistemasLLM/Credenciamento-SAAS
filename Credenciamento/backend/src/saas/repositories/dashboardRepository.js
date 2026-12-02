const prisma = require('../../shared/database/prisma');

class DashboardRepository {
  async getSummarySnapshot({
    tenantId,
    analyticsSince,
    todayStart,
    weekStart,
    monthStart
  }) {
    const [
      events,
      totalRegistrations,
      registrationsToday,
      registrationsWeek,
      registrationsMonth,
      totalCheckins,
      checkinsToday,
      recentRegistrations,
      recentCheckins,
      registrationsByEvent,
      checkinsByEvent
    ] = await prisma.$transaction([
      prisma.event.findMany({
        where: {
          tenantId,
          deletedAt: null
        },
        select: {
          id: true,
          publicId: true,
          name: true,
          description: true,
          startsAt: true,
          endsAt: true,
          isActive: true,
          createdAt: true,
          updatedAt: true
        }
      }),
      prisma.registrant.count({
        where: {
          tenantId,
          deletedAt: null
        }
      }),
      prisma.registrant.count({
        where: {
          tenantId,
          deletedAt: null,
          registeredAt: {
            gte: todayStart
          }
        }
      }),
      prisma.registrant.count({
        where: {
          tenantId,
          deletedAt: null,
          registeredAt: {
            gte: weekStart
          }
        }
      }),
      prisma.registrant.count({
        where: {
          tenantId,
          deletedAt: null,
          registeredAt: {
            gte: monthStart
          }
        }
      }),
      prisma.checkin.count({
        where: {
          tenantId,
          deletedAt: null
        }
      }),
      prisma.checkin.count({
        where: {
          tenantId,
          deletedAt: null,
          checkedInAt: {
            gte: todayStart
          }
        }
      }),
      prisma.registrant.findMany({
        where: {
          tenantId,
          deletedAt: null,
          registeredAt: {
            gte: analyticsSince
          }
        },
        select: {
          eventId: true,
          registeredAt: true,
          event: {
            select: {
              publicId: true,
              name: true
            }
          }
        },
        orderBy: {
          registeredAt: 'asc'
        }
      }),
      prisma.checkin.findMany({
        where: {
          tenantId,
          deletedAt: null,
          checkedInAt: {
            gte: analyticsSince
          }
        },
        select: {
          eventId: true,
          checkedInAt: true,
          event: {
            select: {
              publicId: true,
              name: true
            }
          }
        },
        orderBy: {
          checkedInAt: 'asc'
        }
      }),
      prisma.registrant.groupBy({
        by: ['eventId'],
        where: {
          tenantId,
          deletedAt: null
        },
        _count: {
          _all: true
        }
      }),
      prisma.checkin.groupBy({
        by: ['eventId'],
        where: {
          tenantId,
          deletedAt: null
        },
        _count: {
          _all: true
        }
      })
    ]);

    return {
      events,
      totalRegistrations,
      registrationsToday,
      registrationsWeek,
      registrationsMonth,
      totalCheckins,
      checkinsToday,
      recentRegistrations,
      recentCheckins,
      registrationsByEvent,
      checkinsByEvent
    };
  }
}

module.exports = new DashboardRepository();
