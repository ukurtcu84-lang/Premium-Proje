```react
import React, {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

/* ============================================================================
 * 1. HATA SINIRI (ERROR BOUNDARY)
 * Beklenmeyen çalışma zamanı hatalarında beyaz ekran oluşmasını önler.
 * ============================================================================ */

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Beklenmeyen bir hata oluştu.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('PMPP Saha ErrorBoundary:', error, info);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleClearAndReset = (): void => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Depolama erişim hatası sessizce yoksayılır
    }
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gray-950 text-gray-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-gray-900 border border-red-500/30 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 text-2xl">
              !
            </div>
            <h1 className="text-lg font-bold text-white">
              Bir sorun oluştu
            </h1>
            <p className="text-sm text-gray-400 leading-relaxed">
              Uygulama beklenmeyen bir hata ile karşılaştı. Kayıtlarınız yerel
              bellekte korunmaktadır.
            </p>
            <div className="text-xs font-mono text-red-300 bg-red-950/40 border border-red-900/50 rounded-xl p-3 break-words">
              {this.state.errorMessage}
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition"
              >
                Tekrar Dene
              </button>
              <button
                type="button"
                onClick={this.handleClearAndReset}
                className="flex-1 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm font-semibold border border-gray-700 transition"
              >
                Verileri Sıfırla
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ============================================================================
 * 2. VERİ TİPLERİ VE ARAYÜZLER
 * ============================================================================ */

type TabType = 'portfolio' | 'report' | 'timesheet';
type PortfolioFilterType = 'all' | 'active' | 'completed';
type TimesheetViewMode = 'daily' | 'monthly';
type AttendanceStatus = 0 | 0.5 | 1 | null;

interface Project {
  id: string;
  name: string;
  location: string;
  status: 'active' | 'completed';
  progress: number;
  dateRange: string;
}

interface Worker {
  id: string;
  name: string;
  role: string;
  company: string;
  team: string;
}

interface AttendanceRecord {
  status: AttendanceStatus;
  overtime: number;
}

interface DailyReport {
  weather: string;
  tempDay: string;
  tempNight: string;
  done: string;
  planned: string;
  notes: string;
}

interface AppState {
  activeTab: TabType;
  portfolioFilter: PortfolioFilterType;
  activeProjectId: string | null;
  projects: Project[];
  companies: string[];
  teams: string[];
  workers: Worker[];
  /** Anahtar formatı: `${projectId}_${YYYY-MM-DD}` */
  attendance: Record<string, Record<string, AttendanceRecord>>;
  /** Anahtar formatı: `${projectId}_${YYYY-MM-DD}` */
  reports: Record<string, DailyReport>;
}

/** Geri al (Undo) işlemi için silinen proje veya personel anlık görüntüsü */
type DeletedSnapshot =
  | {
      type: 'project';
      project: Project;
      index: number;
      reports: Record<string, DailyReport>;
      attendance: Record<string, Record<string, AttendanceRecord>>;
      wasActive: boolean;
    }
  | {
      type: 'worker';
      worker: Worker;
      index: number;
      attendanceEntries: Record<string, AttendanceRecord>;
    };

type ConfirmDialogState =
  | { type: 'delete-project'; project: Project }
  | { type: 'delete-worker'; worker: Worker }
  | { type: 'reset-all' }
  | null;

/* ============================================================================
 * 3. SABİTLER VE VARSAYILAN VERİLER
 * ============================================================================ */

const STORAGE_KEY = 'pmpp_ukurtcu_v5';
const LEGACY_STORAGE_KEY = 'pmpp_ukurtcu_v4';

const EMPTY_REPORT: DailyReport = {
  weather: '⛅ Parçalı Bulutlu',
  tempDay: '',
  tempNight: '',
  done: '',
  planned: '',
  notes: '',
};

const WEATHER_OPTIONS = [
  '☀️ Açık / Güneşli',
  '⛅ Parçalı Bulutlu',
  '☁️ Çok Bulutlu',
  '🌧️ Yağmurlu',
  '❄️ Karlı',
  '🥶 Ayaz / Don',
  '💨 Şiddetli Rüzgar',
];

function getTodayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().split('T')[0];
}

function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

function formatMonthYearTR(date = new Date()): string {
  try {
    const formatted = new Intl.DateTimeFormat('tr-TR', {
      month: 'long',
      year: 'numeric',
    }).format(date);
    return formatted.charAt(0).toLocaleUpperCase('tr-TR') + formatted.slice(1);
  } catch {
    return date.toISOString().slice(0, 7);
  }
}

function formatDateTR(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function normalizeTR(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR');
}

function makeProjectDateKey(projectId: string | null, isoDate: string): string {
  return `${projectId || 'default'}_${isoDate}`;
}

const DEFAULT_STATE: AppState = {
  activeTab: 'portfolio',
  portfolioFilter: 'all',
  activeProjectId: 'proj-1',
  projects: [
    {
      id: 'proj-1',
      name: 'Çankaya Vadi Konutları 2. Etap',
      location: 'Çankaya / Ankara',
      status: 'active',
      progress: 68,
      dateRange: 'Eylül 2025 - Devam Ediyor',
    },
    {
      id: 'proj-2',
      name: 'Ostim Endüstriyel Depo & Çelik Konstrüksiyon',
      location: 'Yenimahalle / Ankara',
      status: 'active',
      progress: 42,
      dateRange: 'Ocak 2026 - Devam Ediyor',
    },
    {
      id: 'proj-3',
      name: 'Gölbaşı Villa & İstinat Duvarı İşi (Eski İş)',
      location: 'Gölbaşı / Ankara',
      status: 'completed',
      progress: 100,
      dateRange: 'Mart 2024 - Kasım 2024',
    },
    {
      id: 'proj-4',
      name: 'Eryaman Ticari Plaza Kaba İnşaatı (Eski İş)',
      location: 'Etimesgut / Ankara',
      status: 'completed',
      progress: 100,
      dateRange: 'Haziran 2023 - Şubat 2024',
    },
  ],
  companies: [
    'Ukurtcu İnşaat (Ana Yüklenici)',
    'Kuzey Kalıp & Demir Taşeron',
    'MekanikPro Tesisat Ltd.',
    'Anadolu Elektrik Sistemleri',
  ],
  teams: [
    'Kalıpçı Ekibi',
    'Demirci Ekibi',
    'Beton & Saha Ekibi',
    'Mekanik / Elektrik Ekibi',
    'Teknik Ofis & Yönetim',
  ],
  workers: [
    {
      id: 'w-1',
      name: 'Mehmet Kaya',
      role: 'Kalıpçı Kalfası',
      company: 'Kuzey Kalıp & Demir Taşeron',
      team: 'Kalıpçı Ekibi',
    },
    {
      id: 'w-2',
      name: 'Hasan Demir',
      role: 'Demirci Ustası',
      company: 'Kuzey Kalıp & Demir Taşeron',
      team: 'Demirci Ekibi',
    },
    {
      id: 'w-3',
      name: 'Ali Öztürk',
      role: 'Saha Mühendisi',
      company: 'Ukurtcu İnşaat (Ana Yüklenici)',
      team: 'Teknik Ofis & Yönetim',
    },
    {
      id: 'w-4',
      name: 'Mustafa Şahin',
      role: 'Saha Operatörü',
      company: 'Ukurtcu İnşaat (Ana Yüklenici)',
      team: 'Beton & Saha Ekibi',
    },
    {
      id: 'w-5',
      name: 'Emre Yıldız',
      role: 'Mekanik Ustası',
      company: 'MekanikPro Tesisat Ltd.',
      team: 'Mekanik / Elektrik Ekibi',
    },
  ],
  attendance: {},
  reports: {},
};

/* ============================================================================
 * 4. YARDIMCI FONKSİYONLAR (DOĞRULAMA, KOPYALAMA, CSV, SICAKLIK)
 * ============================================================================ */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * localStorage veya JSON yedeğinden gelen veriyi doğrular ve güvenli biçimde
 * normalize eder. Bozuk alanlar uygulamayı çökertmek yerine varsayılana düşer.
 * Eski v4 formatındaki sadece tarih anahtarlı puantajları proje anahtarına taşır.
 */
function validateAndNormalizeState(raw: unknown): AppState | null {
  if (!isPlainObject(raw)) return null;

  const validTabs: TabType[] = ['portfolio', 'report', 'timesheet'];
  const validFilters: PortfolioFilterType[] = ['all', 'active', 'completed'];

  const activeTab: TabType = validTabs.includes(raw.activeTab as TabType)
    ? (raw.activeTab as TabType)
    : DEFAULT_STATE.activeTab;

  const portfolioFilter: PortfolioFilterType = validFilters.includes(
    raw.portfolioFilter as PortfolioFilterType
  )
    ? (raw.portfolioFilter as PortfolioFilterType)
    : DEFAULT_STATE.portfolioFilter;

  // Projeleri doğrula
  const rawProjects = Array.isArray(raw.projects)
    ? raw.projects
    : DEFAULT_STATE.projects;
  const projects: Project[] = rawProjects
    .filter(isPlainObject)
    .map((p, idx) => {
      const status: 'active' | 'completed' =
        p.status === 'completed' ? 'completed' : 'active';
      const progressNum =
        typeof p.progress === 'number' && Number.isFinite(p.progress)
          ? Math.max(0, Math.min(100, Math.round(p.progress)))
          : status === 'completed'
            ? 100
            : 0;
      return {
        id:
          typeof p.id === 'string' && p.id.trim()
            ? p.id
            : `proj-restored-${idx}-${Date.now()}`,
        name:
          typeof p.name === 'string' && p.name.trim()
            ? p.name.trim()
            : 'İsimsiz Proje',
        location:
          typeof p.location === 'string' && p.location.trim()
            ? p.location.trim()
            : 'Belirtilmedi',
        status,
        progress: progressNum,
        dateRange:
          typeof p.dateRange === 'string' && p.dateRange.trim()
            ? p.dateRange.trim()
            : status === 'completed'
              ? 'Tamamlandı'
              : 'Devam Ediyor',
      };
    });

  // Aktif proje ID'sini doğrula
  const rawActiveId =
    typeof raw.activeProjectId === 'string' ? raw.activeProjectId : null;
  const activeProjectId =
    rawActiveId && projects.some((p) => p.id === rawActiveId)
      ? rawActiveId
      : projects[0]?.id || null;

  // Firmaları doğrula
  const companiesRaw = Array.isArray(raw.companies)
    ? raw.companies
    : DEFAULT_STATE.companies;
  const companies: string[] = Array.from(
    new Set(
      companiesRaw
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim())
    )
  );
  if (companies.length === 0) {
    companies.push('Ana Yüklenici');
  }

  // Ekipleri doğrula
  const teamsRaw = Array.isArray(raw.teams) ? raw.teams : DEFAULT_STATE.teams;
  const teams: string[] = Array.from(
    new Set(
      teamsRaw
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim())
    )
  );
  if (teams.length === 0) {
    teams.push('Genel Ekip');
  }

  // Personeli doğrula
  const rawWorkers = Array.isArray(raw.workers)
    ? raw.workers
    : DEFAULT_STATE.workers;
  const workers: Worker[] = rawWorkers.filter(isPlainObject).map((w, idx) => {
    const company =
      typeof w.company === 'string' && w.company.trim()
        ? w.company.trim()
        : companies[0];
    const team =
      typeof w.team === 'string' && w.team.trim() ? w.team.trim() : teams[0];
    if (!companies.includes(company)) companies.push(company);
    if (!teams.includes(team)) teams.push(team);

    return {
      id:
        typeof w.id === 'string' && w.id.trim()
          ? w.id
          : `w-restored-${idx}-${Date.now()}`,
      name:
        typeof w.name === 'string' && w.name.trim()
          ? w.name.trim()
          : 'İsimsiz Personel',
      role:
        typeof w.role === 'string' && w.role.trim()
          ? w.role.trim()
          : 'Saha Personeli',
      company,
      team,
    };
  });

  // Puantaj kayıtlarını doğrula ve v4 tarih anahtarlarını proje bazlı taşı
  const attendance: Record<string, Record<string, AttendanceRecord>> = {};
  const isoDateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (isPlainObject(raw.attendance)) {
    for (const [key, dayObj] of Object.entries(raw.attendance)) {
      if (!isPlainObject(dayObj)) continue;
      const targetKey = isoDateOnlyRegex.test(key)
        ? makeProjectDateKey(activeProjectId, key)
        : key;
      const normalizedDay: Record<string, AttendanceRecord> =
        attendance[targetKey] ? { ...attendance[targetKey] } : {};

      for (const [workerId, rec] of Object.entries(dayObj)) {
        if (!isPlainObject(rec)) continue;
        const st = rec.status;
        const status: AttendanceStatus =
          st === 0 || st === 0.5 || st === 1 || st === null ? st : null;
        const ot =
          typeof rec.overtime === 'number' && Number.isFinite(rec.overtime)
            ? Math.max(0, Math.min(16, rec.overtime))
            : 0;
        normalizedDay[workerId] = { status, overtime: ot };
      }
      attendance[targetKey] = normalizedDay;
    }
  }

  // Günlük raporları doğrula
  const reports: Record<string, DailyReport> = {};
  if (isPlainObject(raw.reports)) {
    for (const [key, rep] of Object.entries(raw.reports)) {
      if (!isPlainObject(rep)) continue;
      reports[key] = {
        weather:
          typeof rep.weather === 'string' && rep.weather.trim()
            ? rep.weather
            : EMPTY_REPORT.weather,
        tempDay: typeof rep.tempDay === 'string' ? rep.tempDay : '',
        tempNight: typeof rep.tempNight === 'string' ? rep.tempNight : '',
        done: typeof rep.done === 'string' ? rep.done : '',
        planned: typeof rep.planned === 'string' ? rep.planned : '',
        notes: typeof rep.notes === 'string' ? rep.notes : '',
      };
    }
  }

  return {
    activeTab,
    portfolioFilter,
    activeProjectId,
    projects,
    companies,
    teams,
    workers,
    attendance,
    reports,
  };
}

function loadInitialState(): AppState {
  try {
    const savedV5 = localStorage.getItem(STORAGE_KEY);
    if (savedV5) {
      const parsed = validateAndNormalizeState(JSON.parse(savedV5));
      if (parsed) return parsed;
    }
    const savedV4 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (savedV4) {
      const migrated = validateAndNormalizeState(JSON.parse(savedV4));
      if (migrated) return migrated;
    }
  } catch {
    // Bozuk veri veya erişim hatasında varsayılan verilerle devam et
  }
  return DEFAULT_STATE;
}

/** Sıcaklık metnini temizler; eksi işareti ve ondalık nokta korunur */
function sanitizeTemperatureInput(raw: string): string {
  let cleaned = raw.replace(/,/g, '.').replace(/[^0-9.-]/g, '');
  const startsWithMinus = cleaned.startsWith('-');
  cleaned = cleaned.replace(/-/g, '');
  const parts = cleaned.split('.');
  if (parts.length > 2) cleaned = `${parts[0]}.${parts.slice(1).join('')}`;
  return (startsWithMinus ? '-' : '') + cleaned;
}

/** Modern Clipboard API + eski tarayıcılar için execCommand yedeği */
async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Yedek yönteme geç
    }
  }

  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.setAttribute('readonly', 'true');
    textArea.style.position = 'fixed';
    textArea.style.top = '-9999px';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textArea);
    return ok;
  } catch {
    return false;
  }
}

/** Dosya indirme yardımcısı (JSON ve CSV dışa aktarımı) */
function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Excel Türkçe yerel ayarı için noktalı virgül (;) kaçışlayıcı */
function csvEscape(value: string | number): string {
  const str = String(value).replace(/\r?\n/g, ' ');
  if (str.includes(';') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getAttendanceStatusLabel(status: AttendanceStatus): string {
  if (status === 1) return 'Tam Gün (1.0)';
  if (status === 0.5) return 'Yarım Gün (0.5)';
  if (status === 0) return 'Yok (0)';
  return 'İşaretlenmedi';
}

/* ============================================================================
 * 5. SATIR İÇİ SVG İKONLAR (HARİCİ PAKET BAĞIMLILIĞI YOKTUR)
 * ============================================================================ */

const Icon = {
  Portfolio: ({ className = 'w-5 h-5' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
    </svg>
  ),
  Report: ({ className = 'w-5 h-5' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  Timesheet: ({ className = 'w-5 h-5' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  Trash: ({ className = 'w-5 h-5' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2.1} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
  ),
  Edit: ({ className = 'w-4 h-4' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
    </svg>
  ),
  Database: ({ className = 'w-4 h-4' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
    </svg>
  ),
  Reset: ({ className = 'w-4 h-4' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  ),
  Share: ({ className = 'w-4 h-4' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
    </svg>
  ),
  Copy: ({ className = 'w-4 h-4' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
    </svg>
  ),
  Download: ({ className = 'w-4 h-4' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  ),
  Upload: ({ className = 'w-4 h-4' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
    </svg>
  ),
  Close: ({ className = 'w-5 h-5' }: { className?: string }) => (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
};

/* ============================================================================
 * 6. ORTAK MODAL BİLEŞENİ (ESC, ARKA PLAN TIKLAMA, SCROLL KİLİDİ)
 * ============================================================================ */

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  accentBorderClass?: string;
  children: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-md',
  accentBorderClass = 'border-gray-700',
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidthClass} bg-gray-900 border ${accentBorderClass} rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-gray-800">
          <div>
            <h3 className="text-base font-bold text-white">{title}</h3>
            {subtitle && (
              <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Pencereyi kapat"
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
          >
            <Icon.Close className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. SAĞA VEYA SOLA KAYDIRILABİLİR PROJE KARTI (POINTER EVENTS)
 * Mobil dokunma ve masaüstü fare ile kesintisiz çalışır.
 * ============================================================================ */

interface SwipeableProjectCardProps {
  project: Project;
  isSelected: boolean;
  isOpen: boolean;
  onOpenChange: (id: string | null) => void;
  onSelect: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onEdit: (project: Project) => void;
  onRequestDelete: (project: Project) => void;
}

const SWIPE_MAX_OFFSET = 162;
const SWIPE_FULL_DELETE_THRESHOLD = 130;
const SWIPE_OPEN_THRESHOLD = 46;
const SWIPE_OPEN_SNAP = 88;

const SwipeableProjectCard: React.FC<SwipeableProjectCardProps> = ({
  project,
  isSelected,
  isOpen,
  onOpenChange,
  onSelect,
  onToggleStatus,
  onEdit,
  onRequestDelete,
}) => {
  const [offsetX, setOffsetX] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const activePointerIdRef = useRef<number | null>(null);
  const startXRef = useRef<number>(0);
  const startYRef = useRef<number>(0);
  const baseOffsetRef = useRef<number>(0);
  const isHorizontalRef = useRef<boolean | null>(null);
  const movedRef = useRef<number>(0);
  const lastOffsetRef = useRef<number>(0);
  const vibratedRef = useRef<boolean>(false);

  // Dışarıdan kapatıldığında (başka bir kart açıldığında) sıfırla
  useEffect(() => {
    if (!isOpen && !isDragging) {
      setOffsetX(0);
      lastOffsetRef.current = 0;
    }
  }, [isOpen, isDragging]);

  const finishDrag = useCallback(
    (target: HTMLElement | null, pointerId: number | null, cancelled = false) => {
      if (target && pointerId !== null) {
        try {
          if (target.hasPointerCapture(pointerId)) {
            target.releasePointerCapture(pointerId);
          }
        } catch {
          // Zaten serbest bırakıldıysa yoksay
        }
      }

      const wasHorizontal = isHorizontalRef.current;
      const finalOffset = lastOffsetRef.current;
      const moved = movedRef.current;
      const baseOffset = baseOffsetRef.current;

      activePointerIdRef.current = null;
      isHorizontalRef.current = null;
      vibratedRef.current = false;
      setIsDragging(false);

      if (cancelled) {
        const snapBack = isOpen ? (baseOffset >= 0 ? SWIPE_OPEN_SNAP : -SWIPE_OPEN_SNAP) : 0;
        lastOffsetRef.current = snapBack;
        setOffsetX(snapBack);
        return;
      }

      // Kaydırma yapılmadan tıklandıysa: açıksa kapat, kapalıysa aktif şantiye seç
      if (moved < 8) {
        if (Math.abs(baseOffset) > 10) {
          lastOffsetRef.current = 0;
          setOffsetX(0);
          onOpenChange(null);
        } else {
          onSelect(project.id);
        }
        return;
      }

      if (!wasHorizontal) {
        const snap = isOpen ? (baseOffset >= 0 ? SWIPE_OPEN_SNAP : -SWIPE_OPEN_SNAP) : 0;
        lastOffsetRef.current = snap;
        setOffsetX(snap);
        return;
      }

      // Tam sağa veya sola kaydırıldığında doğrudan silme onayını aç
      if (Math.abs(finalOffset) >= SWIPE_FULL_DELETE_THRESHOLD) {
        lastOffsetRef.current = 0;
        setOffsetX(0);
        onOpenChange(null);
        onRequestDelete(project);
        return;
      }

      // Yarı kaydırıldığında çöp kutusu aksiyonunu açık tut
      if (finalOffset <= -SWIPE_OPEN_THRESHOLD) {
        lastOffsetRef.current = -SWIPE_OPEN_SNAP;
        setOffsetX(-SWIPE_OPEN_SNAP);
        onOpenChange(project.id);
      } else if (finalOffset >= SWIPE_OPEN_THRESHOLD) {
        lastOffsetRef.current = SWIPE_OPEN_SNAP;
        setOffsetX(SWIPE_OPEN_SNAP);
        onOpenChange(project.id);
      } else {
        lastOffsetRef.current = 0;
        setOffsetX(0);
        if (isOpen) onOpenChange(null);
      }
    },
    [isOpen, onOpenChange, onRequestDelete, onSelect, project]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Sadece birincil fare düğmesini kabul et
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Kart içindeki butonlara tıklanmışsa sürüklemeyi başlatma
    if ((e.target as HTMLElement).closest('button')) return;

    activePointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    baseOffsetRef.current = lastOffsetRef.current;
    isHorizontalRef.current = null;
    movedRef.current = 0;
    vibratedRef.current = false;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Desteklenmeyen ortamlarda sessizce geç
    }
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;

    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;
    movedRef.current = Math.max(movedRef.current, Math.abs(dx));

    if (
      isHorizontalRef.current === null &&
      (Math.abs(dx) > 6 || Math.abs(dy) > 6)
    ) {
      isHorizontalRef.current = Math.abs(dx) > Math.abs(dy);
    }

    if (isHorizontalRef.current) {
      if (e.cancelable) e.preventDefault();
      const clamped = Math.max(
        -SWIPE_MAX_OFFSET,
        Math.min(SWIPE_MAX_OFFSET, baseOffsetRef.current + dx)
      );
      lastOffsetRef.current = clamped;
      setOffsetX(clamped);

      // Eşik ilk geçildiğinde hafif titreşim geri bildirimi
      if (
        Math.abs(clamped) >= SWIPE_FULL_DELETE_THRESHOLD &&
        !vibratedRef.current
      ) {
        vibratedRef.current = true;
        try {
          navigator.vibrate?.(15);
        } catch {
          // Titreşim desteklenmiyorsa yoksay
        }
      } else if (Math.abs(clamped) < SWIPE_FULL_DELETE_THRESHOLD - 12) {
        vibratedRef.current = false;
      }
    }
  };

  const isCompleted = project.status === 'completed';
  const willDeleteOnRelease = Math.abs(offsetX) >= SWIPE_FULL_DELETE_THRESHOLD;
  const swipingRight = offsetX > 0;
  const swipingLeft = offsetX < 0;

  return (
    <div className="relative overflow-hidden rounded-2xl select-none bg-gray-900">
      {/* Sağa veya sola çekince açılan kırmızı silme katmanı */}
      <div
        className={
          'absolute inset-0 flex items-center justify-between px-4 rounded-2xl transition-colors duration-150 ' +
          (willDeleteOnRelease
            ? 'bg-gradient-to-r from-red-500 via-rose-600 to-red-500'
            : 'bg-gradient-to-r from-red-700 via-red-800 to-red-700')
        }
      >
        <button
          type="button"
          onClick={() => onRequestDelete(project)}
          aria-label={`${project.name} projesini sil`}
          className={
            'flex flex-col items-center justify-center text-white p-2 rounded-xl transition-transform duration-150 ' +
            (swipingRight && willDeleteOnRelease ? 'scale-110' : 'scale-100')
          }
        >
          <Icon.Trash className="w-6 h-6" />
          <span className="text-[10px] font-extrabold mt-0.5 uppercase tracking-wide">
            {swipingRight && willDeleteOnRelease ? 'Bırak & Sil' : 'Sil'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onRequestDelete(project)}
          aria-label={`${project.name} projesini sil`}
          className={
            'flex flex-col items-center justify-center text-white p-2 rounded-xl transition-transform duration-150 ' +
            (swipingLeft && willDeleteOnRelease ? 'scale-110' : 'scale-100')
          }
        >
          <Icon.Trash className="w-6 h-6" />
          <span className="text-[10px] font-extrabold mt-0.5 uppercase tracking-wide">
            {swipingLeft && willDeleteOnRelease ? 'Bırak & Sil' : 'Sil'}
          </span>
        </button>
      </div>

      {/* Ön yüz proje kartı */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e.currentTarget, e.pointerId, false)}
        onPointerCancel={(e) => finishDrag(e.currentTarget, e.pointerId, true)}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging
            ? 'none'
            : 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)',
          touchAction: 'pan-y',
        }}
        className={
          'relative z-10 bg-gray-800/95 border ' +
          (isSelected
            ? 'border-blue-500 ring-1 ring-blue-500/40'
            : isCompleted
              ? 'border-gray-700/70'
              : 'border-gray-700/90') +
          ' rounded-2xl p-4 cursor-grab active:cursor-grabbing shadow-md'
        }
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {isCompleted ? (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-gray-700/90 text-gray-200 border border-gray-600">
                  Eski İş / Tamamlandı
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Devam Ediyor
                </span>
              )}
              {isSelected && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  ✓ Seçili Şantiye
                </span>
              )}
            </div>

            <h3 className="text-sm sm:text-base font-bold text-white truncate">
              {project.name}
            </h3>
            <p className="text-xs text-gray-400 truncate">
              {project.location} • {project.dateRange}
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(project);
              }}
              aria-label={`${project.name} projesini düzenle`}
              title="Projeyi Düzenle"
              className="p-2 rounded-xl bg-gray-900/90 hover:bg-gray-700 text-gray-300 hover:text-white border border-gray-700 transition"
            >
              <Icon.Edit className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleStatus(project.id);
              }}
              className="px-2.5 py-2 rounded-xl text-[11px] font-semibold bg-gray-900/90 hover:bg-gray-700 text-gray-200 border border-gray-700 transition whitespace-nowrap"
            >
              {isCompleted ? 'Aktifleştir' : 'Tamamla'}
            </button>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-gray-700/60 flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-gray-400">Fiziki İlerleme</span>
              <span className="font-bold text-gray-200 tabular-nums">
                %{project.progress}
              </span>
            </div>
            <div className="w-full h-1.5 bg-gray-900 rounded-full overflow-hidden">
              <div
                className={
                  'h-full rounded-full transition-all duration-300 ' +
                  (isCompleted ? 'bg-gray-400' : 'bg-blue-500')
                }
                style={{ width: `${project.progress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="hidden sm:inline text-[10px] text-gray-400">
              ⇄ Silmek için kaydır
            </span>
            <span className="sm:hidden text-[10px] text-gray-400">⇄ Kaydır</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRequestDelete(project);
              }}
              aria-label={`${project.name} projesini sil`}
              title="Projeyi Sil"
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition"
            >
              <Icon.Trash className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 8. ANA UYGULAMA BİLEŞENİ (PMPP SAHA)
 * ============================================================================ */

function PmtpSahaApp() {
  const [state, setState] = useState<AppState>(() => loadInitialState());

  // Sekme içi tarih & filtre durumları
  const [reportDate, setReportDate] = useState<string>(getTodayISO);
  const [tsDate, setTsDate] = useState<string>(getTodayISO);
  const [tsMonth, setTsMonth] = useState<string>(getCurrentMonthISO);
  const [tsViewMode, setTsViewMode] = useState<TimesheetViewMode>('daily');
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string>('ALL');
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('ALL');

  // Swipe ve geri al (Undo) durumları
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [lastDeleted, setLastDeleted] = useState<DeletedSnapshot | null>(null);

  // Onay modalı
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null);

  // Proje Ekle / Düzenle modalı
  const [projectModalOpen, setProjectModalOpen] = useState<boolean>(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projName, setProjName] = useState<string>('');
  const [projLoc, setProjLoc] = useState<string>('');
  const [projDateRange, setProjDateRange] = useState<string>('');
  const [projStatus, setProjStatus] = useState<'active' | 'completed'>('active');
  const [projProgress, setProjProgress] = useState<number>(10);

  // Personel Ekle / Düzenle modalı
  const [workerModalOpen, setWorkerModalOpen] = useState<boolean>(false);
  const [editingWorkerId, setEditingWorkerId] = useState<string | null>(null);
  const [workerName, setWorkerName] = useState<string>('');
  const [workerRole, setWorkerRole] = useState<string>('');
  const [workerCompany, setWorkerCompany] = useState<string>(
    DEFAULT_STATE.companies[0]
  );
  const [workerTeam, setWorkerTeam] = useState<string>(DEFAULT_STATE.teams[0]);

  // Firma & Ekip Yönetimi modalı
  const [categoryModalType, setCategoryModalType] = useState<
    'company' | 'team' | null
  >(null);
  const [newCategoryName, setNewCategoryName] = useState<string>('');
  const [renamingCategoryOld, setRenamingCategoryOld] = useState<string | null>(
    null
  );
  const [renamingCategoryVal, setRenamingCategoryVal] = useState<string>('');
  const [deletingCategoryName, setDeletingCategoryName] = useState<string | null>(
    null
  );
  const [reassignTargetName, setReassignTargetName] = useState<string>('');

  // Yedekleme & Veri Yönetimi modalı
  const [backupModalOpen, setBackupModalOpen] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Bildirim (Toast) yöneticisi
  const [toast, setToast] = useState<{ message: string; canUndo: boolean } | null>(
    null
  );
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, canUndo = false) => {
    setToast({ message, canUndo });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(
      () => setToast(null),
      canUndo ? 5000 : 2500
    );
  }, []);

  // Bileşen kaldırıldığında zamanlayıcıyı temizle
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Değişiklikleri localStorage içine otomatik kaydet
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('Uyarı: Tarayıcı depolama alanı dolu olabilir');
    }
  }, [state, showToast]);

  const activeProject = useMemo(
    () => state.projects.find((p) => p.id === state.activeProjectId) || null,
    [state.projects, state.activeProjectId]
  );

  // Proje bazlı anahtarlar (Rapor & Puantaj)
  const reportKey = makeProjectDateKey(state.activeProjectId, reportDate);
  const attendanceKey = makeProjectDateKey(state.activeProjectId, tsDate);

  const currentReport: DailyReport = state.reports[reportKey] || EMPTY_REPORT;
  const dayAttendance = useMemo(
    () => state.attendance[attendanceKey] || {},
    [state.attendance, attendanceKey]
  );

  // Portföy proje listesi & sayaçlar
  const projectCounts = useMemo(() => {
    const active = state.projects.filter((p) => p.status === 'active').length;
    const completed = state.projects.length - active;
    return { all: state.projects.length, active, completed };
  }, [state.projects]);

  const filteredProjects = useMemo(() => {
    if (state.portfolioFilter === 'active') {
      return state.projects.filter((p) => p.status === 'active');
    }
    if (state.portfolioFilter === 'completed') {
      return state.projects.filter((p) => p.status === 'completed');
    }
    return state.projects;
  }, [state.projects, state.portfolioFilter]);

  // Firma & ekip filtreli personel listesi
  const filteredWorkers = useMemo(() => {
    return state.workers.filter((w) => {
      const matchCompany =
        selectedCompanyFilter === 'ALL' || w.company === selectedCompanyFilter;
      const matchTeam =
        selectedTeamFilter === 'ALL' || w.team === selectedTeamFilter;
      return matchCompany && matchTeam;
    });
  }, [state.workers, selectedCompanyFilter, selectedTeamFilter]);

  // Günlük puantaj özet istatistikleri (sadece işaretlenmiş kayıtlar toplanır)
  const dailyStats = useMemo(() => {
    let totalManDays = 0;
    let totalOvertime = 0;
    let markedCount = 0;

    for (const w of filteredWorkers) {
      const rec = dayAttendance[w.id];
      if (rec && rec.status !== null) {
        totalManDays += rec.status;
        markedCount += 1;
      }
      if (rec) {
        totalOvertime += rec.overtime;
      }
    }

    return {
      totalWorkers: filteredWorkers.length,
      markedCount,
      unmarkedCount: filteredWorkers.length - markedCount,
      totalManDays,
      totalOvertime,
    };
  }, [filteredWorkers, dayAttendance]);

  // Aylık puantaj özeti (aktif proje & seçili ay & aktif filtreler)
  const monthlySummary = useMemo(() => {
    const prefix = `${state.activeProjectId || 'default'}_${tsMonth}-`;
    const matchingKeys = Object.keys(state.attendance).filter((k) =>
      k.startsWith(prefix)
    );

    const rows = filteredWorkers.map((worker) => {
      let fullDays = 0;
      let halfDays = 0;
      let absentDays = 0;
      let totalManDays = 0;
      let totalOvertime = 0;

      for (const k of matchingKeys) {
        const rec = state.attendance[k]?.[worker.id];
        if (!rec) continue;
        if (rec.status === 1) {
          fullDays += 1;
          totalManDays += 1;
        } else if (rec.status === 0.5) {
          halfDays += 1;
          totalManDays += 0.5;
        } else if (rec.status === 0) {
          absentDays += 1;
        }
        totalOvertime += rec.overtime;
      }

      return {
        worker,
        fullDays,
        halfDays,
        absentDays,
        totalManDays,
        totalOvertime,
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        manDays: acc.manDays + r.totalManDays,
        overtime: acc.overtime + r.totalOvertime,
        fullDays: acc.fullDays + r.fullDays,
        halfDays: acc.halfDays + r.halfDays,
        absentDays: acc.absentDays + r.absentDays,
      }),
      { manDays: 0, overtime: 0, fullDays: 0, halfDays: 0, absentDays: 0 }
    );

    return {
      recordedDayCount: matchingKeys.length,
      rows,
      totals,
    };
  }, [state.activeProjectId, state.attendance, tsMonth, filteredWorkers]);

  /* --------------------------------------------------------------------------
   * PROJE İŞLEMLERİ
   * -------------------------------------------------------------------------- */

  const openNewProjectModal = () => {
    setEditingProjectId(null);
    setProjName('');
    setProjLoc('');
    setProjDateRange(`${formatMonthYearTR()} - Devam Ediyor`);
    setProjStatus('active');
    setProjProgress(10);
    setProjectModalOpen(true);
  };

  const openEditProjectModal = (project: Project) => {
    setEditingProjectId(project.id);
    setProjName(project.name);
    setProjLoc(project.location);
    setProjDateRange(project.dateRange);
    setProjStatus(project.status);
    setProjProgress(project.progress);
    setProjectModalOpen(true);
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = projName.trim();
    if (!trimmedName) {
      showToast('Lütfen proje adını girin');
      return;
    }

    const normalizedProgress =
      projStatus === 'completed'
        ? 100
        : Math.max(0, Math.min(100, Math.round(projProgress)));
    const fallbackDateRange =
      projStatus === 'completed'
        ? `Tamamlandı (${formatMonthYearTR()})`
        : `${formatMonthYearTR()} - Devam Ediyor`;

    if (editingProjectId) {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === editingProjectId
            ? {
                ...p,
                name: trimmedName,
                location: projLoc.trim() || 'Belirtilmedi',
                status: projStatus,
                progress: normalizedProgress,
                dateRange: projDateRange.trim() || fallbackDateRange,
              }
            : p
        ),
      }));
      showToast('Proje bilgileri güncellendi');
    } else {
      const created: Project = {
        id: `proj-${Date.now()}`,
        name: trimmedName,
        location: projLoc.trim() || 'Belirtilmedi',
        status: projStatus,
        progress: normalizedProgress,
        dateRange: projDateRange.trim() || fallbackDateRange,
      };
      setState((prev) => ({
        ...prev,
        projects: [created, ...prev.projects],
        activeProjectId:
          projStatus === 'active' ? created.id : prev.activeProjectId || created.id,
      }));
      showToast('Yeni proje eklendi');
    }

    setProjectModalOpen(false);
    setEditingProjectId(null);
    setProjStatus('active');
    setProjProgress(10);
  };

  const handleToggleProjectStatus = (id: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== id) return p;
        const nextStatus: 'active' | 'completed' =
          p.status === 'active' ? 'completed' : 'active';
        const nowLabel = formatMonthYearTR();

        if (nextStatus === 'completed') {
          const updatedRange = p.dateRange.includes('Devam Ediyor')
            ? p.dateRange.replace('Devam Ediyor', nowLabel)
            : p.dateRange === 'Yeni Başladı'
              ? `${nowLabel} - Tamamlandı`
              : p.dateRange;
          return {
            ...p,
            status: 'completed',
            progress: 100,
            dateRange: updatedRange,
          };
        }

        const updatedRange = p.dateRange.endsWith('- Tamamlandı')
          ? p.dateRange.replace('- Tamamlandı', '- Devam Ediyor')
          : p.dateRange === 'Tamamlandı'
            ? `${nowLabel} - Devam Ediyor`
            : p.dateRange;
        return {
          ...p,
          status: 'active',
          progress: p.progress === 100 ? 90 : p.progress,
          dateRange: updatedRange,
        };
      }),
    }));
    showToast('Proje durumu güncellendi (Düzenle ile detay değiştirebilirsiniz)');
  };

  const handleExecuteDeleteProject = (project: Project) => {
    setState((prev) => {
      const idx = prev.projects.findIndex((p) => p.id === project.id);
      if (idx === -1) return prev;

      const prefix = `${project.id}_`;
      const removedReports: Record<string, DailyReport> = {};
      const keptReports: Record<string, DailyReport> = {};
      for (const [k, v] of Object.entries(prev.reports)) {
        if (k.startsWith(prefix)) removedReports[k] = v;
        else keptReports[k] = v;
      }

      const removedAttendance: Record<string, Record<string, AttendanceRecord>> = {};
      const keptAttendance: Record<string, Record<string, AttendanceRecord>> = {};
      for (const [k, v] of Object.entries(prev.attendance)) {
        if (k.startsWith(prefix)) removedAttendance[k] = v;
        else keptAttendance[k] = v;
      }

      const remaining = prev.projects.filter((p) => p.id !== project.id);
      const wasActive = prev.activeProjectId === project.id;

      setLastDeleted({
        type: 'project',
        project,
        index: idx,
        reports: removedReports,
        attendance: removedAttendance,
        wasActive,
      });

      return {
        ...prev,
        projects: remaining,
        reports: keptReports,
        attendance: keptAttendance,
        activeProjectId: wasActive ? remaining[0]?.id || null : prev.activeProjectId,
      };
    });

    setOpenSwipeId(null);
    showToast(`"${project.name}" silindi`, true);
  };

  /* --------------------------------------------------------------------------
   * GÜNLÜK RAPOR İŞLEMLERİ (STALE STATE DÜZELTMELİ)
   * -------------------------------------------------------------------------- */

  const updateReportField = (field: keyof DailyReport, value: string) => {
    setState((prev) => {
      const prevRep = prev.reports[reportKey] || EMPTY_REPORT;
      return {
        ...prev,
        reports: {
          ...prev.reports,
          [reportKey]: { ...prevRep, [field]: value },
        },
      };
    });
  };

  const toggleTemperatureSign = (field: 'tempDay' | 'tempNight') => {
    setState((prev) => {
      const prevRep = prev.reports[reportKey] || EMPTY_REPORT;
      const val = prevRep[field].trim();
      const nextVal = val.startsWith('-') ? val.substring(1) : `-${val}`;
      return {
        ...prev,
        reports: {
          ...prev.reports,
          [reportKey]: { ...prevRep, [field]: nextVal },
        },
      };
    });
  };

  const stepTemperature = (field: 'tempDay' | 'tempNight', delta: number) => {
    setState((prev) => {
      const prevRep = prev.reports[reportKey] || EMPTY_REPORT;
      const parsed = parseFloat(prevRep[field]);
      const base = Number.isNaN(parsed) ? 0 : parsed;
      const nextVal = String(Math.round((base + delta) * 10) / 10);
      return {
        ...prev,
        reports: {
          ...prev.reports,
          [reportKey]: { ...prevRep, [field]: nextVal },
        },
      };
    });
  };

  const dayTempNum = parseFloat(currentReport.tempDay);
  const nightTempNum = parseFloat(currentReport.tempNight);
  const hasSubZeroRisk =
    (!Number.isNaN(dayTempNum) && dayTempNum < 0) ||
    (!Number.isNaN(nightTempNum) && nightTempNum < 0);

  const buildReportText = (): string => {
    // İlgili güne ait puantaj kaydı varsa özete otomatik ekle
    const repAttendanceKey = makeProjectDateKey(state.activeProjectId, reportDate);
    const repAttendance = state.attendance[repAttendanceKey] || {};
    let repManDays = 0;
    let repOvertime = 0;
    let repHeadcount = 0;
    for (const w of state.workers) {
      const rec = repAttendance[w.id];
      if (rec && rec.status !== null) {
        repManDays += rec.status;
        if (rec.status > 0) repHeadcount += 1;
      }
      if (rec) repOvertime += rec.overtime;
    }

    const tempLine = [
      currentReport.tempDay.trim() ? `Gündüz: ${currentReport.tempDay.trim()}°C` : null,
      currentReport.tempNight.trim() ? `Gece: ${currentReport.tempNight.trim()}°C` : null,
    ]
      .filter(Boolean)
      .join(' / ');

    const lines: string[] = [
      '📋 GÜNLÜK SAHA RAPORU',
      `🏗️ Proje: ${activeProject ? activeProject.name : 'Seçili Proje Yok'}`,
    ];
    if (activeProject?.location) {
      lines.push(`📍 Konum: ${activeProject.location}`);
    }
    lines.push(`📅 Tarih: ${formatDateTR(reportDate)}`);
    lines.push(
      `🌡️ Hava: ${currentReport.weather}${tempLine ? ` | ${tempLine}` : ''}`
    );
    if (hasSubZeroRisk) {
      lines.push('❄️ Uyarı: Sıfır altı / don riski mevcut.');
    }
    if (repHeadcount > 0 || repOvertime > 0) {
      lines.push(
        `👷 Saha Mevcudu: ${repHeadcount} kişi | ${repManDays.toFixed(1)} Adam-Gün | ${repOvertime} sa mesai`
      );
    }

    lines.push('');
    lines.push('✅ Bugün Yapılan İşler:');
    lines.push(currentReport.done.trim() || 'Belirtilmedi');

    lines.push('');
    lines.push('📌 Yarın Planlanan İşler:');
    lines.push(currentReport.planned.trim() || 'Belirtilmedi');

    if (currentReport.notes.trim()) {
      lines.push('');
      lines.push(`⚠️ Saha Notları:\n${currentReport.notes.trim()}`);
    }

    return lines.join('\n');
  };

  const handleCopyReport = async () => {
    const ok = await copyTextToClipboard(buildReportText());
    showToast(ok ? 'Günlük rapor panoya kopyalandı' : 'Kopyalama başarısız oldu');
  };

  const handleShareText = async (title: string, text: string) => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    const ok = await copyTextToClipboard(text);
    showToast(
      ok
        ? 'Paylaşım desteklenmiyor; metin panoya kopyalandı'
        : 'Paylaşım başarısız oldu'
    );
  };

  /* --------------------------------------------------------------------------
   * PUANTAJ İŞLEMLERİ (PROJE BAZLI + STALE STATE DÜZELTMELİ)
   * -------------------------------------------------------------------------- */

  const handleSetAttendance = (workerId: string, status: 0 | 0.5 | 1) => {
    setState((prev) => {
      const prevDay = prev.attendance[attendanceKey] || {};
      const prevRec = prevDay[workerId] || { status: null, overtime: 0 };
      // Aynı duruma tekrar basıldığında "İşaretlenmedi" (null) yapılır
      const nextStatus: AttendanceStatus =
        prevRec.status === status ? null : status;
      return {
        ...prev,
        attendance: {
          ...prev.attendance,
          [attendanceKey]: {
            ...prevDay,
            [workerId]: { ...prevRec, status: nextStatus },
          },
        },
      };
    });
  };

  const handleChangeOvertime = (workerId: string, delta: number) => {
    setState((prev) => {
      const prevDay = prev.attendance[attendanceKey] || {};
      const prevRec = prevDay[workerId] || { status: null, overtime: 0 };
      const nextOt = Math.max(0, Math.min(16, prevRec.overtime + delta));
      return {
        ...prev,
        attendance: {
          ...prev.attendance,
          [attendanceKey]: {
            ...prevDay,
            [workerId]: { ...prevRec, overtime: nextOt },
          },
        },
      };
    });
  };

  const handleMarkAllFilteredPresent = () => {
    if (filteredWorkers.length === 0) {
      showToast('İşaretlenecek personel bulunamadı');
      return;
    }
    const ids = filteredWorkers.map((w) => w.id);
    setState((prev) => {
      const prevDay = prev.attendance[attendanceKey] || {};
      const nextDay = { ...prevDay };
      for (const id of ids) {
        const prevRec = nextDay[id] || { status: null, overtime: 0 };
        nextDay[id] = { ...prevRec, status: 1 };
      }
      return {
        ...prev,
        attendance: {
          ...prev.attendance,
          [attendanceKey]: nextDay,
        },
      };
    });
    showToast(`${filteredWorkers.length} personel tam gün işaretlendi`);
  };

  const handleClearFilteredDay = () => {
    if (filteredWorkers.length === 0) return;
    const ids = new Set(filteredWorkers.map((w) => w.id));
    setState((prev) => {
      const prevDay = prev.attendance[attendanceKey] || {};
      const nextDay: Record<string, AttendanceRecord> = {};
      for (const [id, rec] of Object.entries(prevDay)) {
        if (!ids.has(id)) nextDay[id] = rec;
      }
      return {
        ...prev,
        attendance: {
          ...prev.attendance,
          [attendanceKey]: nextDay,
        },
      };
    });
    showToast('Filtrelenen personelin günlük işaretleri temizlendi');
  };

  const handleUpdateWorkerAffiliation = (
    workerId: string,
    field: 'company' | 'team',
    value: string
  ) => {
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) =>
        w.id === workerId ? { ...w, [field]: value } : w
      ),
    }));
    showToast(field === 'company' ? 'Firma güncellendi' : 'Ekip güncellendi');
  };

  const buildDailyTimesheetText = (): string => {
    const lines: string[] = [
      '👷 GÜNLÜK PUANTAJ',
      `🏗️ Proje: ${activeProject ? activeProject.name : 'Seçili Proje Yok'}`,
      `📅 Tarih: ${formatDateTR(tsDate)}`,
      `🏢 Firma: ${selectedCompanyFilter === 'ALL' ? 'Tümü' : selectedCompanyFilter}`,
      `👥 Ekip: ${selectedTeamFilter === 'ALL' ? 'Tümü' : selectedTeamFilter}`,
      `📊 Özet: ${dailyStats.totalManDays.toFixed(1)} Adam-Gün | ${dailyStats.totalOvertime} sa mesai | (${dailyStats.markedCount}/${dailyStats.totalWorkers} işaretli)`,
      '',
    ];

    filteredWorkers.forEach((w, idx) => {
      const rec = dayAttendance[w.id] || { status: null, overtime: 0 };
      const otPart = rec.overtime > 0 ? ` + ${rec.overtime}s mesai` : '';
      lines.push(
        `${idx + 1}. ${w.name} (${w.role}) — ${getAttendanceStatusLabel(rec.status)}${otPart}`
      );
    });

    return lines.join('\n');
  };

  const handleExportDailyCSV = () => {
    const header = [
      'Tarih',
      'Proje',
      'Ad Soyad',
      'Görev',
      'Firma',
      'Ekip',
      'Durum',
      'Yevmiye',
      'Mesai (Saat)',
    ];
    const rows = filteredWorkers.map((w) => {
      const rec = dayAttendance[w.id] || { status: null, overtime: 0 };
      const yevmiye = rec.status === null ? '' : String(rec.status).replace('.', ',');
      return [
        formatDateTR(tsDate),
        activeProject?.name || '-',
        w.name,
        w.role,
        w.company,
        w.team,
        getAttendanceStatusLabel(rec.status),
        yevmiye,
        rec.overtime,
      ]
        .map(csvEscape)
        .join(';');
    });

    const csvContent = `\uFEFF${header.map(csvEscape).join(';')}\n${rows.join('\n')}`;
    const safeProject = (activeProject?.name || 'proje')
      .toLocaleLowerCase('tr-TR')
      .replace(/[^a-z0-9çğıöşü]+/g, '-');
    downloadTextFile(
      `puantaj-${safeProject}-${tsDate}.csv`,
      csvContent,
      'text/csv;charset=utf-8;'
    );
    showToast('Günlük CSV (Excel) dosyası indirildi');
  };

  const buildMonthlyTimesheetText = (): string => {
    const lines: string[] = [
      '📆 AYLIK PUANTAJ ÖZETİ',
      `🏗️ Proje: ${activeProject ? activeProject.name : 'Seçili Proje Yok'}`,
      `🗓️ Dönem: ${tsMonth}`,
      `🏢 Firma: ${selectedCompanyFilter === 'ALL' ? 'Tümü' : selectedCompanyFilter}`,
      `👥 Ekip: ${selectedTeamFilter === 'ALL' ? 'Tümü' : selectedTeamFilter}`,
      `📊 Toplam: ${monthlySummary.totals.manDays.toFixed(1)} Adam-Gün | ${monthlySummary.totals.overtime} sa mesai (${monthlySummary.recordedDayCount} kayıtlı gün)`,
      '',
    ];

    monthlySummary.rows.forEach((r, idx) => {
      lines.push(
        `${idx + 1}. ${r.worker.name} — ${r.totalManDays.toFixed(1)} AG (T:${r.fullDays} / Y:${r.halfDays} / Yok:${r.absentDays}) | ${r.totalOvertime}s mesai`
      );
    });

    return lines.join('\n');
  };

  const handleExportMonthlyCSV = () => {
    const header = [
      'Dönem',
      'Proje',
      'Ad Soyad',
      'Görev',
      'Firma',
      'Ekip',
      'Tam Gün',
      'Yarım Gün',
      'Yok',
      'Toplam Adam-Gün',
      'Toplam Mesai (Saat)',
    ];
    const rows = monthlySummary.rows.map((r) =>
      [
        tsMonth,
        activeProject?.name || '-',
        r.worker.name,
        r.worker.role,
        r.worker.company,
        r.worker.team,
        r.fullDays,
        r.halfDays,
        r.absentDays,
        r.totalManDays.toFixed(1).replace('.', ','),
        r.totalOvertime,
      ]
        .map(csvEscape)
        .join(';')
    );

    const csvContent = `\uFEFF${header.map(csvEscape).join(';')}\n${rows.join('\n')}`;
    const safeProject = (activeProject?.name || 'proje')
      .toLocaleLowerCase('tr-TR')
      .replace(/[^a-z0-9çğıöşü]+/g, '-');
    downloadTextFile(
      `aylik-puantaj-${safeProject}-${tsMonth}.csv`,
      csvContent,
      'text/csv;charset=utf-8;'
    );
    showToast('Aylık CSV (Excel) özeti indirildi');
  };

  /* --------------------------------------------------------------------------
   * PERSONEL İŞLEMLERİ
   * -------------------------------------------------------------------------- */

  const openNewWorkerModal = () => {
    setEditingWorkerId(null);
    setWorkerName('');
    setWorkerRole('');
    setWorkerCompany(
      selectedCompanyFilter !== 'ALL'
        ? selectedCompanyFilter
        : state.companies[0] || ''
    );
    setWorkerTeam(
      selectedTeamFilter !== 'ALL' ? selectedTeamFilter : state.teams[0] || ''
    );
    setWorkerModalOpen(true);
  };

  const openEditWorkerModal = (worker: Worker) => {
    setEditingWorkerId(worker.id);
    setWorkerName(worker.name);
    setWorkerRole(worker.role);
    setWorkerCompany(worker.company);
    setWorkerTeam(worker.team);
    setWorkerModalOpen(true);
  };

  const handleSaveWorker = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = workerName.trim();
    if (!trimmedName) {
      showToast('Lütfen personel adını girin');
      return;
    }

    if (editingWorkerId) {
      setState((prev) => ({
        ...prev,
        workers: prev.workers.map((w) =>
          w.id === editingWorkerId
            ? {
                ...w,
                name: trimmedName,
                role: workerRole.trim() || 'Saha Personeli',
                company: workerCompany || prev.companies[0],
                team: workerTeam || prev.teams[0],
              }
            : w
        ),
      }));
      showToast('Personel bilgileri güncellendi');
    } else {
      const created: Worker = {
        id: `w-${Date.now()}`,
        name: trimmedName,
        role: workerRole.trim() || 'Saha Personeli',
        company: workerCompany || state.companies[0],
        team: workerTeam || state.teams[0],
      };
      setState((prev) => ({
        ...prev,
        workers: [created, ...prev.workers],
      }));
      showToast('Yeni personel eklendi');
    }

    setWorkerModalOpen(false);
    setEditingWorkerId(null);
  };

  const handleExecuteDeleteWorker = (worker: Worker) => {
    setState((prev) => {
      const idx = prev.workers.findIndex((w) => w.id === worker.id);
      if (idx === -1) return prev;

      const entries: Record<string, AttendanceRecord> = {};
      const nextAttendance: Record<string, Record<string, AttendanceRecord>> = {};
      for (const [k, dayObj] of Object.entries(prev.attendance)) {
        if (dayObj[worker.id]) {
          entries[k] = dayObj[worker.id];
          const copyDay = { ...dayObj };
          delete copyDay[worker.id];
          nextAttendance[k] = copyDay;
        } else {
          nextAttendance[k] = dayObj;
        }
      }

      setLastDeleted({
        type: 'worker',
        worker,
        index: idx,
        attendanceEntries: entries,
      });

      return {
        ...prev,
        workers: prev.workers.filter((w) => w.id !== worker.id),
        attendance: nextAttendance,
      };
    });

    showToast(`"${worker.name}" listeden çıkarıldı`, true);
  };

  /* --------------------------------------------------------------------------
   * GERİ AL (UNDO) VE ONAY MODALI İŞLEYİCİLERİ
   * -------------------------------------------------------------------------- */

  const handleUndoDelete = () => {
    if (!lastDeleted) return;

    if (lastDeleted.type === 'project') {
      setState((prev) => {
        const nextProjects = [...prev.projects];
        const insertIndex = Math.min(lastDeleted.index, nextProjects.length);
        nextProjects.splice(insertIndex, 0, lastDeleted.project);
        return {
          ...prev,
          projects: nextProjects,
          reports: { ...prev.reports, ...lastDeleted.reports },
          attendance: { ...prev.attendance, ...lastDeleted.attendance },
          activeProjectId: lastDeleted.wasActive
            ? lastDeleted.project.id
            : prev.activeProjectId || lastDeleted.project.id,
        };
      });
      showToast('Proje ve bağlı kayıtları geri yüklendi');
    } else {
      setState((prev) => {
        const nextWorkers = [...prev.workers];
        const insertIndex = Math.min(lastDeleted.index, nextWorkers.length);
        nextWorkers.splice(insertIndex, 0, lastDeleted.worker);
        const nextAttendance = { ...prev.attendance };
        for (const [k, rec] of Object.entries(lastDeleted.attendanceEntries)) {
          nextAttendance[k] = {
            ...(nextAttendance[k] || {}),
            [lastDeleted.worker.id]: rec,
          };
        }
        return {
          ...prev,
          workers: nextWorkers,
          attendance: nextAttendance,
        };
      });
      showToast('Personel ve puantaj geçmişi geri yüklendi');
    }

    setLastDeleted(null);
  };

  const handleConfirmDialogAccept = () => {
    if (!confirmDialog) return;

    if (confirmDialog.type === 'delete-project') {
      handleExecuteDeleteProject(confirmDialog.project);
    } else if (confirmDialog.type === 'delete-worker') {
      handleExecuteDeleteWorker(confirmDialog.worker);
    } else if (confirmDialog.type === 'reset-all') {
      setState(DEFAULT_STATE);
      setSelectedCompanyFilter('ALL');
      setSelectedTeamFilter('ALL');
      setLastDeleted(null);
      setBackupModalOpen(false);
      showToast('Tüm veriler varsayılan hale sıfırlandı');
    }

    setConfirmDialog(null);
  };

  /* --------------------------------------------------------------------------
   * FİRMA & EKİP YÖNETİMİ (EKLE, YENİDEN ADLANDIR, SİL/YENİDEN ATA)
   * -------------------------------------------------------------------------- */

  const openCategoryManager = (type: 'company' | 'team') => {
    setCategoryModalType(type);
    setNewCategoryName('');
    setRenamingCategoryOld(null);
    setRenamingCategoryVal('');
    setDeletingCategoryName(null);
    setReassignTargetName('');
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newCategoryName.trim();
    if (!val || !categoryModalType) {
      showToast('Lütfen bir isim girin');
      return;
    }

    const list = categoryModalType === 'company' ? state.companies : state.teams;
    const exists = list.some((item) => normalizeTR(item) === normalizeTR(val));
    if (exists) {
      showToast(
        categoryModalType === 'company'
          ? 'Bu firma zaten kayıtlı'
          : 'Bu ekip zaten kayıtlı'
      );
      return;
    }

    if (categoryModalType === 'company') {
      setState((prev) => ({ ...prev, companies: [...prev.companies, val] }));
      setSelectedCompanyFilter(val);
      showToast('Yeni firma eklendi');
    } else {
      setState((prev) => ({ ...prev, teams: [...prev.teams, val] }));
      setSelectedTeamFilter(val);
      showToast('Yeni ekip eklendi');
    }
    setNewCategoryName('');
  };

  const handleSaveRenameCategory = () => {
    if (!categoryModalType || !renamingCategoryOld) return;
    const nextVal = renamingCategoryVal.trim();
    if (!nextVal) {
      showToast('İsim boş olamaz');
      return;
    }

    const list = categoryModalType === 'company' ? state.companies : state.teams;
    const duplicate = list.some(
      (item) =>
        normalizeTR(item) !== normalizeTR(renamingCategoryOld) &&
        normalizeTR(item) === normalizeTR(nextVal)
    );
    if (duplicate) {
      showToast('Bu isimde başka bir kayıt zaten mevcut');
      return;
    }

    if (categoryModalType === 'company') {
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) =>
          c === renamingCategoryOld ? nextVal : c
        ),
        workers: prev.workers.map((w) =>
          w.company === renamingCategoryOld ? { ...w, company: nextVal } : w
        ),
      }));
      if (selectedCompanyFilter === renamingCategoryOld) {
        setSelectedCompanyFilter(nextVal);
      }
      showToast('Firma adı güncellendi');
    } else {
      setState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => (t === renamingCategoryOld ? nextVal : t)),
        workers: prev.workers.map((w) =>
          w.team === renamingCategoryOld ? { ...w, team: nextVal } : w
        ),
      }));
      if (selectedTeamFilter === renamingCategoryOld) {
        setSelectedTeamFilter(nextVal);
      }
      showToast('Ekip adı güncellendi');
    }

    setRenamingCategoryOld(null);
    setRenamingCategoryVal('');
  };

  const handleRequestDeleteCategory = (name: string) => {
    if (!categoryModalType) return;
    const list = categoryModalType === 'company' ? state.companies : state.teams;
    if (list.length <= 1) {
      showToast('En az bir kayıt bulunmalıdır');
      return;
    }
    const others = list.filter((x) => x !== name);
    setDeletingCategoryName(name);
    setReassignTargetName(others[0] || '');
  };

  const handleConfirmDeleteCategory = () => {
    if (!categoryModalType || !deletingCategoryName) return;
    const target = deletingCategoryName;
    const fallback = reassignTargetName;

    if (categoryModalType === 'company') {
      setState((prev) => ({
        ...prev,
        companies: prev.companies.filter((c) => c !== target),
        workers: prev.workers.map((w) =>
          w.company === target ? { ...w, company: fallback } : w
        ),
      }));
      if (selectedCompanyFilter === target) setSelectedCompanyFilter('ALL');
      showToast('Firma silindi ve personeller aktarıldı');
    } else {
      setState((prev) => ({
        ...prev,
        teams: prev.teams.filter((t) => t !== target),
        workers: prev.workers.map((w) =>
          w.team === target ? { ...w, team: fallback } : w
        ),
      }));
      if (selectedTeamFilter === target) setSelectedTeamFilter('ALL');
      showToast('Ekip silindi ve personeller aktarıldı');
    }

    setDeletingCategoryName(null);
    setReassignTargetName('');
  };

  /* --------------------------------------------------------------------------
   * JSON YEDEKLEME & GERİ YÜKLEME
   * -------------------------------------------------------------------------- */

  const handleExportJSON = () => {
    const payload = JSON.stringify(
      {
        app: 'PMPP Saha',
        version: 5,
        exportedAt: new Date().toISOString(),
        data: state,
      },
      null,
      2
    );
    downloadTextFile(
      `pmpp-saha-yedek-${getTodayISO()}.json`,
      payload,
      'application/json;charset=utf-8;'
    );
    showToast('JSON yedek dosyası indirildi');
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const candidate =
          isPlainObject(parsed) && 'data' in parsed ? parsed.data : parsed;
        const normalized = validateAndNormalizeState(candidate);
        if (!normalized) {
          showToast('Geçersiz yedek dosyası formatı');
          return;
        }
        setState(normalized);
        setSelectedCompanyFilter('ALL');
        setSelectedTeamFilter('ALL');
        setLastDeleted(null);
        setBackupModalOpen(false);
        showToast('Yedek dosyası başarıyla geri yüklendi');
      } catch {
        showToast('JSON dosyası okunamadı veya bozuk');
      }
    };
    reader.onerror = () => {
      showToast('Dosya okuma sırasında hata oluştu');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  /* --------------------------------------------------------------------------
   * ARAYÜZ ÇİZİMİ (RENDER)
   * -------------------------------------------------------------------------- */

  const categoryList =
    categoryModalType === 'company' ? state.companies : state.teams;

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 antialiased overflow-x-hidden pb-28">
      {/* Üst Başlık */}
      <header className="sticky top-0 z-30 bg-gray-950/90 backdrop-blur-md border-b border-gray-800/80">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 shadow-lg shadow-blue-900/30 flex items-center justify-center font-extrabold text-white text-sm flex-shrink-0">
              PM
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white tracking-tight">
                  PMPP Saha
                </h1>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/25">
                  Ukurtcu
                </span>
              </div>
              <p className="text-xs text-gray-400 truncate max-w-[180px] sm:max-w-xs">
                {activeProject ? activeProject.name : 'Aktif Proje Seçilmedi'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              aria-label="Yedekleme ve veri yönetimi"
              title="Yedekle / Geri Yükle"
              className="p-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-gray-300 hover:text-white border border-gray-800 transition"
            >
              <Icon.Database className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDialog({ type: 'reset-all' })}
              aria-label="Tüm verileri varsayılana sıfırla"
              title="Varsayılan Verilere Dön"
              className="p-2.5 rounded-xl bg-gray-900 hover:bg-red-950/60 text-gray-300 hover:text-red-400 border border-gray-800 hover:border-red-900/60 transition"
            >
              <Icon.Reset className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* ==================================================================
            1. SEKME: PROJE PORTFÖYÜ
           ================================================================== */}
        {state.activeTab === 'portfolio' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white">Proje Portföyü</h2>
                <p className="text-xs text-gray-400">
                  Biten veya aktif projeleri silmek için kartı sağa/sola kaydırın
                </p>
              </div>
              <button
                type="button"
                onClick={openNewProjectModal}
                className="bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-lg shadow-blue-900/30 transition flex-shrink-0"
              >
                + Yeni Proje
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-gray-900 p-1 rounded-xl border border-gray-800">
              <button
                type="button"
                onClick={() =>
                  setState((prev) => ({ ...prev, portfolioFilter: 'all' }))
                }
                className={
                  'py-2 text-xs font-semibold rounded-lg transition tabular-nums ' +
                  (state.portfolioFilter === 'all'
                    ? 'bg-gray-800 text-white shadow'
                    : 'text-gray-400 hover:text-gray-200')
                }
              >
                Tümü ({projectCounts.all})
              </button>
              <button
                type="button"
                onClick={() =>
                  setState((prev) => ({ ...prev, portfolioFilter: 'active' }))
                }
                className={
                  'py-2 text-xs font-semibold rounded-lg transition tabular-nums ' +
                  (state.portfolioFilter === 'active'
                    ? 'bg-gray-800 text-white shadow'
                    : 'text-gray-400 hover:text-gray-200')
                }
              >
                Aktif ({projectCounts.active})
              </button>
              <button
                type="button"
                onClick={() =>
                  setState((prev) => ({ ...prev, portfolioFilter: 'completed' }))
                }
                className={
                  'py-2 text-xs font-semibold rounded-lg transition tabular-nums ' +
                  (state.portfolioFilter === 'completed'
                    ? 'bg-gray-800 text-white shadow'
                    : 'text-gray-400 hover:text-gray-200')
                }
              >
                Eski İşler ({projectCounts.completed})
              </button>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="bg-gray-900 border border-dashed border-gray-800 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-gray-300">
                  Bu filtrede görüntülenecek proje yok.
                </p>
                <div className="flex justify-center gap-2">
                  {state.portfolioFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({ ...prev, portfolioFilter: 'all' }))
                      }
                      className="px-3.5 py-2 rounded-xl bg-gray-800 text-xs font-semibold text-gray-200 hover:bg-gray-700 transition"
                    >
                      Tümünü Göster
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openNewProjectModal}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-500 transition"
                  >
                    + Yeni Proje Ekle
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredProjects.map((project) => (
                  <SwipeableProjectCard
                    key={project.id}
                    project={project}
                    isSelected={project.id === state.activeProjectId}
                    isOpen={openSwipeId === project.id}
                    onOpenChange={setOpenSwipeId}
                    onSelect={(id) => {
                      setState((prev) => ({ ...prev, activeProjectId: id }));
                      showToast('Aktif şantiye seçildi');
                    }}
                    onToggleStatus={handleToggleProjectStatus}
                    onEdit={openEditProjectModal}
                    onRequestDelete={(proj) =>
                      setConfirmDialog({ type: 'delete-project', project: proj })
                    }
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* ==================================================================
            2. SEKME: GÜNLÜK SAHA RAPORU
           ================================================================== */}
        {state.activeTab === 'report' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Günlük Saha Raporu
                </h2>
                <p className="text-xs text-gray-400">
                  {activeProject
                    ? activeProject.name
                    : 'Önce Portföy sekmesinden şantiye seçin'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-semibold px-3 py-2.5 rounded-xl transition"
                >
                  <Icon.Copy className="w-4 h-4" />
                  Kopyala
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleShareText(
                      `Günlük Rapor - ${formatDateTR(reportDate)}`,
                      buildReportText()
                    )
                  }
                  aria-label="Raporu paylaş"
                  className="inline-flex items-center gap-1.5 bg-gray-800 hover:bg-gray-700 text-gray-100 border border-gray-700 text-xs font-semibold px-3 py-2.5 rounded-xl transition"
                >
                  <Icon.Share className="w-4 h-4" />
                  Paylaş
                </button>
              </div>
            </div>

            {!activeProject && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 text-xs text-amber-200 flex items-center justify-between gap-3">
                <span>
                  Aktif bir proje seçilmediği için rapor genel şablonda
                  saklanacaktır.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({ ...prev, activeTab: 'portfolio' }))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 font-semibold text-amber-200 flex-shrink-0"
                >
                  Proje Seç
                </button>
              </div>
            )}

            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                    Rapor Tarihi
                  </label>
                  <input
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-full bg-gray-950 border border-gray-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                    Hava Durumu
                  </label>
                  <select
                    value={currentReport.weather}
                    onChange={(e) => updateReportField('weather', e.target.value)}
                    className="w-full bg-gray-950 border border-gray-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    {WEATHER_OPTIONS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-800">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <label className="text-xs font-semibold text-gray-300">
                    Saha Sıcaklık Değerleri (°C)
                  </label>
                  {hasSubZeroRisk && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                      ❄️ Sıfır Altı / Don Riski
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Gündüz Sıcaklık */}
                  <div className="bg-gray-950/90 border border-gray-800 rounded-xl p-3">
                    <span className="block text-[11px] text-gray-400 mb-1.5">
                      Gündüz / Ortalama (°C)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleTemperatureSign('tempDay')}
                        aria-label="Gündüz sıcaklık işaretini değiştir"
                        className="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-blue-400 font-bold text-sm border border-gray-700 transition"
                      >
                        ±
                      </button>
                      <button
                        type="button"
                        onClick={() => stepTemperature('tempDay', -1)}
                        aria-label="Gündüz sıcaklığını 1 derece azalt"
                        className="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-sm border border-gray-700 transition"
                      >
                        −
                      </button>
                      <input
                        type="text"
                        inputMode="text"
                        placeholder="-4.5"
                        value={currentReport.tempDay}
                        onChange={(e) =>
                          updateReportField(
                            'tempDay',
                            sanitizeTemperatureInput(e.target.value)
                          )
                        }
                        className="w-full text-center font-bold text-base tabular-nums bg-gray-900 border border-gray-700 rounded-lg py-1.5 px-2 text-white focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => stepTemperature('tempDay', 1)}
                        aria-label="Gündüz sıcaklığını 1 derece artır"
                        className="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-sm border border-gray-700 transition"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Gece Sıcaklık */}
                  <div className="bg-gray-950/90 border border-gray-800 rounded-xl p-3">
                    <span className="block text-[11px] text-gray-400 mb-1.5">
                      Gece / En Düşük (°C)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleTemperatureSign('tempNight')}
                        aria-label="Gece sıcaklık işaretini değiştir"
                        className="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-blue-400 font-bold text-sm border border-gray-700 transition"
                      >
                        ±
                      </button>
                      <button
                        type="button"
                        onClick={() => stepTemperature('tempNight', -1)}
                        aria-label="Gece sıcaklığını 1 derece azalt"
                        className="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-sm border border-gray-700 transition"
                      >
                        −
                      </button>
                      <input
                        type="text"
                        inputMode="text"
                        placeholder="-12"
                        value={currentReport.tempNight}
                        onChange={(e) =>
                          updateReportField(
                            'tempNight',
                            sanitizeTemperatureInput(e.target.value)
                          )
                        }
                        className="w-full text-center font-bold text-base tabular-nums bg-gray-900 border border-gray-700 rounded-lg py-1.5 px-2 text-white focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => stepTemperature('tempNight', 1)}
                        aria-label="Gece sıcaklığını 1 derece artır"
                        className="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-sm border border-gray-700 transition"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  Bugün Yapılan İşler
                </label>
                <textarea
                  rows={3}
                  value={currentReport.done}
                  onChange={(e) => updateReportField('done', e.target.value)}
                  placeholder="Yapılan imalatları yazın..."
                  className="w-full bg-gray-950 border border-gray-700/80 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  Yarın Planlanan İşler
                </label>
                <textarea
                  rows={3}
                  value={currentReport.planned}
                  onChange={(e) => updateReportField('planned', e.target.value)}
                  placeholder="Planlanan işleri yazın..."
                  className="w-full bg-gray-950 border border-gray-700/80 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">
                  Saha Notları / Eksikler / İSG
                </label>
                <textarea
                  rows={2}
                  value={currentReport.notes}
                  onChange={(e) => updateReportField('notes', e.target.value)}
                  placeholder="Ek notlar, teslimatlar veya uyarılar..."
                  className="w-full bg-gray-950 border border-gray-700/80 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-gray-400">
                  ● Değişiklikler otomatik kaydedilir
                </span>
                <button
                  type="button"
                  onClick={() => showToast('Günlük rapor kaydedildi')}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition"
                >
                  Kaydet
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ==================================================================
            3. SEKME: PROJE BAZLI PUANTAJ & AYLIK ÖZET
           ================================================================== */}
        {state.activeTab === 'timesheet' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white">Puantaj</h2>
                <p className="text-xs text-gray-400 truncate max-w-[220px] sm:max-w-sm">
                  {activeProject
                    ? `Proje: ${activeProject.name}`
                    : 'Önce Portföy sekmesinden şantiye seçin'}
                </p>
              </div>
              <button
                type="button"
                onClick={openNewWorkerModal}
                className="bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-lg shadow-blue-900/30 transition flex-shrink-0"
              >
                + Personel Ekle
              </button>
            </div>

            {!activeProject && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 text-xs text-amber-200 flex items-center justify-between gap-3">
                <span>
                  Şantiye seçilmediği için puantaj genel havuza kaydedilir.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({ ...prev, activeTab: 'portfolio' }))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 font-semibold text-amber-200 flex-shrink-0"
                >
                  Proje Seç
                </button>
              </div>
            )}

            {/* Görünüm Geçişi: Günlük Giriş | Aylık Özet */}
            <div className="grid grid-cols-2 gap-1.5 bg-gray-900 p-1 rounded-xl border border-gray-800">
              <button
                type="button"
                onClick={() => setTsViewMode('daily')}
                className={
                  'py-2 text-xs font-semibold rounded-lg transition ' +
                  (tsViewMode === 'daily'
                    ? 'bg-gray-800 text-white shadow'
                    : 'text-gray-400 hover:text-gray-200')
                }
              >
                Günlük Giriş
              </button>
              <button
                type="button"
                onClick={() => setTsViewMode('monthly')}
                className={
                  'py-2 text-xs font-semibold rounded-lg transition ' +
                  (tsViewMode === 'monthly'
                    ? 'bg-gray-800 text-white shadow'
                    : 'text-gray-400 hover:text-gray-200')
                }
              >
                Aylık Özet (Hakediş)
              </button>
            </div>

            {/* Ortak Filtre Kartı */}
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 space-y-3">
              {tsViewMode === 'daily' ? (
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                    Puantaj Tarihi
                  </label>
                  <input
                    type="date"
                    value={tsDate}
                    onChange={(e) => setTsDate(e.target.value)}
                    className="w-full bg-gray-950 border border-gray-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                    Özet Dönemi (Ay)
                  </label>
                  <input
                    type="month"
                    value={tsMonth}
                    onChange={(e) => setTsMonth(e.target.value)}
                    className="w-full bg-gray-950 border border-gray-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-blue-400">
                      Firma Filtresi
                    </label>
                    <button
                      type="button"
                      onClick={() => openCategoryManager('company')}
                      className="text-[11px] font-semibold text-blue-400 hover:text-blue-300"
                    >
                      Yönet / Ekle
                    </button>
                  </div>
                  <select
                    value={selectedCompanyFilter}
                    onChange={(e) => setSelectedCompanyFilter(e.target.value)}
                    className="w-full bg-gray-950 border border-blue-500/40 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-400"
                  >
                    <option value="ALL">
                      Tüm Firmalar ({state.companies.length})
                    </option>
                    {state.companies.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-amber-400">
                      Ekip Filtresi
                    </label>
                    <button
                      type="button"
                      onClick={() => openCategoryManager('team')}
                      className="text-[11px] font-semibold text-amber-400 hover:text-amber-300"
                    >
                      Yönet / Ekle
                    </button>
                  </div>
                  <select
                    value={selectedTeamFilter}
                    onChange={(e) => setSelectedTeamFilter(e.target.value)}
                    className="w-full bg-gray-950 border border-amber-500/40 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="ALL">
                      Tüm Ekipler ({state.teams.length})
                    </option>
                    {state.teams.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dışa Aktarma Aksiyonları */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-800">
                <button
                  type="button"
                  onClick={async () => {
                    const txt =
                      tsViewMode === 'daily'
                        ? buildDailyTimesheetText()
                        : buildMonthlyTimesheetText();
                    const ok = await copyTextToClipboard(txt);
                    showToast(
                      ok
                        ? 'Puantaj özeti panoya kopyalandı'
                        : 'Kopyalama başarısız'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 transition"
                >
                  <Icon.Copy className="w-3.5 h-3.5" />
                  Kopyala
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const txt =
                      tsViewMode === 'daily'
                        ? buildDailyTimesheetText()
                        : buildMonthlyTimesheetText();
                    handleShareText(
                      tsViewMode === 'daily'
                        ? `Puantaj - ${formatDateTR(tsDate)}`
                        : `Aylık Puantaj - ${tsMonth}`,
                      txt
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 transition"
                >
                  <Icon.Share className="w-3.5 h-3.5" />
                  Paylaş
                </button>
                <button
                  type="button"
                  onClick={
                    tsViewMode === 'daily'
                      ? handleExportDailyCSV
                      : handleExportMonthlyCSV
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition"
                >
                  <Icon.Download className="w-3.5 h-3.5" />
                  Excel (CSV)
                </button>
              </div>
            </div>

            {/* GÜNLÜK GİRİŞ GÖRÜNÜMÜ */}
            {tsViewMode === 'daily' && (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-gray-900 border border-gray-800 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">
                      İşaretli
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-white mt-0.5 block tabular-nums">
                      {dailyStats.markedCount}/{dailyStats.totalWorkers}
                    </span>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">
                      Adam-Gün
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-emerald-400 mt-0.5 block tabular-nums">
                      {dailyStats.totalManDays.toFixed(1)}
                    </span>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">
                      Mesai
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-amber-400 mt-0.5 block tabular-nums">
                      {dailyStats.totalOvertime} sa
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-900/70 border border-gray-800 rounded-xl px-3.5 py-2.5">
                  <span className="text-xs text-gray-400">
                    {dailyStats.unmarkedCount > 0
                      ? `${dailyStats.unmarkedCount} personel henüz işaretlenmedi`
                      : 'Tüm filtreli personel işaretlendi'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClearFilteredDay}
                      className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 border border-gray-700 transition"
                    >
                      Temizle
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkAllFilteredPresent}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 transition"
                    >
                      ✓ Tam Gün (1.0)
                    </button>
                  </div>
                </div>

                {filteredWorkers.length === 0 ? (
                  <div className="bg-gray-900 border border-dashed border-gray-800 rounded-2xl p-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-gray-300">
                      Filtreye uygun personel bulunamadı.
                    </p>
                    <div className="flex justify-center gap-2">
                      {(selectedCompanyFilter !== 'ALL' ||
                        selectedTeamFilter !== 'ALL') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCompanyFilter('ALL');
                            setSelectedTeamFilter('ALL');
                          }}
                          className="px-3.5 py-2 rounded-xl bg-gray-800 text-xs font-semibold text-gray-200 hover:bg-gray-700 transition"
                        >
                          Filtreleri Temizle
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openNewWorkerModal}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-500 transition"
                      >
                        + Personel Ekle
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredWorkers.map((worker) => {
                      const rec = dayAttendance[worker.id] || {
                        status: null,
                        overtime: 0,
                      };
                      return (
                        <div
                          key={worker.id}
                          className={
                            'bg-gray-900 border rounded-2xl p-4 space-y-3 transition ' +
                            (rec.status === null
                              ? 'border-gray-800'
                              : rec.status === 1
                                ? 'border-emerald-500/30'
                                : rec.status === 0.5
                                  ? 'border-amber-500/30'
                                  : 'border-red-500/30')
                          }
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-sm font-bold text-white truncate">
                                  {worker.name}
                                </h4>
                                {rec.status === null && (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-800 text-gray-400 border border-gray-700">
                                    İşaretlenmedi
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-400 mt-0.5">
                                {worker.role}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditWorkerModal(worker)}
                                aria-label={`${worker.name} bilgilerini düzenle`}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
                              >
                                <Icon.Edit className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDialog({
                                    type: 'delete-worker',
                                    worker,
                                  })
                                }
                                aria-label={`${worker.name} personelini çıkar`}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition"
                              >
                                <Icon.Trash className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="bg-blue-500/10 border border-blue-500/25 rounded-xl px-2.5 py-1.5">
                              <span className="block text-[10px] font-semibold uppercase text-blue-400">
                                Firma
                              </span>
                              <select
                                value={worker.company}
                                onChange={(e) =>
                                  handleUpdateWorkerAffiliation(
                                    worker.id,
                                    'company',
                                    e.target.value
                                  )
                                }
                                aria-label={`${worker.name} firması`}
                                className="w-full bg-transparent text-xs font-semibold text-blue-100 focus:outline-none mt-0.5"
                              >
                                {state.companies.map((c) => (
                                  <option
                                    key={c}
                                    value={c}
                                    className="bg-gray-900 text-white"
                                  >
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl px-2.5 py-1.5">
                              <span className="block text-[10px] font-semibold uppercase text-amber-400">
                                Ekip
                              </span>
                              <select
                                value={worker.team}
                                onChange={(e) =>
                                  handleUpdateWorkerAffiliation(
                                    worker.id,
                                    'team',
                                    e.target.value
                                  )
                                }
                                aria-label={`${worker.name} ekibi`}
                                className="w-full bg-transparent text-xs font-semibold text-amber-100 focus:outline-none mt-0.5"
                              >
                                {state.teams.map((t) => (
                                  <option
                                    key={t}
                                    value={t}
                                    className="bg-gray-900 text-white"
                                  >
                                    {t}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-800">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSetAttendance(worker.id, 1)}
                                title="Tekrar basarak işareti kaldırabilirsiniz"
                                className={
                                  'px-3 py-1.5 rounded-xl text-xs font-bold transition ' +
                                  (rec.status === 1
                                    ? 'bg-emerald-600 text-white shadow'
                                    : 'bg-gray-950 text-gray-400 border border-gray-700 hover:text-gray-200')
                                }
                              >
                                Tam (1.0)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSetAttendance(worker.id, 0.5)
                                }
                                title="Tekrar basarak işareti kaldırabilirsiniz"
                                className={
                                  'px-3 py-1.5 rounded-xl text-xs font-bold transition ' +
                                  (rec.status === 0.5
                                    ? 'bg-amber-600 text-white shadow'
                                    : 'bg-gray-950 text-gray-400 border border-gray-700 hover:text-gray-200')
                                }
                              >
                                Yarım (0.5)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetAttendance(worker.id, 0)}
                                title="Tekrar basarak işareti kaldırabilirsiniz"
                                className={
                                  'px-3 py-1.5 rounded-xl text-xs font-bold transition ' +
                                  (rec.status === 0
                                    ? 'bg-red-600 text-white shadow'
                                    : 'bg-gray-950 text-gray-400 border border-gray-700 hover:text-gray-200')
                                }
                              >
                                Yok (0)
                              </button>
                            </div>

                            <div className="flex items-center gap-1.5 bg-gray-950 border border-gray-700/80 rounded-xl px-2 py-1">
                              <span className="text-[11px] text-gray-400">
                                Mesai:
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleChangeOvertime(worker.id, -1)
                                }
                                aria-label={`${worker.name} mesaisini azalt`}
                                className="w-6 h-6 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs transition"
                              >
                                −
                              </button>
                              <span className="text-xs font-bold text-amber-400 min-w-[30px] text-center tabular-nums">
                                {rec.overtime}s
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleChangeOvertime(worker.id, 1)
                                }
                                aria-label={`${worker.name} mesaisini artır`}
                                className="w-6 h-6 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs transition"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* AYLIK ÖZET GÖRÜNÜMÜ */}
            {tsViewMode === 'monthly' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-gray-900 border border-gray-800 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">
                      Kayıtlı Gün
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-white mt-0.5 block tabular-nums">
                      {monthlySummary.recordedDayCount}
                    </span>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">
                      Toplam AG
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-emerald-400 mt-0.5 block tabular-nums">
                      {monthlySummary.totals.manDays.toFixed(1)}
                    </span>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">
                      Toplam Mesai
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-amber-400 mt-0.5 block tabular-nums">
                      {monthlySummary.totals.overtime} sa
                    </span>
                  </div>
                </div>

                {monthlySummary.rows.length === 0 ? (
                  <div className="bg-gray-900 border border-dashed border-gray-800 rounded-2xl p-8 text-center text-sm text-gray-400">
                    Filtreye uygun personel bulunamadı.
                  </div>
                ) : (
                  <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-gray-950/80 border-b border-gray-800 text-[11px] uppercase tracking-wider text-gray-400">
                            <th className="py-3 px-3.5 font-semibold">Personel</th>
                            <th className="py-3 px-2 font-semibold text-center">
                              T
                            </th>
                            <th className="py-3 px-2 font-semibold text-center">
                              Y
                            </th>
                            <th className="py-3 px-2 font-semibold text-center">
                              Yok
                            </th>
                            <th className="py-3 px-2.5 font-semibold text-right">
                              AG
                            </th>
                            <th className="py-3 px-3.5 font-semibold text-right">
                              Mesai
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800/80 text-xs">
                          {monthlySummary.rows.map((row) => (
                            <tr
                              key={row.worker.id}
                              className="hover:bg-gray-800/40 transition"
                            >
                              <td className="py-3 px-3.5">
                                <div className="font-bold text-white whitespace-nowrap">
                                  {row.worker.name}
                                </div>
                                <div className="text-[10px] text-gray-400 truncate max-w-[160px]">
                                  {row.worker.team}
                                </div>
                              </td>
                              <td className="py-3 px-2 text-center font-semibold text-emerald-400 tabular-nums">
                                {row.fullDays}
                              </td>
                              <td className="py-3 px-2 text-center font-semibold text-amber-400 tabular-nums">
                                {row.halfDays}
                              </td>
                              <td className="py-3 px-2 text-center font-semibold text-red-400 tabular-nums">
                                {row.absentDays}
                              </td>
                              <td className="py-3 px-2.5 text-right font-extrabold text-white tabular-nums">
                                {row.totalManDays.toFixed(1)}
                              </td>
                              <td className="py-3 px-3.5 text-right font-bold text-amber-300 tabular-nums">
                                {row.totalOvertime}s
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-gray-950 border-t border-gray-700 text-xs font-extrabold">
                            <td className="py-3 px-3.5 text-gray-300">TOPLAM</td>
                            <td className="py-3 px-2 text-center text-emerald-400 tabular-nums">
                              {monthlySummary.totals.fullDays}
                            </td>
                            <td className="py-3 px-2 text-center text-amber-400 tabular-nums">
                              {monthlySummary.totals.halfDays}
                            </td>
                            <td className="py-3 px-2 text-center text-red-400 tabular-nums">
                              {monthlySummary.totals.absentDays}
                            </td>
                            <td className="py-3 px-2.5 text-right text-emerald-300 tabular-nums">
                              {monthlySummary.totals.manDays.toFixed(1)}
                            </td>
                            <td className="py-3 px-3.5 text-right text-amber-400 tabular-nums">
                              {monthlySummary.totals.overtime}s
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Alt Gezinme Menüsü */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-gray-950/95 backdrop-blur-lg border-t border-gray-800">
        <div className="max-w-2xl mx-auto grid grid-cols-3 px-2 py-2">
          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, activeTab: 'portfolio' }))}
            className={
              'flex flex-col items-center gap-1 py-1 rounded-xl text-[11px] font-bold transition ' +
              (state.activeTab === 'portfolio'
                ? 'text-blue-400'
                : 'text-gray-400 hover:text-gray-200')
            }
          >
            <Icon.Portfolio className="w-5 h-5" />
            <span>Portföy</span>
          </button>
          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, activeTab: 'report' }))}
            className={
              'flex flex-col items-center gap-1 py-1 rounded-xl text-[11px] font-bold transition ' +
              (state.activeTab === 'report'
                ? 'text-blue-400'
                : 'text-gray-400 hover:text-gray-200')
            }
          >
            <Icon.Report className="w-5 h-5" />
            <span>Günlük Rapor</span>
          </button>
          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, activeTab: 'timesheet' }))}
            className={
              'flex flex-col items-center gap-1 py-1 rounded-xl text-[11px] font-bold transition ' +
              (state.activeTab === 'timesheet'
                ? 'text-blue-400'
                : 'text-gray-400 hover:text-gray-200')
            }
          >
            <Icon.Timesheet className="w-5 h-5" />
            <span>Puantaj</span>
          </button>
        </div>
      </nav>

      {/* ====================================================================
          MODAL: PROJE EKLE / DÜZENLE
         ==================================================================== */}
      <Modal
        isOpen={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title={editingProjectId ? 'Projeyi Düzenle' : 'Yeni Proje Ekle'}
        subtitle="Durum, tarih aralığı ve fiziki ilerleme yüzdesi"
      >
        <form onSubmit={handleSaveProject} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">
              Proje Adı
            </label>
            <input
              type="text"
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
              placeholder="Örn: Beysukent Konutları 3. Etap"
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">
              Konum / Şantiye
            </label>
            <input
              type="text"
              value={projLoc}
              onChange={(e) => setProjLoc(e.target.value)}
              placeholder="Örn: Çankaya / Ankara"
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">
                Tarih Aralığı
              </label>
              <input
                type="text"
                value={projDateRange}
                onChange={(e) => setProjDateRange(e.target.value)}
                placeholder="Örn: Ocak 2026 - Devam Ediyor"
                className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">
                Durum
              </label>
              <select
                value={projStatus}
                onChange={(e) => {
                  const next = e.target.value as 'active' | 'completed';
                  setProjStatus(next);
                  if (next === 'completed') setProjProgress(100);
                  else if (projProgress === 100) setProjProgress(90);
                }}
                className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="active">Devam Eden Aktif İş</option>
                <option value="completed">Eski İş / Tamamlandı</option>
              </select>
            </div>
          </div>

          <div className="bg-gray-950 border border-gray-800 rounded-xl p-3 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-gray-300">
                Fiziki İlerleme
              </span>
              <span className="font-extrabold text-blue-400 tabular-nums">
                %{projStatus === 'completed' ? 100 : projProgress}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              disabled={projStatus === 'completed'}
              value={projStatus === 'completed' ? 100 : projProgress}
              onChange={(e) => setProjProgress(Number(e.target.value))}
              className="w-full accent-blue-500 disabled:opacity-50"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProjectModalOpen(false)}
              className="flex-1 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm font-semibold transition"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition"
            >
              {editingProjectId ? 'Güncelle' : 'Ekle'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ====================================================================
          MODAL: PERSONEL EKLE / DÜZENLE
         ==================================================================== */}
      <Modal
        isOpen={workerModalOpen}
        onClose={() => setWorkerModalOpen(false)}
        title={editingWorkerId ? 'Personeli Düzenle' : 'Yeni Personel Ekle'}
      >
        <form onSubmit={handleSaveWorker} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">
              Ad Soyad
            </label>
            <input
              type="text"
              value={workerName}
              onChange={(e) => setWorkerName(e.target.value)}
              placeholder="Örn: Ahmet Yılmaz"
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">
              Görev / Unvan
            </label>
            <input
              type="text"
              value={workerRole}
              onChange={(e) => setWorkerRole(e.target.value)}
              placeholder="Örn: Demirci Ustası"
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-blue-400 mb-1">
                Firma
              </label>
              <select
                value={workerCompany}
                onChange={(e) => setWorkerCompany(e.target.value)}
                className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {state.companies.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-amber-400 mb-1">
                Ekip
              </label>
              <select
                value={workerTeam}
                onChange={(e) => setWorkerTeam(e.target.value)}
                className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
              >
                {state.teams.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setWorkerModalOpen(false)}
              className="flex-1 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm font-semibold transition"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition"
            >
              {editingWorkerId ? 'Güncelle' : 'Kaydet'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ====================================================================
          MODAL: FİRMA & EKİP YÖNETİMİ
         ==================================================================== */}
      <Modal
        isOpen={categoryModalType !== null}
        onClose={() => setCategoryModalType(null)}
        title={
          categoryModalType === 'company' ? 'Firma Yönetimi' : 'Ekip Yönetimi'
        }
        subtitle="Ekle, yeniden adlandır veya personeli aktararak sil"
      >
        <div className="space-y-4">
          {/* Yeni Ekle */}
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder={
                categoryModalType === 'company' ? 'Yeni Firma Adı' : 'Yeni Ekip Adı'
              }
              className="flex-1 bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition flex-shrink-0"
            >
              Ekle
            </button>
          </form>

          {/* Silme & Yeniden Atama Kutusu */}
          {deletingCategoryName && (
            <div className="bg-red-950/40 border border-red-500/40 rounded-xl p-3 space-y-2.5">
              <p className="text-xs text-red-200">
                <strong>"{deletingCategoryName}"</strong> kaydı silinsin mi? Bu
                gruba bağlı personeller seçeceğiniz gruba aktarılır:
              </p>
              <select
                value={reassignTargetName}
                onChange={(e) => setReassignTargetName(e.target.value)}
                className="w-full bg-gray-950 border border-red-500/40 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                {categoryList
                  .filter((x) => x !== deletingCategoryName)
                  .map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingCategoryName(null)}
                  className="flex-1 py-1.5 rounded-lg bg-gray-800 text-xs font-semibold text-gray-200"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteCategory}
                  className="flex-1 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
                >
                  Aktar & Sil
                </button>
              </div>
            </div>
          )}

          {/* Mevcut Liste */}
          <div className="space-y-2">
            {categoryList.map((item) => {
              const memberCount = state.workers.filter((w) =>
                categoryModalType === 'company'
                  ? w.company === item
                  : w.team === item
              ).length;
              const isRenaming = renamingCategoryOld === item;

              return (
                <div
                  key={item}
                  className="bg-gray-950 border border-gray-800 rounded-xl px-3 py-2.5"
                >
                  {isRenaming ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={renamingCategoryVal}
                        onChange={(e) => setRenamingCategoryVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveRenameCategory();
                          }
                        }}
                        className="flex-1 bg-gray-900 border border-blue-500 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={handleSaveRenameCategory}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Kaydet
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingCategoryOld(null)}
                        className="px-2 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs font-semibold"
                      >
                        İptal
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {item}
                        </div>
                        <div className="text-[10px] text-gray-400">
                          {memberCount} personel
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingCategoryOld(item);
                            setRenamingCategoryVal(item);
                          }}
                          aria-label={`${item} yeniden adlandır`}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
                        >
                          <Icon.Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestDeleteCategory(item)}
                          disabled={categoryList.length <= 1}
                          aria-label={`${item} kaydını sil`}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30 transition"
                        >
                          <Icon.Trash className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* ====================================================================
          MODAL: VERİ YÖNETİMİ (JSON YEDEKLEME & GERİ YÜKLEME)
         ==================================================================== */}
      <Modal
        isOpen={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        title="Veri Yedekleme & Yönetim"
        subtitle="Tüm kayıtlar cihaz tarayıcısında tutulur; düzenli yedek alın"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="bg-gray-950 border border-gray-800 rounded-xl p-3">
              <div className="text-lg font-extrabold text-white tabular-nums">
                {state.projects.length}
              </div>
              <div className="text-[11px] text-gray-400">Proje</div>
            </div>
            <div className="bg-gray-950 border border-gray-800 rounded-xl p-3">
              <div className="text-lg font-extrabold text-white tabular-nums">
                {state.workers.length}
              </div>
              <div className="text-[11px] text-gray-400">Personel</div>
            </div>
            <div className="bg-gray-950 border border-gray-800 rounded-xl p-3">
              <div className="text-lg font-extrabold text-white tabular-nums">
                {Object.keys(state.reports).length}
              </div>
              <div className="text-[11px] text-gray-400">Günlük Rapor</div>
            </div>
            <div className="bg-gray-950 border border-gray-800 rounded-xl p-3">
              <div className="text-lg font-extrabold text-white tabular-nums">
                {Object.keys(state.attendance).length}
              </div>
              <div className="text-[11px] text-gray-400">Puantaj Günü</div>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleExportJSON}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition"
            >
              <Icon.Download className="w-4 h-4" />
              JSON Yedek İndir
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJSON}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-100 border border-gray-700 text-sm font-semibold transition"
            >
              <Icon.Upload className="w-4 h-4" />
              JSON Yedekten Geri Yükle
            </button>
          </div>

          <div className="pt-3 border-t border-gray-800">
            <button
              type="button"
              onClick={() => {
                setBackupModalOpen(false);
                setConfirmDialog({ type: 'reset-all' });
              }}
              className="w-full py-2.5 rounded-xl bg-red-950/50 hover:bg-red-900/60 text-red-300 border border-red-900/70 text-xs font-semibold transition"
            >
              Tüm Verileri Varsayılanlara Sıfırla
            </button>
          </div>
        </div>
      </Modal>

      {/* ====================================================================
          MODAL: ONAY PENCERESİ (PROJE / PERSONEL SİLME & SIFIRLAMA)
         ==================================================================== */}
      <Modal
        isOpen={confirmDialog !== null}
        onClose={() => setConfirmDialog(null)}
        maxWidthClass="max-w-sm"
        accentBorderClass="border-red-500/40"
        title={
          confirmDialog?.type === 'delete-project'
            ? 'Projeyi Sil'
            : confirmDialog?.type === 'delete-worker'
              ? 'Personeli Çıkar'
              : 'Tüm Verileri Sıfırla'
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-200 leading-relaxed">
            {confirmDialog?.type === 'delete-project' && (
              <>
                <strong>"{confirmDialog.project.name}"</strong> projesini ve
                bağlı rapor/puantaj kayıtlarını silmek istediğinize emin
                misiniz? İşlemden hemen sonra <em>Geri Al</em> ile
                döndürebilirsiniz.
              </>
            )}
            {confirmDialog?.type === 'delete-worker' && (
              <>
                <strong>"{confirmDialog.worker.name}"</strong> personelini
                listeden çıkarmak istediğinize emin misiniz? İşlemden hemen sonra{' '}
                <em>Geri Al</em> ile puantaj geçmişiyle birlikte
                döndürebilirsiniz.
              </>
            )}
            {confirmDialog?.type === 'reset-all' && (
              <>
                Tüm projeler, raporlar, personeller, firmalar, ekipler ve
                puantaj kayıtları silinerek <strong>varsayılan örneklere</strong>{' '}
                dönülecektir. Devam etmek istiyor musunuz?
              </>
            )}
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmDialog(null)}
              className="flex-1 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm font-semibold transition"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={handleConfirmDialogAccept}
              className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition"
            >
              {confirmDialog?.type === 'reset-all'
                ? 'Evet, Sıfırla'
                : 'Evet, Sil'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Bildirim Çubuğu (Toast + Geri Al) */}
      {toast && (
        <div className="fixed top-16 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 bg-gray-900 border border-gray-700 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-2xl max-w-md w-full justify-between">
            <span className="leading-snug">{toast.message}</span>
            {toast.canUndo && lastDeleted && (
              <button
                type="button"
                onClick={handleUndoDelete}
                className="text-blue-400 hover:text-blue-300 font-bold uppercase px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-500/25 flex-shrink-0 transition"
              >
                Geri Al
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <PmtpSahaApp />
    </AppErrorBoundary>
  );
}

export default App;
```