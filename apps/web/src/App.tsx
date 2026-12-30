import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { ScrollToTop } from './components/ScrollToTop';
import { Toaster } from './components/ui/sonner';
import { AnimalsScreen } from './screens/animals/AnimalsScreen';
import { PickMotherScreen } from './screens/animals/pick-mother/PickMotherScreen';
import { CalvingForm } from './screens/calving/CalvingForm';
import { CalvingDoneScreen } from './screens/calving/done/CalvingDoneScreen';
import { EventsScreen } from './screens/events/EventsScreen';
import { TopicScreen } from './screens/events/topic/TopicScreen';
import { ExitForm } from './screens/exit/ExitForm';
import { FatherForm } from './screens/father/FatherForm';
import { HomeScreen } from './screens/home/HomeScreen';
import { NewAnimalForm } from './screens/new-animal/NewAnimalForm';
import { NotFoundScreen } from './screens/not-found/NotFoundScreen';
import { NoteForm } from './screens/note/NoteForm';
import { NotebookCalving } from './screens/notebook/NotebookCalving';
import {
  NotebookInsemination,
  NotebookPregnancy,
  NotebookWeaning,
} from './screens/notebook/NotebookEvents';
import { NotebookMenu } from './screens/notebook/NotebookMenu';
import { loadPhotoScreen } from './screens/photo/load-photo-screen';
import { ProfileScreen } from './screens/profile/ProfileScreen';
import { AnimalForms } from './screens/record/AnimalForms';
import { ExistingPregnancyForm, InseminationForm } from './screens/record/InseminationForms';
import { PhotoForm } from './screens/record/PhotoForm';
import { PregnancyForm, PregnancyLossForm } from './screens/record/PregnancyForms';
import { WeaningForm } from './screens/record/WeaningForm';
import { SearchScreen } from './screens/search/SearchScreen';
import { FarmNameForm } from './screens/settings/FarmNameForm';
import { FarmPhotoForm } from './screens/settings/FarmPhotoForm';
import { SettingsScreen } from './screens/settings/SettingsScreen';

const PhotoScreen = lazy(loadPhotoScreen);

/** Every screen. It needs a provider of `HerdContext` above it. */
export function App() {
  // Searches live in the address: a transition would make the field lag behind the typing.
  return (
    <BrowserRouter useTransitions={false}>
      <ScrollToTop />
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomeScreen />} />
          <Route path="search" element={<SearchScreen />} />
          <Route path="animals" element={<AnimalsScreen />} />
          <Route path="animals/pick-mother" element={<PickMotherScreen />} />
          <Route path="animals/:animalId" element={<ProfileScreen />} />
          <Route path="events" element={<EventsScreen />} />
          <Route path="events/:topic" element={<TopicScreen />} />
          <Route path="settings" element={<SettingsScreen />} />
          <Route path="*" element={<NotFoundScreen>Não achamos esta página.</NotFoundScreen>} />
        </Route>
        <Route path="settings/farm-name" element={<FarmNameForm />} />
        <Route path="settings/farm-photo" element={<FarmPhotoForm />} />
        <Route path="animals/new" element={<NewAnimalForm />} />
        <Route path="animals/:animalId" element={<AnimalForms />}>
          <Route path="calving" element={<CalvingForm />} />
          <Route path="calving/:calvingId" element={<CalvingDoneScreen />} />
          <Route path="exit" element={<ExitForm />} />
          <Route path="father" element={<FatherForm />} />
          <Route path="note" element={<NoteForm />} />
          <Route path="notebook" element={<NotebookMenu />} />
          <Route path="notebook/insemination" element={<NotebookInsemination />} />
          <Route path="notebook/pregnancy" element={<NotebookPregnancy />} />
          <Route path="notebook/calving" element={<NotebookCalving />} />
          <Route path="notebook/weaning" element={<NotebookWeaning />} />
          <Route
            path="photos/:photoId"
            element={
              <Suspense fallback={<div className="min-h-dvh bg-foreground" />}>
                <PhotoScreen />
              </Suspense>
            }
          />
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
  );
}
