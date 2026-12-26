import { BrowserRouter, Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { ScrollToTop } from './components/ScrollToTop';
import { HerdProvider } from './mock/HerdProvider';
import { HomeScreen } from './screens/home/HomeScreen';
import { NotFoundScreen } from './screens/not-found/NotFoundScreen';
import { ProfileScreen } from './screens/profile/ProfileScreen';

export function App() {
  return (
    <HerdProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<HomeScreen />} />
            <Route path="animals/:animalId" element={<ProfileScreen />} />
            <Route path="*" element={<NotFoundScreen>Não achamos esta página.</NotFoundScreen>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </HerdProvider>
  );
}
