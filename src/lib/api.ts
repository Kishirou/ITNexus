export type Lang = 'id' | 'en';
export type ServiceState = 'working' | 'problem' | 'maintenance' | 'unknown';
export type ReportStatus = 'received' | 'fixing' | 'solved';
export type Role = 'staff' | 'admin';
export interface Label { id: string; en: string }
export interface Site { siteName: string; logoUrl: string | null; color: string }
export interface User { id: number; name: string; username: string; role: Role; active: boolean }
export interface Service { id: number; name: string; description: string | null; state: ServiceState; since: string | null; uptime: number | null; days: { day: string; state: 'working' | 'problem' | 'maintenance' | 'none' }[] }
export interface StaffService extends Service { isPublic: boolean; monitorId: number | null; manualState: ServiceState | null; openReports: number }
export interface ServiceList { items: StaffService[]; kuma: { configured: boolean; lastOkAt: string | null; error: string | null } }
export interface ServiceBody { name: string; description: string | null; isPublic: boolean; monitorId: number | null }
export type IncidentStatus = 'looking' | 'fixing' | 'solved';
export interface IncidentUpdate { id: number; status: IncidentStatus; body: string; at: string; author?: string | null }
export interface PublicIncident { id: number; title: string; status: IncidentStatus; services: string[]; serviceIds: number[]; startedAt: string; updatedAt: string; solvedAt: string | null; affected: number; updates: IncidentUpdate[] }
export interface Maintenance { id: number; title: string; body: string | null; services: string[]; serviceIds: number[]; startsAt: string; endsAt: string; active: boolean }
export interface StaffMaintenance extends Maintenance { isPublic: boolean; updatedAt: string }
export interface MaintenanceBody { title: string; body: string | null; serviceIds: number[]; startsAt: string; endsAt: string; isPublic: boolean; /** The updatedAt it was edited from. */ seen?: string }
export interface IncidentRow { id: number; title: string; status: IncidentStatus; services: string[]; serviceIds: number[]; isPublic: boolean; startedAt: string; updatedAt: string; solvedAt: string | null; affected: number; reports: number }
export interface IncidentReport { id: number; title: string; name: string | null; service: string | null; createdAt: string; attached: boolean; solved: boolean; /** Its service is one of the incident's. */ related: boolean }
export interface IncidentDetail extends IncidentRow { updates: IncidentUpdate[]; candidates: IncidentReport[] }
export interface IncidentList { open: IncidentRow[]; solved: IncidentRow[]; maintenance: StaffMaintenance[] }
/** Titles and steps: English is optional and falls back to Indonesian (useApp().label does this). */
export interface GuideRow { id: number; title: Label; serviceId: number | null; service: string | null; category: string | null; helped: number; updatedAt: string }
export interface Guide extends GuideRow { steps: { text: Label; pictureId: number | null }[] }
export interface StaffGuideRow extends GuideRow { isPublic: boolean }
export interface StaffGuide extends Guide { isPublic: boolean }
export interface GuideBody { title: Label; serviceId: number | null; category: string | null; isPublic: boolean; steps: { text: Label; pictureId: number | null }[] }
export interface PublicStatus { services: Service[]; categories: Label[]; checkedAt: string | null; incidents: PublicIncident[]; maintenance: Maintenance[]; guides: GuideRow[] }
export interface Report {
  id?: number; waiting?: boolean; code: string; service: string | null; category: Label; name: string | null; title: string; status: ReportStatus;
  createdAt: string; fixingAt: string | null; solvedAt: string | null; canReopen: boolean;
  messages: { id: number; kind: 'visitor' | 'staff' | 'note'; author: string | null; body: string; at: string }[];
  files: { id: number; mime: string; bytes: number }[];
  /** The incident staff connected this report to. */
  incident: PublicIncident | null;
}
export interface ReportRow { id: number; code: string; title: string; service: string | null; category: Label; name: string | null; status: ReportStatus; waiting: boolean; answered: boolean; createdAt: string; updatedAt: string }
export interface Overview {
  services: { id: number; name: string; state: ServiceState; since: string | null; openReports: number; /** The open incident about it. */ incidentId: number | null }[];
  reports: ReportRow[]; openReports: number;
  today: { kind: 'problem' | 'maintenance' | 'working' | 'report' | 'solved'; at: string; text: string; reportId?: number }[];
}
export interface Pulse { waiting: number; problems: number; state: 'working' | 'problem' | 'unknown' }
export interface Settings extends Site { categories: Label[]; kuma: { url: string; slug: string }; notify: { report: boolean; reply: boolean; service: boolean }; telegramReady: boolean }
export interface Monitor { id: number; name: string }

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields: Record<string, string> = {}, public reason?: string) { super(message); }
}

export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const raw = body instanceof Blob;
  let res: Response;
  try {
    res = await fetch(path, {
      method, credentials: 'same-origin',
      headers: { 'X-Requested-With': 'itnexus', ...(body !== undefined ? { 'Content-Type': raw ? body.type || 'application/octet-stream' : 'application/json' } : {}) },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline', 'No connection');
  }
  if (res.ok) return res.json() as Promise<T>;
  const p = (await res.json().catch(() => ({}))) as { error?: string; message?: string; fields?: Record<string, string>; reason?: string };
  if (res.status === 401 && p.error === 'not_logged_in' && path !== '/api/auth/me') window.dispatchEvent(new Event('itnexus:logged-out'));
  throw new ApiError(res.status, p.error ?? 'server_error', p.message ?? res.statusText, p.fields, p.reason);
}
const q = encodeURIComponent;

export const api = {
  site: () => request<Site>('/api/public/site'),
  status: () => request<PublicStatus>('/api/public/status'),
  sendReport: (b: { serviceId: number | null; category: string; text: string; name: string; website: string }) => request<{ code: string }>('/api/public/reports', 'POST', b),
  report: (code: string) => request<{ report: Report }>(`/api/public/reports/${q(code)}`).then(r => r.report),
  addFile: (code: string, f: Blob) => request<{ report: Report }>(`/api/public/reports/${q(code)}/files`, 'POST', f).then(r => r.report),
  reply: (code: string, text: string) => request<{ report: Report }>(`/api/public/reports/${q(code)}/messages`, 'POST', { text }).then(r => r.report),

  incident: (id: number) => request<{ incident: PublicIncident }>(`/api/public/incidents/${id}`).then(r => r.incident),
  affected: (id: number, visitor: string) => request<{ affected: number }>(`/api/public/incidents/${id}/affected`, 'POST', { visitor }),
  guides: () => request<{ items: GuideRow[] }>('/api/public/guides').then(r => r.items),
  guide: (id: number) => request<{ guide: Guide }>(`/api/public/guides/${id}`).then(r => r.guide),
  helped: (id: number, visitor: string) => request<{ helped: number }>(`/api/public/guides/${id}/helped`, 'POST', { visitor }),

  me: () => request<{ user: User }>('/api/auth/me').then(r => r.user),
  login: (username: string, password: string) => request<{ user: User }>('/api/auth/login', 'POST', { username, password }).then(r => r.user),
  logout: () => request('/api/auth/logout', 'POST', {}),
  password: (currentPassword: string, newPassword: string) => request('/api/auth/password', 'POST', { currentPassword, newPassword }),

  overview: () => request<Overview>('/api/staff/overview'),
  pulse: () => request<Pulse>('/api/staff/pulse'),
  reports: (f: { status: string; q: string; page: number }) => request<{ items: ReportRow[]; total: number; pageSize: number }>(`/api/staff/reports?${new URLSearchParams({ status: f.status, q: f.q, page: String(f.page) })}`),
  staffReport: (id: number) => request<{ report: Report }>(`/api/staff/reports/${id}`).then(r => r.report),
  answer: (id: number, b: { text: string; note?: boolean; solve?: boolean }) => request<{ report: Report }>(`/api/staff/reports/${id}/messages`, 'POST', b).then(r => r.report),
  setStatus: (id: number, status: ReportStatus) => request<{ report: Report }>(`/api/staff/reports/${id}`, 'PATCH', { status }).then(r => r.report),
  deleteReport: (id: number) => request(`/api/staff/reports/${id}`, 'DELETE'),

  services: () => request<ServiceList>('/api/staff/services'),
  setState: (id: number, state: ServiceState | null) => request<ServiceList>(`/api/staff/services/${id}/state`, 'PUT', { state }),
  monitors: () => request<{ items: Monitor[] }>('/api/admin/services/monitors').then(r => r.items),
  addService: (b: ServiceBody) => request<ServiceList>('/api/admin/services', 'POST', b),
  editService: (id: number, b: Partial<ServiceBody>) => request<ServiceList>(`/api/admin/services/${id}`, 'PATCH', b),
  deleteService: (id: number) => request<ServiceList>(`/api/admin/services/${id}`, 'DELETE'),
  orderServices: (ids: number[]) => request<ServiceList>('/api/admin/services/order', 'PUT', { ids }),

  incidents: () => request<IncidentList>('/api/staff/incidents'),
  staffIncident: (id: number) => request<{ incident: IncidentDetail }>(`/api/staff/incidents/${id}`).then(r => r.incident),
  addIncident: (b: { title: string; serviceIds: number[]; status: 'looking' | 'fixing'; text: string; isPublic: boolean; reportIds: number[] }) => request<{ incident: IncidentDetail }>('/api/staff/incidents', 'POST', b).then(r => r.incident),
  editIncident: (id: number, b: { title?: string; serviceIds?: number[]; isPublic?: boolean }) => request<{ incident: IncidentDetail }>(`/api/staff/incidents/${id}`, 'PATCH', b).then(r => r.incident),
  updateIncident: (id: number, b: { text: string; status: IncidentStatus }) => request<{ incident: IncidentDetail }>(`/api/staff/incidents/${id}/updates`, 'POST', b).then(r => r.incident),
  incidentReports: (id: number, b: { add: number[]; remove: number[] }) => request<{ incident: IncidentDetail }>(`/api/staff/incidents/${id}/reports`, 'PUT', b).then(r => r.incident),
  deleteIncident: (id: number) => request(`/api/staff/incidents/${id}`, 'DELETE'),
  addMaintenance: (b: MaintenanceBody) => request<{ maintenance: StaffMaintenance }>('/api/staff/maintenance', 'POST', b).then(r => r.maintenance),
  editMaintenance: (id: number, b: MaintenanceBody) => request<{ maintenance: StaffMaintenance }>(`/api/staff/maintenance/${id}`, 'PUT', b).then(r => r.maintenance),
  endMaintenance: (id: number) => request(`/api/staff/maintenance/${id}/end`, 'POST', {}),
  deleteMaintenance: (id: number) => request(`/api/staff/maintenance/${id}`, 'DELETE'),
  staffGuides: () => request<{ items: StaffGuideRow[] }>('/api/staff/guides').then(r => r.items),
  staffGuide: (id: number) => request<{ guide: StaffGuide }>(`/api/staff/guides/${id}`).then(r => r.guide),
  addGuide: (b: GuideBody) => request<{ guide: StaffGuide }>('/api/staff/guides', 'POST', b).then(r => r.guide),
  saveGuide: (id: number, b: GuideBody & { seen?: string }) => request<{ guide: StaffGuide }>(`/api/staff/guides/${id}`, 'PUT', b).then(r => r.guide),
  deleteGuide: (id: number) => request(`/api/staff/guides/${id}`, 'DELETE'),
  addGuidePicture: (id: number, f: Blob) => request<{ pictureId: number }>(`/api/staff/guides/${id}/pictures`, 'POST', f).then(r => r.pictureId),

  settings: () => request<Settings>('/api/admin/settings'),
  saveSettings: (b: Partial<Settings>) => request<Settings>('/api/admin/settings', 'PUT', b),
  uploadLogo: (f: File) => request<Site>('/api/admin/settings/logo', 'PUT', f),
  removeLogo: () => request<Site>('/api/admin/settings/logo', 'DELETE'),
  testKuma: (b: { url: string; slug: string }) => request<{ monitors: Monitor[] }>('/api/admin/settings/test-kuma', 'POST', b).then(r => r.monitors),
  testTelegram: () => request('/api/admin/settings/test-telegram', 'POST', {}),

  users: () => request<{ items: User[] }>('/api/admin/users').then(r => r.items),
  addUser: (b: { name: string; username: string; role: Role; password: string }) => request('/api/admin/users', 'POST', b),
  editUser: (id: number, b: { name?: string; role?: Role; active?: boolean; password?: string }) => request(`/api/admin/users/${id}`, 'PATCH', b),
};
