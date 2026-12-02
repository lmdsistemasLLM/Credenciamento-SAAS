const dashboardRepository = require('../repositories/dashboardRepository');

function startOfDay(date) {
  const nextDate = new Date(date);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function startOfWeek(date) {
  const nextDate = startOfDay(date);
  const currentDay = nextDate.getDay();
  const distance = currentDay === 0 ? 6 : currentDay - 1;
  nextDate.setDate(nextDate.getDate() - distance);
  return nextDate;
}

function shiftDays(date, amount) {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + amount);
  return nextDate;
}

function formatSeriesKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatSeriesLabel(date) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit'
  }).format(date);
}

function buildDailySeries({ items, dateKey, days, now }) {
  const since = startOfDay(shiftDays(now, -(days - 1)));
  const seeded = new Map();

  for (let offset = 0; offset < days; offset += 1) {
    const currentDate = shiftDays(since, offset);
    seeded.set(formatSeriesKey(currentDate), {
      date: formatSeriesKey(currentDate),
      label: formatSeriesLabel(currentDate),
      value: 0
    });
  }

  items.forEach((item) => {
    const rawDate = item[dateKey];
    if (!rawDate) return;

    const key = formatSeriesKey(new Date(rawDate));
    const current = seeded.get(key);
    if (!current) return;
    current.value += 1;
  });

  return Array.from(seeded.values());
}

class DashboardService {
  async getSummary({ tenantId, requestId }) {
    const now = new Date();
    const todayStart = startOfDay(now);
    const weekStart = startOfWeek(now);
    const monthStart = startOfMonth(now);
    const analyticsSince = startOfDay(shiftDays(now, -13));

    const snapshot = await dashboardRepository.getSummarySnapshot({
      tenantId,
      analyticsSince,
      todayStart,
      weekStart,
      monthStart
    });

    const eventMap = new Map(snapshot.events.map((event) => [event.id, event]));
    const registrationCountByEvent = new Map(
      snapshot.registrationsByEvent.map((entry) => [entry.eventId, entry._count._all])
    );
    const checkinCountByEvent = new Map(
      snapshot.checkinsByEvent.map((entry) => [entry.eventId, entry._count._all])
    );

    const activeEvents = snapshot.events.filter((event) => {
      return event.isActive && (!event.endsAt || new Date(event.endsAt) >= todayStart);
    });
    const closedEvents = snapshot.events.filter((event) => {
      return event.endsAt ? new Date(event.endsAt) < todayStart : !event.isActive;
    });
    const upcomingEvents = snapshot.events
      .filter((event) => event.startsAt && new Date(event.startsAt) >= todayStart)
      .sort((left, right) => new Date(left.startsAt) - new Date(right.startsAt));

    const registrationsByEvent = snapshot.registrationsByEvent
      .map((entry) => {
        const event = eventMap.get(entry.eventId);
        return {
          eventId: event?.publicId || null,
          name: event?.name || 'Evento sem nome',
          registrations: entry._count._all,
          checkins: checkinCountByEvent.get(entry.eventId) || 0
        };
      })
      .sort((left, right) => right.registrations - left.registrations);

    const attendanceRate = snapshot.totalRegistrations
      ? Math.round((snapshot.totalCheckins / snapshot.totalRegistrations) * 100)
      : 0;

    return {
      requestId,
      generatedAt: now.toISOString(),
      events: {
        total: snapshot.events.length,
        active: activeEvents.length,
        closed: closedEvents.length,
        upcoming: upcomingEvents.length,
        upcomingList: upcomingEvents.slice(0, 5).map((event) => ({
          id: event.publicId,
          name: event.name,
          startsAt: event.startsAt,
          endsAt: event.endsAt,
          registrations: registrationCountByEvent.get(event.id) || 0,
          checkins: checkinCountByEvent.get(event.id) || 0
        }))
      },
      registrations: {
        total: snapshot.totalRegistrations,
        today: snapshot.registrationsToday,
        week: snapshot.registrationsWeek,
        month: snapshot.registrationsMonth,
        byDay: buildDailySeries({
          items: snapshot.recentRegistrations,
          dateKey: 'registeredAt',
          days: 14,
          now
        }),
        byEvent: registrationsByEvent.slice(0, 6)
      },
      checkins: {
        present: snapshot.totalCheckins,
        today: snapshot.checkinsToday,
        attendanceRate,
        waiting: Math.max(snapshot.totalRegistrations - snapshot.totalCheckins, 0),
        byDay: buildDailySeries({
          items: snapshot.recentCheckins,
          dateKey: 'checkedInAt',
          days: 14,
          now
        })
      },
      highlights: {
        topEvents: registrationsByEvent.slice(0, 5).map((event, index) => ({
          rank: index + 1,
          ...event,
          conversion: event.registrations
            ? Math.round((event.checkins / event.registrations) * 100)
            : 0
        }))
      }
    };
  }
}

module.exports = new DashboardService();
