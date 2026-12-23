import { readFileSync } from 'node:fs'
import { parse } from 'csv-parse/sync'
import { pool, transaction } from './db.js'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const rows = name => parse(read(`../data/${name}`), { columns: true, bom: true, trim: true, skip_empty_lines: true })

export async function initDb() {
  await pool.query(read('../schema.sql'))
  const { rowCount } = await pool.query('SELECT 1 FROM users LIMIT 1')
  if (rowCount) return

  await transaction(async db => {
    for (const u of rows('users.csv')) {
      await db.query('INSERT INTO users (id,name,email,role) VALUES ($1,$2,$3,$4)',
        [u.user_id, u.name, u.email, u.role.toLowerCase()])
    }
    const columns = ['event_id', 'event_name', 'category', 'date', 'start_time', 'end_time', 'venue',
      'capacity', 'team_size_min', 'team_size_max', 'fee_inr']
    for (const e of rows('events.csv')) {
      await db.query(
        `INSERT INTO events (id,name,category,date,start_time,end_time,venue,capacity,min_team,max_team,fee)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        columns.map(c => e[c]))
    }
    for (const r of rows('registrations.csv')) {
      await db.query(
        `INSERT INTO registrations (ticket_id,event_id,registered_by,team_name,registered_on)
         VALUES ($1,$2,$3,$4,$5)`,
        [r.registration_id, r.event_id, r.user_id, r.team_name || null, r.registered_on])
      // Solo rows have no member list, so the registrant is the only member
      for (const member of (r.team_member_ids || r.user_id).split(';')) {
        await db.query('INSERT INTO registration_members VALUES ($1,$2)', [r.registration_id, member.trim()])
      }
    }
  })
}
