import type { ComponentType } from 'react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AnimalView } from '@/herd/animal-view';
import { useAddressParam } from '@/lib/use-address-param';

import { CycleTab } from './cycle/CycleTab';
import { FamilyTab } from './family/FamilyTab';
import { HistoryTab } from './history/HistoryTab';
import { NotesTab } from './notes/NotesTab';
import { OffspringTab } from './offspring/OffspringTab';

interface ProfileTab {
  /** How the address says it. */
  readonly value: string;
  readonly label: string;
  readonly Content: ComponentType<{ readonly animal: AnimalView }>;
}

const CYCLE: ProfileTab = { value: 'cycle', label: 'Ciclo', Content: CycleTab };
const OFFSPRING: ProfileTab = { value: 'offspring', label: 'Crias', Content: OffspringTab };
const NOTES: ProfileTab = { value: 'notes', label: 'Anotações', Content: NotesTab };
const FAMILY: ProfileTab = { value: 'family', label: 'Família', Content: FamilyTab };
const HISTORY: ProfileTab = { value: 'history', label: 'Histórico', Content: HistoryTab };

const BREEDING_TABS = [CYCLE, OFFSPRING, NOTES, FAMILY, HISTORY];
/** Of a male or of a calf still nursing. */
const OTHER_TABS = [FAMILY, NOTES, HISTORY];

export function ProfileTabs({ animal }: { readonly animal: AnimalView }) {
  const [chosen, setChosen] = useAddressParam('tab');
  const breeds = animal.records.animal.sex === 'F' && !animal.isNursing;
  const tabs = breeds ? BREEDING_TABS : OTHER_TABS;
  const current = tabs.find(({ value }) => value === chosen) ?? tabs[0];
  if (!current) return null;
  return (
    <Tabs value={current.value} onValueChange={setChosen} className="flex flex-col gap-4.5">
      <TabsList aria-label="Sobre o animal">
        {tabs.map(({ value, label }) => (
          <TabsTrigger key={value} value={value}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value={current.value}>
        <current.Content animal={animal} />
      </TabsContent>
    </Tabs>
  );
}
