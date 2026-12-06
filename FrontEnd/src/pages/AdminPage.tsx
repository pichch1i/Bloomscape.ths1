import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  fetchAdminDashboard,
  isAdminConfigured,
  restoreAdminSession,
  signInAdmin,
  signOutAdmin,
  type AdminDashboardData,
  type AdminRecord,
} from '../services/adminApi'
import './AdminPage.css'

type AdminView = 'logs' | 'responses'
type DateRange = 'today' | 'yesterday' | 'week' | 'all'

const dateRangeLabels: Record<DateRange, string> = {
  today: 'วันนี้',
  yesterday: 'เมื่อวาน',
  week: 'อาทิตย์นี้',
  all: 'ทั้งหมด',
}

function formatValue(value: string | undefined) {
  if (!value) {
    return '—'
  }

  return value
}

function pick(record: AdminRecord, keys: string[]) {
  const key = keys.find((candidate) => record[candidate])
  return key ? record[key] : ''
}

function startOfDay(date: Date) {
  const nextDate = new Date(date)
  nextDate.setHours(0, 0, 0, 0)
  return nextDate
}

function addDays(date: Date, days: number) {
  const nextDate = new Date(date)
  nextDate.setDate(nextDate.getDate() + days)
  return nextDate
}

function getDateRangeBounds(range: DateRange) {
  const today = startOfDay(new Date())

  if (range === 'today') {
    return {
      start: today,
      end: addDays(today, 1),
    }
  }

  if (range === 'yesterday') {
    return {
      start: addDays(today, -1),
      end: today,
    }
  }

  if (range === 'week') {
    const mondayIndex = (today.getDay() + 6) % 7

    return {
      start: addDays(today, -mondayIndex),
      end: addDays(today, 1),
    }
  }

  return null
}

function parseSheetDate(value: string | undefined) {
  if (!value) {
    return null
  }

  const text = value.trim()
  const dateParts = text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
  )

  if (dateParts) {
    const [, day, month, year, hour = '0', minute = '0', second = '0'] =
      dateParts
    const parsedDate = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    )

    return Number.isNaN(parsedDate.getTime()) ? null : parsedDate
  }

  const fallbackDate = new Date(text)
  return Number.isNaN(fallbackDate.getTime()) ? null : fallbackDate
}

function filterRecordsByDateRange(records: AdminRecord[], range: DateRange) {
  const bounds = getDateRangeBounds(range)

  if (!bounds) {
    return records
  }

  return records.filter((record) => {
    const recordDate = parseSheetDate(
      pick(record, [
        'เวลาที่บันทึก (Supabase)',
        'เวลาที่บันทึกชื่อเล่น (Supabase)',
        'เวลาที่บันทึกความคิดเห็น (Supabase)',
        'เวลาที่เกิดเหตุการณ์ (อุปกรณ์)',
        'เวลาที่ส่ง (อุปกรณ์)',
        'เวลาที่ส่งชื่อเล่น (อุปกรณ์)',
        'เวลาที่ส่งความคิดเห็น (อุปกรณ์)',
      ]),
    )

    return (
      recordDate !== null &&
      recordDate >= bounds.start &&
      recordDate < bounds.end
    )
  })
}

function AdminPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [activeView, setActiveView] = useState<AdminView>('responses')
  const [dateRange, setDateRange] = useState<DateRange>('all')
  const [lastSyncedAt, setLastSyncedAt] = useState('')
  const hasLoadedData = useRef(false)

  const filteredData = useMemo(() => {
    const logs = data?.logs ?? []
    const responses = data?.responses ?? []

    return {
      logs: filterRecordsByDateRange(logs, dateRange),
      responses: filterRecordsByDateRange(responses, dateRange),
    }
  }, [data, dateRange])

  const summary = useMemo(() => {
    const logs = filteredData.logs
    const responses = filteredData.responses
    const uniqueSessions = new Set(
      logs
        .map((log) => pick(log, ['Session ID']))
        .filter(Boolean),
    ).size
    const firstPageViews = logs.filter(
      (log) =>
        pick(log, ['Event Type']) === 'page_view' &&
        pick(log, ['Page']) === 'intro',
    ).length
    const buttonClicks = logs.filter(
      (log) => pick(log, ['Event Type']) === 'button_click',
    ).length

    return {
      responses: responses.length,
      logs: logs.length,
      uniqueSessions,
      firstPageViews,
      buttonClicks,
    }
  }, [filteredData])

  const loadDashboard = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setStatus('loading')
      }
      setErrorMessage('')

      try {
        const nextData = await fetchAdminDashboard(1000)
        setData(nextData)
        setLastSyncedAt(nextData.generatedAt)
        hasLoadedData.current = true
        setIsLoggedIn(true)
        setStatus('idle')
      } catch (error) {
        setStatus('error')

        if (error instanceof Error && error.message === 'unauthorized') {
          setIsLoggedIn(false)
          setData(null)
          hasLoadedData.current = false
          setErrorMessage('รหัสผ่านไม่ถูกต้อง')
          return
        }

        setErrorMessage(
          hasLoadedData.current
            ? 'รีเฟรชข้อมูลล่าสุดไม่สำเร็จ กำลังลองใหม่อัตโนมัติ'
            : 'ยังโหลดข้อมูลไม่ได้ กรุณาตรวจ Supabase และลองใหม่อีกครั้ง',
        )
      }
    },
    [],
  )

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setStatus('loading')
    setErrorMessage('')

    try {
      await signInAdmin(email.trim(), password)
      await loadDashboard()
    } catch {
      setIsLoggedIn(false)
      setStatus('error')
      setErrorMessage('อีเมลหรือรหัสผ่านไม่ถูกต้อง หรือบัญชีนี้ไม่ใช่ Admin')
    }
  }

  useEffect(() => {
    void restoreAdminSession()
      .then((hasSession) => {
        if (hasSession) {
          setIsLoggedIn(true)
          void loadDashboard()
        }
      })
      .catch(() => setIsLoggedIn(false))
  }, [loadDashboard])

  useEffect(() => {
    if (!isLoggedIn) {
      return undefined
    }

    const refresh = () => {
      if (document.visibilityState === 'visible') {
        void loadDashboard({ silent: true })
      }
    }
    const intervalId = window.setInterval(refresh, 5000)

    document.addEventListener('visibilitychange', refresh)

    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [isLoggedIn, loadDashboard])

  if (!isAdminConfigured()) {
    return (
      <main className="admin-page">
        <section className="admin-card admin-card--login">
          <p className="admin-eyebrow">Bloomscape.ths1 Admin</p>
          <h1>ยังไม่ได้ตั้งค่า Supabase</h1>
          <p>
            กรุณาตั้งค่า VITE_SUPABASE_URL และ VITE_SUPABASE_PUBLISHABLE_KEY
            ก่อนเปิดหน้า admin
          </p>
        </section>
      </main>
    )
  }

  return (
    <main className="admin-page">
      {isLoggedIn ? (
        <>
          <button
            className="admin-menu-button"
            type="button"
            aria-label={isMenuOpen ? 'ปิดเมนู admin' : 'เปิดเมนู admin'}
            aria-expanded={isMenuOpen}
            aria-controls="admin-sidebar"
            onClick={() => setIsMenuOpen((current) => !current)}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>

          {isMenuOpen ? (
            <button
              className="admin-menu-backdrop"
              type="button"
              aria-label="ปิดเมนู"
              onClick={() => setIsMenuOpen(false)}
            />
          ) : null}

          <aside
            id="admin-sidebar"
            className={`admin-sidebar${isMenuOpen ? ' admin-sidebar--open' : ''}`}
            aria-label="เมนูข้อมูล admin"
          >
            <div className="admin-sidebar__brand">
              <span>☰</span>
              <div>
                <strong>Bloomscape.ths1</strong>
                <small>Admin menu</small>
              </div>
            </div>

            <nav className="admin-nav" aria-label="เลือกข้อมูลที่ต้องการดู">
              <button
                type="button"
                className={activeView === 'logs' ? 'admin-nav__item admin-nav__item--active' : 'admin-nav__item'}
                onClick={() => {
                  setActiveView('logs')
                  setIsMenuOpen(false)
                }}
              >
                <span>Log</span>
                <small>{summary.logs} รายการ</small>
              </button>

              <button
                type="button"
                className={activeView === 'responses' ? 'admin-nav__item admin-nav__item--active' : 'admin-nav__item'}
                onClick={() => {
                  setActiveView('responses')
                  setIsMenuOpen(false)
                }}
              >
                <span>Responses</span>
                <small>{summary.responses} รายการ</small>
              </button>
            </nav>
          </aside>
        </>
      ) : null}

      <section className="admin-shell" aria-labelledby="admin-title">
        <header className="admin-header">
          <div>
            <p className="admin-eyebrow">Bloomscape.ths1 Admin</p>
            <h1 id="admin-title">แดชบอร์ดการใช้งานเว็บไซต์</h1>
            <p>ดูข้อมูลคนเข้าเว็บ การกดปุ่ม และผลลัพธ์ล่าสุดจาก Supabase</p>
          </div>

          {isLoggedIn ? (
            <div className="admin-header__controls">
              <fieldset className="admin-date-filter">
                <legend>ช่วงวันที่</legend>
                <div className="admin-date-filter__options">
                  {(Object.keys(dateRangeLabels) as DateRange[]).map(
                    (range) => (
                      <button
                        key={range}
                        type="button"
                        className={
                          dateRange === range
                            ? 'admin-date-filter__option admin-date-filter__option--active'
                            : 'admin-date-filter__option'
                        }
                        aria-pressed={dateRange === range}
                        onClick={() => setDateRange(range)}
                      >
                        {dateRangeLabels[range]}
                      </button>
                    ),
                  )}
                </div>
              </fieldset>

              <div className="admin-actions">
                <button
                  type="button"
                  onClick={() => void loadDashboard()}
                  disabled={status === 'loading'}
                >
                  {status === 'loading' ? 'กำลังรีเฟรช' : 'รีเฟรชข้อมูล'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void signOutAdmin()
                    setIsLoggedIn(false)
                    setEmail('')
                    setPassword('')
                    setData(null)
                    hasLoadedData.current = false
                  }}
                >
                  ออกจากระบบ
                </button>
              </div>
              <p className="admin-sync-status" aria-live="polite">
                {lastSyncedAt
                  ? `ซิงก์จาก Supabase ล่าสุด ${new Date(
                      lastSyncedAt,
                    ).toLocaleTimeString('th-TH')}`
                  : 'กำลังซิงก์ข้อมูลจาก Supabase'}
              </p>
            </div>
          ) : null}
        </header>

        {!isLoggedIn ? (
          <form className="admin-card admin-card--login" onSubmit={handleLogin}>
            <label htmlFor="admin-email">อีเมล Admin</label>
            <input
              id="admin-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="admin@example.com"
              autoComplete="username"
              required
            />
            <label htmlFor="admin-password">รหัสผ่าน</label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="กรอกรหัสผ่าน admin"
              autoComplete="current-password"
              required
            />
            <p className="admin-login-hint">
              ใช้อีเมล Admin ที่กำหนดใน Supabase ตอนสร้างบัญชี
              ร่วมกับรหัสผ่านเริ่มต้นที่ได้รับ
            </p>
            <button type="submit" disabled={status === 'loading'}>
              {status === 'loading' ? 'กำลังเข้าสู่ระบบ' : 'เข้าสู่ระบบ'}
            </button>
            {errorMessage ? (
              <p className="admin-error" role="alert">
                {errorMessage}
              </p>
            ) : null}
          </form>
        ) : (
          <>
            <section className="admin-stats" aria-label="ภาพรวม">
              <article>
                <span>Responses</span>
                <strong>{summary.responses}</strong>
              </article>
              <article>
                <span>Usage Logs</span>
                <strong>{summary.logs}</strong>
              </article>
              <article>
                <span>Unique Sessions</span>
                <strong>{summary.uniqueSessions}</strong>
              </article>
              <article>
                <span>เข้าหน้าแรก</span>
                <strong>{summary.firstPageViews}</strong>
              </article>
              <article>
                <span>คลิกปุ่ม</span>
                <strong>{summary.buttonClicks}</strong>
              </article>
            </section>

            <section className="admin-grid">
              {activeView === 'logs' ? (
                <DashboardTable
                  title="Log การใช้งานล่าสุด"
                  records={filteredData.logs}
                  columns={[
                    'เวลาที่บันทึก (Supabase)',
                    'เวลาที่เกิดเหตุการณ์ (อุปกรณ์)',
                    'Event Type',
                    'Page',
                    'Target',
                    'Session ID',
                    'Submission ID',
                    'Details',
                    'Path',
                    'Viewport',
                  ]}
                />
              ) : (
                <DashboardTable
                  title="Responses ล่าสุด"
                  records={filteredData.responses}
                  columns={[
                    'เวลาที่บันทึก (Supabase)',
                    'Submission ID',
                    'ชื่อ–นามสกุล',
                    'อายุ',
                    'อาชีพ',
                    'ผลอารมณ์',
                    'ดอกไม้',
                    'ชื่อผลลัพธ์',
                    'ชื่อเล่นของดอกไม้',
                    'เวลาที่บันทึกชื่อเล่น (Supabase)',
                    'ความคิดเห็นต่อผลลัพธ์',
                    'เวลาที่บันทึกความคิดเห็น (Supabase)',
                  ]}
                />
              )}
            </section>
          </>
        )}
      </section>
    </main>
  )
}

function DashboardTable({
  title,
  records,
  columns,
}: {
  title: string
  records: AdminRecord[]
  columns: string[]
}) {
  return (
    <section className="admin-card">
      <div className="admin-card__heading">
        <h2>{title}</h2>
        <span>{records.length} รายการ</span>
      </div>

      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {records.length > 0 ? (
              records.map((record, rowIndex) => (
                <tr key={`${title}-${rowIndex}`}>
                  {columns.map((column) => (
                    <td key={column}>{formatValue(record[column])}</td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length}>ยังไม่มีข้อมูล</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default AdminPage
