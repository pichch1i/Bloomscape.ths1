import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react'
import {
  detectDominantEmotion,
  getEmotionResult,
  type Emotion,
} from './data/emotionResults'
import type {
  PlayerInfo,
  PrivacyConsent,
  QuizAnswer,
  QuizOptionId,
} from './data/quizSubmission'
import { logUsageEvent } from './services/usageLog'
import { preloadNextPage } from './preloadAssets'
import IntroPage from './pages/IntroPage'
import {
  DEFAULT_LANGUAGE,
  isLanguage,
  LANGUAGE_STORAGE_KEY,
  type Language,
} from './i18n'

const loadPlayerInfo = () => import('./pages/PlayerInfoPage')
const loadQuiz = () => import('./pages/QuizPage')
const loadResult = () => import('./pages/ResultPage')
const PlayerInfoPage = lazy(loadPlayerInfo)
const QuizPage = lazy(loadQuiz)
const ResultPage = lazy(loadResult)
const AdminPage = lazy(() => import('./pages/AdminPage'))

const pageOrder = ['intro', 'player-info', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'result'] as const
type Page = (typeof pageOrder)[number]

function App() {
  // Keep the production quiz flow unchanged while providing stable result
  // previews for UI work (open with ?preview=daisy, ?preview=sunflower, etc.).
  const previewEmotionBySlug: Record<string, Emotion> = {
    sunflower: 'Hope',
    peachRose: 'Anxiety',
    daisy: 'Serenity',
    stripedCarnation: 'Sadness',
    globeThistle: 'Frustration',
  }
  const previewEmotion =
    previewEmotionBySlug[
      new URLSearchParams(window.location.search).get('preview') ?? ''
    ] ?? null
  const previewQuestion =
    new URLSearchParams(window.location.search).get('preview') === 'q4'
      ? 'q4'
      : null
  const isAdminPage =
    window.location.pathname.replace(/\/+$/, '').endsWith('/admin') ||
    new URLSearchParams(window.location.search).get('admin') === '1'
  const [currentPage, setCurrentPage] = useState<Page>(
    previewQuestion ?? (previewEmotion ? 'result' : 'intro'),
  )
  const [historySession] = useState(() => globalThis.crypto?.randomUUID?.() ?? String(Date.now()))
  const activePage = useRef(currentPage)
  const furthestPageIndex = useRef(pageOrder.indexOf('player-info'))
  const trackHistory = !isAdminPage && !previewEmotion && !previewQuestion
  const [language, setLanguage] = useState<Language>(() => {
    const savedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
    return isLanguage(savedLanguage) ? savedLanguage : DEFAULT_LANGUAGE
  })
  const [isNavigating, startNavigation] = useTransition()
  const [playerInfo, setPlayerInfo] = useState<PlayerInfo | null>(null)
  const [privacyConsent, setPrivacyConsent] =
    useState<PrivacyConsent | null>(null)
  const [answers, setAnswers] = useState<QuizAnswer[]>([])
  const [submissionId, setSubmissionId] = useState('')
  const activeSubmissionId = useRef('')
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const hasReachedResult = saveStatus !== 'idle'
  const submissionAttempted = useRef(false)
  const submittedAt = useRef('')

  const resultEmotion =
    previewEmotion ?? detectDominantEmotion(answers.map((answer) => answer.emotion))

  const submitCompletedQuizResponse = useCallback(
    (completedAnswers: QuizAnswer[]) => {
      if (
        isAdminPage ||
        !playerInfo ||
        !privacyConsent ||
        completedAnswers.length !== 7 ||
        !submissionId ||
        submissionAttempted.current
      ) {
        return
      }

      const completedEmotion = detectDominantEmotion(
        completedAnswers.map((answer) => answer.emotion),
      )
      const result = getEmotionResult(completedEmotion, language)
      submittedAt.current ||= new Date().toISOString()
      submissionAttempted.current = true
      setSaveStatus('saving')

      const submission = {
        submissionId,
        submittedAt: submittedAt.current,
        player: playerInfo,
        consent: privacyConsent,
        answers: completedAnswers,
        result: {
          emotion: completedEmotion,
          flower: result.flower,
          resultTitle: result.resultTitle,
        },
      }

      void import('./services/backendApi')
        .then(({ submitQuizResponse }) => submitQuizResponse(submission))
        .then((status) => {
          if (status !== 'submitted') throw new Error('not_configured')
          if (activeSubmissionId.current === submissionId) setSaveStatus('saved')
        })
        .catch(() => {
          if (activeSubmissionId.current !== submissionId) return
          submissionAttempted.current = false
          setSaveStatus('error')
        })
    },
    [isAdminPage, language, playerInfo, privacyConsent, submissionId],
  )

  useEffect(() => {
    if (isAdminPage || !privacyConsent || currentPage === 'player-info') {
      return
    }

    logUsageEvent('page_view', currentPage, currentPage, {
      submissionId: submissionId || undefined,
    })
  }, [
    currentPage,
    isAdminPage,
    privacyConsent,
    submissionId,
  ])

  useEffect(() => {
    if (currentPage !== 'result' || saveStatus !== 'error') return

    const retry = () => submitCompletedQuizResponse(answers)
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [answers, currentPage, saveStatus, submitCompletedQuizResponse])

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [currentPage])

  useLayoutEffect(() => {
    if (!trackHistory) return

    window.history.replaceState({ bloomscape: historySession, page: 'intro' }, '')
    const restorePage = (event: PopStateEvent) => {
      const state = event.state as { bloomscape?: string; page?: Page } | null
      const page = state?.bloomscape === historySession && state.page && pageOrder.includes(state.page)
        ? state.page
        : 'intro'
      const index = pageOrder.indexOf(page)

      if (submittedAt.current && page !== 'intro' && page !== 'result') {
        // Skip the completed run's intermediate entries in the direction of travel.
        const destination = activePage.current === 'result' ? 'intro' : 'result'
        window.history.go(pageOrder.indexOf(destination) - index)
        return
      }

      if (index > furthestPageIndex.current) {
        window.history.go(furthestPageIndex.current - index)
        return
      }

      activePage.current = page
      startNavigation(() => setCurrentPage(page))
    }
    window.addEventListener('popstate', restorePage)
    return () => window.removeEventListener('popstate', restorePage)
  }, [historySession, startNavigation, trackHistory])

  useEffect(() => {
    if (isAdminPage || previewQuestion || currentPage === 'result') return

    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string }
    }).connection
    if (connection?.saveData || connection?.effectiveType?.endsWith('2g')) return

    const nextPage = pageOrder[pageOrder.indexOf(currentPage) + 1]
    const timer = window.setTimeout(() => {
      preloadNextPage(nextPage)

      const loadPage = currentPage === 'intro'
        ? loadPlayerInfo
        : currentPage === 'player-info'
          ? loadQuiz
          : currentPage === 'q7'
            ? loadResult
            : null
      if (loadPage) void loadPage().catch(() => {})
    }, currentPage === 'intro' ? 750 : 150)
    return () => window.clearTimeout(timer)
  }, [currentPage, isAdminPage, previewQuestion])

  useEffect(() => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
    document.documentElement.lang = language
    document.title =
      language === 'th'
        ? 'ค้นพบดอกไม้ของคุณ | Bloomscape.ths1'
        : 'Discover Your Flower | Bloomscape.ths1'
  }, [language])

  const goToPage = (nextPage: Page) => {
    if (trackHistory) {
      window.history.pushState({ bloomscape: historySession, page: nextPage }, '')
    }
    activePage.current = nextPage
    startNavigation(() => setCurrentPage(nextPage))
  }

  const startQuiz = (
    nextPlayerInfo: PlayerInfo,
    nextPrivacyConsent: PrivacyConsent,
  ) => {
    if (isNavigating || activePage.current !== currentPage) return

    if (playerInfo && !submittedAt.current &&
      playerInfo.fullName === nextPlayerInfo.fullName &&
      playerInfo.age === nextPlayerInfo.age &&
      playerInfo.gender === nextPlayerInfo.gender &&
      playerInfo.occupation === nextPlayerInfo.occupation
    ) {
      setPrivacyConsent(nextPrivacyConsent)
      goToPage('q1')
      return
    }

    const nextSubmissionId =
      globalThis.crypto?.randomUUID?.() ??
      `flower-${Date.now()}-${Math.random().toString(36).slice(2)}`

    setPlayerInfo(nextPlayerInfo)
    setPrivacyConsent(nextPrivacyConsent)
    setAnswers([])
    furthestPageIndex.current = pageOrder.indexOf('q1')
    activeSubmissionId.current = nextSubmissionId
    setSubmissionId(nextSubmissionId)
    submissionAttempted.current = false
    submittedAt.current = ''
    setSaveStatus('idle')
    logUsageEvent('form_submit', 'player-info', 'player-info-submit', {
      submissionId: nextSubmissionId,
      details: {
        age: nextPlayerInfo.age,
        gender: nextPlayerInfo.gender,
        occupation: nextPlayerInfo.occupation,
      },
    })
    goToPage('q1')
  }

  const recordAnswer = (
    question: number,
    optionId: QuizOptionId,
    emotion: Emotion,
    nextPage: Page,
  ) => {
    if (isNavigating || activePage.current !== currentPage || submittedAt.current) return
    if (trackHistory && answers.length < question - 1) return

    logUsageEvent('answer_select', `q${question}`, `q${question}-${optionId}`, {
      submissionId: submissionId || undefined,
      details: {
        question,
        optionId,
        emotion,
      },
    })
    const nextAnswers = [
      ...answers.filter((answer) => answer.question < question),
      { question, optionId, emotion },
    ]

    setAnswers(nextAnswers)
    furthestPageIndex.current = pageOrder.indexOf(nextPage)

    if (nextPage === 'result') {
      const emotion = detectDominantEmotion(nextAnswers.map((answer) => answer.emotion))
      preloadNextPage('result', emotion)
      submitCompletedQuizResponse(nextAnswers)
    }

    goToPage(nextPage)
  }

  const loading = (
    <p className="app-loading" role="status">
      {language === 'th' ? 'กำลังโหลด…' : 'Loading…'}
    </p>
  )

  if (isAdminPage) return <Suspense fallback={loading}><AdminPage /></Suspense>

  const pageContent = (() => {
    if (currentPage === 'player-info') {
      return (
        <PlayerInfoPage
          language={language}
          onLanguageChange={setLanguage}
          onContinue={startQuiz}
          initialPlayer={hasReachedResult ? null : playerInfo}
          consentAccepted={Boolean(privacyConsent && !hasReachedResult)}
        />
      )
    }

    if (currentPage.startsWith('q')) {
      const number = Number(currentPage.slice(1))
      return (
        <QuizPage
          number={number}
          language={language}
          onLanguageChange={setLanguage}
          selectedOptionId={answers.find((answer) => answer.question === number)?.optionId}
          onAnswer={(optionId, emotion) =>
            recordAnswer(number, optionId, emotion, pageOrder[pageOrder.indexOf(currentPage) + 1])
          }
        />
      )
    }

    return (
      <IntroPage
        language={language}
        onLanguageChange={setLanguage}
        onStart={() => {
          if (isNavigating || activePage.current !== 'intro') return

          if (submittedAt.current) {
            activeSubmissionId.current = ''
            submittedAt.current = ''
            submissionAttempted.current = false
            furthestPageIndex.current = pageOrder.indexOf('player-info')
            setPlayerInfo(null)
            setPrivacyConsent(null)
            setAnswers([])
            setSubmissionId('')
            setSaveStatus('idle')
          }

          goToPage('player-info')
        }}
      />
    )
  })()

  return (
    <Suspense fallback={loading}>
      {currentPage !== 'result' && (
        <div className={currentPage === 'intro' ? '' : 'app-page-transition'} key={currentPage}>
          {pageContent}
        </div>
      )}
      {(currentPage === 'result' || hasReachedResult) && (
        <div className="app-page-transition" hidden={currentPage !== 'result'}>
          <ResultPage
            key={submissionId}
            language={language}
            onLanguageChange={setLanguage}
            emotion={resultEmotion}
            submissionId={submissionId}
            saveStatus={saveStatus}
            onRetrySave={() => submitCompletedQuizResponse(answers)}
            onLog={privacyConsent ? (eventType, target, details) =>
              logUsageEvent(eventType, 'result', target, { submissionId, details }) : undefined}
          />
        </div>
      )}
    </Suspense>
  )
}

export default App
