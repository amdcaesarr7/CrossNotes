import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Switch, Route, Router as WouterRouter } from 'wouter';
import { Analytics } from '@vercel/analytics/react';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { SoundProvider } from '@/contexts/SoundContext';
import { MewProvider } from '@/contexts/MewContext';
import { ExamProvider } from '@/contexts/ExamContext';
import VisitTracker from '@/components/VisitTracker';
import ErrorBoundary from '@/components/ErrorBoundary';
import AuthStartupGate from '@/components/AuthStartupGate';
import FirstUseTour from '@/components/FirstUseTour';
import InstallSoftPrompt from '@/components/InstallSoftPrompt';
// MASCOT DISABLED (see RESTORE_MASCOT.md): import MewStudyBuddy from '@/components/MewStudyBuddy';
import OfflineNotice from '@/components/OfflineNotice';
import { Toaster } from 'sonner';

const Dashboard = lazy(() => import('@/pages/Dashboard'));
const Home = lazy(() => import('@/pages/Home'));
const Subject = lazy(() => import('@/pages/Subject'));
const Vault = lazy(() => import('@/pages/Vault'));
const VaultSubject = lazy(() => import('@/pages/VaultSubject'));
const Notes = lazy(() => import('@/pages/Notes'));
const Flashcards = lazy(() => import('@/pages/Flashcards'));
const Quiz = lazy(() => import('@/pages/Quiz'));
const Progress = lazy(() => import('@/pages/Progress'));
const Leaderboard = lazy(() => import('@/pages/Leaderboard'));
const Shop = lazy(() => import('@/pages/Shop'));
const AdminFeedback = lazy(() => import('@/pages/AdminFeedback'));
const Credits = lazy(() => import('@/pages/Credits'));
const Auth = lazy(() => import('@/pages/Auth'));
const NotFound = lazy(() => import('@/pages/not-found'));
const ExamMode = lazy(() => import('@/pages/ExamMode'));

const MapLab = lazy(() => import('@/pages/MapLab'));

const queryClient = new QueryClient();

export default function App() {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return (
    <ErrorBoundary>
      <Analytics />
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <VisitTracker />
          <ThemeProvider>
            <SoundProvider>
              <MewProvider>
                <ExamProvider>
                  <AuthStartupGate>
                  <Suspense fallback={<main className="cn-body route-loading" aria-live="polite">Loading CrossNotes…</main>}>
                    <WouterRouter base={base}>
                      <ErrorBoundary>
                        <Switch>
                          <Route path="/" component={Dashboard} />
                          <Route path="/subjects" component={Home} />
                          <Route path="/subject/:slug" component={Subject} />
                          <Route path="/vault" component={Vault} />
                          <Route path="/vault/:slug" component={VaultSubject} />
                          <Route path="/notes/:slug/:chapterId" component={Notes} />
                          <Route path="/flashcards/:slug/:chapterId" component={Flashcards} />
                          <Route path="/quiz/:slug/:chapterId" component={Quiz} />
                          <Route path="/progress" component={Progress} />
                          <Route path="/leaderboard" component={Leaderboard} />
                          <Route path="/shop" component={Shop} />
                          <Route path="/admin/feedback" component={AdminFeedback} />
                          <Route path="/credits" component={Credits} />
                          <Route path="/map-game" component={MapLab} />
                          <Route path="/exam" component={ExamMode} />
                          <Route path="/auth" component={Auth} />
                          <Route component={NotFound} />
                        </Switch>
                      </ErrorBoundary>
                    </WouterRouter>
                  </Suspense>
                  <FirstUseTour />
                  <InstallSoftPrompt />
                  {/* MASCOT DISABLED (see RESTORE_MASCOT.md): <MewStudyBuddy /> */}
                  <OfflineNotice />
                  <Toaster richColors position="top-center" />
                </AuthStartupGate>
                </ExamProvider>
              </MewProvider>
            </SoundProvider>
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
