const toMaintenance = (m, services, now) => ({
  id: m.id, title: m.title, body: m.body, services: services.map(s => s.name), serviceIds: services.map(s => s.id), startsAt: m.starts_at.toISOString(), endsAt: m.ends_at.toISOString(), active: m.starts_at <= now && m.ends_at > now,
});

async function servicesOf(conn, ids) {
  const [rows] = ids.length ? await conn.query(`SELECT ms.maintenance_id, s.id, s.name, s.is_public FROM maintenance_services ms JOIN services s ON s.id = ms.service_id
    WHERE ms.maintenance_id IN (?) ORDER BY s.sort, s.id`, [ids]) : [[]];
  return id => rows.filter(r => r.maintenance_id === id);
}

/** Maintenance that is running or still to come: Maintenance[] (soonest first). */
export async function publicMaintenance(pool, now) {
  const [rows] = await pool.query('SELECT * FROM maintenance WHERE ends_at > ? AND is_public = 1 ORDER BY starts_at, id', [now]);
  const of = await servicesOf(pool, rows.map(m => m.id));
  return rows.map(m => toMaintenance(m, of(m.id).filter(s => s.is_public), now));
}

async function staffView(conn, rows, now) {
  const of = await servicesOf(conn, rows.map(m => m.id));
  return rows.map(m => ({ ...toMaintenance(m, of(m.id), now), isPublic: Boolean(m.is_public), updatedAt: (m.updated_at || m.created_at).toISOString() }));
}

/** The same for staff, private ones too: StaffMaintenance[]. */
export async function staffMaintenance(pool, now) {
  const [rows] = await pool.query('SELECT * FROM maintenance WHERE ends_at > ? ORDER BY starts_at, id', [now]);
  return staffView(pool, rows, now);
}

/** One of them, also when it has ended; undefined when there is none. */
export async function maintenanceById(conn, id, now) {
  const [rows] = await conn.query('SELECT * FROM maintenance WHERE id = ?', [id]);
  return (await staffView(conn, rows, now))[0];
}
