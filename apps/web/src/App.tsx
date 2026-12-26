import { BrowserRouter, Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { ScrollToTop } from './components/ScrollToTop';
import { Toaster } from './components/ui/sonner';
import { HerdProvider } from './mock/HerdProvider';
import { AnimalsScreen } from './screens/animals/AnimalsScreen';
import { CalvingForm } from './screens/calving/CalvingForm';
import { HomeScreen } from './screens/home/HomeScreen';
import { NotFoundScreen } from './screens/not-found/NotFoundScreen';
import { ProfileScreen } from './screens/profile/ProfileScreen';
import { AnimalForms } from './screens/record/AnimalForms';
import { ExistingPregnancyForm, InseminationForm } from './screens/record/InseminationForms';
import { PhotoForm } from './screens/record/PhotoForm';
import { PregnancyForm, PregnancyLossForm } from './screens/record/PregnancyForms';
import { WeaningForm } from './screens/record/WeaningForm';
import { SearchScreen } from './screens/search/SearchScreen';

export function App() {
  return (
    <HerdProvider>
      {/* Searches live in the address: a transition would make the field lag behind the typing. */}
      <BrowserRouter useTransitions={false}>
        <ScrollToTop />
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<HomeScreen />} />
            <Route path="search" element={<SearchScreen />} />
            <Route path="animals" element={<AnimalsScreen />} />
            <Route path="animals/:animalId" element={<ProfileScreen />} />
            <Route path="*" element={<NotFoundScreen>Não achamos esta página.</NotFoundScreen>} />
          </Route>
          <Route path="animals/:animalId" element={<AnimalForms />}>
            <Route path="calving" element={<CalvingForm />} />
            <Route path="record/insemination" element={<InseminationForm />} />
            <Route path="record/pregnancy" element={<PregnancyForm />} />
            <Route path="record/existing-pregnancy" element={<ExistingPregnancyForm />} />
            <Route path="record/pregnancy-loss" element={<PregnancyLossForm />} />
            <Route path="record/photo" element={<PhotoForm />} />
            <Route path="record/weaning" element={<WeaningForm />} />
          </Route>
        </Routes>
        <Toaster />
      </BrowserRouter>
    </HerdProvider>
  );
}
