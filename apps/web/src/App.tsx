import { useEffect } from 'react';
import { Outlet, RouterProvider, createBrowserRouter, useRouteError } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { DataProvider } from './lib/data';
import { Layout } from './components/Layout';
import { Mark } from './components/Brand';
import { RestWatcher } from './components/RestBar';
import { Button, ConfirmProvider } from './ui';
import { Toaster, toast } from './ui/toast';
import { ActiveWorkoutPage } from './pages/ActiveWorkout';
import { Analytics } from './pages/Analytics';
import { AuthPage, Forgot } from './pages/Auth';
import { ExerciseDetail, Exercises } from './pages/Exercises';
import { History } from './pages/History';
import { Home } from './pages/Home';
import { LogPast } from './pages/LogPast';
import { NotFound } from './pages/NotFound';
import { Progression } from './pages/Progression';
import { RoutineEditorPage } from './pages/RoutineEditor';
import { Routines } from './pages/Routines';
import { Settings } from './pages/Settings';
import { WorkoutDetail } from './pages/WorkoutDetail';

const Splash = () => (
  <div role="status" aria-label="Loading" className="grid min-h-dvh place-items-center">
    <Mark className="h-10 animate-pulse text-accent" />
  </div>
);

function Root() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  useEffect(() => {
    if (needRefresh)
      toast('A new version is ready', {
        action: { label: 'Reload', run: () => void updateServiceWorker(true) },
      });
  }, [needRefresh, updateServiceWorker]);
  return (
    <ConfirmProvider>
      <Outlet />
      <RestWatcher />
      <Toaster />
    </ConfirmProvider>
  );
}
function Crash() {
  const error = useRouteError();
  console.error(error);
  return (
    <div role="alert" className="mx-auto grid min-h-dvh max-w-sm place-content-center gap-4 px-4 text-center">
      <h1 className="text-xl font-semibold">Something broke on this page</h1>
      <p className="text-ink-2">Your training data is safe on this device. Reloading usually fixes it.</p>
      <Button variant="primary" onClick={() => location.reload()}>
        Reload
      </Button>
    </div>
  );
}

const router = createBrowserRouter(
  [
    {
      element: <Root />,
      errorElement: <Crash />,
      children: [
        { path: 'signin', element: <AuthPage key="signin" mode="signin" /> },
        { path: 'register', element: <AuthPage key="register" mode="register" /> },
        { path: 'forgot', element: <Forgot /> },
        {
          element: (
            <DataProvider fallback={<Splash />}>
              <Layout />
            </DataProvider>
          ),
          children: [
            { index: true, element: <Home /> },
            { path: 'workout', element: <ActiveWorkoutPage /> },
            { path: 'routines', element: <Routines /> },
            { path: 'routines/new', element: <RoutineEditorPage /> },
            { path: 'routines/:id', element: <RoutineEditorPage /> },
            { path: 'exercises', element: <Exercises /> },
            { path: 'exercises/:id', element: <ExerciseDetail /> },
            { path: 'history', element: <History /> },
            { path: 'history/new', element: <LogPast /> },
            { path: 'history/:id', element: <WorkoutDetail /> },
            { path: 'analytics', element: <Analytics /> },
            { path: 'progression', element: <Progression /> },
            { path: 'settings', element: <Settings /> },
            { path: '*', element: <NotFound /> },
          ],
        },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
);

export const App = () => <RouterProvider router={router} />;
